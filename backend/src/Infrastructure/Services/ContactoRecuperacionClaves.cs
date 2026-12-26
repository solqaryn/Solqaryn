using System.Globalization;
using System.Security.Cryptography;
using Microsoft.Extensions.Configuration;

namespace Solqaryn.Infrastructure.Services;

// Sin valor por defecto. El proveedor no genera claves dinámicamente ni acepta claves de cliente.
public sealed class ContactoRecuperacionClaves(IConfiguration cfg)
{
    public int VersionActiva()
    {
        if(!int.TryParse(cfg["RecuperacionContacto:VersionClave"],NumberStyles.None,CultureInfo.InvariantCulture,out int version)||version<=0)
            throw new InvalidOperationException("Cifrado de recuperación no provisionado.");
        return version;
    }

    public ClavesContacto Obtener(int version)
    {
        if(version<=0)throw new InvalidOperationException("Versión de recuperación inválida.");
        var ruta="RecuperacionContacto:Claves:"+version.ToString(CultureInfo.InvariantCulture);
        byte[]? cifra=null,hmac=null;
        try
        {
            cifra=Leer(ruta+":Cifrado");
            hmac=Leer(ruta+":Comprobante");
            if(CryptographicOperations.FixedTimeEquals(cifra,hmac))
                throw new InvalidOperationException("Las claves de recuperación deben ser independientes.");
            return new ClavesContacto(cifra,hmac);
        }
        catch
        {
            if(cifra is not null)CryptographicOperations.ZeroMemory(cifra);
            if(hmac is not null)CryptographicOperations.ZeroMemory(hmac);
            throw;
        }
    }
    private byte[] Leer(string nombre)
    {
        var raw=cfg[nombre];
        if(string.IsNullOrWhiteSpace(raw))
            throw new InvalidOperationException("Clave de recuperación no disponible.");
        byte[] bytes;
        try{bytes=Convert.FromBase64String(raw);}
        catch(FormatException){throw new InvalidOperationException("Clave de recuperación no válida.");}
        if(bytes.Length==32)return bytes;
        CryptographicOperations.ZeroMemory(bytes);
        throw new InvalidOperationException("Clave de recuperación no válida.");
    }

    public sealed class ClavesContacto(byte[] cifra,byte[] comprobante):IDisposable
    {
        private bool _disposed;
        public ReadOnlySpan<byte> Cifrado => !_disposed?cifra:throw new ObjectDisposedException(nameof(ClavesContacto));
        public ReadOnlySpan<byte> Comprobante => !_disposed?comprobante:throw new ObjectDisposedException(nameof(ClavesContacto));
        public void Dispose(){if(_disposed)return;CryptographicOperations.ZeroMemory(cifra);CryptographicOperations.ZeroMemory(comprobante);_disposed=true;}
    }
}
