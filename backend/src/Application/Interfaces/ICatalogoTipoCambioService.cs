using Solqaryn.Application.DTOs;
namespace Solqaryn.Application.Interfaces;

public interface ICatalogoTipoCambioService
{
    Task<GeoPaginaDto<TipoCambioReferenciaDto>> ListarTiposCambioAsync(
        int? origen,int? destino,bool? publicada,int pagina,int tamano,CancellationToken ct=default);
    Task<TipoCambioReferenciaDto> RegistrarTipoCambioAsync(TipoCambioRegistrarDto dto,CancellationToken ct=default);
    Task<TipoCambioReferenciaDto> CambiarEstadoTipoCambioAsync(int id,bool publicar,long revision,CancellationToken ct=default);
}

// Cotización orientativa, no implica transacción, contabilización o cobro externo.
// La autoridad de la empresa se obtiene del contexto verificado, no del cliente.
public interface ICotizadorTipoCambioService
{
    Task<GeoPaginaDto<TipoCambioDestinoDto>> ListarDestinosAsync(string? buscar,int pagina,int tamano,CancellationToken ct=default);
    Task<TipoCambioCotizacionDto> CotizarAsync(TipoCambioCotizarDto dto,CancellationToken ct=default);
}
