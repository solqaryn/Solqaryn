using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

// Internal authentication orchestration only: no anonymous DTOs of counters.
// Resolved owner is never accepted from a public request; the service reloads
// under the owner lock and callbacks must use the fresh instance.
public interface IIntentosAccesoService
{
    Task<(T? Resultado,bool CredencialValida)> PersonalAsync<T>(int usuarioId,int? empresaId,string clave,
        Func<Usuario,CancellationToken,Task<T?>> completar,CancellationToken ct=default) where T:class;
    Task<T?> ClienteAsync<T>(int empresaId,int cuentaId,string clave,
        Func<TiendaCuentaCliente,CancellationToken,Task<T?>> completar,CancellationToken ct=default) where T:class;
    void Simular(string? clave);
}
