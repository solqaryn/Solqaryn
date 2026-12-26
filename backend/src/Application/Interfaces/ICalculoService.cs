using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Interfaces;

public interface ICalculoService
{
    Task<ResultadoCalculoDto> CalcularVentaAsync(
        List<DetalleCalculoInput> detalles,
        int? clienteId,
        int? rolIdUsuario,
        string? codigoPromocional,
        int? costoEnvioId = null,
        bool envioExonerado = false,
        string? motivoExoneracionEnvio = null);

    Task<ResultadoCalculoDto> CalcularVentaTiendaAsync(List<DetalleCalculoInput> detalles, int clienteId, int costoEnvioId);

    Task<List<ImpuestoAplicadoDto>> CalcularImpuestosCheckoutPublicoAsync(
        List<DetalleCalculoInput> preciosBase, List<DetalleCalculoInput> preciosVigentes, DateTime fechaUtc);

    Task<List<ImpuestoAplicadoDto>> CalcularImpuestosPedidoAsync(List<DetalleCalculoInput> preciosAcordados, int clienteId);
    Task<List<ImpuestoAplicadoDto>> CalcularImpuestosPedidoConPrecisionAsync(List<DetalleCalculoInput> preciosAcordados,int clienteId,int precision) =>
        precision==2?CalcularImpuestosPedidoAsync(preciosAcordados,clienteId):throw new InvalidOperationException("El cálculo histórico requiere su precisión monetaria.");

    Task<ResultadoCalculoDto> CalcularCompraAsync(
        List<DetalleCalculoInput> detalles,
        int? proveedorId);

    Task RegistrarUsoVentaAsync(int ventaId, int? clienteId, List<Domain.Entities.VentaDescuento> descuentos, List<Domain.Entities.VentaImpuesto> impuestos);
    Task RegistrarUsoCompraAsync(int compraId, List<Domain.Entities.CompraImpuesto> impuestos);
}
