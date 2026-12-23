using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public interface ITiendaPublicacionStore
{
    Task<bool> EmpresaActivaAsync(int empresaId, CancellationToken ct);
    Task<TiendaPublicacion?> LeerAsync(int empresaId, CancellationToken ct);
    Task GuardarAsync(TiendaPublicacion registro, string? versionAnterior, CancellationToken ct);
}

public interface ITiendaDominioVerifier
{
    Task<bool> VerificarAsync(string dominio, string desafio, CancellationToken ct);
}
