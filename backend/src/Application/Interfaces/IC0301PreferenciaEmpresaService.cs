namespace Solqaryn.Application.Interfaces;

/// <summary>Personal, non-authorizing hint. Always resolve the actual tenant scope separately.</summary>
public sealed record PreferenciaEmpresaResultado(string Codigo, int? EmpresaId = null, long? Version = null);
public sealed record PreferenciaEmpresaSeleccion(int EmpresaId, long? VersionEsperada, Guid OperacionId);

public interface IC0301PreferenciaEmpresaService
{
    Task<PreferenciaEmpresaResultado> ResolverAsync(int actorId, int rolBaseId,
        DateTimeOffset finSesion, CancellationToken ct = default);
    Task<PreferenciaEmpresaResultado> GuardarAsync(int actorId, int rolBaseId,
        DateTimeOffset finSesion, PreferenciaEmpresaSeleccion seleccion, CancellationToken ct = default);
}
