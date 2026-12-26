using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Application.Interfaces;
public interface ILocalizacionRegionalService
{
    Task<LocalizacionRegionalResumen> ResolverAsync(LocalizacionRegionalEntrada entrada,CancellationToken ct=default);
    Task<LocalizacionRegionalResumen> ResumenAsync(ILocalizacionRegionalPropietario? propietario,string? zonaLegada=null,CancellationToken ct=default);
    Task<LocalizacionOpcionesDto> OpcionesAsync(int paisId,CancellationToken ct=default);
    Task<LocalizacionRegionalResumen> AplicarAsync(ILocalizacionRegionalPropietario propietario,LocalizacionRegionalEntrada entrada,CancellationToken ct=default);
    Task<LocalizacionRegionalResumen> LeerPreferenciaPropiaAsync(CancellationToken ct=default);
    Task<LocalizacionRegionalResumen> GuardarPreferenciaPropiaAsync(LocalizacionRegionalEntrada entrada,CancellationToken ct=default);
}
