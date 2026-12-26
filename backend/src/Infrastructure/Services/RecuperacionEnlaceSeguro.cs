// Borrador independiente AUTH04, no integrado ni ejecutado.
// ContextoRutaRecuperacion y ResolverRutaRecuperacion son del candidato AUTH03.
using System.Security.Cryptography;
using Solqaryn.Application.Services;

namespace Solqaryn.Infrastructure.Services;

internal static class RecuperacionEnlaceSeguro
{
    // Un contexto guardado en AUTH03 tiene una huella de origen. El worker
    // puede comparar sólo la lista cerrada de modalidades vigentes del dueño,
    // nunca inferir la dirección principal ni confiar en URLs de usuario.
    public static ContextoRutaRecuperacion? CoincidenciaExacta(byte[] huella,
        IReadOnlyList<ContextoRutaRecuperacion> candidatosVerificados)
    {
        if(huella.Length!=32||candidatosVerificados.Count>6)return null;
        var matches=candidatosVerificados.Where(r=>CryptographicOperations.FixedTimeEquals(huella,r.Huella())).Take(2).ToArray();
        return matches.Length==1?matches[0]:null;
    }

    // raizPublica y origenAdministrativo proceden de configuración QA/producción
    // autorizada por infraestructura, no del request, del registro de sugerencias
    // ni de 'Host' sin verificar. El dominio propio ya fue validado en resolver.
    public static Uri Crear(ContextoRutaRecuperacion ruta,string raizPublica,Uri origenAdministrativo,
        Guid referencia,string prueba)
    {
        if(referencia==Guid.Empty||prueba.Length!=64||!prueba.All(c=>c is >= '0' and <= '9' or >= 'a' and <= 'f'))
            throw new ArgumentException("Prueba no válida.");
        if(!HostValido(raizPublica)||origenAdministrativo.Scheme!="https"||!origenAdministrativo.IsDefaultPort||
            origenAdministrativo.UserInfo.Length!=0||origenAdministrativo.AbsolutePath!="/"||
            !string.IsNullOrEmpty(origenAdministrativo.Query)||!string.IsNullOrEmpty(origenAdministrativo.Fragment)||
            !HostValido(origenAdministrativo.IdnHost))throw new InvalidOperationException("Origen de recuperación no disponible.");
        string host,path;
        if(ruta.Origen==OrigenRecuperacion.Plataforma)
        {
            if(ruta.EmpresaEntrada!=0||ruta.Modalidad.HasValue||ruta.Direccion is not null)throw new ArgumentException("Contexto global inválido.");
            host=origenAdministrativo.IdnHost;path="/login";
        }
        else
        {
            if(ruta.EmpresaEntrada<=0||ruta.Modalidad is null||string.IsNullOrWhiteSpace(ruta.Direccion))
                throw new ArgumentException("Contexto empresarial inválido.");
            var d=ruta.Direccion;
            string destino=ruta.Origen==OrigenRecuperacion.Publica?"/cuenta":ruta.Origen==OrigenRecuperacion.PrivadaPersonal?"/acceso":
                throw new ArgumentException("Origen no reconocido.");
            switch(ruta.Modalidad.Value)
            {
                case ModalidadDireccionTienda.Slug:
                    if(!SlugValido(d))throw new ArgumentException("Dirección no canónica.");
                    host=raizPublica;path="/"+d+destino;break;
                case ModalidadDireccionTienda.Subdominio:
                    if(!SlugValido(d))throw new ArgumentException("Dirección no canónica.");
                    host=d+"."+raizPublica;path=destino;break;
                case ModalidadDireccionTienda.Dominio:
                    if(!HostValido(d))throw new ArgumentException("Dirección no canónica.");
                    host=d;path=destino;break;
                default:throw new ArgumentException("Modalidad no reconocida.");
            }
        }
        // Fragmento, no query; no tracking. AUTH07 debe consumir y eliminar
        // history.replaceState antes de cualquier analytics o almacenamiento.
        return new UriBuilder(Uri.UriSchemeHttps,host,443,path){Fragment="recuperar="+referencia.ToString("N")+"&prueba="+prueba}.Uri;
    }
    private static bool SlugValido(string d)=>d.Length is >=1 and <=63&&d[0]!='-'&&d[^1]!='-'&&d.All(c=>c is >= 'a' and <= 'z' or >= '0' and <= '9' or '-');
    private static bool HostValido(string host)=>host.Length<=253&&host.Contains('.')&&host==host.ToLowerInvariant()&&
        Uri.CheckHostName(host)==UriHostNameType.Dns&&host.Split('.').All(SlugValido);
}
