using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

/// <summary>Valoración de recepción ya autorizada y contenida en su unidad de trabajo.</summary>
public interface ICosteoRecepcionConfirmada
{
    Task PrepararAsync();
    Task RevertirEntradaAsync(MovimientoInventario movimiento, string correlacionOriginal);
    Task ValorarEntradaAsync(MovimientoInventario movimiento, decimal costoRealDocumento);
}
