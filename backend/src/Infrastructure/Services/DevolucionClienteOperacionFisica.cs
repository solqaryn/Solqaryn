using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>
/// Coordinador de devolución física; mantener sin registro en DI hasta
/// certificar el recorrido aislado y aplicar la activación QA correspondiente.
/// </summary>
public sealed class DevolucionClienteOperacionFisica(
    AppDbContext db,
    DevolucionClientePosicionReingreso posiciones,
    DevolucionClienteCostoPersistido costos,
    DevolucionClienteStockKardex kardex,
    IExistenciaVarianteConcurrencyService existencias,
    DevolucionClienteCustodiaTrazable? custodia = null,
    DevolucionClienteProyeccionVendible? proyeccion = null) : IDevolucionClienteReingresoFisico
{
    public async Task<OpcionesDevolucionClienteFisicaDto> OpcionesAsync(DevolucionCliente documento, Venta venta)
    {
        var empresa = Empresa();
        var lineas = new List<OrigenDevolucionClienteDto>();
        foreach (var d in documento.Detalles.OrderBy(d => d.Id))
        {
            var plan = await costos.PrepararAsync(venta, d, d.Cantidad);
            var m = plan.Salida;
            var variante = await db.Set<ProductoVariante>().AsNoTracking().SingleOrDefaultAsync(v =>
                v.Id == m.ProductoVarianteId && EF.Property<int?>(v, "EmpresaId") == empresa)
                ?? throw new BusinessRuleException("Variante de origen no autorizada.");
            var almacen = await db.Set<Almacen>().AsNoTracking().Where(a =>
                a.Id == m.AlmacenId && a.Sucursal.EmpresaId == empresa).Select(a => a.Nombre).SingleOrDefaultAsync()
                ?? throw new BusinessRuleException("Almacén de origen no autorizado.");
            var ubicacion = await db.Set<UbicacionAlmacen>().AsNoTracking().Where(u =>
                u.Id == m.UbicacionAlmacenId && u.AlmacenId == m.AlmacenId).Select(u => u.Nombre).SingleOrDefaultAsync();
            var alternativas = custodia is null ? Array.Empty<OpcionPartidaDevolucionDto>() : await custodia.OpcionesAsync(m);
            var requiereTraza = variante.RequiereTrazabilidad || alternativas.Count > 0 ||
                await db.Set<TransicionTrazabilidadComercial>().AsNoTracking().AnyAsync(x =>
                    x.EmpresaId == empresa && x.MovimientoInventarioId == m.Id);
            if (requiereTraza && alternativas.Sum(x => (long)x.CantidadRestante) < d.Cantidad)
                throw new BusinessRuleException("No queda cantidad trazable suficiente en las partidas de la salida original.");
            lineas.Add(new(d.Id, d.Cantidad, almacen, ubicacion, requiereTraza, alternativas));
        }

        var almacenes = await db.Set<Almacen>().AsNoTracking().Where(a => a.Activo && !a.Eliminado &&
            a.Tipo == TipoAlmacen.Cuarentena && a.Sucursal.EmpresaId == empresa &&
            a.Sucursal.Activa && !a.Sucursal.Eliminado)
            .OrderBy(a => a.Nombre).ThenBy(a => a.Id).Select(a => new {a.Id,a.Nombre}).ToListAsync();
        var ids = almacenes.Select(a => a.Id).ToList();
        var ubicaciones = await db.Set<UbicacionAlmacen>().AsNoTracking().Where(u =>
            ids.Contains(u.AlmacenId) && u.Activa && !u.Eliminado).OrderBy(u => u.Nombre).ThenBy(u => u.Id)
            .Select(u => new {u.AlmacenId,u.Id,u.Nombre}).ToListAsync();
        return new(true,lineas,almacenes.Select(a => new AlmacenCuarentenaDevolucionDto(a.Id,a.Nombre,
            ubicaciones.Where(u => u.AlmacenId == a.Id).Select(u =>
                new UbicacionCuarentenaDevolucionDto(u.Id,u.Nombre)).ToArray())).ToArray());
    }

    public Task<bool> PuedePrepararPedidoFacturadoAsync(Venta venta, Factura factura)
    {
        Empresa();
        return Task.FromResult(venta.Estado == EstadoDocumento.Confirmada && factura.VentaId == venta.Id &&
            (factura.Estado is EstadoFactura.Emitida or EstadoFactura.ParcialmentePagada));
    }

    public Task<bool> ExigeDecisionFisicaAsync(DevolucionCliente devolucion, Venta venta)
    {
        Empresa();
        return Task.FromResult(devolucion.VentaId == venta.Id);
    }

    public async Task AplicarAsync(DevolucionCliente documento, Venta venta, ConfirmarDevolucionClienteFisicaDto solicitud)
    {
        var empresa = Empresa();
        if (documento.VentaId != venta.Id || venta.Estado != EstadoDocumento.Confirmada || venta.Eliminado ||
            documento.Estado != EstadoDevolucionCliente.Borrador)
            throw new BusinessRuleException("La devolución requiere una venta original confirmada.");

        var detalles = documento.Detalles.ToDictionary(d => d.Id);
        if (solicitud.Lineas.Count == 0 || solicitud.Lineas.GroupBy(l => l.DevolucionDetalleId).Any(g =>
                !detalles.TryGetValue(g.Key, out var d) || g.Sum(l => (long)l.Cantidad) != d.Cantidad) ||
            detalles.Keys.Except(solicitud.Lineas.Select(l => l.DevolucionDetalleId)).Any())
            throw new BusinessRuleException("La disposición física no coincide con los detalles de la devolución.");
        if (await TieneMovimientoAsync(empresa, documento.Id))
            throw new BusinessRuleException("Ya existen movimientos para esta devolución; no se puede repetir la aplicación.");

        var entradas = new List<(DevolucionClienteDetalle Detalle, DevolucionClientePosicionReingreso.Destino Destino,
            IReadOnlyList<PartidaDevolucionClienteDto> Partidas, bool ExigeTraza)>();
        foreach (var l in solicitud.Lineas)
        {
            var detalle = detalles[l.DevolucionDetalleId];
            var plan = await costos.PrepararAsync(venta, detalle, l.Cantidad);
            // Comprobar huella de salida además de la política actual:
            // cambiar la política no elimina el origen trazable histórico.
            var variante = await db.Set<ProductoVariante>().AsNoTracking()
                .SingleOrDefaultAsync(v => v.Id == detalle.ProductoVarianteId &&
                    EF.Property<int?>(v, "EmpresaId") == empresa);
            if (variante is null)
                throw new BusinessRuleException("La variante de origen no pertenece a la empresa.");
            var exigeTraza = variante.RequiereTrazabilidad || l.Partidas.Count != 0 ||
                await db.Set<TransicionTrazabilidadComercial>().AsNoTracking().AnyAsync(x =>
                    x.EmpresaId == empresa && x.MovimientoInventarioId == plan.Salida.Id);
            if (exigeTraza && custodia is null)
                throw new BusinessRuleException("Esta devolución exige conservar la custodia original de lote o serie.");

            entradas.Add((detalle, await posiciones.ResolverAsync(plan.Salida, l), l.Partidas, exigeTraza));
        }

        var grupos = entradas.GroupBy(x => new ReingresoClienteSegmentoStock(x.Detalle.Id, x.Destino.Demanda.Clave))
            .Select(g => (Clave: g.Key, Detalle: g.First().Detalle, Destino: g.First().Destino with
            {
                Demanda = g.First().Destino.Demanda with { Cantidad = g.Sum(x => x.Destino.Demanda.Cantidad) }
            }, Partidas: g.SelectMany(x => x.Partidas).GroupBy(x => x.PartidaSalidaId).Select(x =>
                new PartidaDevolucionClienteDto { PartidaSalidaId=x.Key, Cantidad=x.Sum(p => p.Cantidad) }).ToArray(),
                ExigeTraza: g.Any(x => x.ExigeTraza)))
            .OrderBy(g => g.Clave.Posicion.ProductoVarianteId).ThenBy(g => g.Clave.Posicion.AlmacenId)
            .ThenBy(g => g.Clave.Posicion.UbicacionAlmacenId).ThenBy(g => g.Clave.DetalleId).ToArray();

        var vendibles = grupos.Where(g => !g.Destino.Cuarentena).Select(g => g.Destino.Demanda).ToArray();
        var bloqueoVendible = proyeccion is not null && vendibles.Length > 0
            ? await proyeccion.BloquearAsync(vendibles, revertir:false) : null;
        await posiciones.PrepararClavesCuarentenaAsync(grupos.Select(g => g.Destino));
        await existencias.BloquearYValidarExistenciasAsync(grupos.Select(g => g.Destino.Demanda), esDeduccion: false);
        foreach (var g in grupos)
        {
            // Recalcular con los tramos anteriores de esta transacción ya
            // persistidos. Una falla revierte incluso las filas nuevas.
            var plan = await costos.PrepararAsync(venta, g.Detalle, g.Destino.Demanda.Cantidad);
            var trazas = custodia is null ? Array.Empty<DevolucionClienteCustodiaTrazable.Tramo>()
                : await custodia.PrepararEntradaAsync(plan.Salida, g.Detalle.Id, g.Partidas,
                    g.Destino.Demanda.Cantidad, g.Destino.Cuarentena, g.ExigeTraza);
            plan = await costos.AjustarAPartidasAsync(plan, trazas);
            var movimientos = await kardex.RegistrarAsync(documento.Id,
                [new(g.Detalle.Id, g.Destino.Demanda, g.Destino.Cuarentena, plan.Total)], anular: false);
            await db.SaveChangesAsync();
            await costos.RegistrarAsync(g.Detalle, plan, movimientos[g.Clave], g.Destino.Cuarentena);
            if (custodia is not null) await custodia.PersistirAsync(trazas, movimientos[g.Clave], anular: false);
        }
        if (bloqueoVendible is not null) proyeccion!.Aplicar(bloqueoVendible, vendibles, revertir:false);
    }

    public async Task VerificarConfirmacionAsync(DevolucionCliente documento, ConfirmarDevolucionClienteFisicaDto solicitud)
    {
        var empresa = Empresa();
        var detalle = documento.Detalles.ToDictionary(d => d.Id);
        var huellas = await HuellasAsync(empresa, detalle.Keys);
        if (huellas.Count == 0 || huellas.Any(h => h.Revertido))
            throw new BusinessRuleException("No se puede acreditar el reingreso original de esta confirmación.");

        var reales = huellas.GroupBy(h => (h.DevolucionDetalleId, h.EnCuarentena,
            Almacen: h.EnCuarentena ? (int?)h.AlmacenDestinoId : null,
            Ubicacion: h.EnCuarentena ? h.UbicacionDestinoId : null))
            .ToDictionary(g => g.Key, g => g.Sum(h => (long)h.Cantidad));
        var solicitadas = solicitud.Lineas.GroupBy(l => (l.DevolucionDetalleId,
            l.Disposicion == DisposicionFisicaDevolucionCliente.Cuarentena, l.AlmacenCuarentenaId, l.UbicacionCuarentenaId))
            .ToDictionary(g => g.Key, g => g.Sum(l => (long)l.Cantidad));
        if (reales.Count != solicitadas.Count || solicitadas.Any(s => !reales.TryGetValue(s.Key, out var cantidad) || cantidad != s.Value))
            throw new BusinessRuleException("El reintento no coincide con las disposiciones originales.");
        var esperadas = new Dictionary<(int Detalle, bool Cuarentena, int? Almacen, int? Ubicacion, int Partida), long>();
        foreach (var l in solicitud.Lineas)
            foreach (var part in l.Partidas)
            {
                var k = (l.DevolucionDetalleId, l.Disposicion == DisposicionFisicaDevolucionCliente.Cuarentena,
                    l.AlmacenCuarentenaId, l.UbicacionCuarentenaId, part.PartidaSalidaId);
                esperadas[k] = esperadas.GetValueOrDefault(k) + part.Cantidad;
            }
        var entradas = huellas.Select(x => x.MovimientoEntradaId).Distinct().ToList();
        var eventos = await db.Set<TransicionTrazabilidadComercial>().AsNoTracking().Where(e =>
            e.EmpresaId == empresa && e.MovimientoInventarioId.HasValue && entradas.Contains(e.MovimientoInventarioId.Value) &&
            (e.Etapa == Solqaryn.Domain.Common.EtapaCustodiaComercial.DevolucionClienteApta ||
             e.Etapa == Solqaryn.Domain.Common.EtapaCustodiaComercial.DevolucionClienteCuarentena)).ToListAsync();
        var porEntrada = huellas.GroupBy(x => x.MovimientoEntradaId).ToDictionary(g => g.Key, g => g.First());
        foreach (var e in eventos)
        {
            var h = porEntrada[e.MovimientoInventarioId!.Value];
            var k = (h.DevolucionDetalleId, h.EnCuarentena, h.EnCuarentena ? (int?)h.AlmacenDestinoId : null,
                h.EnCuarentena ? h.UbicacionDestinoId : null, e.PartidaTrazabilidadComercialId);
            if (!esperadas.TryGetValue(k, out var esperada) || esperada != e.Cantidad)
                throw new BusinessRuleException("La selección de lote o serie no coincide con la devolución original.");
            esperadas.Remove(k);
        }
        if (esperadas.Count != 0)
            throw new BusinessRuleException("El reintento añadió lotes o series no registrados.");
    }

    public async Task RevertirSiExisteAsync(DevolucionCliente documento, Venta venta)
    {
        var empresa = Empresa();
        if (documento.VentaId != venta.Id)
            throw new BusinessRuleException("La devolución no corresponde a la venta.");
        var detalles = documento.Detalles.ToDictionary(d => d.Id);
        var huellas = await HuellasAsync(empresa, detalles.Keys);
        if (huellas.Count == 0)
        {
            if (await TieneMovimientoAsync(empresa, documento.Id))
                throw new BusinessRuleException("Hay movimientos del documento sin una huella íntegra para anularlos.");
            return; // documento histórico sin efecto físico
        }

        if (huellas.Any(h => h.Revertido) || detalles.Any(d =>
                huellas.Where(h => h.DevolucionDetalleId == d.Key).Sum(h => (long)h.Cantidad) != d.Value.Cantidad))
            throw new BusinessRuleException("La huella no acredita todos los reingresos originales.");
        var segmentos = huellas.GroupBy(h => h.MovimientoEntradaId).Select(g =>
        {
            var h = g.First();
            if (g.Any(x => x.DevolucionDetalleId != h.DevolucionDetalleId ||
                    x.ProductoVarianteId != h.ProductoVarianteId || x.EnCuarentena != h.EnCuarentena ||
                    x.AlmacenDestinoId != h.AlmacenDestinoId || x.UbicacionDestinoId != h.UbicacionDestinoId))
                throw new BusinessRuleException("La huella del reingreso tiene destinos incompatibles.");
            var d = detalles[h.DevolucionDetalleId];
            return (EntradaId: g.Key, Detalle: d, h.EnCuarentena,
                Demanda: new InventarioDemandaExistencia(d.ProductoId, h.ProductoVarianteId,
                    h.AlmacenDestinoId, h.UbicacionDestinoId, g.Sum(x => x.Cantidad)));
        }).OrderBy(x => x.Demanda.ProductoVarianteId).ThenBy(x => x.Demanda.AlmacenId)
            .ThenBy(x => x.Demanda.UbicacionAlmacenId).ThenBy(x => x.Detalle.Id).ToArray();

        var vendibles = segmentos.Where(g => !g.EnCuarentena).Select(g => g.Demanda).ToArray();
        var bloqueoVendible = proyeccion is not null && vendibles.Length > 0
            ? await proyeccion.BloquearAsync(vendibles, revertir:true) : null;
        var bloqueos = await existencias.BloquearYValidarExistenciasAsync(segmentos.Select(s => s.Demanda), esDeduccion: true);
        var planes = new Dictionary<ReingresoClienteSegmentoStock, DevolucionClienteCostoPersistido.ReversionCosto>();
        var trazas = new Dictionary<ReingresoClienteSegmentoStock, IReadOnlyList<DevolucionClienteCustodiaTrazable.Tramo>>();
        foreach (var s in segmentos)
        {
            var actual = bloqueos.Existencias[s.Demanda.Clave];
            var plan = await costos.PrepararReversionAsync(s.Detalle, s.EntradaId, actual.StockReservado);
            var clave = new ReingresoClienteSegmentoStock(s.Detalle.Id, s.Demanda.Clave);
            planes.Add(clave, plan);
            if (custodia is not null)
                trazas.Add(clave, await custodia.PrepararAnulacionAsync(s.EntradaId, s.Detalle.Id));
        }
        var movimientos = await kardex.RegistrarAsync(documento.Id, segmentos.Select(s =>
        {
            var clave = new ReingresoClienteSegmentoStock(s.Detalle.Id, s.Demanda.Clave);
            return new ReingresoClienteLineaStock(s.Detalle.Id, s.Demanda, s.EnCuarentena, planes[clave].Total);
        }).ToArray(), anular: true);
        await db.SaveChangesAsync();
        foreach (var par in planes)
        {
            await costos.RegistrarReversionAsync(par.Value, movimientos[par.Key]);
            if (custodia is not null) await custodia.PersistirAsync(trazas[par.Key], movimientos[par.Key], anular: true);
        }
        if (bloqueoVendible is not null) proyeccion!.Aplicar(bloqueoVendible, vendibles, revertir:true);
    }

    public async Task<bool> EsAnulacionFisicaVerificadaAsync(DevolucionCliente documento, string motivo)
    {
        var empresa = Empresa();
        if (!string.Equals(documento.MotivoAnulacion, motivo, StringComparison.Ordinal))
            return false;
        var huellas = await HuellasAsync(empresa, documento.Detalles.Select(d => d.Id));
        if (huellas.Count == 0 || huellas.Any(h => !h.Revertido) || documento.Detalles.Any(d =>
                huellas.Where(h => h.DevolucionDetalleId == d.Id).Sum(h => (long)h.Cantidad) != d.Cantidad))
            return false;
        foreach (var g in huellas.GroupBy(h => h.MovimientoReversionId!.Value))
        {
            var h = g.First();
            var cantidad = g.Sum(x => x.Cantidad);
            if (!await db.Set<MovimientoInventario>().AsNoTracking().AnyAsync(m =>
                EF.Property<int?>(m, "EmpresaId") == empresa && m.Id == g.Key &&
                m.DevolucionClienteId == documento.Id && m.Causa == CausaMovimientoInventario.AnulacionDevolucionCliente &&
                m.Cantidad == cantidad && m.ProductoVarianteId == h.ProductoVarianteId &&
                m.AlmacenId == h.AlmacenDestinoId && m.UbicacionAlmacenId == h.UbicacionDestinoId))
                return false;
        }
        return true;
    }

    private Task<bool> TieneMovimientoAsync(int empresa, int documento) =>
        db.Set<MovimientoInventario>().AsNoTracking().AnyAsync(m =>
            EF.Property<int?>(m, "EmpresaId") == empresa && m.DevolucionClienteId == documento);

    private Task<List<ReingresoFisicoDevolucionCliente>> HuellasAsync(int empresa, IEnumerable<int> ids)
    {
        var propios = ids.ToList();
        return db.Set<ReingresoFisicoDevolucionCliente>().AsNoTracking()
            .Where(h => h.EmpresaId == empresa && propios.Contains(h.DevolucionDetalleId)).ToListAsync();
    }

    private int Empresa()
    {
        if (db.Database.CurrentTransaction is null || db.AuthorizedEmpresaId is not int empresa || empresa <= 0)
            throw new ForbiddenAccessException("El reingreso exige transacción y empresa autorizada.");
        return empresa;
    }
}
