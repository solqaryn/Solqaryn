using System.Data.Common;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Common;

/// <summary>Lectura posterior a una transacción: nunca reejecuta la escritura ni proyecta datos no verificados.</summary>
internal static class ResultadoDocumentoConfirmado
{
    internal const string Mensaje = "No se pudo verificar el resultado del documento. Consulta su estado antes de reintentar.";

    internal static async Task<T> LeerAsync<T>(Func<Task<T?>> lectura) where T : class
    {
        try
        {
            return await lectura() ?? throw new ConflictException(Mensaje);
        }
        catch (Exception ex) when (ex is TimeoutException or DbException)
        {
            // Una lectura fallida no demuestra que la escritura anterior falló.
            // No exponer detalles del proveedor ni volver a ejecutar la transacción.
            throw new ConflictException(Mensaje);
        }
    }
}
