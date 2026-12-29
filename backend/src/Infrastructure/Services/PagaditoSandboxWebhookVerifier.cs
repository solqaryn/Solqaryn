using System.Globalization;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using Solqaryn.Domain.ValueObjects;

namespace Solqaryn.Infrastructure.Services;

public sealed record PagaditoWebhookHeaders(string NotificationId,string Timestamp,string Algorithm,
    string CertUrl,string Signature);

/// <summary>
/// Verificador local del formato publicado. No descarga URLs entrantes. El certificado
/// y su SHA256 se configuran fuera del código a partir del panel sandbox acreditado.
/// No registra cuerpos, secretos, datos de tarjeta ni respuestas de proveedor.
/// </summary>
public sealed class PagaditoSandboxWebhookVerifier
{
    private const int MaxBody=65536;
    private readonly Uri _urlAcreditada;
    private readonly byte[] _pin;
    private readonly string _algoritmo;
    public PagaditoSandboxWebhookVerifier(Uri urlAcreditada,string sha256Certificado,string algoritmo)
    {
        ArgumentNullException.ThrowIfNull(urlAcreditada);
        if (!urlAcreditada.IsAbsoluteUri || urlAcreditada.Scheme!="https" ||
            urlAcreditada.IdnHost!="sandbox.pagadito.com" || !urlAcreditada.IsDefaultPort ||
            urlAcreditada.UserInfo.Length!=0 || urlAcreditada.Query.Length!=0 || urlAcreditada.Fragment.Length!=0 ||
            !PagoExternoSandbox.Huella(sha256Certificado) ||
            algoritmo is not ("sha256" or "RSA-SHA256" or "sha256WithRSAEncryption"))
            throw new ArgumentException("Certificado sandbox no acreditado.");
        _urlAcreditada=urlAcreditada;
        _pin=Convert.FromHexString(sha256Certificado);
        _algoritmo=algoritmo;
    }

    public EvidenciaPagoExterno? Verificar(ReadOnlyMemory<byte> cuerpo, PagaditoWebhookHeaders headers,
        AlcancePagoExterno alcance, X509Certificate2 certificado, string wsk, DateTimeOffset ahora)
    {
        if (headers is null || alcance is null || certificado is null ||
            alcance.EmpresaId<=0 || alcance.CuentaProveedorId==Guid.Empty ||
            cuerpo.Length is <=0 or >MaxBody || !PagoExternoSandbox.Identificador(headers.NotificationId,128) ||
            !PagoExternoSandbox.Identificador(wsk,256) || wsk.Length<16 ||
            headers.Algorithm!=_algoritmo || headers.CertUrl!=_urlAcreditada.AbsoluteUri ||
            headers.Signature is not {Length:>0 and <=2048} ||
            !LeerFecha(headers.Timestamp,out var fecha) ||
            fecha<ahora.AddDays(-3) || fecha>ahora.AddMinutes(5) ||
            ahora.UtcDateTime<certificado.NotBefore.ToUniversalTime() ||
            ahora.UtcDateTime>certificado.NotAfter.ToUniversalTime() ||
            !CryptographicOperations.FixedTimeEquals(_pin,SHA256.HashData(certificado.RawData)))
            return null;

        try
        {
            using var document=JsonDocument.Parse(cuerpo,new JsonDocumentOptions{MaxDepth=16});
            var root=document.RootElement;
            if (!Campo(root,"id",out var id) || !PagoExternoSandbox.Identificador(id,128) ||
                !Campo(root,"event_type",out var tipo) || tipo!="TRANSACTION.STATUS.CHANGE" ||
                !Propiedad(root,"resource",out var r) || !Campo(r,"token",out var token) ||
                !PagoExternoSandbox.Identificador(token,128) || !Campo(r,"ern",out var ern) ||
                !PagoExternoSandbox.Identificador(ern,64) || !Propiedad(r,"amount",out var amount) ||
                !Campo(amount,"total",out var total) || total is not {Length:>0 and <=22} ||
                !total.All(c=>char.IsAsciiDigit(c)||c=='.') ||
                !decimal.TryParse(total,NumberStyles.AllowDecimalPoint,CultureInfo.InvariantCulture,out var importe) ||
                importe<=0 || decimal.Round(importe,2)!=importe ||
                !Campo(amount,"currency",out var moneda) ||
                moneda is not {Length:3} || moneda.Any(c=>c is <'A' or >'Z') ||
                !Campo(r,"status",out var status) || !Estado(status,out var estado) ||
                !Campo(r,"reference",out var referencia) ||
                (referencia.Length!=0&&!PagoExternoSandbox.Identificador(referencia,128)))
                return null;

            using var rsa=certificado.GetRSAPublicKey();
            if (rsa is null || rsa.KeySize<2048) return null;
            var firma=Convert.FromBase64String(headers.Signature);
            var crc=Crc32(cuerpo.Span).ToString(CultureInfo.InvariantCulture);
            var datos=Encoding.UTF8.GetBytes(string.Join('|',headers.NotificationId,headers.Timestamp,id,crc,wsk));
            try
            {
                if (!rsa.VerifyData(datos,firma,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1)) return null;
            }
            finally { CryptographicOperations.ZeroMemory(datos); }
            return new(alcance,ern,token,id,Convert.ToHexString(SHA256.HashData(cuerpo.Span)),importe,moneda,estado,
                referencia.Length==0?null:referencia,headers.NotificationId);
        }
        catch (JsonException) { return null; }
        catch (FormatException) { return null; }
        catch (CryptographicException) { return null; }
    }

    private static bool Propiedad(JsonElement obj,string name,out JsonElement value)
    {
        value=default;
        if(obj.ValueKind!=JsonValueKind.Object)return false;
        var count=0;
        foreach(var p in obj.EnumerateObject())
            if(p.NameEquals(name)){value=p.Value;count++;}
        return count==1;
    }

    private static bool Campo(JsonElement obj,string name,out string value)
    {
        value=string.Empty;
        if(!Propiedad(obj,name,out var p)||p.ValueKind!=JsonValueKind.String)return false;
        value=p.GetString()!;
        return true;
    }

    private static bool Estado(string input,out EstadoRespuestaPasarela estado)
    {
        estado=input switch
        {
            "REGISTERED"=>EstadoRespuestaPasarela.Registrado,"VERIFYING"=>EstadoRespuestaPasarela.Verificando,
            "COMPLETED"=>EstadoRespuestaPasarela.Completado,"FAILED"=>EstadoRespuestaPasarela.Fallido,
            "CANCELED"=>EstadoRespuestaPasarela.Cancelado,"EXPIRED"=>EstadoRespuestaPasarela.Expirado,
            "REVOKED"=>EstadoRespuestaPasarela.Revocado,_=>(EstadoRespuestaPasarela)(-1)
        };
        return Enum.IsDefined(estado);
    }

    private static bool LeerFecha(string? text,out DateTimeOffset value)
    {
        value=default;
        if(text is not {Length:>0 and <=48})return false;
        if(text.Length==10&&text.All(char.IsAsciiDigit)&&long.TryParse(text,NumberStyles.None,CultureInfo.InvariantCulture,out var epoch))
        { value=DateTimeOffset.FromUnixTimeSeconds(epoch);return true; }
        return DateTimeOffset.TryParseExact(text,["O","yyyy-MM-dd'T'HH:mm:sszzz","yyyy-MM-dd'T'HH:mm:ss'Z'","r"],
            CultureInfo.InvariantCulture,DateTimeStyles.AssumeUniversal|DateTimeStyles.AdjustToUniversal,out value);
    }

    // CRC32 IEEE unsigned sobre los bytes exactos, según el protocolo. No sustituye RSA.
    public static uint Crc32(ReadOnlySpan<byte> bytes)
    {
        uint crc=uint.MaxValue;
        foreach(var b in bytes)
        {
            crc^=b;
            for(var i=0;i<8;i++)crc=(crc&1)==0?crc>>1:(crc>>1)^0xEDB88320u;
        }
        return ~crc;
    }
}
