using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Borrador GEO-04. Claves distintas, versionadas, externas al repositorio. Sin fallback.</summary>
public static class DocumentoPrivadoCrypto
{
    public sealed record Protegido(int Version, byte[] Nonce, byte[] TextoCifrado, byte[] Tag, byte[] Huella);
    private const int TamañoClave=32;
    private static byte[] Contexto(int empresaId,int tipoId,int propietarioId,string clase,int version,bool paraHuella)
    {
        var global=clase is "usuario" or "plataforma";
        if((global?empresaId!=0:empresaId<=0)||tipoId<=0||version<=0||
           ((!paraHuella||global)&&propietarioId<=0)||clase is not ("cliente" or "proveedor" or "empresa" or "usuario" or "plataforma"))
            throw new ArgumentException("Contexto de documento no válido.");
        // La huella tenant no incluye propietario interno ni versión de cifrado.
        // Identidad privada global sí queda limitada al propietario. No se usa empresa ficticia.
        // El AAD siempre incluye propietario y versión.
        var etiqueta=Encoding.ASCII.GetBytes(paraHuella?"solqaryn-documento-huella-v1:"+clase:"solqaryn-documento-cifrado-v1:"+clase);
        byte[] resultado=new byte[etiqueta.Length+16];
        etiqueta.CopyTo(resultado,0);
        var numeros=resultado.AsSpan(etiqueta.Length);
        BinaryPrimitives.WriteInt32BigEndian(numeros,empresaId);
        BinaryPrimitives.WriteInt32BigEndian(numeros[4..],tipoId);
        BinaryPrimitives.WriteInt32BigEndian(numeros[8..],paraHuella&&!global?0:propietarioId);
        BinaryPrimitives.WriteInt32BigEndian(numeros[12..],paraHuella?0:version);
        return resultado;
    }
    private static void ValidarClaves(ReadOnlySpan<byte> cifra,ReadOnlySpan<byte> huella)
    {
        if(cifra.Length!=TamañoClave||huella.Length!=TamañoClave||
            CryptographicOperations.FixedTimeEquals(cifra,huella))
            throw new CryptographicException("Claves independientes de documento no disponibles.");
    }
    public static Protegido Cifrar(string valorCanonico,int empresaId,int tipoId,int propietarioId,string clase,int version,
        ReadOnlySpan<byte> claveCifrado,ReadOnlySpan<byte> claveHuella)
    {
        ValidarClaves(claveCifrado,claveHuella);
        if(string.IsNullOrEmpty(valorCanonico)||valorCanonico.Length>50||
            valorCanonico.Any(c=>c is not (>= 'A' and <= 'Z') and not (>= '0' and <= '9')))
            throw new ArgumentException("Documento canónico no válido.");
        var texto=Encoding.ASCII.GetBytes(valorCanonico);
        var datosHuella=Contexto(empresaId,tipoId,propietarioId,clase,version,true).Concat(texto).ToArray();
        try
        {
            var nonce=RandomNumberGenerator.GetBytes(12);var cifrado=new byte[texto.Length];var tag=new byte[16];
            using var aes=new AesGcm(claveCifrado,tag.Length);
            aes.Encrypt(nonce,texto,cifrado,tag,Contexto(empresaId,tipoId,propietarioId,clase,version,false));
            return new(version,nonce,cifrado,tag,HMACSHA256.HashData(claveHuella,datosHuella));
        }
        finally {CryptographicOperations.ZeroMemory(texto);CryptographicOperations.ZeroMemory(datosHuella);}
    }
    public static string Descifrar(Protegido documento,int empresaId,int tipoId,int propietarioId,string clase,ReadOnlySpan<byte> claveCifrado)
    {
        if(claveCifrado.Length!=TamañoClave||documento.Nonce.Length!=12||documento.Tag.Length!=16||
            documento.TextoCifrado.Length is <1 or >50)
            throw new CryptographicException("Documento protegido no válido.");
        var texto=new byte[documento.TextoCifrado.Length];
        try
        {
            using var aes=new AesGcm(claveCifrado,documento.Tag.Length);
            aes.Decrypt(documento.Nonce,documento.TextoCifrado,documento.Tag,texto,
                Contexto(empresaId,tipoId,propietarioId,clase,documento.Version,false));
            return Encoding.ASCII.GetString(texto);
        }
        finally {CryptographicOperations.ZeroMemory(texto);}
    }
}
