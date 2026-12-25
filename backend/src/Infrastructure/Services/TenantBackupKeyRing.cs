using Microsoft.Extensions.Configuration;
using System.Security.Cryptography;
namespace Solqaryn.Infrastructure.Services;

public sealed class TenantBackupKeyRing(IConfiguration cfg)
{
    public string VersionActual
    {
        get
        {
            var v=cfg["RespaldoEmpresa:ClaveVersion"];
            if(string.IsNullOrEmpty(v)||v.Length>40||v.Any(c=>!(char.IsAsciiLetterOrDigit(c)||c=='-')))throw new InvalidOperationException("Cifrado de respaldo no provisionado.");
            return v;
        }
    }
    public byte[] Obtener(string version)
    {
        if(string.IsNullOrEmpty(version)||version.Length>40||version.Any(c=>!(char.IsAsciiLetterOrDigit(c)||c=='-')))throw new InvalidOperationException("Versión de clave inválida.");
        var raw=cfg["RespaldoEmpresa:Claves:"+version];
        if(string.IsNullOrWhiteSpace(raw))throw new InvalidOperationException("Clave de respaldo no disponible.");
        var bytes=Convert.FromBase64String(raw);
        if(bytes.Length!=32){CryptographicOperations.ZeroMemory(bytes);throw new InvalidOperationException("Clave de respaldo inválida.");}
        return bytes;
    }
}
