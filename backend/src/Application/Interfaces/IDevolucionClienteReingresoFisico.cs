using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

/// <summary>
/// Puerto transaccional de custodia física. Aplicar debe persistir la huella de
/// la decisión normalizada y los movimientos vinculados; jamás emite cobros,
/// reembolsos o créditos. El servicio llamador ya posee los locks de venta y
/// devolución y guarda documento y auditoría en esa misma unidad de trabajo.
/// </summary>
public interface IDevolucionClienteReingresoFisico
{
    Task<OpcionesDevolucionClienteFisicaDto> OpcionesAsync(DevolucionCliente devolucion, Venta venta);
    Task<bool> PuedePrepararPedidoFacturadoAsync(Venta venta, Factura factura);
    Task<bool> ExigeDecisionFisicaAsync(DevolucionCliente devolucion, Venta venta);
    Task AplicarAsync(DevolucionCliente devolucion, Venta venta, ConfirmarDevolucionClienteFisicaDto solicitud);
    Task VerificarConfirmacionAsync(DevolucionCliente devolucion, ConfirmarDevolucionClienteFisicaDto solicitud);
    Task RevertirSiExisteAsync(DevolucionCliente devolucion, Venta venta);
    Task<bool> EsAnulacionFisicaVerificadaAsync(DevolucionCliente devolucion, string motivo);
}
