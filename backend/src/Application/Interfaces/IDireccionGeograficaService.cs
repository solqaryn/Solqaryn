using Solqaryn.Domain.Entities;
using Solqaryn.Domain.ValueObjects;
namespace Solqaryn.Application.Interfaces;
public interface IDireccionGeograficaService
{
    Task<DireccionGeograficaSnapshot> ResolverAsync(DireccionGeograficaEntrada entrada,CancellationToken ct=default);
    Task AplicarAsync(IDireccionGeograficaPropietario propietario,DireccionGeograficaEntrada entrada,CancellationToken ct=default);
    Task AplicarCoberturaAsync(CostoEnvio tarifa,DireccionGeograficaEntrada entrada,CancellationToken ct=default);
}
