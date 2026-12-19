using Solqaryn.Domain.Enums;

namespace Solqaryn.Domain.Entities;

/// <summary>
/// Huella por tramo de costo de un reingreso confirmado. No calcula saldos:
/// enlaza la salida, asignación de costo y entrada ya verificadas por el
/// adaptador. Varios tramos pueden corresponder al mismo movimiento de entrada.
/// Toda creación o reversión se persiste en la transacción de la devolución.
/// </summary>
public sealed class ReingresoFisicoDevolucionCliente
{
    private ReingresoFisicoDevolucionCliente() { }

    public int Id { get; private set; }
    public int EmpresaId { get; private set; }
    public int DevolucionDetalleId { get; private set; }
    public int MovimientoSalidaId { get; private set; }
    public int AsignacionCostoSalidaId { get; private set; }
    public int MovimientoEntradaId { get; private set; }
    public int? MovimientoReversionId { get; private set; }
    public int ProductoVarianteId { get; private set; }
    public int AlmacenDestinoId { get; private set; }
    public int? UbicacionDestinoId { get; private set; }
    public bool EnCuarentena { get; private set; }
    public MetodoCosteoInventario MetodoOriginal { get; private set; }
    public int? CapaCostoOriginalId { get; private set; }
    public int? CapaCostoReingresoId { get; private set; }
    public int Cantidad { get; private set; }
    public decimal CostoUnitarioOriginal { get; private set; }
    public bool Revertido => MovimientoReversionId.HasValue;

    public static ReingresoFisicoDevolucionCliente Crear(int empresaId, int detalleId, int salidaId,
        int asignacionSalidaId, int entradaId, int varianteId, int almacenDestinoId,
        int? ubicacionDestinoId, bool cuarentena, MetodoCosteoInventario metodoOriginal,
        int? capaCostoOriginalId, int? capaCostoReingresoId, int cantidad, decimal costoUnitarioOriginal)
    {
        if (empresaId <= 0 || detalleId <= 0 || salidaId <= 0 || asignacionSalidaId <= 0 ||
            entradaId <= 0 || salidaId == entradaId || varianteId <= 0 || almacenDestinoId <= 0 ||
            ubicacionDestinoId is <= 0 || cantidad <= 0 || costoUnitarioOriginal < 0m ||
            !Enum.IsDefined(metodoOriginal))
            throw new InvalidOperationException("Huella de reingreso de cliente inválida.");

        if (metodoOriginal == MetodoCosteoInventario.FIFO)
        {
            // Mantener identificable lo reingresado; no restituir a ciegas una
            // capa histórica que podría haberse consumido desde otro documento.
            if (capaCostoOriginalId is not > 0 || capaCostoReingresoId is not > 0 ||
                capaCostoOriginalId == capaCostoReingresoId)
                throw new InvalidOperationException("El reingreso FIFO requiere capa original y capa de custodia identificables.");
        }
        else if (capaCostoOriginalId.HasValue || capaCostoReingresoId.HasValue)
        {
            throw new InvalidOperationException("No se puede asignar una capa FIFO a un costo no FIFO.");
        }

        return new()
        {
            EmpresaId=empresaId, DevolucionDetalleId=detalleId, MovimientoSalidaId=salidaId,
            AsignacionCostoSalidaId=asignacionSalidaId, MovimientoEntradaId=entradaId,
            ProductoVarianteId=varianteId, AlmacenDestinoId=almacenDestinoId, UbicacionDestinoId=ubicacionDestinoId,
            EnCuarentena=cuarentena, MetodoOriginal=metodoOriginal, CapaCostoOriginalId=capaCostoOriginalId,
            CapaCostoReingresoId=capaCostoReingresoId, Cantidad=cantidad, CostoUnitarioOriginal=costoUnitarioOriginal
        };
    }

    // Precondición externa: stock y custodia trazable libres, bloqueados. No
    // sustituirla con la cantidad total disponible en otro almacén o capa.
    public void RegistrarReversion(int movimientoReversionId)
    {
        if (movimientoReversionId <= 0 || movimientoReversionId == MovimientoEntradaId ||
            movimientoReversionId == MovimientoSalidaId)
            throw new InvalidOperationException("Se requiere un nuevo movimiento inverso de Kardex.");
        if (Revertido && MovimientoReversionId != movimientoReversionId)
            throw new InvalidOperationException("La misma entrada no puede revertirse con dos movimientos.");
        MovimientoReversionId = movimientoReversionId;
    }
}
