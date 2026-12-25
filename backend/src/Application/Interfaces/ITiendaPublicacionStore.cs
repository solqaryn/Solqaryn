using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public interface ITiendaPublicacionStore
{
    Task AutorizarMutacionAsync(int empresaId,CancellationToken ct);
    Task AuditarVinculacionAsync(int empresaId,string estado,CancellationToken ct);
    Task<bool> EmpresaActivaAsync(int empresaId, CancellationToken ct);
    Task<TiendaPublicacion?> LeerAsync(int empresaId, CancellationToken ct);
    Task GuardarAsync(TiendaPublicacion registro, string? versionAnterior, CancellationToken ct);
}

public sealed record DesafioProveedorDominio(string Tipo,string Nombre,string Valor);
public sealed record EstadoVinculacionDominio(string Estado,IReadOnlyList<DesafioProveedorDominio> Desafios,bool DnsAcreditado=false);

public interface ITiendaDominioVerifier
{
    string Proveedor => "vercel-qa";
    bool DominioReservado(string dominio)=>false;
    Task<EstadoVinculacionDominio> VincularAsync(string dominio,string desafio,CancellationToken ct) => Task.FromResult(new EstadoVinculacionDominio("no-configurado",Array.Empty<DesafioProveedorDominio>()));
    Task<bool> VerificarAsync(string dominio, string desafio, CancellationToken ct);
}
