using Microsoft.Extensions.Configuration;
using System.Globalization;
using System.Security.Cryptography;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Borrador GEO04. Carga de secretos por configuración protegida; no genera claves ni ofrece fallback.</summary>
internal sealed class DocumentoClavesProvider(IConfiguration configuration)
{
    public int VersionActiva()
    {
        if(!int.TryParse(configuration["Documentos:VersionActiva"],NumberStyles.None,CultureInfo.InvariantCulture,out var version)||version<=0)
            throw new CryptographicException("Configuración de protección de documentos no disponible.");
        return version;
    }
    public byte[] Cifrado(int version)
    {
        if(version<=0)throw new CryptographicException("Configuración de protección de documentos no disponible.");
        return Cargar("Documentos:ClavesCifrado:"+version.ToString(CultureInfo.InvariantCulture));
    }
    public byte[] Huella()=>Cargar("Documentos:ClaveHuella");
    private byte[] Cargar(string clave)
    {
        try
        {
            var resultado=Convert.FromBase64String(configuration[clave]??"");
            if(resultado.Length==32)return resultado;
            CryptographicOperations.ZeroMemory(resultado);
        }
        catch(FormatException) { }
        // Nunca mostrar la ruta del secreto, el valor o la excepción original.
        throw new CryptographicException("Configuración de protección de documentos no disponible.");
    }
}
