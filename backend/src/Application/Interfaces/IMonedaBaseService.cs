using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Application.Interfaces;
public interface IMonedaBaseService
{
    Task<MonedaBaseResumenDto> ResolverEmpresaAsync(int empresaId,CancellationToken ct=default);
    Task<MonedaBaseResumenDto> ResolverPlataformaAsync(CancellationToken ct=default);
    Task<MonedaBaseResumenDto> ResumenReferenciaAsync(int? paisId,int? especificacionId,string codigo,CancellationToken ct=default);
    Task AplicarEmpresaAsync(ConfigEmpresa config,MonedaBaseEntradaDto entrada,CancellationToken ct=default);
    Task AplicarPlataformaAsync(EmpresaConfiguracion config,MonedaBaseEntradaDto entrada,CancellationToken ct=default);
    // No aceptar IDs de empresa en cliente público; autoridad deriva del contexto autorizado.
    Task<MonedaBaseResumenDto> ValidarSeleccionEmpresaAsync(int empresaId,MonedaBaseEntradaDto entrada,CancellationToken ct=default);
    Task<MonedaBaseResumenDto> ValidarSeleccionPlataformaAsync(MonedaBaseEntradaDto entrada,CancellationToken ct=default);
}
