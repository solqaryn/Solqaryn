using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Services;

// Expone primitives server-side; servicio de identidad resuelve propietario,
// autoridad, límites, expiración, lock e interfaz de entrega.
public static class ContactoRecuperacionCrypto
{
    public sealed record Contexto(int EmpresaId, int PropietarioId,
        CanalContactoRecuperacion Canal, PropositoContactoRecuperacion Proposito,
        Guid? DesafioId = null);
    public sealed record Protegido(int Version, byte[] Nonce, byte[] TextoCifrado, byte[] Tag);

    private static byte[] Aad(Contexto c,int version,string purpose)
    {
        if(c.EmpresaId<0 || c.PropietarioId<=0 || version<=0 ||
           !Enum.IsDefined(c.Canal) || !Enum.IsDefined(c.Proposito) ||
           c.DesafioId==Guid.Empty || ((purpose=="comprobante" || purpose=="entrega-verificacion") && !c.DesafioId.HasValue))
            throw new ArgumentException("Contexto de recuperación inválido.");
        // El prefijo y un marcador explícito distinguen personal global de empresa,
        // contacto confirmado de desafío, y cifrado del comprobante.
        var label=Encoding.ASCII.GetBytes("solqaryn-contacto-recuperacion-v1:"+purpose+":");
        var result=new byte[label.Length+4*4+1+16];
        label.CopyTo(result,0);
        var s=result.AsSpan(label.Length);
        BinaryPrimitives.WriteInt32BigEndian(s,c.EmpresaId);
        BinaryPrimitives.WriteInt32BigEndian(s[4..],c.PropietarioId);
        BinaryPrimitives.WriteInt32BigEndian(s[8..],version);
        s[12]=(byte)c.Canal;s[13]=(byte)c.Proposito;s[14]=(byte)(c.EmpresaId==0?1:2);
        s[15]=(byte)(c.DesafioId.HasValue?1:0);
        if(c.DesafioId.HasValue)c.DesafioId.Value.TryWriteBytes(s[17..],bigEndian:true,out _);
        return result;
    }
    private static void ValidarClave(ReadOnlySpan<byte> key)
    {
        if(key.Length!=32)throw new CryptographicException("Clave de recuperación no disponible.");
    }

    public static Protegido Cifrar(string valorCanonico,Contexto c,int version,ReadOnlySpan<byte> key)
        =>CifrarProtegido(valorCanonico,c,version,key,"destino");

    private static Protegido CifrarProtegido(string valorCanonico,Contexto c,int version,ReadOnlySpan<byte> key,string propositoCifrado)
    {
        ValidarClave(key);
        if(string.IsNullOrWhiteSpace(valorCanonico)||valorCanonico.Any(char.IsControl))
            throw new ArgumentException("Destino inválido.");
        byte[] texto=Encoding.UTF8.GetBytes(valorCanonico);
        try
        {
            if(texto.Length is <1 or >320)throw new ArgumentException("Destino inválido.");
            byte[] nonce=RandomNumberGenerator.GetBytes(12),cipher=new byte[texto.Length],tag=new byte[16];
            using var aes=new AesGcm(key,tag.Length);
            aes.Encrypt(nonce,texto,cipher,tag,Aad(c,version,propositoCifrado));
            return new(version,nonce,cipher,tag);
        }
        finally { CryptographicOperations.ZeroMemory(texto); }
    }

    public static string Descifrar(Protegido value,Contexto c,ReadOnlySpan<byte> key)
        =>DescifrarProtegido(value,c,key,"destino");

    private static string DescifrarProtegido(Protegido value,Contexto c,ReadOnlySpan<byte> key,string propositoCifrado)
    {
        ValidarClave(key);
        if(value.Version<=0 || value.Nonce.Length!=12 || value.Tag.Length!=16 ||
           value.TextoCifrado.Length is <1 or >320)
            throw new CryptographicException("Contacto protegido inválido.");
        var texto=new byte[value.TextoCifrado.Length];
        try
        {
            using var aes=new AesGcm(key,value.Tag.Length);
            aes.Decrypt(value.Nonce,value.TextoCifrado,value.Tag,texto,Aad(c,value.Version,propositoCifrado));
            return new UTF8Encoding(false,true).GetString(texto);
        }
        finally { CryptographicOperations.ZeroMemory(texto); }
    }
    // Capacidad de entrega temporal exclusiva del trabajador privado de verificación.
    // AAD diferente de destino y HMAC; nunca sirve como contacto ni como prueba de reset.
    public static Protegido CifrarComprobanteEntrega(string codigo,Contexto c,int version,ReadOnlySpan<byte> key)
    {
        if(c.Canal!=CanalContactoRecuperacion.Correo||!c.DesafioId.HasValue||c.DesafioId==Guid.Empty||
           codigo is not {Length:6}||codigo.Any(x=>x is <'0' or >'9'))
            throw new ArgumentException("Comprobante de verificación inválido.");
        return CifrarProtegido(codigo,c,version,key,"entrega-verificacion");
    }

    public static string DescifrarComprobanteEntrega(Protegido value,Contexto c,ReadOnlySpan<byte> key)
    {
        if(c.Canal!=CanalContactoRecuperacion.Correo||!c.DesafioId.HasValue||c.DesafioId==Guid.Empty||
           value.TextoCifrado.Length!=6)
            throw new CryptographicException("Comprobante de verificación protegido inválido.");
        var codigo=DescifrarProtegido(value,c,key,"entrega-verificacion");
        if(codigo.Length!=6||codigo.Any(x=>x is <'0' or >'9'))
            throw new CryptographicException("Comprobante de verificación protegido inválido.");
        return codigo;
    }

    // Usar exclusivamente en el servidor y con adaptador de entrega autorizado.
    // Nunca retornar código o HMAC en una respuesta HTTP ni incluirlo en logs.
    public static string GenerarComprobante()=>RandomNumberGenerator.GetInt32(0,1_000_000).ToString("D6",System.Globalization.CultureInfo.InvariantCulture);

    public static byte[] HuellaComprobante(string codigo,Contexto c,int version,ReadOnlySpan<byte> hmacKey)
    {
        ValidarClave(hmacKey);
        if(codigo.Length!=6 || codigo.Any(x=>x is <'0' or >'9'))
            throw new ArgumentException("Comprobante inválido.");
        byte[] aad=Aad(c,version,"comprobante");
        byte[] secret=Encoding.ASCII.GetBytes(codigo);
        byte[] payload=new byte[aad.Length+secret.Length];
        aad.CopyTo(payload,0);secret.CopyTo(payload,aad.Length);
        try{return HMACSHA256.HashData(hmacKey,payload);}
        finally {CryptographicOperations.ZeroMemory(secret);CryptographicOperations.ZeroMemory(payload);}
    }
    public static bool VerificarComprobante(string codigo,ReadOnlySpan<byte> esperado,Contexto c,int version,ReadOnlySpan<byte> hmacKey)
    {
        if(esperado.Length!=32 || codigo.Length!=6 || codigo.Any(x=>x is <'0' or >'9'))return false;
        byte[] actual=HuellaComprobante(codigo,c,version,hmacKey);
        try{return CryptographicOperations.FixedTimeEquals(actual,esperado);}
        finally{CryptographicOperations.ZeroMemory(actual);}
    }
}
