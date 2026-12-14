using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Microsoft.AspNetCore.Http;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;

namespace Solqaryn.Infrastructure.Persistence;

public class AppDbContext : DbContext
{
    private readonly IPublicStoreCache? _publicStoreCache;
    private readonly IHttpContextAccessor? _tenantHttpContextAccessor;

    public AppDbContext(
        DbContextOptions<AppDbContext> options,
        IPublicStoreCache? publicStoreCache = null,
        IHttpContextAccessor? tenantHttpContextAccessor = null) : base(options)
    {
        _publicStoreCache = publicStoreCache;
        _tenantHttpContextAccessor = tenantHttpContextAccessor;
    }

    // Resuelto sólo desde la marca de permiso RBAC establecida por el backend.
    // Mientras las rutas públicas/jobs no tengan un binding tenant certificado,
    // el gate HTTP P0 de segunda empresa sigue siendo obligatorio.
    public int? AuthorizedReadEmpresaId =>
        VerifiedPlatformSupportTenant.ResolveEmpresaId(_tenantHttpContextAccessor?.HttpContext)
        ?? VerifiedCommercialTenant.Resolve(_tenantHttpContextAccessor?.HttpContext)
        ?? VerifiedPublicStoreTenant.Resolve(_tenantHttpContextAccessor?.HttpContext)
        ?? VerifiedPublicInvoiceTenant.Resolve(_tenantHttpContextAccessor?.HttpContext);

    public bool IsPlatformSupportReadRequest =>
        _tenantHttpContextAccessor?.HttpContext is { } http &&
        HttpMethods.IsGet(http.Request.Method) &&
        VerifiedPlatformSupportTenant.Resolve(http) is not null;

    private void EnsureSupportRequestIsReadOnly()
    {
        if (IsPlatformSupportReadRequest && ChangeTracker.HasChanges())
            throw new ForbiddenAccessException(
                "Una sesión temporal de soporte es estrictamente de solo lectura.");
    }

    // Una capability pública de tienda o factura NO concede RBAC administrativo.
    public int? AuthorizedCommercialEmpresaId =>
        VerifiedCommercialTenant.Resolve(_tenantHttpContextAccessor?.HttpContext);

    // Una capability de tienda pública no autoriza lecturas de inventario privado.
    public bool IsPublicStoreOnlyReadRequest =>
        VerifiedPublicStoreTenant.Resolve(_tenantHttpContextAccessor?.HttpContext) is not null &&
        VerifiedCommercialTenant.Resolve(_tenantHttpContextAccessor?.HttpContext) is null &&
        VerifiedPlatformSupportTenant.ResolveEmpresaId(_tenantHttpContextAccessor?.HttpContext) is null;

    public DbSet<Producto> Productos => Set<Producto>();
    public DbSet<ProductoVariante> ProductoVariantes => Set<ProductoVariante>();
    public DbSet<ProductoImagen> ProductoImagenes => Set<ProductoImagen>();
    public DbSet<Categoria> Categorias => Set<Categoria>();
    public DbSet<Marca> Marcas => Set<Marca>();
    public DbSet<Modelo> Modelos => Set<Modelo>();
    public DbSet<Color> Colores => Set<Color>();
    public DbSet<Talla> Tallas => Set<Talla>();
    public DbSet<Proveedor> Proveedores => Set<Proveedor>();
    public DbSet<Cliente> Clientes => Set<Cliente>();
    public DbSet<TiendaCuentaCliente> TiendaCuentasCliente => Set<TiendaCuentaCliente>();
    public DbSet<TiendaSesionCliente> TiendaSesionesCliente => Set<TiendaSesionCliente>();
    public DbSet<TiendaDireccionCliente> TiendaDireccionesCliente => Set<TiendaDireccionCliente>();
    public DbSet<TiendaFavoritoCliente> TiendaFavoritosCliente => Set<TiendaFavoritoCliente>();
    public DbSet<CreditoCliente> CreditosCliente => Set<CreditoCliente>();
    public DbSet<TipoCliente> TipoClientes => Set<TipoCliente>();
    public DbSet<Usuario> Usuarios => Set<Usuario>();
    public DbSet<UsuarioEmpresa> UsuarioEmpresas => Set<UsuarioEmpresa>();
    public DbSet<PublicStoreBinding> PublicStoreBindings => Set<PublicStoreBinding>();
    public DbSet<UsuarioRolPlataforma> UsuarioRolesPlataforma => Set<UsuarioRolPlataforma>();
    public DbSet<SecuenciaDocumento> SecuenciasDocumento => Set<SecuenciaDocumento>();
    public DbSet<RolPermiso> RolPermisos => Set<RolPermiso>();
    public DbSet<Compra> Compras => Set<Compra>();
    public DbSet<CompraDetalle> CompraDetalles => Set<CompraDetalle>();
    public DbSet<CompraDocumento> CompraDocumentos => Set<CompraDocumento>();
    public DbSet<MovimientoInventario> MovimientosInventario => Set<MovimientoInventario>();
    public DbSet<ConsumoInsumo> ConsumosInsumos => Set<ConsumoInsumo>();
    public DbSet<ConsumoInsumoDetalle> ConsumoInsumoDetalles => Set<ConsumoInsumoDetalle>();
    public DbSet<AjusteInventario> AjustesInventario => Set<AjusteInventario>();
    public DbSet<AjusteInventarioDetalle> AjusteInventarioDetalles => Set<AjusteInventarioDetalle>();
    public DbSet<ExistenciaVariante> ExistenciasVariante => Set<ExistenciaVariante>();
    public DbSet<LoteInventario> LotesInventario => Set<LoteInventario>();
    public DbSet<SerieInventario> SeriesInventario => Set<SerieInventario>();
    public DbSet<ReservaInventario> ReservasInventario => Set<ReservaInventario>();
    public DbSet<ReservaInventarioDetalle> ReservaInventarioDetalles => Set<ReservaInventarioDetalle>();
    public DbSet<MovimientoFinanciero> MovimientosFinancieros => Set<MovimientoFinanciero>();
    public DbSet<Venta> Ventas => Set<Venta>();
    public DbSet<VentaDetalle> VentaDetalles => Set<VentaDetalle>();
    public DbSet<Factura> Facturas => Set<Factura>();
    public DbSet<FacturaDetalle> FacturaDetalles => Set<FacturaDetalle>();
    public DbSet<FacturaPago> FacturaPagos => Set<FacturaPago>();
    public DbSet<FacturaProveedor> FacturasProveedor => Set<FacturaProveedor>();
    public DbSet<FacturaProveedorDetalle> FacturaProveedorDetalles => Set<FacturaProveedorDetalle>();
    public DbSet<EmpresaConfiguracion> EmpresaConfiguraciones => Set<EmpresaConfiguracion>();
    public DbSet<RevisionFinanciera> RevisionesFinancieras => Set<RevisionFinanciera>();
    public DbSet<RegistroAuditoria> RegistrosAuditoria => Set<RegistroAuditoria>();
    public DbSet<Rol> Roles => Set<Rol>();
    public DbSet<Permiso> Permisos => Set<Permiso>();
    public DbSet<Cotizacion> Cotizaciones => Set<Cotizacion>();
    public DbSet<CotizacionDetalle> CotizacionDetalles => Set<CotizacionDetalle>();
    public DbSet<PedidoVenta> PedidosVenta => Set<PedidoVenta>();
    public DbSet<PedidoVentaDetalle> PedidoVentaDetalles => Set<PedidoVentaDetalle>();
    public DbSet<Solqaryn.Domain.Entities.Bancos.CuentaBancaria> CuentasBancarias => Set<Solqaryn.Domain.Entities.Bancos.CuentaBancaria>();
    public DbSet<PreparacionPedidoVenta> PreparacionesPedidoVenta => Set<PreparacionPedidoVenta>();
    public DbSet<PreparacionPedidoVentaDetalle> PreparacionPedidoVentaDetalles => Set<PreparacionPedidoVentaDetalle>();

    public DbSet<AsientoContable> AsientosContables => Set<AsientoContable>();
    public DbSet<AsientoDetalle> AsientoDetalles => Set<AsientoDetalle>();
    public DbSet<PeriodoContable> PeriodosContables => Set<PeriodoContable>();

    public DbSet<Descuento> Descuentos => Set<Descuento>();
    public DbSet<DescuentoProducto> DescuentoProductos => Set<DescuentoProducto>();
    public DbSet<DescuentoCategoria> DescuentoCategorias => Set<DescuentoCategoria>();
    public DbSet<DescuentoCliente> DescuentoClientes => Set<DescuentoCliente>();
    public DbSet<DescuentoRol> DescuentoRoles => Set<DescuentoRol>();
    public DbSet<HistorialUsoDescuento> HistorialUsoDescuentos => Set<HistorialUsoDescuento>();
    public DbSet<VentaDescuento> VentaDescuentos => Set<VentaDescuento>();

    public DbSet<Impuesto> Impuestos => Set<Impuesto>();
    public DbSet<ImpuestoProducto> ImpuestoProductos => Set<ImpuestoProducto>();
    public DbSet<ImpuestoCategoria> ImpuestoCategorias => Set<ImpuestoCategoria>();
    public DbSet<ImpuestoOperacion> ImpuestoOperaciones => Set<ImpuestoOperacion>();
    public DbSet<ImpuestoCliente> ImpuestoClientes => Set<ImpuestoCliente>();
    public DbSet<ImpuestoProveedor> ImpuestoProveedores => Set<ImpuestoProveedor>();
    public DbSet<HistorialAplicacionImpuesto> HistorialAplicacionImpuestos => Set<HistorialAplicacionImpuesto>();
    public DbSet<VentaImpuesto> VentaImpuestos => Set<VentaImpuesto>();
    public DbSet<CompraImpuesto> CompraImpuestos => Set<CompraImpuesto>();

    public DbSet<CostoEnvio> CostosEnvio => Set<CostoEnvio>();

    public DbSet<EnlacePublicoFactura> EnlacesPublicosFactura => Set<EnlacePublicoFactura>();
    public DbSet<HistorialEnvioFactura> HistorialEnviosFactura => Set<HistorialEnvioFactura>();
    public DbSet<TemaVisual> TemasVisuales => Set<TemaVisual>();

    public DbSet<CargaMasiva> CargasMasivas => Set<CargaMasiva>();
    public DbSet<CargaMasivaError> CargaMasivaErrores => Set<CargaMasivaError>();
    public DbSet<DashboardKpiConfiguracion> DashboardKpiConfiguraciones => Set<DashboardKpiConfiguracion>();
    public DbSet<MensajeOutbox> MensajesOutbox => Set<MensajeOutbox>();

    // No permitir que la vía síncrona eluda los guards asíncronos de aislamiento,
    // ni siquiera mediante SaveChanges(bool). El backend productivo usa MySQL.
    public override int SaveChanges() => SaveChanges(acceptAllChangesOnSuccess: true);

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        EnsureSupportRequestIsReadOnly();
        var cambiaComercial = ChangeTracker.Entries()
            .Any(e => e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted &&
                      ((e.Entity is Producto or Cliente or Proveedor or Compra or Venta or
                          CompraDetalle or VentaDetalle or ProductoVariante or
                          ExistenciaVariante or MovimientoInventario or Factura or
                          FacturaDetalle or FacturaPago or CompraDocumento or
                          VentaImpuesto or CompraImpuesto or VentaDescuento or HistorialUsoDescuento or
                           Cotizacion or CotizacionDetalle or PedidoVenta or PedidoVentaDetalle) ||
                       CommercialTenantOwnershipGraphWriteGuard.Applies(e.Metadata.Name)));

        if (ChangeTracker.HasChanges() && (Database.IsRelational() || cambiaComercial))
            throw new NotSupportedException(
                "Las escrituras comerciales requieren SaveChangesAsync para ejecutar las validaciones de seguridad.");

        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    // El overload bool también debe pasar por el mismo pipeline de seguridad.
    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        => SaveChangesAsync(acceptAllChangesOnSuccess: true, cancellationToken);

    public override async Task<int> SaveChangesAsync(
        bool acceptAllChangesOnSuccess,
        CancellationToken cancellationToken = default)
    {
        EnsureSupportRequestIsReadOnly();
        var cacheSegments = DetectarInvalidacionesStorefront();

        // Solo el contexto RBAC verificado por backend autoriza escribir filas con dueño.
        // La ausencia de marca nunca habilita multiempresa; continúa el P0 de cuarentena.
        var empresaAutorizada = VerifiedCommercialTenant.Resolve(
            _tenantHttpContextAccessor?.HttpContext)
            ?? VerifiedPublicStoreTenant.Resolve(_tenantHttpContextAccessor?.HttpContext);
        await CommercialCrossTenantWriteGuard.ValidateAsync(
            this, cancellationToken, empresaAutorizada);
        await CommercialTenantDerivedWriteGuard.ValidateAsync(
            this, empresaAutorizada, cancellationToken);
        await CommercialTenantInvoiceWriteGuard.ValidateAsync(
            this, empresaAutorizada, cancellationToken);
        await CommercialTenantSalesDocumentGuard.ValidateAsync(
            this, empresaAutorizada, cancellationToken);
        await CommercialTenantTaxDiscountWriteGuard.ValidateAsync(
            this, empresaAutorizada, cancellationToken);
        await CommercialTenantOwnershipGraphWriteGuard.ValidateAsync(
            this, empresaAutorizada, cancellationToken);
        await ValidarAislamientoComercialVentasAsync(cancellationToken);
        await PrepararValorizacionComprasAsync(cancellationToken);
        var guardados = await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);

        if (guardados > 0 && cacheSegments.Count > 0)
            _publicStoreCache?.InvalidateAll(cacheSegments.ToArray());

        return guardados;
    }

    private HashSet<string> DetectarInvalidacionesStorefront()
    {
        var segments = new HashSet<string>(StringComparer.Ordinal);

        foreach (var entry in ChangeTracker.Entries()
                     .Where(entry => entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            switch (entry.Entity)
            {
                case Empresa:
                case EmpresaConfiguracion:
                case ConfiguracionWhatsAppEmpresa:
                    segments.Add(PublicStoreCacheSegments.Identity);
                    break;

                case TemaVisual:
                    segments.Add(PublicStoreCacheSegments.Theme);
                    break;

                case Categoria:
                    segments.Add(PublicStoreCacheSegments.Categories);
                    segments.Add(PublicStoreCacheSegments.Products);
                    segments.Add(PublicStoreCacheSegments.Featured);
                    break;

                case Producto:
                case ProductoVariante:
                case ProductoImagen:
                case ExistenciaVariante:
                case Marca:
                case Modelo:
                case Descuento:
                case DescuentoProducto:
                case DescuentoCategoria:
                    segments.Add(PublicStoreCacheSegments.Products);
                    segments.Add(PublicStoreCacheSegments.Featured);
                    break;
            }
        }

        return segments;
    }

    private async Task ValidarAislamientoComercialVentasAsync(CancellationToken cancellationToken)
    {
        var cambios = ChangeTracker.Entries<VentaDetalle>().ToList();
        var lineas = cambios
            .Where(e => e.State is EntityState.Added or EntityState.Modified)
            .Select(e => e.Entity).ToList();

        var ventasConfirmandose = ChangeTracker.Entries<Venta>()
            .Where(e => e.State == EntityState.Modified &&
                        e.OriginalValues.GetValue<EstadoDocumento>(nameof(Venta.Estado)) == EstadoDocumento.Borrador &&
                        e.Entity.Estado == EstadoDocumento.Confirmada)
            .Select(e => e.Entity.Id)
            .Where(id => id > 0)
            .ToList();

        if (ventasConfirmandose.Count > 0)
        {
            var sustituidas = cambios.Where(e => e.State is EntityState.Modified or EntityState.Deleted)
                .Select(e => e.Entity.Id).Where(id => id > 0).ToList();
            var persistidas = await VentaDetalles.AsNoTracking()
                .Where(d => ventasConfirmandose.Contains(d.VentaId) && !sustituidas.Contains(d.Id))
                .ToListAsync(cancellationToken);
            lineas.AddRange(persistidas);
        }

        if (lineas.Count == 0)
            return;

        var productoIds = lineas.Select(d => d.ProductoId).Where(id => id > 0).ToHashSet();
        var productos = ChangeTracker.Entries<Producto>()
            .Where(e => productoIds.Contains(e.Entity.Id))
            .Select(e => e.Entity).ToDictionary(p => p.Id);
        var idsPorConsultar = productoIds.Where(id => !productos.ContainsKey(id)).ToList();
        if (idsPorConsultar.Count > 0)
        {
            var persistidos = await TenantQueryBypassGuard.RespectCurrentTenant(
                    Productos.IgnoreQueryFilters(), this)
                .AsNoTracking().Where(p => idsPorConsultar.Contains(p.Id))
                .ToListAsync(cancellationToken);
            foreach (var producto in persistidos)
                productos.Add(producto.Id, producto);
        }

        var empresa = VerifiedCommercialTenant.Resolve(_tenantHttpContextAccessor?.HttpContext);
        var servicios = new HashSet<int>();
        foreach (var linea in lineas)
        {
            if (linea.TipoInventarioSnapshot is not (null or TipoInventario.MercaderiaVenta or TipoInventario.ServicioNoInventariable))
                throw new BusinessRuleException("Clasificación comercial no permitida.");

            var esServicio = linea.TipoInventarioSnapshot == TipoInventario.ServicioNoInventariable;
            if (!productos.TryGetValue(linea.ProductoId, out var producto))
            {
                if (esServicio)
                    throw new BusinessRuleException("No se confirmó el catálogo del servicio.");
                continue; // Los guards de ownership/FK anteriores conservan autoridad.
            }

            if (!esServicio && producto.TipoInventario == TipoInventario.MercaderiaVenta)
                continue;

            // El snapshot no puede convertir una mercancía o insumo en servicio,
            // ni una línea histórica sin clasificación autoriza vender un servicio.
            if (!esServicio || producto.TipoInventario != TipoInventario.ServicioNoInventariable)
            {
                var motivo = producto.TipoInventario == TipoInventario.InsumoAdministrativo
                    ? "insumo administrativo"
                    : $"tipo de inventario no vendible ({(int)producto.TipoInventario})";
                throw new BusinessRuleException(
                    $"El producto '{producto.Nombre}' es un {motivo} para la clasificación de esta línea y no puede venderse ni facturarse.");
            }

            if (empresa is not > 0 || producto.EmpresaId != empresa || linea.EmpresaId != empresa)
                throw new ForbiddenAccessException("La venta de servicios requiere la empresa autorizada.");
            if (!producto.Activo || producto.Eliminado || producto.Cantidad != 0 ||
                producto.Precio <= 0 || producto.Costo < 0 ||
                producto.MarcaId.HasValue || producto.ModeloId.HasValue ||
                producto.ColorId.HasValue || producto.TallaId.HasValue ||
                !string.IsNullOrWhiteSpace(producto.Marca) || !string.IsNullOrWhiteSpace(producto.Modelo) ||
                linea.ProductoVarianteId.HasValue || linea.AlmacenId.HasValue ||
                linea.UbicacionAlmacenId.HasValue || linea.Cantidad <= 0 ||
                linea.PrecioUnitario <= 0 || linea.CostoUnitarioSnapshot < 0)
                throw new BusinessRuleException("Snapshot o catálogo de servicio incompatible con la venta.");

            servicios.Add(producto.Id);
        }

        if (servicios.Count == 0)
            return;
        if (ChangeTracker.Entries<ProductoVariante>().Any(e =>
                e.State != EntityState.Deleted && servicios.Contains(e.Entity.ProductoId) && !e.Entity.Eliminado) ||
            await TenantQueryBypassGuard.RespectCurrentTenant(ProductoVariantes.IgnoreQueryFilters(), this)
                .AnyAsync(v => servicios.Contains(v.ProductoId) && !v.Eliminado, cancellationToken))
            throw new BusinessRuleException("Un servicio no inventariable no puede tener variantes físicas.");
    }

    private async Task PrepararValorizacionComprasAsync(CancellationToken cancellationToken)
    {
        var transiciones = ChangeTracker.Entries<Compra>()
            .Where(e => e.State == EntityState.Modified)
            .Select(e => new
            {
                Entry = e,
                Anterior = e.OriginalValues.GetValue<EstadoDocumento>(nameof(Compra.Estado)),
                Actual = e.Entity.Estado
            })
            .ToList();

        foreach (var transicion in transiciones)
        {
            if (transicion.Anterior == EstadoDocumento.Borrador &&
                transicion.Actual == EstadoDocumento.Confirmada)
            {
                CapturarSnapshotsValorizacion(transicion.Entry.Entity);
            }
            else if (transicion.Anterior == EstadoDocumento.Confirmada &&
                     transicion.Actual == EstadoDocumento.Anulada)
            {
                await RestaurarValorizacionAsync(transicion.Entry.Entity, cancellationToken);
            }
        }
    }

    private void CapturarSnapshotsValorizacion(Compra compra)
    {
        foreach (var grupoProducto in compra.Detalles.GroupBy(d => d.ProductoId))
        {
            var productoEntry = ChangeTracker.Entries<Producto>()
                .SingleOrDefault(e => e.Entity.Id == grupoProducto.Key)
                ?? throw new BusinessRuleException(
                    $"No se pudo capturar la valoración anterior del producto {grupoProducto.Key}.");

            var stockProductoAnterior = productoEntry.OriginalValues.GetValue<int>(nameof(Producto.Cantidad));
            var costoProductoAnterior = productoEntry.OriginalValues.GetValue<decimal>(nameof(Producto.Costo));
            var stockProductoNuevo = productoEntry.Entity.Cantidad;
            var costoProductoNuevo = productoEntry.Entity.Costo;

            foreach (var detalle in grupoProducto)
            {
                detalle.StockProductoAnteriorSnapshot = stockProductoAnterior;
                detalle.CostoProductoAnteriorSnapshot = costoProductoAnterior;
                detalle.StockProductoNuevoSnapshot = stockProductoNuevo;
                detalle.CostoProductoNuevoSnapshot = costoProductoNuevo;
            }

            foreach (var grupoVariante in grupoProducto
                         .Where(d => d.ProductoVarianteId.HasValue)
                         .GroupBy(d => d.ProductoVarianteId!.Value))
            {
                var varianteEntry = ChangeTracker.Entries<ProductoVariante>()
                    .SingleOrDefault(e => e.Entity.Id == grupoVariante.Key)
                    ?? throw new BusinessRuleException(
                        $"No se pudo capturar la valoración anterior de la variante {grupoVariante.Key}.");

                var stockVarianteAnterior = varianteEntry.OriginalValues.GetValue<int>(nameof(ProductoVariante.Cantidad));
                var costoVarianteAnterior = varianteEntry.OriginalValues.GetValue<decimal?>(nameof(ProductoVariante.Costo));
                var stockVarianteNuevo = varianteEntry.Entity.Cantidad;
                var costoVarianteNuevo = varianteEntry.Entity.Costo;

                foreach (var detalle in grupoVariante)
                {
                    detalle.StockVarianteAnteriorSnapshot = stockVarianteAnterior;
                    detalle.CostoVarianteAnteriorSnapshot = costoVarianteAnterior;
                    detalle.StockVarianteNuevoSnapshot = stockVarianteNuevo;
                    detalle.CostoVarianteNuevoSnapshot = costoVarianteNuevo;
                }
            }
        }
    }

    private async Task RestaurarValorizacionAsync(Compra compra, CancellationToken cancellationToken)
    {
        foreach (var grupoProducto in compra.Detalles.GroupBy(d => d.ProductoId))
        {
            var detalleBase = grupoProducto.First();
            ValidarSnapshotProducto(detalleBase, compra.NumeroCompra);

            var productoEntry = ChangeTracker.Entries<Producto>()
                .SingleOrDefault(e => e.Entity.Id == grupoProducto.Key)
                ?? throw new BusinessRuleException(
                    $"No se pudo restaurar la valoración del producto {grupoProducto.Key}.");

            var gruposVariante = grupoProducto
                .Where(d => d.ProductoVarianteId.HasValue)
                .GroupBy(d => d.ProductoVarianteId!.Value)
                .ToList();

            if (gruposVariante.Count == 0)
            {
                productoEntry.Entity.Cantidad = detalleBase.StockProductoAnteriorSnapshot!.Value;
                productoEntry.Entity.Costo = detalleBase.CostoProductoAnteriorSnapshot!.Value;
                continue;
            }

            foreach (var grupoVariante in gruposVariante)
            {
                var snapshot = grupoVariante.First();
                ValidarSnapshotVariante(snapshot, compra.NumeroCompra);

                var varianteEntry = ChangeTracker.Entries<ProductoVariante>()
                    .SingleOrDefault(e => e.Entity.Id == grupoVariante.Key)
                    ?? throw new BusinessRuleException(
                        $"No se pudo restaurar la valoración anterior de la variante {grupoVariante.Key}.");

                var cantidadEsperadaTrasAnular = snapshot.StockVarianteAnteriorSnapshot!.Value;
                if (varianteEntry.Entity.Cantidad != cantidadEsperadaTrasAnular)
                {
                    throw new BusinessRuleException(
                        $"La variante {grupoVariante.Key} no coincide con el stock esperado tras la anulación; se revierte toda la operación.");
                }

                varianteEntry.Entity.Cantidad = snapshot.StockVarianteAnteriorSnapshot.Value;
                varianteEntry.Entity.Costo = snapshot.CostoVarianteAnteriorSnapshot;
            }

            var variantes = await ProductoVariantes
                .Where(v => v.ProductoId == grupoProducto.Key && !v.Eliminado)
                .OrderBy(v => v.Id)
                .ToListAsync(cancellationToken);

            var stockTotal = variantes.Sum(v => v.Cantidad);
            productoEntry.Entity.Cantidad = stockTotal;
            productoEntry.Entity.Costo = stockTotal > 0
                ? Math.Round(
                    variantes.Sum(v => (v.Costo ?? 0m) * v.Cantidad) / stockTotal,
                    2,
                    MidpointRounding.AwayFromZero)
                : detalleBase.CostoProductoAnteriorSnapshot!.Value;
        }
    }

    private static void ValidarSnapshotProducto(CompraDetalle detalle, string numeroCompra)
    {
        if (!detalle.StockProductoAnteriorSnapshot.HasValue ||
            !detalle.StockProductoNuevoSnapshot.HasValue ||
            !detalle.CostoProductoAnteriorSnapshot.HasValue ||
            !detalle.CostoProductoNuevoSnapshot.HasValue)
        {
            throw new BusinessRuleException(
                $"La compra {numeroCompra} no posee snapshots de valoración completos. Por seguridad, no puede anularse automáticamente.");
        }
    }

    private static void ValidarSnapshotVariante(CompraDetalle detalle, string numeroCompra)
    {
        if (!detalle.StockVarianteAnteriorSnapshot.HasValue ||
            !detalle.StockVarianteNuevoSnapshot.HasValue ||
            !detalle.CostoVarianteNuevoSnapshot.HasValue)
        {
            throw new BusinessRuleException(
                $"La compra {numeroCompra} no posee snapshots de variante completos. Por seguridad, no puede anularse automáticamente.");
        }
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
        base.OnModelCreating(modelBuilder);

        // El modelo SQLite de pruebas no admite collations propias de MySQL.
        // Se aplican aquí las mismas collations que definen las migraciones MySQL.
        if (Database.ProviderName?.Contains("MySql", StringComparison.OrdinalIgnoreCase) == true)
        {
            modelBuilder.Entity<PublicStoreBinding>().Property(x => x.Host)
                .UseCollation("utf8mb4_bin");
            modelBuilder.Entity<PublicStoreBinding>().Property(x => x.StoreKey)
                .UseCollation("utf8mb4_bin");
            modelBuilder.Entity<PlataformaSesionSoporte>().Property(x => x.TokenHash)
                .UseCollation("ascii_bin");
        }

        modelBuilder.HasAnnotation(RelationalAnnotationNames.MaxIdentifierLength, 64);
        CommercialTenantOwnershipGraphModel.Apply(modelBuilder);
        CommercialTenantRemainingModel.Apply(modelBuilder);
        CommercialTenantNaturalKeysModel.Apply(modelBuilder);
        // Se aplica al FINAL, después de todas las configuraciones, para
        // preservar borrado lógico y abarcar también propiedades shadow.
        CommercialTenantReadFilterModel.Apply(modelBuilder, this);
        CommercialTenantReadFilterModel.ApplySharedIdentityMembershipFilter(modelBuilder, this);

        static string LimitIdentifier(string name) =>
            name.Length <= 64 ? name : name[..64];

        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            foreach (var foreignKey in entityType.GetForeignKeys())
            {
                var name = foreignKey.GetConstraintName();
                if (!string.IsNullOrEmpty(name) && name.Length > 64)
                    foreignKey.SetConstraintName(LimitIdentifier(name));
            }

            foreach (var index in entityType.GetIndexes())
            {
                var name = index.GetDatabaseName();
                if (!string.IsNullOrEmpty(name) && name.Length > 64)
                    index.SetDatabaseName(LimitIdentifier(name));
            }
        }
    }
}
