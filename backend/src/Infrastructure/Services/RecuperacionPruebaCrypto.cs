// AUTH-03: candidato local, pendiente de validación causal en QA.
// Primitivas sólo server-side. No invocar desde endpoint ni retornar comprobantes.
using System.Buffers.Binary;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;

namespace Solqaryn.Infrastructure.Services;

public sealed record ContextoPruebaRecuperacion(int EmpresaCuentaId,int PropietarioId,int ContactoId,
    int EmpresaEntradaId,long RevisionContacto,long RevisionCredencial,CanalContactoRecuperacion Canal,
    Guid DesafioId,TipoPruebaRecuperacion Tipo,byte[] OrigenCanonicoHash);
public sealed record ComprobanteCifradoRecuperacion(int Version,byte[] Nonce,byte[] Cifrado,byte[] Tag);

public static class RecuperacionPruebaCrypto
{
    // Distinto AAD de AUTH01; un usuario personal es global aunque entre desde
    // empresa. El origen y ámbito de entrada se vinculan sin convertirlo en cuenta cliente.
    private static byte[] Aad(ContextoPruebaRecuperacion c,int version,byte dominio)
    {
        if(c.EmpresaCuentaId<0||c.EmpresaEntradaId<0||c.PropietarioId<=0||c.ContactoId<=0||
            c.RevisionContacto<=0||c.RevisionCredencial<=0||version<=0||c.DesafioId==Guid.Empty||
            !Enum.IsDefined(c.Canal)||!Enum.IsDefined(c.Tipo)||c.OrigenCanonicoHash?.Length!=32||
            (c.EmpresaCuentaId>0&&c.EmpresaEntradaId!=c.EmpresaCuentaId))
            throw new ArgumentException("Contexto de recuperación inválido.");
        byte[] label=Encoding.ASCII.GetBytes("solqaryn-recuperacion-clave-v1");
        byte[] result=new byte[label.Length+1+4*5+8*2+3+16+32];label.CopyTo(result,0);
        var s=result.AsSpan(label.Length);
        s[0]=dominio;s[1]=(byte)(c.EmpresaCuentaId==0?1:2);s[2]=(byte)c.Canal;s[3]=(byte)c.Tipo;
        BinaryPrimitives.WriteInt32BigEndian(s[4..],c.EmpresaCuentaId);
        BinaryPrimitives.WriteInt32BigEndian(s[8..],c.PropietarioId);
        BinaryPrimitives.WriteInt32BigEndian(s[12..],c.ContactoId);
        BinaryPrimitives.WriteInt32BigEndian(s[16..],c.EmpresaEntradaId);
        BinaryPrimitives.WriteInt32BigEndian(s[20..],version);
        BinaryPrimitives.WriteInt64BigEndian(s[24..],c.RevisionContacto);
        BinaryPrimitives.WriteInt64BigEndian(s[32..],c.RevisionCredencial);
        c.DesafioId.TryWriteBytes(s[40..56],bigEndian:true,out _);
        c.OrigenCanonicoHash.CopyTo(s[56..]);return result;
    }
    // Root comes from the approved key provider. Never fall back to a generated
    // root on missing config. Use independent labels and AUTH01's distinct roots.
    private static byte[] Derivar(ReadOnlySpan<byte> raiz,string etiqueta)
    {
        if(raiz.Length!=32)throw new CryptographicException("Clave no disponible.");
        return HMACSHA256.HashData(raiz,Encoding.ASCII.GetBytes("SOLQARYN/recuperacion/v1/"+etiqueta));
    }
    // El cliente proporciona un nonce aleatorio de solicitud, no de dueño.
    // Derivar la referencia opaca en AMBOS casos (existente/desconocido) antes
    // de resolver propietario; así un retry no filtra existencia ni duplica envío.
    // routeContextHash procede de modalidad/origen/empresa de entrada verificados
    // por el servidor, nunca del propietario que resulte de la búsqueda.
    public static Guid ReferenciaSolicitud(Guid nonce,string identificadorNormalizado,
        CanalContactoRecuperacion canal,ReadOnlySpan<byte> routeContextHash,int version,ReadOnlySpan<byte> raizHmac)
    {
        if(nonce==Guid.Empty||string.IsNullOrWhiteSpace(identificadorNormalizado)||identificadorNormalizado.Length>160||
           identificadorNormalizado.Any(char.IsControl)||!Enum.IsDefined(canal)||routeContextHash.Length!=32||version<=0)
            throw new ArgumentException("Solicitud inválida.");
        var identificador=Encoding.UTF8.GetBytes(identificadorNormalizado);
        var payload=new byte[16+32+4+1+4+identificador.Length];var span=payload.AsSpan();
        nonce.TryWriteBytes(span[..16],bigEndian:true,out _);
        routeContextHash.CopyTo(span[16..48]);
        BinaryPrimitives.WriteInt32BigEndian(span[48..],version);span[52]=(byte)canal;
        BinaryPrimitives.WriteInt32BigEndian(span[53..],identificador.Length);
        identificador.CopyTo(span[57..]);
        var key=Derivar(raizHmac,"referencia-solicitud-neutra");
        byte[] digest=HMACSHA256.HashData(key,payload);
        try{return new Guid(digest.AsSpan(0,16),bigEndian:true);}
        finally
        {
            CryptographicOperations.ZeroMemory(identificador);CryptographicOperations.ZeroMemory(payload);
            CryptographicOperations.ZeroMemory(key);CryptographicOperations.ZeroMemory(digest);
        }
    }
    public static string Generar(TipoPruebaRecuperacion tipo)=>tipo switch
    {
        TipoPruebaRecuperacion.Otp=>RandomNumberGenerator.GetInt32(0,1_000_000).ToString("D6",CultureInfo.InvariantCulture),
        TipoPruebaRecuperacion.Enlace or TipoPruebaRecuperacion.SesionRestringida=>Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant(),
        _=>throw new ArgumentOutOfRangeException(nameof(tipo))
    };
    private static bool Formato(string? valor,TipoPruebaRecuperacion tipo)=>tipo switch
    {
        TipoPruebaRecuperacion.Otp=>valor is {Length:6}&&valor.All(c=>c is >= '0' and <= '9'),
        TipoPruebaRecuperacion.Enlace or TipoPruebaRecuperacion.SesionRestringida=>valor is {Length:64}&&valor.All(c=>c is >= '0' and <= '9' or >= 'a' and <= 'f'),
        _=>false
    };
    public static byte[] Huella(string valor,ContextoPruebaRecuperacion c,int version,ReadOnlySpan<byte> raizHmac)
    {
        if(!Formato(valor,c.Tipo))throw new ArgumentException("Prueba inválida.");
        byte[] aad=Aad(c,version,1),secreto=Encoding.ASCII.GetBytes(valor);
        byte[] payload=new byte[aad.Length+secreto.Length],clave=Derivar(raizHmac,c.Tipo==TipoPruebaRecuperacion.SesionRestringida?"sesion-restringida":"comprobante");
        aad.CopyTo(payload,0);secreto.CopyTo(payload,aad.Length);
        try{return HMACSHA256.HashData(clave,payload);}
        finally{CryptographicOperations.ZeroMemory(clave);CryptographicOperations.ZeroMemory(secreto);CryptographicOperations.ZeroMemory(payload);}
    }
    public static bool Verificar(string? valor,ReadOnlySpan<byte> esperado,ContextoPruebaRecuperacion c,int version,ReadOnlySpan<byte> raizHmac)
    {
        if(esperado.Length!=32||!Formato(valor,c.Tipo))return false;
        var actual=Huella(valor!,c,version,raizHmac);
        try{return CryptographicOperations.FixedTimeEquals(actual,esperado);}
        finally{CryptographicOperations.ZeroMemory(actual);}
    }
    // Sólo outbox: se cifra material efímero; NO se cifra sesión restringida
    // para entrega, ni se persiste la clave o el destinatario en el payload.
    public static ComprobanteCifradoRecuperacion CifrarEntrega(string valor,ContextoPruebaRecuperacion c,int version,ReadOnlySpan<byte> raizCipher)
    {
        if(c.Tipo==TipoPruebaRecuperacion.SesionRestringida||!Formato(valor,c.Tipo))throw new ArgumentException("Entrega inválida.");
        var aad=Aad(c,version,2);var clave=Derivar(raizCipher,"outbox");var claro=Encoding.ASCII.GetBytes(valor);
        var nonce=RandomNumberGenerator.GetBytes(12);var tag=new byte[16];var cifrado=new byte[claro.Length];
        try{using var aes=new AesGcm(clave,tag.Length);aes.Encrypt(nonce,claro,cifrado,tag,aad);return new(version,nonce,cifrado,tag);}
        finally{CryptographicOperations.ZeroMemory(clave);CryptographicOperations.ZeroMemory(claro);}
    }
    public static string AbrirEntrega(ComprobanteCifradoRecuperacion e,ContextoPruebaRecuperacion c,ReadOnlySpan<byte> raizCipher)
    {
        if(c.Tipo==TipoPruebaRecuperacion.SesionRestringida||e.Nonce.Length!=12||e.Tag.Length!=16||
           e.Cifrado.Length!=(c.Tipo==TipoPruebaRecuperacion.Otp?6:64))throw new CryptographicException("Entrega inválida.");
        var aad=Aad(c,e.Version,2);var clave=Derivar(raizCipher,"outbox");var claro=new byte[e.Cifrado.Length];
        try
        {
            using var aes=new AesGcm(clave,e.Tag.Length);aes.Decrypt(e.Nonce,e.Cifrado,e.Tag,claro,aad);
            var valor=Encoding.ASCII.GetString(claro);if(!Formato(valor,c.Tipo))throw new CryptographicException("Entrega inválida.");return valor;
        }
        finally{CryptographicOperations.ZeroMemory(clave);CryptographicOperations.ZeroMemory(claro);}
    }
}
