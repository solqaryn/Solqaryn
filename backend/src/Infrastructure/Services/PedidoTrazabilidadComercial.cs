using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

public sealed class PedidoTrazabilidadComercial(AppDbContext db, ITrazabilidadInventarioRepository catalogo)
    : IPedidoTrazabilidadComercial
{
    private int Empresa()
    {
        if (db.AuthorizedEmpresaId is not int id || id <= 0 || db.Database.CurrentTransaction is null)
            throw new ForbiddenAccessException("La transición trazable requiere empresa verificada y transacción.");
        return id;
    }

    private static bool MismaUbicacion(ReservaInventarioDetalle d, AsignacionReservaPedidoDto dto) =>
        d.ProductoVarianteId == dto.ProductoVarianteId && d.AlmacenId == dto.AlmacenId &&
        d.UbicacionAlmacenId == dto.UbicacionAlmacenId;

    private async Task<bool> MismaUbicacionAsync(ReservaInventarioDetalle d, PartidaTrazabilidadComercial p) =>
        d.ProductoVarianteId == p.ProductoVarianteId && await UbicacionCustodiaSerie.CoincideAsync(db,p,d.AlmacenId,d.UbicacionAlmacenId);

    private static Dictionary<int, int> Pedidas(ReservaInventarioDetalle d, IReadOnlyCollection<AsignacionReservaPedidoDto> solicitudes)
    {
        var partidas = solicitudes.Where(dto => MismaUbicacion(d,dto)).SelectMany(x => x.PartidasTrazables ?? []).ToArray();
        var map = new Dictionary<int,int>();
        foreach (var x in partidas)
            if (x is null || x.PartidaId <= 0 || x.Cantidad <= 0 || !map.TryAdd(x.PartidaId,x.Cantidad))
                throw new BusinessRuleException("Una partida reservada debe ser válida y no estar repetida.");
        return map;
    }

    private async Task<(PartidaTrazabilidadComercial Partida, CustodiaTrazableComercial Custodia)> BloquearAsync(int id, int empresa)
    {
        var p = await db.PartidasTrazabilidadComercial.FromSqlInterpolated(
            $"SELECT p.* FROM PartidasTrazabilidadComercial p WHERE p.Id = {id} AND p.EmpresaId = {empresa} FOR UPDATE")
            .SingleOrDefaultAsync() ?? throw new BusinessRuleException("Partida no disponible en la empresa autorizada.");
        var c = new CustodiaTrazableComercial(p.Identidad,p.RecepcionCompraDetalleId,p.CantidadInicial);
        var eventos = await db.TransicionesTrazabilidadComercial.AsNoTracking()
            .Where(e => e.EmpresaId == empresa && e.PartidaTrazabilidadComercialId == p.Id)
            .OrderBy(e => e.Id).ToListAsync();
        if (eventos.Count == 0 || eventos[0].Evento != c.Historial[0])
            throw new BusinessRuleException("La entrada trazable original no está acreditada.");
        foreach (var e in eventos.Skip(1)) c.Aplicar(p.Identidad,e.Evento);
        return (p,c);
    }

    private async Task<IReadOnlyList<TransicionTrazabilidadComercial>> ReservadasAsync(int detalle)
    {
        var empresa = Empresa();
        return await db.TransicionesTrazabilidadComercial.AsNoTracking().Where(e =>
            e.EmpresaId == empresa && e.Etapa == EtapaCustodiaComercial.Reserva && e.DetalleOrigenId == detalle)
            .OrderBy(e => e.PartidaTrazabilidadComercialId).ToListAsync();
    }

    public async Task RegistrarReservaAsync(ReservaInventario reserva, IReadOnlyCollection<AsignacionReservaPedidoDto> selecciones,
        IReadOnlyDictionary<int, ProductoVariante> variantes)
    {
        var empresa = Empresa();
        if (!reserva.PedidoVentaId.HasValue ||
            selecciones.Any(x => x.PartidasTrazables is { Count: > 0 } && !reserva.Detalles.Any(d => MismaUbicacion(d,x))))
            throw new BusinessRuleException("Selección no vinculada a la reserva de este pedido.");
        var asignaciones = new List<(ReservaInventarioDetalle Detalle, int PartidaId, int Cantidad)>();
        foreach (var d in reserva.Detalles)
        {
            var elegidas = Pedidas(d,selecciones);
            if (d.Id <= 0 || !variantes.TryGetValue(d.ProductoVarianteId,out var variante))
                throw new BusinessRuleException("El detalle reservado debe pertenecer al pedido persistido.");
            if (!variante.RequiereTrazabilidad && elegidas.Count != 0 ||
                variante.RequiereTrazabilidad && elegidas.Values.Sum(x => (long)x) != d.CantidadReservada)
                throw new BusinessRuleException("Las partidas deben cubrir exactamente la reserva trazable.");
            asignaciones.AddRange(elegidas.Select(x => (d,x.Key,x.Value)));
        }
        if (asignaciones.Select(a => a.PartidaId).Distinct().Count() != asignaciones.Count)
            throw new BusinessRuleException("Una partida solo puede asignarse a un detalle del pedido.");
        foreach (var a in asignaciones.OrderBy(x => x.PartidaId))
        {
            var (p,c) = await BloquearAsync(a.PartidaId,empresa);
            if (!await MismaUbicacionAsync(a.Detalle,p))
                throw new BusinessRuleException("La partida tiene distinta variante o ubicación física.");
            if (p.LoteInventarioId is int loteId)
            {
                var lote = await catalogo.GetLoteByIdAsync(loteId,true);
                if (lote is null || !lote.Activo || lote.EstaVencido(DateTime.UtcNow))
                    throw new BusinessRuleException("El lote no está disponible o ya venció.");
            }
            var evento = new EventoCustodiaComercial(EtapaCustodiaComercial.Reserva,a.Detalle.Id,a.Cantidad);
            if (!c.Aplicar(p.Identidad,evento))
                throw new BusinessRuleException("El detalle ya reservó esta partida.");
            if (p.SerieInventarioId is int serieId)
                (await SerieAsync(serieId,p.ProductoVarianteId)).Reservar();
            db.TransicionesTrazabilidadComercial.Add(new(empresa,p.Id,evento,null));
        }
    }

    public async Task VerificarReintentoReservaAsync(ReservaInventario reserva, IReadOnlyCollection<AsignacionReservaPedidoDto> selecciones)
    {
        Empresa();
        foreach (var d in reserva.Detalles)
        {
            var pedidas = Pedidas(d,selecciones).OrderBy(x => x.Key);
            var guardadas = (await ReservadasAsync(d.Id)).Select(x =>
                KeyValuePair.Create(x.PartidaTrazabilidadComercialId,x.Cantidad)).OrderBy(x => x.Key);
            if (!pedidas.SequenceEqual(guardadas))
                throw new BusinessRuleException("El pedido ya fue confirmado con otras partidas trazables.");
        }
    }

    public async Task ValidarSalidaAsync(ReservaInventario reserva, IReadOnlyCollection<int> variantesTrazables)
    {
        Empresa();
        foreach (var d in reserva.Detalles)
        {
            var filas = await ReservadasAsync(d.Id);
            if (variantesTrazables.Contains(d.ProductoVarianteId) && filas.Sum(x => (long)x.Cantidad) != d.CantidadReservada ||
                !variantesTrazables.Contains(d.ProductoVarianteId) && filas.Count > 0)
                throw new BusinessRuleException("La reserva no conserva las partidas trazables requeridas para la venta.");
        }
    }

    public async Task RegistrarLiberacionAsync(ReservaInventario reserva)
    {
        var empresa = Empresa();
        var filas = new List<(ReservaInventarioDetalle Detalle, TransicionTrazabilidadComercial Evento)>();
        foreach (var d in reserva.Detalles)
            filas.AddRange((await ReservadasAsync(d.Id)).Select(e => (d,e)));
        foreach (var fila in filas.OrderBy(f => f.Evento.PartidaTrazabilidadComercialId))
            await AplicarDesdeReservaAsync(empresa,fila.Detalle,fila.Evento,EtapaCustodiaComercial.Liberacion,null);
    }

    public async Task RegistrarSalidaAsync(ReservaInventarioDetalle reserva, MovimientoInventario movimiento)
    {
        var empresa = Empresa();
        ValidarMovimiento(reserva,movimiento,CausaMovimientoInventario.Venta,reserva.CantidadReservada);
        var filas = await ReservadasAsync(reserva.Id);
        if (filas.Sum(f => (long)f.Cantidad) != reserva.CantidadReservada)
            throw new BusinessRuleException("No existe una reserva trazable completa para la salida.");
        foreach (var fila in filas)
            await AplicarDesdeReservaAsync(empresa,reserva,fila,EtapaCustodiaComercial.Salida,movimiento.Id);
    }

    private async Task AplicarDesdeReservaAsync(int empresa, ReservaInventarioDetalle d,
        TransicionTrazabilidadComercial reserva, EtapaCustodiaComercial etapa, int? movimiento)
    {
        var (p,c) = await BloquearAsync(reserva.PartidaTrazabilidadComercialId,empresa);
        if (!await MismaUbicacionAsync(d,p)) throw new BusinessRuleException("La reserva no coincide con su partida física.");
        var origen = movimiento ?? d.Id;
        var evento = new EventoCustodiaComercial(etapa,origen,reserva.Cantidad,DetalleReservaId:d.Id);
        if (!c.Aplicar(p.Identidad,evento)) return;
        if (p.SerieInventarioId is int serieId)
        {
            var serie = await SerieAsync(serieId,p.ProductoVarianteId);
            if (etapa == EtapaCustodiaComercial.Liberacion) serie.LiberarReserva();
            else
            {
                if (serie.Estado != EstadoSerieInventario.Reservada)
                    throw new BusinessRuleException("La serie no conserva la reserva original.");
                serie.Vender();
            }
        }
        db.TransicionesTrazabilidadComercial.Add(new(empresa,p.Id,evento,movimiento));
    }

    public async Task RegistrarReversionAsync(ReservaInventarioDetalle reserva, MovimientoInventario movimiento)
    {
        var empresa = Empresa();
        ValidarMovimiento(reserva,movimiento,CausaMovimientoInventario.AnulacionVenta,reserva.CantidadConsumida);
        var original = await db.MovimientosInventario.AsNoTracking().SingleOrDefaultAsync(m =>
            EF.Property<int?>(m,"EmpresaId") == empresa && m.VentaId == movimiento.VentaId &&
            m.ProductoVarianteId == reserva.ProductoVarianteId && m.AlmacenId == reserva.AlmacenId &&
            m.UbicacionAlmacenId == reserva.UbicacionAlmacenId && m.Causa == CausaMovimientoInventario.Venta)
            ?? throw new BusinessRuleException("No se encontró la salida del mismo documento y ubicación.");
        var filas = await db.TransicionesTrazabilidadComercial.AsNoTracking().Where(e => e.EmpresaId == empresa &&
            e.Etapa == EtapaCustodiaComercial.Salida && e.MovimientoInventarioId == original.Id && e.DetalleReservaId == reserva.Id)
            .OrderBy(e => e.PartidaTrazabilidadComercialId).ToListAsync();
        if (original.Cantidad != movimiento.Cantidad || filas.Sum(e => (long)e.Cantidad) != movimiento.Cantidad)
            throw new BusinessRuleException("La reversión no coincide con la salida trazable original.");
        foreach (var e in filas)
        {
            var (p,c) = await BloquearAsync(e.PartidaTrazabilidadComercialId,empresa);
            if (!await MismaUbicacionAsync(reserva,p)) throw new BusinessRuleException("Partida de reversión fuera de ubicación.");
            var evento = new EventoCustodiaComercial(EtapaCustodiaComercial.Reversion,movimiento.Id,e.Cantidad,
                DetalleSalidaOriginalId:original.Id);
            if (!c.Aplicar(p.Identidad,evento)) continue;
            if (p.SerieInventarioId is int serieId)
                (await SerieAsync(serieId,p.ProductoVarianteId)).ReingresarPorReversionDeVenta();
            db.TransicionesTrazabilidadComercial.Add(new(empresa,p.Id,evento,movimiento.Id));
        }
    }

    private async Task<SerieInventario> SerieAsync(int id, int variante)
    {
        var s = await catalogo.GetSerieByIdAsync(id,true);
        return s is not null && s.ProductoVarianteId == variante ? s
            : throw new BusinessRuleException("Serie no disponible para la partida.");
    }

    private static void ValidarMovimiento(ReservaInventarioDetalle d, MovimientoInventario m,
        CausaMovimientoInventario causa, int cantidad)
    {
        if (m.Id <= 0 || m.VentaId is not > 0 || m.Causa != causa || m.Cantidad != cantidad ||
            m.ProductoVarianteId != d.ProductoVarianteId || m.AlmacenId != d.AlmacenId || m.UbicacionAlmacenId != d.UbicacionAlmacenId)
            throw new BusinessRuleException("El movimiento no coincide con la reserva y posición física originales.");
    }
}
