using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Security;
namespace Solqaryn.Application.Interfaces;

public interface IPoliticaIntentosService
{
    Task<IReadOnlyList<PoliticaIntentosVistaDto>> ConsultarGlobalAsync(CancellationToken ct=default);
    Task<IReadOnlyList<PoliticaIntentosVistaDto>> ConsultarEmpresaAsync(CancellationToken ct=default);
    Task<PoliticaIntentosVistaDto> GuardarGlobalAsync(PropositoIntento proposito,GuardarPoliticaIntentosDto dto,CancellationToken ct=default);
    Task<PoliticaIntentosVistaDto> GuardarEmpresaAsync(PropositoIntento proposito,GuardarPoliticaIntentosDto dto,CancellationToken ct=default);
    Task<PoliticaIntentosVistaDto> RestaurarEmpresaAsync(PropositoIntento proposito,RestaurarPoliticaIntentosDto dto,CancellationToken ct=default);
}
