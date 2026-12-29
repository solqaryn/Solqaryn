namespace Solqaryn.Domain.Common;

public readonly record struct IdentidadCustodiaComercial(int EmpresaId, int VarianteId, int AlmacenId,
    int? UbicacionId, int? LoteId, int? SerieId);
public enum EtapaCustodiaComercial { Entrada = 1, Reserva, Liberacion, Salida, Reversion, AnulacionEntrada, DevolucionProveedor, AnulacionDevolucionProveedor,
    DevolucionClienteApta, AnulacionDevolucionClienteApta,
    DevolucionClienteCuarentena, AnulacionDevolucionClienteCuarentena, DespachoTransferencia, RecepcionTransferencia, CancelacionTransferencia }
public readonly record struct EventoCustodiaComercial(EtapaCustodiaComercial Etapa, int DetalleOrigenId,
    int Cantidad, int? DetalleReservaId = null, int? DetalleSalidaOriginalId = null);

/// <summary>Saldo trazable de una partida de recepción, no del catálogo de identidades.
/// La aplicación debe validar FK y propiedad y persistir el historial bajo bloqueo transaccional.</summary>
public sealed class CustodiaTrazableComercial
{
    private readonly List<EventoCustodiaComercial> _historial = [];
    private readonly Dictionary<(EtapaCustodiaComercial, int), EventoCustodiaComercial> _eventos = [];
    private readonly Dictionary<int, int> _reservas = [];
    private int? _trasladoPendiente;
    private readonly Dictionary<int, int> _salidasReversibles = [];
    private readonly Dictionary<int, int> _devolucionesProveedorReversibles = [];

    private readonly Dictionary<(EtapaCustodiaComercial Etapa, int Detalle), EventoCustodiaComercial> _devolucionesCliente = [];

    public int CantidadReingresableDeSalida(int detalleSalida) => _salidasReversibles.GetValueOrDefault(detalleSalida);
    public IdentidadCustodiaComercial Identidad { get; }
    public int Fisico { get; private set; }
    public int Reservado { get; private set; }
    public int Disponible => Fisico - Reservado;
    public IReadOnlyList<EventoCustodiaComercial> Historial => _historial.AsReadOnly();

    public CustodiaTrazableComercial(IdentidadCustodiaComercial identidad, int detalleRecepcionId, int cantidad)
    {
        if (identidad.EmpresaId <= 0 || identidad.VarianteId <= 0 || identidad.AlmacenId <= 0 ||
            identidad.UbicacionId is <= 0 || identidad.LoteId is <= 0 || identidad.SerieId is <= 0 ||
            (!identidad.LoteId.HasValue && !identidad.SerieId.HasValue))
            throw new ArgumentException("La partida requiere empresa, variante, almacén e identificador.", nameof(identidad));
        if (detalleRecepcionId <= 0 || cantidad <= 0 || (identidad.SerieId.HasValue && cantidad != 1))
            throw new ArgumentException("Entrada trazable inválida.");
        Identidad = identidad;
        Fisico = cantidad;
        Guardar(new(EtapaCustodiaComercial.Entrada, detalleRecepcionId, cantidad));
    }

    public bool Aplicar(IdentidadCustodiaComercial identidad, EventoCustodiaComercial evento)
    {
        if (identidad != Identidad || evento.Cantidad <= 0 || evento.DetalleOrigenId <= 0 ||
            (Identidad.SerieId.HasValue && evento.Cantidad != 1))
            throw new InvalidOperationException("Identidad, origen o cantidad de la partida inválidos.");
        if (_eventos.TryGetValue((evento.Etapa, evento.DetalleOrigenId), out var previo))
        {
            if (previo != evento) throw new InvalidOperationException("El mismo origen no admite otra asignación.");
            return false;
        }
        switch (evento.Etapa)
        {
            case EtapaCustodiaComercial.DespachoTransferencia:
                if (!Identidad.SerieId.HasValue || _trasladoPendiente.HasValue || Disponible != 1 ||
                    evento.DetalleReservaId.HasValue || evento.DetalleSalidaOriginalId.HasValue)
                    throw new InvalidOperationException("La unidad serializada no está disponible para transferir.");
                _trasladoPendiente = evento.DetalleOrigenId;
                Fisico -= 1;
                break;
            case EtapaCustodiaComercial.RecepcionTransferencia:
            case EtapaCustodiaComercial.CancelacionTransferencia:
                if (!Identidad.SerieId.HasValue || _trasladoPendiente != evento.DetalleOrigenId ||
                    evento.DetalleReservaId.HasValue || evento.DetalleSalidaOriginalId.HasValue || Fisico != 0 || Reservado != 0)
                    throw new InvalidOperationException("No existe el despacho exacto pendiente para esta unidad.");
                _trasladoPendiente = null;
                Fisico += 1;
                break;
            case EtapaCustodiaComercial.Reserva:
                if (evento.DetalleReservaId.HasValue || evento.DetalleSalidaOriginalId.HasValue || Disponible < evento.Cantidad)
                    throw new InvalidOperationException("No hay unidades trazables suficientes para reservar.");
                _reservas.Add(evento.DetalleOrigenId, evento.Cantidad);
                Reservado += evento.Cantidad;
                break;
            case EtapaCustodiaComercial.Liberacion:
            case EtapaCustodiaComercial.Salida:
                if (evento.DetalleSalidaOriginalId.HasValue || evento.DetalleReservaId is not int reserva ||
                    !_reservas.TryGetValue(reserva, out var pendiente) || pendiente < evento.Cantidad)
                    throw new InvalidOperationException("La reserva original no cubre esta partida.");
                _reservas[reserva] = pendiente - evento.Cantidad;
                Reservado -= evento.Cantidad;
                if (evento.Etapa == EtapaCustodiaComercial.Salida)
                {
                    Fisico -= evento.Cantidad;
                    _salidasReversibles.Add(evento.DetalleOrigenId, evento.Cantidad);
                }
                break;
            case EtapaCustodiaComercial.Reversion:
                if (evento.DetalleReservaId.HasValue || evento.DetalleSalidaOriginalId is not int salida ||
                    !_salidasReversibles.TryGetValue(salida, out var vendido) || vendido < evento.Cantidad)
                    throw new InvalidOperationException("La salida original no cubre esta reversión.");
                var nuevoFisico = checked(Fisico + evento.Cantidad);
                _salidasReversibles[salida] = vendido - evento.Cantidad;
                Fisico = nuevoFisico;
                break;
            case EtapaCustodiaComercial.DevolucionClienteApta:
            case EtapaCustodiaComercial.DevolucionClienteCuarentena:
                if (evento.DetalleReservaId.HasValue || evento.DetalleSalidaOriginalId is not int salidaCliente ||
                    !_salidasReversibles.TryGetValue(salidaCliente, out var vendidoCliente) || vendidoCliente < evento.Cantidad)
                    throw new InvalidOperationException("La salida original no cubre las unidades devueltas.");
                var fisicoAlDevolver = evento.Etapa == EtapaCustodiaComercial.DevolucionClienteApta
                    ? checked(Fisico + evento.Cantidad) : Fisico;
                _salidasReversibles[salidaCliente] = vendidoCliente - evento.Cantidad;
                _devolucionesCliente.Add((evento.Etapa, evento.DetalleOrigenId), evento);
                Fisico = fisicoAlDevolver;
                break;
            case EtapaCustodiaComercial.AnulacionDevolucionClienteApta:
            case EtapaCustodiaComercial.AnulacionDevolucionClienteCuarentena:
                var apta = evento.Etapa == EtapaCustodiaComercial.AnulacionDevolucionClienteApta;
                var etapaOriginal = apta ? EtapaCustodiaComercial.DevolucionClienteApta : EtapaCustodiaComercial.DevolucionClienteCuarentena;
                if (evento.DetalleReservaId.HasValue || evento.DetalleSalidaOriginalId is not int salidaAnulada ||
                    !_devolucionesCliente.TryGetValue((etapaOriginal, evento.DetalleOrigenId), out var clienteOriginal) ||
                    clienteOriginal.DetalleSalidaOriginalId != salidaAnulada ||
                    clienteOriginal.Cantidad != evento.Cantidad || (apta && Disponible < evento.Cantidad))
                    throw new InvalidOperationException("La anulación exige las mismas unidades trazables del reingreso vigente.");
                var reingresable = checked(_salidasReversibles[salidaAnulada] + evento.Cantidad);
                if (apta) Fisico -= evento.Cantidad;
                _salidasReversibles[salidaAnulada] = reingresable;
                _devolucionesCliente.Remove((etapaOriginal, evento.DetalleOrigenId));
                break;
            case EtapaCustodiaComercial.DevolucionProveedor:
                if (evento.DetalleReservaId.HasValue || evento.DetalleSalidaOriginalId.HasValue || Disponible < evento.Cantidad)
                    throw new InvalidOperationException("La partida no tiene unidades disponibles para devolver al proveedor.");
                _devolucionesProveedorReversibles.Add(evento.DetalleOrigenId, evento.Cantidad);
                Fisico -= evento.Cantidad;
                break;
            case EtapaCustodiaComercial.AnulacionDevolucionProveedor:
                if (evento.DetalleReservaId.HasValue || evento.DetalleSalidaOriginalId != evento.DetalleOrigenId ||
                    !_devolucionesProveedorReversibles.TryGetValue(evento.DetalleOrigenId, out var devuelto) ||
                    devuelto != evento.Cantidad)
                    throw new InvalidOperationException("La anulación exige la misma salida completa por partida.");
                var repuesto = checked(Fisico + evento.Cantidad);
                _devolucionesProveedorReversibles.Remove(evento.DetalleOrigenId);
                Fisico = repuesto;
                break;
            case EtapaCustodiaComercial.AnulacionEntrada:
                if (_historial.Count != 1 || evento.DetalleOrigenId != _historial[0].DetalleOrigenId ||
                    evento.DetalleReservaId.HasValue || evento.DetalleSalidaOriginalId.HasValue || evento.Cantidad != Fisico)
                    throw new InvalidOperationException("La partida recibida no se puede anular después de otras transiciones.");
                Fisico = 0;
                break;
            default:
                throw new InvalidOperationException("La entrada original no se puede reemplazar.");
        }
        Guardar(evento);
        return true;
    }

    private void Guardar(EventoCustodiaComercial evento)
    {
        _eventos.Add((evento.Etapa, evento.DetalleOrigenId), evento);
        _historial.Add(evento);
    }
}
