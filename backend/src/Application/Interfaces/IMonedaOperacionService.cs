using Solqaryn.Application.DTOs;
namespace Solqaryn.Application.Interfaces;
/// <summary>Captura la unidad del ámbito verificado por servidor, nunca de un ID o código solicitado.</summary>
public interface IMonedaOperacionService
{
    Task<MonedaBaseResumenDto> ResolverOperacionAsync(CancellationToken ct=default);
}
