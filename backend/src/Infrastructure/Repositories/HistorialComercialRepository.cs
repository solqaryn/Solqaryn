using System.Data;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Cajas;
using Solqaryn.Domain.Enums.Cajas;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

/// <summary>Read model: joins only known relationships; no tracking, writes or ownership inference from names.</summary>
public sealed class HistorialComercialRepository(AppDbContext db) : IHistorialComercialRepository
{
    private void ExigirEmpresa(int empresaId)
    {
        if (empresaId <= 0 || db.AuthorizedEmpresaId != empresaId)
            throw new ForbiddenAccessException("El historial requiere un contexto empresarial autorizado.");
    }

    // Preserve all existing query filters, including soft delete. Require the
    // private tenant explicitly even when another read context is available.
    private IQueryable<T> Propios<T>(int empresaId) where T : class =>
        db.Set<T>().AsNoTracking().Where(x => EF.Property<int?>(x, "EmpresaId") == empresaId);

    private IQueryable<Sucursal> Sucursales(int empresaId) => db.Set<Sucursal>().AsNoTracking()
        .Where(s => !s.Eliminado && s.EmpresaId == empresaId);
    private IQueryable<Almacen> Almacenes(int empresaId) => db.Set<Almacen>().AsNoTracking()
        .Where(a => !a.Eliminado && !a.Sucursal.Eliminado && a.Sucursal.EmpresaId == empresaId);
    private IQueryable<UbicacionAlmacen> Ubicaciones(int empresaId) => db.Set<UbicacionAlmacen>().AsNoTracking()
        .Where(u => !u.Eliminado && !u.Almacen.Eliminado && !u.Almacen.Sucursal.Eliminado && u.Almacen.Sucursal.EmpresaId == empresaId);

    public Task<bool> ExisteAsync(int empresaId, string tipo, int id, CancellationToken ct)
    {
        ExigirEmpresa(empresaId);
        if (id <= 0) return Task.FromResult(false);
        var productos = Propios<Producto>(empresaId);
        return tipo switch
        {
            "sucursales" => Sucursales(empresaId).AnyAsync(s => s.Id == id, ct),
            "almacenes" => Almacenes(empresaId).AnyAsync(a => a.Id == id, ct),
            "ubicaciones-almacen" => Ubicaciones(empresaId).AnyAsync(u => u.Id == id, ct),
            "proveedores" => Propios<Proveedor>(empresaId).AnyAsync(p => p.Id == id, ct),
            "clientes" => Propios<Cliente>(empresaId).AnyAsync(c => c.Id == id, ct),
            "productos" => productos.AnyAsync(p => p.Id == id && !p.Eliminado, ct),
            "variantes" => Propios<ProductoVariante>(empresaId).AnyAsync(v => v.Id == id && !v.Eliminado &&
                productos.Any(p => p.Id == v.ProductoId && !p.Eliminado), ct),
            "categorias" => Propios<Categoria>(empresaId).AnyAsync(c => c.Id == id && !c.Eliminada, ct),
            "cajas" => Propios<Caja>(empresaId).AnyAsync(c => c.Id == id, ct),
            "activos-fijos" => new HistorialComercialPatrimonio(db).ExisteAsync(empresaId, id, ct),
            _ => Task.FromResult(false)
        };
    }

    // Sólo el árbol vigente del almacén autorizado. No se deduce la
    // jerarquía histórica de la fecha de los documentos ni de sus nombres.
    private async Task<int[]> ResolverDescendientesAsync(IQueryable<UbicacionAlmacen> ubicaciones,
        int raiz, CancellationToken ct)
    {
        var almacen = await ubicaciones.Where(u => u.Id == raiz)
            .Select(u => (int?)u.AlmacenId).SingleOrDefaultAsync(ct);
        if (!almacen.HasValue) return [];
        const int maxNodosPorConsulta = 50000;
        var nodos = await ubicaciones.Where(u => u.AlmacenId == almacen.Value)
            .OrderBy(u => u.Id).Take(maxNodosPorConsulta + 1)
            .Select(u => new { u.Id, u.UbicacionPadreId }).ToListAsync(ct);
        if (nodos.Count > maxNodosPorConsulta)
            throw new BusinessRuleException("El árbol supera el límite seguro de consulta. Utiliza un alcance exacto.");
        var padres = nodos.ToDictionary(u => u.Id, u => u.UbicacionPadreId);
        var hijos = nodos.Where(u => u.UbicacionPadreId.HasValue)
            .ToLookup(u => u.UbicacionPadreId!.Value, u => u.Id);
        if (!padres.ContainsKey(raiz)) return [];
        BusinessRuleException JerarquiaInvalida() =>
            new("La jerarquía vigente de esta ubicación no es determinable. Utiliza la consulta exacta.");
        // Una cadena ancestral inconsistente o cíclica tampoco acredita
        // un alcance válido. Nunca se busca fuera del almacén del titular.
        var ascendentes = new HashSet<int>();
        int? cursor = raiz;
        while (cursor.HasValue)
        {
            ct.ThrowIfCancellationRequested();
            if (!ascendentes.Add(cursor.Value) || ascendentes.Count > UbicacionAlmacen.ProfundidadJerarquiaMaxima ||
                !padres.TryGetValue(cursor.Value, out var padre))
                throw JerarquiaInvalida();
            cursor = padre;
        }
        var visitados = new HashSet<int> { raiz };
        var pendientes = new Queue<(int Id, int Profundidad)>();
        pendientes.Enqueue((raiz, ascendentes.Count));
        while (pendientes.TryDequeue(out var nodo))
        {
            ct.ThrowIfCancellationRequested();
            foreach (var hijo in hijos[nodo.Id])
            {
                if (nodo.Profundidad >= UbicacionAlmacen.ProfundidadJerarquiaMaxima || !visitados.Add(hijo))
                    throw JerarquiaInvalida();
                pendientes.Enqueue((hijo, nodo.Profundidad + 1));
            }
        }
        return visitados.OrderBy(x => x).ToArray();
    }

    public async Task<HistorialComercialPagina> ConsultarAsync(int empresaId, string tipo, int id, string fuente,
        int pagina, int tamanoPagina, DateOnly? desde, DateOnly? hasta, CancellationToken ct, string modoCategoria = "actual", string alcanceUbicacion = "exacto")
    {
        ExigirEmpresa(empresaId);
        if (id <= 0 || !HistorialComercialCatalogo.Fuentes(tipo).Any(f => f.Codigo == fuente) ||
            !HistorialComercialCatalogo.ModoCategoriaValido(tipo, fuente, modoCategoria) ||
            !HistorialComercialCatalogo.AlcanceUbicacionValido(tipo, alcanceUbicacion) ||
            pagina is < 1 or > 10000 || tamanoPagina is < 1 or > 100 ||
            hasta == DateOnly.MaxValue || (desde.HasValue && hasta.HasValue && desde.Value > hasta.Value))
            throw new BusinessRuleException("Consulta de historial no válida.");

        if (tipo == "activos-fijos")
            return await new HistorialComercialPatrimonio(db).ConsultarAsync(empresaId, id, fuente, pagina, tamanoPagina, desde, hasta, ct);
        if (tipo == "cajas")
            return await ConsultarCajaAsync(empresaId, id, fuente, pagina, tamanoPagina, desde, hasta, ct);

        var esFisico = tipo is "sucursales" or "almacenes" or "ubicaciones-almacen";
        var esUbicacion = tipo == "ubicaciones-almacen";
        var esProducto = tipo is "productos" or "variantes" or "categorias";
        var esVariante = tipo == "variantes";
        var esProveedor = tipo == "proveedores";
        var esCliente = tipo == "clientes";

        var incluirDescendientes = esUbicacion && alcanceUbicacion == "descendientes";
        DateTime? jerarquiaConsultadaUtc = incluirDescendientes ? DateTime.UtcNow : null;
        // La topología y la página se leen en el mismo snapshot. No se
        // modifica el estado y no se abre una transacción para el modo exacto.
        await using var lectura = incluirDescendientes && db.Database.IsRelational() && db.Database.CurrentTransaction is null
            ? await db.Database.BeginTransactionAsync(db.Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite"
                ? IsolationLevel.Serializable : IsolationLevel.RepeatableRead, ct) : null;
        var almacenes = Almacenes(empresaId);
        var ubicaciones = Ubicaciones(empresaId);
        var idsJerarquia = incluirDescendientes ? await ResolverDescendientesAsync(ubicaciones, id, ct) : Array.Empty<int>();
        if (incluirDescendientes && idsJerarquia.Length == 0)
        {
            if (lectura is not null) await lectura.CommitAsync(ct);
            return new HistorialComercialPagina(pagina, tamanoPagina, false, [], modoCategoria, alcanceUbicacion, jerarquiaConsultadaUtc);
        }
        var almacenesSeleccionados = almacenes.Where(a =>
            (tipo == "sucursales" && a.SucursalId == id) ||
            (tipo == "almacenes" && a.Id == id) ||
            (esUbicacion && ubicaciones.Any(u => u.Id == id && u.AlmacenId == a.Id)));
        var ubicacionesSeleccionadas = ubicaciones.Where(u => almacenesSeleccionados.Any(a => a.Id == u.AlmacenId));
        if (esUbicacion)
            ubicacionesSeleccionadas = incluirDescendientes
                ? ubicacionesSeleccionadas.Where(u => idsJerarquia.Contains(u.Id))
                : ubicacionesSeleccionadas.Where(u => u.Id == id);
        var categorias = Propios<Categoria>(empresaId).Where(c => !c.Eliminada);
        var productos = Propios<Producto>(empresaId).Where(p => !p.Eliminado);
        var variantes = Propios<ProductoVariante>(empresaId).Where(v => !v.Eliminado);
        var productosSeleccionados = productos.Where(p =>
            (tipo == "productos" && p.Id == id) ||
            (esVariante && variantes.Any(v => v.Id == id && v.ProductoId == p.Id)) ||
            (tipo == "categorias" && (modoCategoria == "origen" || p.CategoriaId == id) && categorias.Any(c => c.Id == id)));
        var variantesSeleccionadas = variantes.Where(v => productosSeleccionados.Any(p => p.Id == v.ProductoId) &&
            (!esVariante || v.Id == id));
        var proveedores = Propios<Proveedor>(empresaId);
        var proveedoresSeleccionados = proveedores.Where(p => esProveedor && p.Id == id);
        var clientesSeleccionados = Propios<Cliente>(empresaId).Where(c => esCliente && c.Id == id);

        IQueryable<T> Clasificacion<T>(IQueryable<T> filas, string fuenteDetalle) where T : class
        {
            if (fuente != fuenteDetalle || modoCategoria == "actual") return filas;
            return modoCategoria == "origen"
                ? filas.Where(d => EF.Property<int?>(d, QaHistorialCategoriaPhysicalContract.Columna) == id)
                : filas.Where(d => EF.Property<int?>(d, QaHistorialCategoriaPhysicalContract.Columna) == null);
        }

        var existencias = Propios<ExistenciaVariante>(empresaId);
        var movimientos = Clasificacion(Propios<MovimientoInventario>(empresaId), "movimientos");
        var transferencias = Propios<TransferenciaInventario>(empresaId);
        var transferenciaDetalles = Clasificacion(Propios<TransferenciaInventarioDetalle>(empresaId), "transferencias");
        var reservas = Propios<ReservaInventario>(empresaId);
        var reservaDetalles = Clasificacion(Propios<ReservaInventarioDetalle>(empresaId), "reservas");
        var conteos = Propios<ConteoInventario>(empresaId);
        var conteoDetalles = Clasificacion(Propios<ConteoInventarioDetalle>(empresaId), "conteos");
        var ajustes = Propios<AjusteInventario>(empresaId);
        var ajusteDetalles = Clasificacion(Propios<AjusteInventarioDetalle>(empresaId), "ajustes");
        var consumos = Propios<ConsumoInsumo>(empresaId);
        var consumoDetalles = Clasificacion(Propios<ConsumoInsumoDetalle>(empresaId), "consumos");
        var compras = Propios<Compra>(empresaId);
        var compraDetalles = Clasificacion(Propios<CompraDetalle>(empresaId), "compras");
        var solicitudes = Propios<SolicitudCompra>(empresaId);
        var solicitudDetalles = Clasificacion(Propios<SolicitudCompraDetalle>(empresaId), "solicitudes");
        var ordenes = Propios<OrdenCompra>(empresaId);
        var ordenDetalles = Clasificacion(Propios<OrdenCompraDetalle>(empresaId), "ordenes");
        var recepciones = Propios<RecepcionCompra>(empresaId);
        var recepcionDetalles = Clasificacion(Propios<RecepcionCompraDetalle>(empresaId), "recepciones");
        var cotizaciones = Propios<Cotizacion>(empresaId);
        var cotizacionDetalles = Clasificacion(Propios<CotizacionDetalle>(empresaId), "cotizaciones");
        var pedidos = Propios<PedidoVenta>(empresaId);
        var pedidoDetalles = Clasificacion(Propios<PedidoVentaDetalle>(empresaId), "pedidos");
        var preparaciones = Propios<PreparacionPedidoVenta>(empresaId);
        var preparacionDetalles = Clasificacion(Propios<PreparacionPedidoVentaDetalle>(empresaId), "preparaciones");
        var ventas = Propios<Venta>(empresaId);
        var ventaDetalles = Clasificacion(Propios<VentaDetalle>(empresaId), "ventas");
        var facturas = Propios<Factura>(empresaId);
        var facturaDetalles = Clasificacion(Propios<FacturaDetalle>(empresaId), "facturas");
        var pagosFactura = Propios<FacturaPago>(empresaId);

        var ordenesProveedor = ordenes.Where(o => proveedoresSeleccionados.Any(p => p.Id == o.ProveedorId));
        var ventasCliente = ventas.Where(v => clientesSeleccionados.Any(c => c.Id == v.ClienteId));
        var pedidosCliente = pedidos.Where(v => clientesSeleccionados.Any(c => c.Id == v.ClienteId));
        var facturasCliente = facturas.Where(f => ventasCliente.Any(v => v.Id == f.VentaId));

        // These downstream entities do not have the commercial shadow owner.
        // Match all parent identities, not just an ID supplied by the client.
        var facturasProveedor = db.Set<FacturaProveedor>().AsNoTracking().Where(f =>
            proveedores.Any(p => p.Id == f.ProveedorId) &&
            ordenes.Any(o => o.Id == f.OrdenCompraId && o.ProveedorId == f.ProveedorId));
        var facturaProveedorDetalles = Clasificacion(db.Set<FacturaProveedorDetalle>().AsNoTracking(), "facturas-proveedor");
        var devolucionesProveedor = db.Set<DevolucionProveedor>().AsNoTracking().Where(d =>
            facturasProveedor.Any(f => f.Id == d.FacturaProveedorId && f.OrdenCompraId == d.OrdenCompraId && f.ProveedorId == d.ProveedorId) &&
            recepciones.Any(r => r.Id == d.RecepcionCompraId && r.OrdenCompraId == d.OrdenCompraId));
        var devolucionProveedorDetalles = Clasificacion(db.Set<DevolucionProveedorDetalle>().AsNoTracking(), "devoluciones-proveedor");
        var notasProveedor = db.Set<NotaCreditoProveedor>().AsNoTracking().Where(n =>
            facturasProveedor.Any(f => f.Id == n.FacturaProveedorId && f.ProveedorId == n.ProveedorId) &&
            (!n.DevolucionProveedorId.HasValue || devolucionesProveedor.Any(d => d.Id == n.DevolucionProveedorId &&
                d.FacturaProveedorId == n.FacturaProveedorId && d.ProveedorId == n.ProveedorId)));
        var cuentasProveedor = db.Set<CuentaPorPagar>().AsNoTracking().Where(c =>
            facturasProveedor.Any(f => f.Id == c.FacturaProveedorId && f.ProveedorId == c.ProveedorId));
        var cuentasProveedorSeleccionadas = cuentasProveedor.Where(c => proveedoresSeleccionados.Any(p => p.Id == c.ProveedorId));
        var aplicacionesProveedor = db.Set<AplicacionCuentaPorPagar>().AsNoTracking();
        var evaluacionesProveedor = db.Set<EvaluacionProveedor>().AsNoTracking();
        var devolucionesCliente = db.Set<DevolucionCliente>().AsNoTracking();
        var devolucionClienteDetalles = Clasificacion(db.Set<DevolucionClienteDetalle>().AsNoTracking(), "devoluciones-cliente");
        var notasCliente = db.Set<NotaCreditoCliente>().AsNoTracking();
        var creditosCliente = db.Set<CreditoCliente>().AsNoTracking();

        // Select documents at the parent, using EXISTS for matching detail rows.
        // Never repeat the full document total for each matching line.
        IQueryable<HistorialComercialFila> query = fuente switch
        {
            "existencias" => existencias.Where(x => almacenes.Any(a => a.Id == x.AlmacenId) && (!x.UbicacionAlmacenId.HasValue || ubicaciones.Any(u => u.Id == x.UbicacionAlmacenId && u.AlmacenId == x.AlmacenId)) && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == x.AlmacenId) && (x.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == x.UbicacionAlmacenId && u.AlmacenId == x.AlmacenId) : !esUbicacion))) || (esProducto && variantesSeleccionadas.Any(v => v.Id == x.ProductoVarianteId))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaActualizacion, VarianteId = x.ProductoVarianteId, AlmacenId = x.AlmacenId, UbicacionId = x.UbicacionAlmacenId, Cantidad = x.StockFisico, Reservada = x.StockReservado, Disponible = x.StockDisponible, Transito = x.StockTransito }),
            "movimientos" => movimientos.Where(x => (!x.AlmacenId.HasValue || almacenes.Any(a => a.Id == x.AlmacenId)) && (!x.UbicacionAlmacenId.HasValue || ubicaciones.Any(u => u.Id == x.UbicacionAlmacenId && u.AlmacenId == x.AlmacenId)) && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == x.AlmacenId) && (x.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == x.UbicacionAlmacenId && u.AlmacenId == x.AlmacenId) : !esUbicacion))) || (esProducto && (productosSeleccionados.Any(p => p.Id == x.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == x.ProductoVarianteId))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.Fecha, Estado = x.Tipo == TipoMovimientoInventario.Entrada ? "Entrada" : x.Tipo == TipoMovimientoInventario.Salida ? "Salida" : x.Tipo == TipoMovimientoInventario.Ajuste ? "Ajuste" : x.Tipo == TipoMovimientoInventario.Reversion ? "Reversion" : "Estado no reconocido", ProductoId = x.ProductoId, VarianteId = x.ProductoVarianteId, AlmacenId = x.AlmacenId, UbicacionId = x.UbicacionAlmacenId, Cantidad = x.Cantidad }),
            "transferencias" => transferencias.Where(x => almacenes.Any(a => a.Id == x.AlmacenOrigenId) && almacenes.Any(a => a.Id == x.AlmacenDestinoId) &&
                ((esFisico && !esUbicacion && almacenesSeleccionados.Any(a => a.Id == x.AlmacenOrigenId || a.Id == x.AlmacenDestinoId)) ||
                 transferenciaDetalles.Any(d => d.TransferenciaInventarioId == x.Id &&
                    ((esProducto && variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)) ||
                     (esUbicacion && ubicacionesSeleccionadas.Any(u =>
                         (u.Id == d.UbicacionOrigenId && u.AlmacenId == x.AlmacenOrigenId) ||
                         (u.Id == d.UbicacionDestinoId && u.AlmacenId == x.AlmacenDestinoId)))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaSolicitud ?? x.FechaCreacion, Referencia = x.Numero, Estado = x.Estado == EstadoTransferenciaInventario.Borrador ? "Borrador" : x.Estado == EstadoTransferenciaInventario.Solicitada ? "Solicitada" : x.Estado == EstadoTransferenciaInventario.Aprobada ? "Aprobada" : x.Estado == EstadoTransferenciaInventario.EnTransito ? "EnTransito" : x.Estado == EstadoTransferenciaInventario.Recibida ? "Recibida" : x.Estado == EstadoTransferenciaInventario.Cancelada ? "Cancelada" : "Estado no reconocido" }),
            "reservas" => reservas.Where(x => (esCliente && (x.VentaId.HasValue || x.PedidoVentaId.HasValue) &&
                    (!x.VentaId.HasValue || ventasCliente.Any(v => v.Id == x.VentaId)) &&
                    (!x.PedidoVentaId.HasValue || pedidosCliente.Any(v => v.Id == x.PedidoVentaId))) ||
                    reservaDetalles.Any(d => d.ReservaInventarioId == x.Id && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == d.AlmacenId) && (d.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == d.UbicacionAlmacenId && u.AlmacenId == d.AlmacenId) : !esUbicacion))) || (esProducto && variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaCreacion, Referencia = x.Numero, Estado = x.Estado == EstadoReservaInventario.Borrador ? "Borrador" : x.Estado == EstadoReservaInventario.Activa ? "Activa" : x.Estado == EstadoReservaInventario.Consumida ? "Consumida" : x.Estado == EstadoReservaInventario.Liberada ? "Liberada" : x.Estado == EstadoReservaInventario.Expirada ? "Expirada" : x.Estado == EstadoReservaInventario.Cancelada ? "Cancelada" : "Estado no reconocido" }),
            "conteos" => conteos.Where(x => (esFisico && (almacenesSeleccionados.Any(a => a.Id == x.AlmacenId) && (x.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == x.UbicacionAlmacenId && u.AlmacenId == x.AlmacenId) : !esUbicacion))) ||
                    (tipo == "categorias" && modoCategoria != "no-determinable" && x.CategoriaId == id && categorias.Any(c => c.Id == id)) ||
                    conteoDetalles.Any(d => d.ConteoInventarioId == x.Id && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == d.AlmacenId) && (d.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == d.UbicacionAlmacenId && u.AlmacenId == d.AlmacenId) : !esUbicacion))) || (esProducto && variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaInicio ?? x.FechaCreacion, Referencia = x.Numero, Estado = x.Estado == EstadoConteoInventario.Borrador ? "Borrador" : x.Estado == EstadoConteoInventario.EnProceso ? "EnProceso" : x.Estado == EstadoConteoInventario.Cerrado ? "Cerrado" : x.Estado == EstadoConteoInventario.Aprobado ? "Aprobado" : x.Estado == EstadoConteoInventario.Cancelado ? "Cancelado" : "Estado no reconocido" }),
            "ajustes" => ajustes.Where(x => ajusteDetalles.Any(d => d.AjusteInventarioId == x.Id && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == d.AlmacenId) && (d.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == d.UbicacionAlmacenId && u.AlmacenId == d.AlmacenId) : !esUbicacion))) || (esProducto && (productosSeleccionados.Any(p => p.Id == d.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaAjuste, Referencia = x.NumeroAjuste, Estado = x.Estado == EstadoAjusteInventario.Borrador ? "Borrador" : x.Estado == EstadoAjusteInventario.Confirmado ? "Confirmado" : x.Estado == EstadoAjusteInventario.Anulado ? "Anulado" : "Estado no reconocido" }),
            "consumos" => consumos.Where(x => consumoDetalles.Any(d => d.ConsumoInsumoId == x.Id && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == d.AlmacenId) && (d.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == d.UbicacionAlmacenId && u.AlmacenId == d.AlmacenId) : !esUbicacion))) || (esProducto && (productosSeleccionados.Any(p => p.Id == d.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaConsumo, Referencia = x.NumeroConsumo, Estado = x.Estado == EstadoConsumoInsumo.Borrador ? "Borrador" : x.Estado == EstadoConsumoInsumo.Confirmado ? "Confirmado" : x.Estado == EstadoConsumoInsumo.Anulado ? "Anulado" : "Estado no reconocido" }),
            "compras" => compras.Where(x => (esProveedor && proveedoresSeleccionados.Any(p => p.Id == x.ProveedorId)) || compraDetalles.Any(d => d.CompraId == x.Id && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == d.AlmacenId) && (d.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == d.UbicacionAlmacenId && u.AlmacenId == d.AlmacenId) : !esUbicacion))) || (esProducto && (productosSeleccionados.Any(p => p.Id == d.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.Fecha, Referencia = x.NumeroCompra, Estado = x.Estado == EstadoDocumento.Borrador ? "Borrador" : x.Estado == EstadoDocumento.Confirmada ? "Confirmada" : x.Estado == EstadoDocumento.Anulada ? "Anulada" : "Estado no reconocido", Importe = esProveedor ? x.Total : (decimal?)null, Moneda = esProveedor ? "HNL" : null }),
            "solicitudes" => solicitudes.Where(x => (esProveedor && proveedoresSeleccionados.Any(p => p.Id == x.ProveedorId)) || solicitudDetalles.Any(d => d.SolicitudCompraId == x.Id && esProducto && (productosSeleccionados.Any(p => p.Id == d.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaSolicitudUtc ?? x.FechaCreacion, Referencia = x.NumeroSolicitud, Estado = x.Estado == EstadoSolicitudCompra.Borrador ? "Borrador" : x.Estado == EstadoSolicitudCompra.Solicitada ? "Solicitada" : x.Estado == EstadoSolicitudCompra.Aprobada ? "Aprobada" : x.Estado == EstadoSolicitudCompra.Rechazada ? "Rechazada" : "Estado no reconocido" }),
            "ordenes" => ordenes.Where(x => (esProveedor && proveedoresSeleccionados.Any(p => p.Id == x.ProveedorId)) || ordenDetalles.Any(d => d.OrdenCompraId == x.Id && esProducto && (productosSeleccionados.Any(p => p.Id == d.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaCreacion, Referencia = x.NumeroOrden, Estado = x.Estado == EstadoOrdenCompra.Borrador ? "Borrador" : x.Estado == EstadoOrdenCompra.PendienteAprobacion ? "PendienteAprobacion" : x.Estado == EstadoOrdenCompra.Aprobada ? "Aprobada" : x.Estado == EstadoOrdenCompra.Cancelada ? "Cancelada" : "Estado no reconocido" }),
            "recepciones" => recepciones.Where(x => ordenes.Any(o => o.Id == x.OrdenCompraId) &&
                    ((esProveedor && ordenesProveedor.Any(o => o.Id == x.OrdenCompraId)) || recepcionDetalles.Any(d => d.RecepcionCompraId == x.Id && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == d.AlmacenId) && (d.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == d.UbicacionAlmacenId && u.AlmacenId == d.AlmacenId) : !esUbicacion))) || (esProducto && (productosSeleccionados.Any(p => p.Id == d.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId))))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaRecepcionUtc ?? x.FechaCreacion, Referencia = x.NumeroRecepcion, Estado = x.Estado == EstadoRecepcionCompra.Borrador ? "Borrador" : x.Estado == EstadoRecepcionCompra.Recibida ? "Recibida" : x.Estado == EstadoRecepcionCompra.Anulada ? "Anulada" : "Estado no reconocido" }),
            "facturas-proveedor" => facturasProveedor.Where(x => (esProveedor && proveedoresSeleccionados.Any(p => p.Id == x.ProveedorId)) ||
                    (esProducto && facturaProveedorDetalles.Any(d => d.FacturaProveedorId == x.Id &&
                        ordenDetalles.Any(o => o.Id == d.OrdenCompraDetalleId && o.OrdenCompraId == x.OrdenCompraId &&
                            o.ProductoId == d.ProductoId && o.ProductoVarianteId == d.ProductoVarianteId && (productosSeleccionados.Any(p => p.Id == o.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == o.ProductoVarianteId)))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaEmisionUtc, Referencia = x.NumeroFactura, Estado = x.Estado == EstadoFacturaProveedor.Borrador ? "Borrador" : x.Estado == EstadoFacturaProveedor.Registrada ? "Registrada" : x.Estado == EstadoFacturaProveedor.Anulada ? "Anulada" : "Estado no reconocido" }),
            "devoluciones-proveedor" => devolucionesProveedor.Where(x => (esProveedor && proveedoresSeleccionados.Any(p => p.Id == x.ProveedorId)) ||
                    devolucionProveedorDetalles.Any(d => d.DevolucionProveedorId == x.Id &&
                        recepcionDetalles.Any(r => r.Id == d.RecepcionCompraDetalleId && r.RecepcionCompraId == x.RecepcionCompraId &&
                            r.OrdenCompraDetalleId == d.OrdenCompraDetalleId && r.ProductoId == d.ProductoId &&
                            r.ProductoVarianteId == d.ProductoVarianteId && r.AlmacenId == d.AlmacenId &&
                            r.UbicacionAlmacenId == d.UbicacionAlmacenId && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == r.AlmacenId) && (r.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == r.UbicacionAlmacenId && u.AlmacenId == r.AlmacenId) : !esUbicacion))) || (esProducto && (productosSeleccionados.Any(p => p.Id == r.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == r.ProductoVarianteId))))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaConfirmacionUtc ?? x.FechaCreacion, Referencia = x.NumeroDevolucion, Estado = x.Estado == EstadoDevolucionProveedor.Borrador ? "Borrador" : x.Estado == EstadoDevolucionProveedor.Confirmada ? "Confirmada" : x.Estado == EstadoDevolucionProveedor.Anulada ? "Anulada" : "Estado no reconocido" }),
            "notas-credito-proveedor" => notasProveedor.Where(x => proveedoresSeleccionados.Any(p => p.Id == x.ProveedorId))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaEmisionUtc, Referencia = x.NumeroNotaCredito, Estado = x.Estado == EstadoNotaCreditoProveedor.Borrador ? "Borrador" : x.Estado == EstadoNotaCreditoProveedor.Registrada ? "Registrada" : x.Estado == EstadoNotaCreditoProveedor.Anulada ? "Anulada" : "Estado no reconocido", Importe = x.SubtotalCredito + x.ImpuestoCredito, Moneda = x.Moneda }),
            "cuentas-por-pagar" => cuentasProveedor.Where(x => proveedoresSeleccionados.Any(p => p.Id == x.ProveedorId))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaEmisionUtc, Estado = x.Estado == EstadoCuentaPorPagar.Pendiente ? "Pendiente" : x.Estado == EstadoCuentaPorPagar.Parcial ? "Parcial" : x.Estado == EstadoCuentaPorPagar.Pagada ? "Pagada" : x.Estado == EstadoCuentaPorPagar.Anulada ? "Anulada" : "Estado no reconocido", Importe = x.MontoOriginal, Moneda = x.Moneda }),
            "aplicaciones-proveedor" => aplicacionesProveedor.Where(x => cuentasProveedorSeleccionadas.Any(c => c.Id == x.CuentaPorPagarId))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaAplicacionUtc, DocumentoId = x.CuentaPorPagarId, Estado = x.Revertida ? "Revertida" : "Vigente", Importe = x.Monto, Moneda = cuentasProveedorSeleccionadas.Where(c => c.Id == x.CuentaPorPagarId).Select(c => c.Moneda).FirstOrDefault() }),
            "evaluaciones-proveedor" => evaluacionesProveedor.Where(x => proveedoresSeleccionados.Any(p => p.Id == x.ProveedorId) &&
                    ordenes.Any(o => o.Id == x.OrdenCompraId && o.ProveedorId == x.ProveedorId) &&
                    recepciones.Any(r => r.Id == x.RecepcionCompraId && r.OrdenCompraId == x.OrdenCompraId))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaRecepcionUtc, Cantidad = x.CantidadAceptada }),
            "cotizaciones" => cotizaciones.Where(x => (esCliente && clientesSeleccionados.Any(c => c.Id == x.ClienteId)) || cotizacionDetalles.Any(d => d.CotizacionId == x.Id && esProducto && (productosSeleccionados.Any(p => p.Id == d.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaCreacion, Estado = x.Estado == EstadoCotizacion.Borrador ? "Borrador" : x.Estado == EstadoCotizacion.Enviada ? "Enviada" : x.Estado == EstadoCotizacion.Aceptada ? "Aceptada" : x.Estado == EstadoCotizacion.Rechazada ? "Rechazada" : x.Estado == EstadoCotizacion.Convertida ? "Convertida" : "Estado no reconocido" }),
            "pedidos" => pedidos.Where(x => (esCliente && clientesSeleccionados.Any(c => c.Id == x.ClienteId)) || pedidoDetalles.Any(d => d.PedidoVentaId == x.Id && esProducto && (productosSeleccionados.Any(p => p.Id == d.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaCreacion, Estado = x.Estado == EstadoPedidoVenta.Borrador ? "Borrador" : x.Estado == EstadoPedidoVenta.Confirmado ? "Confirmado" : x.Estado == EstadoPedidoVenta.Anulado ? "Anulado" : "Estado no reconocido" }),
            "preparaciones" => preparaciones.Where(x => pedidos.Any(v => v.Id == x.PedidoVentaId) && reservas.Any(r => r.Id == x.ReservaInventarioId && r.PedidoVentaId == x.PedidoVentaId) &&
                    ((esCliente && pedidosCliente.Any(v => v.Id == x.PedidoVentaId)) || preparacionDetalles.Any(d => d.PreparacionPedidoVentaId == x.Id && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == d.AlmacenId) && (d.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == d.UbicacionAlmacenId && u.AlmacenId == d.AlmacenId) : !esUbicacion))) || (esProducto && variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaCreacion, Estado = x.Estado == EstadoPreparacionPedidoVenta.PendientePicking ? "PendientePicking" : x.Estado == EstadoPreparacionPedidoVenta.PickingCompletado ? "PickingCompletado" : x.Estado == EstadoPreparacionPedidoVenta.PackingCompletado ? "PackingCompletado" : x.Estado == EstadoPreparacionPedidoVenta.Despachado ? "Despachado" : x.Estado == EstadoPreparacionPedidoVenta.Entregado ? "Entregado" : x.Estado == EstadoPreparacionPedidoVenta.Cancelado ? "Cancelado" : "Estado no reconocido", DocumentoId = x.PedidoVentaId }),
            "ventas" => ventas.Where(x => (esCliente && clientesSeleccionados.Any(c => c.Id == x.ClienteId)) || ventaDetalles.Any(d => d.VentaId == x.Id && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == d.AlmacenId) && (d.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == d.UbicacionAlmacenId && u.AlmacenId == d.AlmacenId) : !esUbicacion))) || (esProducto && (productosSeleccionados.Any(p => p.Id == d.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.Fecha, Referencia = x.NumeroVenta, Estado = x.Estado == EstadoDocumento.Borrador ? "Borrador" : x.Estado == EstadoDocumento.Confirmada ? "Confirmada" : x.Estado == EstadoDocumento.Anulada ? "Anulada" : "Estado no reconocido", Importe = esCliente ? x.Total : (decimal?)null, Moneda = esCliente ? "HNL" : null }),
            "facturas" => facturas.Where(x => ventas.Any(v => v.Id == x.VentaId) &&
                    ((esCliente && ventasCliente.Any(v => v.Id == x.VentaId)) ||
                     (esFisico && ventaDetalles.Any(d => d.VentaId == x.VentaId && (almacenesSeleccionados.Any(a => a.Id == d.AlmacenId) && (d.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == d.UbicacionAlmacenId && u.AlmacenId == d.AlmacenId) : !esUbicacion)))) ||
                     (esProducto && facturaDetalles.Any(d => d.FacturaId == x.Id && (productosSeleccionados.Any(p => p.Id == d.ProductoId) && (!esVariante || variantesSeleccionadas.Any(v => v.Id == d.ProductoVarianteId)))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaEmision, Referencia = x.NumeroFactura, Estado = x.Estado == EstadoFactura.Borrador ? "Borrador" : x.Estado == EstadoFactura.Emitida ? "Emitida" : x.Estado == EstadoFactura.Anulada ? "Anulada" : x.Estado == EstadoFactura.Pagada ? "Pagada" : x.Estado == EstadoFactura.ParcialmentePagada ? "ParcialmentePagada" : x.Estado == EstadoFactura.Vencida ? "Vencida" : x.Estado == EstadoFactura.Cancelada ? "Cancelada" : "Estado no reconocido", Importe = esCliente ? x.Total : (decimal?)null, Moneda = esCliente ? x.Moneda : null }),
            "pagos-factura" => pagosFactura.Where(x => facturasCliente.Any(f => f.Id == x.FacturaId))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaPago, DocumentoId = x.FacturaId, Estado = x.Anulado ? "Anulado" : "Vigente", Importe = x.Monto, Moneda = facturasCliente.Where(f => f.Id == x.FacturaId).Select(f => f.Moneda).FirstOrDefault() }),
            "devoluciones-cliente" => devolucionesCliente.Where(x => ventas.Any(v => v.Id == x.VentaId) &&
                    (!x.FacturaId.HasValue || facturas.Any(f => f.Id == x.FacturaId && f.VentaId == x.VentaId)) &&
                    ((esCliente && ventasCliente.Any(v => v.Id == x.VentaId)) ||
                     devolucionClienteDetalles.Any(d => d.DevolucionClienteId == x.Id &&
                         ventaDetalles.Any(v => v.Id == d.VentaDetalleId && v.VentaId == x.VentaId &&
                             v.ProductoId == d.ProductoId && v.ProductoVarianteId == d.ProductoVarianteId && ((esFisico && (almacenesSeleccionados.Any(a => a.Id == v.AlmacenId) && (v.UbicacionAlmacenId.HasValue ? ubicacionesSeleccionadas.Any(u => u.Id == v.UbicacionAlmacenId && u.AlmacenId == v.AlmacenId) : !esUbicacion))) || (esProducto && (productosSeleccionados.Any(p => p.Id == v.ProductoId) && (!esVariante || variantesSeleccionadas.Any(variante => variante.Id == v.ProductoVarianteId)))))))))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaCreacion, Estado = x.Estado == EstadoDevolucionCliente.Borrador ? "Borrador" : x.Estado == EstadoDevolucionCliente.Confirmada ? "Confirmada" : x.Estado == EstadoDevolucionCliente.Anulada ? "Anulada" : "Estado no reconocido" }),
            "notas-credito-cliente" => notasCliente.Where(x => facturasCliente.Any(f => f.Id == x.FacturaId && f.VentaId == x.VentaId))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaCreacion, Importe = x.MontoCredito, Moneda = x.Moneda }),
            "credito-cliente" => creditosCliente.Where(x => clientesSeleccionados.Any(c => c.Id == x.ClienteId))
                .Select(x => new HistorialComercialFila { Id = x.Id, Fecha = x.FechaActualizacion, Estado = x.BloqueadoAutomaticamente ? "Bloqueado" : "Vigente", Importe = x.LimiteCredito, Moneda = x.Moneda }),
            _ => throw new BusinessRuleException("Fuente de historial no permitida.")
        };
        if (desde is { } fechaDesde) { var inicio = fechaDesde.ToDateTime(TimeOnly.MinValue); query = query.Where(x => x.Fecha >= inicio); }
        if (hasta is { } fechaHasta) { var fin = fechaHasta.AddDays(1).ToDateTime(TimeOnly.MinValue); query = query.Where(x => x.Fecha < fin); }
        var items = await query.OrderByDescending(x => x.Fecha).ThenByDescending(x => x.Id)
            .Skip((pagina - 1) * tamanoPagina).Take(tamanoPagina + 1).ToListAsync(ct);
        var hayMas = items.Count > tamanoPagina;
        if (hayMas) items.RemoveAt(items.Count - 1);
        if (lectura is not null) await lectura.CommitAsync(ct);
        return new HistorialComercialPagina(pagina, tamanoPagina, hayMas, items, modoCategoria, alcanceUbicacion, jerarquiaConsultadaUtc);
    }

    private async Task<HistorialComercialPagina> ConsultarCajaAsync(int empresaId, int id, string fuente,
        int pagina, int tamano, DateOnly? desde, DateOnly? hasta, CancellationToken ct)
    {
        var cajas = Propios<Caja>(empresaId).Where(c => c.Id == id);
        var sesiones = db.Set<CajaSesion>().AsNoTracking()
            .Where(s => cajas.Any(c => c.Id == s.CajaId));
        IQueryable<HistorialComercialFila> filas = fuente switch
        {
            "sesiones-caja" => sesiones.Select(s => new HistorialComercialFila
            {
                Id = s.Id, Fecha = s.FechaApertura, IdentidadOrigen = s.CodigoCajaApertura,
                SucursalId = s.SucursalAperturaId,
                Estado = s.Estado == EstadoCajaSesion.Apertura ? "Apertura" : s.Estado == EstadoCajaSesion.Operaciones ? "Operaciones" :
                    s.Estado == EstadoCajaSesion.Arqueo ? "Arqueo" : s.Estado == EstadoCajaSesion.Cerrada ? "Cerrada" : "Estado no reconocido",
                AlmacenId = s.AlmacenAperturaId, UbicacionId = s.UbicacionAperturaId, Importe = s.FondoInicial
            }),
            "movimientos-caja" => db.Set<CajaMovimiento>().AsNoTracking().Where(m => sesiones.Any(s => s.Id == m.CajaSesionId))
                .Select(m => new HistorialComercialFila
                {
                    Id = m.Id, Fecha = m.FechaOperacion, DocumentoId = m.CajaSesionId,
                    Estado = m.Tipo == TipoMovimientoCaja.Ingreso ? "Ingreso" : m.Tipo == TipoMovimientoCaja.Retiro ? "Retiro" :
                        m.Tipo == TipoMovimientoCaja.DepositoBanco ? "Depósito bancario" : m.Tipo == TipoMovimientoCaja.DiferenciaSobrante ? "Diferencia sobrante" :
                        m.Tipo == TipoMovimientoCaja.DiferenciaFaltante ? "Diferencia faltante" : "Estado no reconocido",
                    Importe = m.Monto
                }),
            _ => throw new BusinessRuleException("Fuente de caja no permitida.")
        };
        if (desde is { } inicio) { var fecha = inicio.ToDateTime(TimeOnly.MinValue); filas = filas.Where(x => x.Fecha >= fecha); }
        if (hasta is { } fin) { var fecha = fin.AddDays(1).ToDateTime(TimeOnly.MinValue); filas = filas.Where(x => x.Fecha < fecha); }
        var items = await filas.OrderByDescending(x => x.Fecha).ThenByDescending(x => x.Id)
            .Skip((pagina - 1) * tamano).Take(tamano + 1).ToListAsync(ct);
        var mas = items.Count > tamano;
        if (mas) items.RemoveAt(items.Count - 1);
        return new HistorialComercialPagina(pagina, tamano, mas, items);
    }
}
