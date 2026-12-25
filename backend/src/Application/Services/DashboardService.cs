using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Mappings;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public class DashboardService : IDashboardService
{
    private readonly IProductoRepository _productoRepository;
    private readonly IProductoVarianteRepository _productoVarianteRepository;
    private readonly ICompraRepository _compraRepository;
    private readonly IVentaRepository _ventaRepository;
    private readonly IRevisionFinancieraRepository _revisionRepository;
    private readonly IMovimientoFinancieroRepository _movimientoFinancieroRepository;
    private readonly IUsuarioScopeService _usuarioScope;
    private readonly IPermisoService _permisos;

    public DashboardService(
        IProductoRepository productoRepository,
        IProductoVarianteRepository productoVarianteRepository,
        ICompraRepository compraRepository,
        IVentaRepository ventaRepository,
        IRevisionFinancieraRepository revisionRepository,
        IMovimientoFinancieroRepository movimientoFinancieroRepository,
        IUsuarioScopeService usuarioScope,
        IPermisoService permisos)
    {
        _productoRepository = productoRepository;
        _productoVarianteRepository = productoVarianteRepository;
        _compraRepository = compraRepository;
        _ventaRepository = ventaRepository;
        _revisionRepository = revisionRepository;
        _movimientoFinancieroRepository = movimientoFinancieroRepository;
        _usuarioScope = usuarioScope;
        _permisos = permisos;
    }

    public async Task<DashboardResumenDto> GetResumenAsync()
    {
        var alcance = await _usuarioScope.ObtenerActualAsync()
            ?? throw new ForbiddenAccessException("No fue posible resolver el usuario autenticado y su rol vigente.");
        var grants = (await _permisos.GetMisPermisosAsync()).Permisos.ToHashSet(StringComparer.Ordinal);
        bool Puede(ModuloSistema m) => grants.Contains($"{m}:{AccionPermiso.Ver}");
        var esAdministrador = alcance.EsAdministrador || alcance.EsRevisionPlataforma && Puede(ModuloSistema.ReportesAdministrativos);
        var productos = Puede(ModuloSistema.Productos);
        var inventario = Puede(ModuloSistema.Inventario);
        var ventas = Puede(ModuloSistema.Ventas);
        var compras = esAdministrador && Puede(ModuloSistema.Compras);
        var finanzas = Puede(ModuloSistema.Finanzas);
        var auditoria = esAdministrador && Puede(ModuloSistema.Auditoria);
        var valoracion = esAdministrador && inventario && productos;

        // Resumen sin bypass: no consultar fuentes de módulos fuera de la
        // intersección vigente de plan, rol y sesión de revisión.
        var stockBajo = inventario && productos ? await _productoRepository.GetStockBajoAsync() : new List<Producto>();
        var ultimasVentas = ventas ? await _ventaRepository.GetUltimasAsync() : new List<Venta>();
        var ultimosProductos = esAdministrador && productos && inventario
            ? await _productoRepository.GetUltimosAgregadosAsync() : new List<Producto>();
        var ultimasCompras = compras ? await _compraRepository.GetUltimasAsync() : new List<Compra>();

        var totalProductosMercaderia = productos ? await _productoRepository.GetTotalProductosPorTipoAsync(TipoInventario.MercaderiaVenta) : 0;
        var totalProductosInsumos = productos ? await _productoRepository.GetTotalProductosPorTipoAsync(TipoInventario.InsumoAdministrativo) : 0;
        var totalUnidadesMercaderia = inventario ? await _productoRepository.GetTotalUnidadesPorTipoAsync(TipoInventario.MercaderiaVenta) : 0;
        var totalUnidadesInsumos = inventario ? await _productoRepository.GetTotalUnidadesPorTipoAsync(TipoInventario.InsumoAdministrativo) : 0;

        var valorCostoMercaderia = valoracion ? await _productoRepository.GetValorTotalCostoPorTipoAsync(TipoInventario.MercaderiaVenta) : 0m;
        var valorCostoInsumos = valoracion ? await _productoRepository.GetValorTotalCostoPorTipoAsync(TipoInventario.InsumoAdministrativo) : 0m;
        var valorVentaMercaderia = valoracion ? await _productoRepository.GetValorTotalPrecioPorTipoAsync(TipoInventario.MercaderiaVenta) : 0m;

        decimal balanceOperativo = 0;
        var ultimaRevision = auditoria && finanzas ? await _revisionRepository.GetUltimaAsync() : null;
        if (esAdministrador && finanzas)
        {
            var movimientos = await _movimientoFinancieroRepository.GetFilteredAsync(null, null);
            var noAnulados = movimientos.Where(m => m.Estado != EstadoMovimientoFinanciero.Anulado).ToList();
            balanceOperativo =
                noAnulados.Where(m => m.Tipo == TipoMovimientoFinanciero.Ingreso).Sum(m => m.Monto) -
                noAnulados.Where(m => m.Tipo == TipoMovimientoFinanciero.Egreso).Sum(m => m.Monto);
        }

        return new DashboardResumenDto
        {
            TotalProductos = totalProductosMercaderia + totalProductosInsumos,
            TotalUnidades = totalUnidadesMercaderia + totalUnidadesInsumos,
            ValorTotalInventario = valorCostoMercaderia + valorCostoInsumos,
            // Solo la mercadería vendible forma parte del potencial de venta.
            ValorPotencialVenta = valorVentaMercaderia,
            TotalProductosMercaderia = totalProductosMercaderia,
            TotalProductosInsumosAdministrativos = totalProductosInsumos,
            TotalUnidadesMercaderia = totalUnidadesMercaderia,
            TotalUnidadesInsumosAdministrativos = totalUnidadesInsumos,
            ValorInventarioCostoMercaderia = valorCostoMercaderia,
            ValorInventarioCostoInsumosAdministrativos = valorCostoInsumos,
            ValorPotencialVentaMercaderia = valorVentaMercaderia,
            ProductosStockBajo = stockBajo.Select(p => MapearAlertaStock(p, valoracion)).ToList(),
            UltimosAgregados = ultimosProductos.Select(ProductoMapper.ToDto).ToList(),

            ComprasDelMes = compras ? await _compraRepository.GetTotalDelMesAsync() : 0,
            VentasDelMes = ventas ? await _ventaRepository.GetTotalDelMesAsync() : 0,
            UltimasCompras = ultimasCompras.Select(c => new CompraResumenDto
            {
                NumeroCompra = c.NumeroCompra,
                ProveedorNombre = c.ProveedorNombre,
                Total = c.Total,
                Estado = c.Estado.ToString(),
                Fecha = c.Fecha
            }).ToList(),
            UltimasVentas = ultimasVentas.Select(v => new VentaResumenDto
            {
                NumeroVenta = v.NumeroVenta,
                ClienteNombre = v.ClienteNombre,
                Total = v.Total,
                Estado = v.Estado.ToString(),
                Fecha = v.Fecha
            }).ToList(),

            IngresosDelMes = ventas && finanzas ? await _ventaRepository.GetIngresosDelMesAsync() : 0,
            UtilidadBruta = esAdministrador && ventas && finanzas ? await _ventaRepository.GetUtilidadBrutaTotalAsync() : 0,
            CuentasPorCobrar = ventas && finanzas ? await _ventaRepository.GetCuentasPorCobrarAsync() : 0,
            CuentasPorPagar = compras && finanzas ? await _compraRepository.GetCuentasPorPagarAsync() : 0,
            BalanceOperativo = balanceOperativo,

            UltimaVentaPor = auditoria
                ? ultimasVentas.FirstOrDefault()?.ConfirmadoPorNombreUsuario ?? ultimasVentas.FirstOrDefault()?.CreadoPorNombreUsuario
                : null,
            UltimaCompraPor = auditoria
                ? ultimasCompras.FirstOrDefault()?.ConfirmadoPorNombreUsuario ?? ultimasCompras.FirstOrDefault()?.CreadoPorNombreUsuario
                : null,
            UltimaRevisionFinancieraPor = auditoria ? ultimaRevision?.RevisadoPorNombreUsuario : null,
            UltimoProductoRegistradoPor = auditoria ? ultimosProductos.FirstOrDefault()?.CreadoPorNombreUsuario : null
        };
    }

    public async Task<InventarioVariantesReporteDto> GetInventarioVariantesAsync(
        int? productoId = null,
        int? marcaId = null,
        int? modeloId = null,
        int? colorId = null,
        int? tallaId = null,
        bool incluirInactivas = true,
        CancellationToken cancellationToken = default)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync()
            ?? throw new ForbiddenAccessException("No fue posible resolver el usuario autenticado y su rol vigente.");
        var permisos = (await _permisos.GetMisPermisosAsync()).Permisos.ToHashSet(StringComparer.Ordinal);
        if (!permisos.Contains($"{ModuloSistema.Inventario}:{AccionPermiso.Ver}"))
            throw new ForbiddenAccessException("No existe permiso vigente de inventario.");
        var incluirCostos = alcance.EsAdministrador || alcance.EsRevisionPlataforma &&
            permisos.Contains($"{ModuloSistema.ReportesAdministrativos}:{AccionPermiso.Ver}");
        var variantes = await _productoVarianteRepository.GetForReporteAsync(
            productoId, marcaId, modeloId, colorId, tallaId, incluirInactivas, cancellationToken);

        // Única fuente de valoración: ProductoVariante. Nunca se suma Producto.Cantidad
        // encima de las variantes, evitando doble conteo de inventario físico.
        var filas = variantes.Select(v =>
        {
            var costoReal = v.Costo ?? v.Producto.Costo;
            var precioReal = v.Precio ?? v.Producto.Precio;
            var costoVisible = incluirCostos ? costoReal : 0m;
            var valorCosto = incluirCostos ? Math.Round(costoReal * v.Cantidad, 2, MidpointRounding.AwayFromZero) : 0m;
            var valorVenta = v.Producto.TipoInventario == TipoInventario.MercaderiaVenta
                ? Math.Round(precioReal * v.Cantidad, 2, MidpointRounding.AwayFromZero)
                : 0m;
            return new InventarioVarianteFilaDto
            {
                ProductoVarianteId = v.Id,
                ProductoId = v.ProductoId,
                Producto = v.Producto.Nombre,
                MarcaId = v.MarcaId,
                Marca = v.Marca?.Nombre,
                ModeloId = v.ModeloId,
                Modelo = v.Modelo?.Nombre,
                ColorId = v.ColorId,
                Color = v.Color?.Nombre,
                TallaId = v.TallaId,
                Talla = v.Talla?.Nombre,
                Sku = v.Sku ?? string.Empty,
                CodigoBarras = v.CodigoBarras,
                Etiqueta = ConstruirEtiqueta(v),
                Cantidad = v.Cantidad,
                Costo = costoVisible,
                Precio = precioReal,
                ValorCosto = valorCosto,
                ValorVenta = valorVenta,
                Activo = v.Activo,
                EsTecnica = v.EsTecnica
            };
        }).ToList();

        return new InventarioVariantesReporteDto
        {
            TotalVariantes = filas.Count,
            TotalUnidades = filas.Sum(x => x.Cantidad),
            ValorCosto = filas.Sum(x => x.ValorCosto),
            ValorVenta = filas.Sum(x => x.ValorVenta),
            PorProducto = Agrupar(filas, x => x.ProductoId, x => x.Producto),
            PorMarca = Agrupar(filas, x => x.MarcaId, x => x.Marca),
            PorModelo = Agrupar(filas, x => x.ModeloId, x => x.Modelo),
            PorColor = Agrupar(filas, x => x.ColorId, x => x.Color),
            PorTalla = Agrupar(filas, x => x.TallaId, x => x.Talla),
            Variantes = filas
        };
    }

    // El DTO completo de alerta incluye costos de producto y variantes.
    // Aplicar la misma restricción que a las valoraciones del dashboard.
    private static ProductoDto MapearAlertaStock(Producto producto, bool esAdministrador)
    {
        var dto = ProductoMapper.ToDto(producto);
        if (!esAdministrador)
        {
            dto.Costo = 0m;
            foreach (var variante in dto.Variantes)
                variante.Costo = 0m;
        }
        return dto;
    }

    private static List<InventarioDimensionResumenDto> Agrupar(
        IEnumerable<InventarioVarianteFilaDto> filas,
        Func<InventarioVarianteFilaDto, int?> selectorId,
        Func<InventarioVarianteFilaDto, string?> selectorNombre) =>
        filas.GroupBy(x => new { Id = selectorId(x), Nombre = selectorNombre(x) })
            .Select(g => new InventarioDimensionResumenDto
            {
                Id = g.Key.Id,
                Nombre = g.Key.Nombre,
                Variantes = g.Count(),
                Unidades = g.Sum(x => x.Cantidad),
                ValorCosto = g.Sum(x => x.ValorCosto),
                ValorVenta = g.Sum(x => x.ValorVenta)
            })
            .OrderByDescending(x => x.Unidades)
            .ThenBy(x => x.Nombre)
            .ToList();

    private static string ConstruirEtiqueta(ProductoVariante variante)
    {
        var partes = new[]
        {
            variante.Marca?.Nombre,
            variante.Modelo?.Nombre,
            variante.Color?.Nombre,
            variante.Talla?.Nombre,
            variante.Sku
        }.Where(x => !string.IsNullOrWhiteSpace(x));
        return string.Join(" · ", partes);
    }
}
