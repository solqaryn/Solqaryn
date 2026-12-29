using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

/// <summary>Custodia individual en la misma transacción que el Kardex de transferencia.</summary>
public interface ITransferenciaSerieCustodia
{
    Task<IReadOnlyList<OpcionSerieTransferencia>> OpcionesAsync(int transferenciaId,int detalleId,int despuesDe,CancellationToken ct);
    Task DespacharAsync(TransferenciaInventario transferencia, DespacharTransferenciaInventarioDto dto);
    Task RecibirAsync(TransferenciaInventario transferencia, RecibirTransferenciaInventarioDto dto);
    Task CancelarAsync(TransferenciaInventario transferencia);
    Task VerificarReintentoAsync(TransferenciaInventario transferencia, DespacharTransferenciaInventarioDto? despacho, RecibirTransferenciaInventarioDto? recepcion);
}
