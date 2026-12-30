using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.AspNetCore.Http;

namespace Solqaryn.Infrastructure.Persistence;

public partial class AppDbContext : DbContext
{
    private readonly IPublicStoreCache? _publicStoreCache;
    private readonly IHttpContextAccessor? _http;
    private int? _publicInvoiceEmpresaId;
    internal int? ContabilidadEmpresaEscritura { get; set; }
    internal HashSet<object> ContabilidadAltasPendientes { get; } = new(ReferenceEqualityComparer.Instance);

    // Only internal verified authority, never the raw X-Empresa-Id header.
    public const string PublicStoreRegistryTenantItemKey = "SOLQARYN_PUBLIC_REGISTRY_EMPRESA_ID";
    public const string PublicStoreTenantItemKey = "SOLQARYN_QA_PUBLIC_STORE_EMPRESA_ID";
    private const string AuthorizedTenantItemKey = "SOLQARYN_AUTHORIZED_EMPRESA_ID";
    // Read-only lookups authenticated by a verified company membership. This
    // marker never participates in AuthorizedEmpresaId or write authorization.
    public const string AuthorizedCommercialReadEmpresaItemKey = "SOLQARYN_AUTHORIZED_EMPRESA_READ_ID";
    // API-created contexts without a request also fail closed. Explicitly constructed
    // maintenance/test contexts without an accessor remain available offline.
    public bool CommercialRequestRequiresTenant => _http is not null;
    private int? LeerEmpresaVerificada(string key)
    {
        var items = _http?.HttpContext?.Items;
        return items is not null && items.TryGetValue(key, out var value) && value is int id && id > 0 ? id : null;
    }
    public int? CommercialReadEmpresaId => LeerEmpresaVerificada(AuthorizedTenantItemKey) ??
        LeerEmpresaVerificada(AuthorizedCommercialReadEmpresaItemKey) ??
        LeerEmpresaVerificada(PublicStoreRegistryTenantItemKey) ?? LeerEmpresaVerificada(PublicStoreTenantItemKey) ?? _publicInvoiceEmpresaId;
    public int? AuthorizedEmpresaId => LeerEmpresaVerificada(AuthorizedTenantItemKey);
    // Sólo una dirección pública resuelta por el middleware puede leer campañas.
    public int? PublicStoreRegistryEmpresaId =>
        AuthorizedEmpresaId is null && LeerEmpresaVerificada(PublicStoreRegistryTenantItemKey) is int empresa &&
        CommercialReadEmpresaId == empresa ? empresa : null;
    public bool CommercialPrivateWriteAuthorized => AuthorizedEmpresaId.HasValue;
    private Cliente? _checkoutCliente;
    private bool _checkoutClienteNuevo;
    private PedidoVenta? _checkoutPedido;
    public int? PublicStoreEmpresaId =>
        AuthorizedEmpresaId is null && LeerEmpresaVerificada(PublicStoreTenantItemKey) is int empresa &&
        CommercialReadEmpresaId == empresa ? empresa : null;
    public int? PublicStoreCheckoutEmpresaId =>
        _http?.HttpContext is { } context && context.Request.Path == "/tienda/cuenta/pedidos/checkout" &&
        HttpMethods.IsPost(context.Request.Method) ? PublicStoreEmpresaId : null;
    public int? CommercialWriteEmpresaId => LeerEmpresaVerificada(AuthorizedTenantItemKey) ??
        (_http?.HttpContext?.Request.Path.StartsWithSegments("/tienda/cuenta/registrar") == true ?
            LeerEmpresaVerificada(PublicStoreTenantItemKey) :
            _checkoutCliente is not null ? PublicStoreCheckoutEmpresaId : null);

    // A verified storefront action may write only its specific new entity graph.
    // This does not establish administrative authorization or allow updates.
    public void AutorizarClienteCheckout(Cliente cliente, bool nuevo)
    {
        if (PublicStoreCheckoutEmpresaId is not > 0 || _checkoutCliente is not null ||
            (nuevo ? cliente.Id != 0 : cliente.Id <= 0))
            throw new ForbiddenAccessException("Autoridad de checkout inválida.");
        _checkoutCliente = cliente;
        _checkoutClienteNuevo = nuevo;
    }

    public void AutorizarPedidoCheckout(PedidoVenta pedido)
    {
        if (PublicStoreCheckoutEmpresaId is not > 0 || _checkoutCliente is null ||
            _checkoutPedido is not null || !ReferenceEquals(pedido.Cliente, _checkoutCliente) ||
            pedido.ClienteId != _checkoutCliente.Id || pedido.CotizacionId is not null ||
            !pedido.EsEditable || pedido.CostoEnvio is null ||
            pedido.IdempotencyKey is null || !pedido.IdempotencyKey.StartsWith("checkout-", StringComparison.Ordinal))
            throw new ForbiddenAccessException("Pedido de checkout no autorizado.");
        _checkoutPedido = pedido;
    }

    internal bool PermiteAltaComercialTienda(object entity)
    {
        if (_http?.HttpContext?.Request.Path.StartsWithSegments("/tienda/cuenta/registrar") == true)
            return entity is Cliente;
        return PublicStoreCheckoutEmpresaId is > 0 && _checkoutCliente is not null &&
            ((_checkoutClienteNuevo && ReferenceEquals(entity, _checkoutCliente)) ||
             (_checkoutPedido is not null && (ReferenceEquals(entity, _checkoutPedido) ||
                entity is PedidoVentaDetalle detalle && _checkoutPedido.Detalles.Any(x => ReferenceEquals(x, detalle)))));
    }
    internal void SetPublicInvoiceEmpresa(int empresaId) =>
        _publicInvoiceEmpresaId = empresaId > 0 ? empresaId : throw new ForbiddenAccessException("Empresa inválida.");

    public AppDbContext(
        DbContextOptions<AppDbContext> options,
        IPublicStoreCache? publicStoreCache = null,
        IHttpContextAccessor? httpContextAccessor = null) : base(options)
    {
        _publicStoreCache = publicStoreCache;
        _http = httpContextAccessor;
    }

    public DbSet<Producto> Productos => Set<Producto>();
    public DbSet<ProductoVariante> ProductoVariantes => Set<ProductoVariante>();
    public DbSet<ProductoImagen> ProductoImagenes => Set<ProductoImagen>();
    public DbSet<Categoria> Categorias => Set<Categoria>();
    public DbSet<CategoriaGaleria> CategoriasGalerias => Set<CategoriaGaleria>();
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
    public DbSet<UsuarioRolPlataforma> UsuarioRolesPlataforma => Set<UsuarioRolPlataforma>();
    public DbSet<RolPermisoRevisionPlataforma> RolPermisosRevisionPlataforma => Set<RolPermisoRevisionPlataforma>();
    public DbSet<ConversionIdentidadEmpresa> ConversionesIdentidadEmpresa => Set<ConversionIdentidadEmpresa>();
    public DbSet<SesionRevisionPlataforma> SesionesRevisionPlataforma => Set<SesionRevisionPlataforma>();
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
    public DbSet<PartidaTrazabilidadComercial> PartidasTrazabilidadComercial => Set<PartidaTrazabilidadComercial>();
    public DbSet<TransicionTrazabilidadComercial> TransicionesTrazabilidadComercial => Set<TransicionTrazabilidadComercial>();
    public DbSet<ReservaInventario> ReservasInventario => Set<ReservaInventario>();
    public DbSet<ReservaInventarioDetalle> ReservaInventarioDetalles => Set<ReservaInventarioDetalle>();
    public DbSet<MovimientoFinanciero> MovimientosFinancieros => Set<MovimientoFinanciero>();
    public DbSet<global::Solqaryn.Domain.Entities.Bancos.LiquidacionMonetariaRegistro> LiquidacionesMonetarias => Set<global::Solqaryn.Domain.Entities.Bancos.LiquidacionMonetariaRegistro>();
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
    public DbSet<TemaCalendario> TemaCalendarios => Set<TemaCalendario>();

    public DbSet<CargaMasiva> CargasMasivas => Set<CargaMasiva>();
    public DbSet<CargaMasivaError> CargaMasivaErrores => Set<CargaMasivaError>();
    public DbSet<DashboardKpiConfiguracion> DashboardKpiConfiguraciones => Set<DashboardKpiConfiguracion>();
    public DbSet<MensajeOutbox> MensajesOutbox => Set<MensajeOutbox>();
    public DbSet<FuenteCatalogoGeografico> FuentesCatalogoGeografico => Set<FuenteCatalogoGeografico>();
    public DbSet<RegionGeografica> RegionesGeograficas => Set<RegionGeografica>();
    public DbSet<Pais> Paises => Set<Pais>();
    public DbSet<PrefijoInternacional> PrefijosInternacionales => Set<PrefijoInternacional>();
    public DbSet<Idioma> Idiomas => Set<Idioma>();
    public DbSet<Moneda> Monedas => Set<Moneda>();
    public DbSet<MonedaEspecificacion> MonedaEspecificaciones => Set<MonedaEspecificacion>();
    public DbSet<ParTipoCambio> ParesTipoCambio => Set<ParTipoCambio>();
    public DbSet<TipoCambioReferencia> TiposCambioReferencia => Set<TipoCambioReferencia>();
    public DbSet<ZonaHoraria> ZonasHorarias => Set<ZonaHoraria>();
    public DbSet<PaisPrefijo> PaisPrefijos => Set<PaisPrefijo>();
    public DbSet<PaisIdioma> PaisIdiomas => Set<PaisIdioma>();
    public DbSet<PaisMoneda> PaisMonedas => Set<PaisMoneda>();
    public DbSet<PaisZonaHoraria> PaisZonasHorarias => Set<PaisZonaHoraria>();
    public DbSet<NivelDivisionAdministrativa> NivelesDivisionAdministrativa => Set<NivelDivisionAdministrativa>();
    public DbSet<DivisionAdministrativa> DivisionesAdministrativas => Set<DivisionAdministrativa>();
    public DbSet<LocalidadGeografica> LocalidadesGeograficas => Set<LocalidadGeografica>();
    public DbSet<TipoDocumentoPais> TiposDocumentoPais => Set<TipoDocumentoPais>();
    public DbSet<ReglaDocumentoPais> ReglasDocumentoPais => Set<ReglaDocumentoPais>();
    public DbSet<ReglaTelefonicaPais> ReglasTelefonicasPais => Set<ReglaTelefonicaPais>();
    public DbSet<RangoTelefonicoNacional> RangosTelefonicosNacionales => Set<RangoTelefonicoNacional>();


    // La galería privada sólo se muta mediante su repositorio transaccional;
    // no permitir writes EF directos que omitan versión, lock o auditoría.
    private void ExigirEscriturasGaleriaPorRepositorio()
    {
        if (ChangeTracker.Entries<SucursalGaleria>().Any(e =>
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
            throw new ForbiddenAccessException("Use la operación transaccional de galería de sucursal.");
    }

    private void ValidarEscriturasRespaldo()
    {
        if(!CommercialRequestRequiresTenant)return;
        foreach(var entry in ChangeTracker.Entries().Where(e=>(e.Entity is AgendaRespaldoEmpresa or TrabajoRespaldoEmpresa) && (e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)))
        {
            // HTTP empresarial sólo crea agenda/trabajo pendiente. El trabajador
            // de respaldo independiente posee el ciclo de ejecución y vencimiento.
            var owner=entry.Entity is AgendaRespaldoEmpresa agenda?agenda.EmpresaId:((TrabajoRespaldoEmpresa)entry.Entity).EmpresaId;
            if(AuthorizedEmpresaId is not int id||owner!=id||
               (entry.State!=EntityState.Added&&Convert.ToInt32(entry.Property("EmpresaId").OriginalValue)!=id)||
               entry.State==EntityState.Deleted||
               entry.Entity is TrabajoRespaldoEmpresa job&&(entry.State!=EntityState.Added||job.Estado!=EstadoRespaldoEmpresa.Pendiente))
                throw new ForbiddenAccessException("Operación de respaldo fuera de su autoridad.");
        }
    }

    private void ValidarEscriturasCajaFisica()
    {
        if (!CommercialRequestRequiresTenant) return;
        foreach(var e in ChangeTracker.Entries<global::Solqaryn.Domain.Entities.Cajas.Caja>()
            .Where(e=>e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            var owner=e.Property<int?>("EmpresaId");
            if(AuthorizedEmpresaId is not > 0 || owner.CurrentValue!=AuthorizedEmpresaId ||
                e.State==EntityState.Deleted ||
                (e.State!=EntityState.Added && owner.OriginalValue!=owner.CurrentValue))
                throw new ForbiddenAccessException("La caja no puede cambiar de empresa ni eliminarse físicamente.");
            var campos=new[]{"Codigo","SucursalId","AlmacenId","UbicacionAlmacenId","ResponsableUsuarioId"};
            var cambia=e.State==EntityState.Added || campos.Any(c=>!Equals(e.Property(c).CurrentValue,e.Property(c).OriginalValue));
            if(cambia && (!e.Entity.IdentidadFisicaCompleta ||
                (e.State!=EntityState.Added && e.Property(x=>x.SesionActivaId).OriginalValue.HasValue)))
                throw new ForbiddenAccessException("La asignación física de Caja exige identidad completa y ningún turno activo.");
        }
        foreach(var e in ChangeTracker.Entries<global::Solqaryn.Domain.Entities.Cajas.CajaSesion>()
            .Where(e=>e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            if(e.State==EntityState.Deleted)
                throw new ForbiddenAccessException("No se permite eliminar sesiones de caja físicamente.");
            var campos=new[]{"CodigoCajaApertura","SucursalAperturaId","AlmacenAperturaId","UbicacionAperturaId","ResponsableAperturaUsuarioId"};
            if(e.State==EntityState.Added)
            {
                if(campos.Any(c=>e.Property(c).CurrentValue is null))
                    throw new ForbiddenAccessException("La apertura de Caja debe conservar su identidad física acreditada.");
            }
            else if(!Equals(e.Property(x=>x.CajaId).OriginalValue,e.Property(x=>x.CajaId).CurrentValue) ||
                campos.Any(c=>!Equals(e.Property(c).CurrentValue,e.Property(c).OriginalValue)))
                throw new ForbiddenAccessException("No se permite reasignar la identidad histórica de una sesión de caja.");
        }
    }

    private void ValidarEscriturasCatalogoGeografico()
    {
        if (!CommercialRequestRequiresTenant) return;
        if (!ChangeTracker.Entries().Any(e =>
            (e.Entity is FuenteCatalogoGeografico or RegionGeografica or Pais or PrefijoInternacional
                or Idioma or Moneda or MonedaEspecificacion or ParTipoCambio or TipoCambioReferencia or ZonaHoraria or PaisPrefijo or PaisIdioma or PaisMoneda or PaisZonaHoraria
                or NivelDivisionAdministrativa or DivisionAdministrativa or LocalidadGeografica or ReglaTelefonicaPais or RangoTelefonicoNacional or TipoDocumentoPais or ReglaDocumentoPais
                or FuenteNormativaFiscal or PerfilFiscalRegional or ReglaImpuestoPerfilFiscal or ReglaDocumentoPerfilFiscal) &&
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)) return;
        var context = _http?.HttpContext;
        if (context is null || AuthorizedEmpresaId.HasValue ||
            !context.Items.TryGetValue("SOLQARYN_AUTHORIZED_PLATFORM", out var autorizado) ||
            autorizado is not true)
            throw new ForbiddenAccessException("El catálogo geográfico es de gestión exclusiva de plataforma.");
    }

    private readonly HashSet<object> _documentosEnOperacion = new(ReferenceEqualityComparer.Instance);
    internal IDisposable AutorizarMutacionDocumento(object entidad)
    {
        if(!_documentosEnOperacion.Add(entidad))throw new InvalidOperationException("Mutación documental anidada.");
        return new FinMutacionDocumento(_documentosEnOperacion,entidad);
    }
    private sealed class FinMutacionDocumento(HashSet<object> titulares,object titular):IDisposable
    { public void Dispose()=>titulares.Remove(titular); }

    private void ValidarDocumentosProtegidos()
    {
        // Contextos de fixture/mantenimiento explícitos no representan una API ni autorizan datos reales.
        if(!CommercialRequestRequiresTenant)return;
        foreach(var e in ChangeTracker.Entries().Where(x=>x.State is EntityState.Added or EntityState.Modified))
        {
            string? legado=e.Entity switch { Cliente=>nameof(Cliente.IdentidadORTN), Proveedor=>nameof(Proveedor.Documento),
                Empresa=>nameof(Empresa.Rtn),EmpresaConfiguracion=>nameof(EmpresaConfiguracion.RTN),Usuario=>null,_=>null };
            if(e.Entity is not (Cliente or Proveedor or Empresa or EmpresaConfiguracion or Usuario))continue;
            bool Cambio(string nombre)
            {
                var prop=e.Property(nombre);
                if(e.State==EntityState.Added)return prop.CurrentValue is not null;
                if(!prop.IsModified)return false;
                if(prop.CurrentValue is byte[] a&&prop.OriginalValue is byte[] b)return !a.AsSpan().SequenceEqual(b);
                return !Equals(prop.CurrentValue,prop.OriginalValue);
            }
            if(_documentosEnOperacion.Contains(e.Entity))
            {
                if(legado is not null&&e.Property(legado).CurrentValue is string valor&&!string.IsNullOrWhiteSpace(valor))
                    throw new BusinessRuleException("El documento protegido no puede coexistir con un valor histórico.");
                continue;
            }
            if((legado is not null&&Cambio(legado))||QaDocumentosPaisPhysicalContract.Campos.Any(Cambio))
                throw new BusinessRuleException("Gestiona los documentos mediante su país emisor y tipo; no se admite guardar valores sin protección.");
        }
    }

    private void ValidarEscriturasVitrina()
    {
        if (!CommercialRequestRequiresTenant) return;
        foreach(var e in ChangeTracker.Entries().Where(e=>e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            int? empresa=e.Entity switch {
                CampanaVitrina c => c.EmpresaId,
                CampanaVitrinaProducto p => p.EmpresaId,
                CampanaVitrinaCategoria c => c.EmpresaId,
                _ => null
            };
            if(empresa.HasValue && (empresa<=0 || AuthorizedEmpresaId!=empresa))
                throw new ForbiddenAccessException("Escritura de vitrina fuera del ámbito autorizado.");
        }
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        ValidarEscriturasVitrina();
        ExigirEscriturasGaleriaPorRepositorio();
        ValidarEscriturasRespaldo();
        ValidarEscriturasCajaFisica();
        ValidarEscriturasContactoRecuperacion();
        ValidarEscriturasIntentos();
        ValidarEscriturasMotorRecuperacion();
        ValidarEscriturasCatalogoGeografico();
        ValidarDireccionesGeograficas();
        ValidarLocalizacionesRegionales();
        ValidarPerfilesFiscales();
        ValidarDocumentosProtegidos();
        ValidarSeleccionMoneda();
        ValidarEscriturasLiquidacion();
        if (RequiereBloqueoMonetario())throw new InvalidOperationException("Las escrituras monetarias HTTP requieren SaveChangesAsync.");
        if (CommercialRequestRequiresTenant && ChangeTracker.Entries().Any(e =>
            (e.Entity is PoliticaCosteoInventario or CentroCosto or CreditoCliente or CategoriaGaleria or Almacen or UbicacionAlmacen or CargaMasivaError || ContabilidadAlcanceEstandar.Afecta(e.Entity) || QaCommercialOwnershipModel.OwnedTables.Any(t => t.Entity == e.Metadata.ClrType)) &&
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
            throw new InvalidOperationException("Las escrituras comerciales HTTP requieren SaveChangesAsync.");
        QaNotaCreditoClienteModel.ValidarEscrituras(this);
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default) =>
        SaveChangesAsync(true, cancellationToken);

    public override async Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        ValidarEscriturasVitrina();
        ExigirEscriturasGaleriaPorRepositorio();
        ValidarEscriturasRespaldo();
        ValidarEscriturasCajaFisica();
        ValidarEscriturasContactoRecuperacion();
        ValidarEscriturasIntentos();
        ValidarEscriturasMotorRecuperacion();
        ValidarEscriturasCatalogoGeografico();
        ValidarDireccionesGeograficas();
        ValidarLocalizacionesRegionales();
        ValidarPerfilesFiscales();
        ValidarDocumentosProtegidos();
        ValidarSeleccionMoneda();
        ValidarEscriturasLiquidacion();
        // Share the same config row lock as selection, until the write commits.
        await using var monedaTx = RequiereBloqueoMonetario()&&Database.IsRelational()&&Database.CurrentTransaction is null
            ? await Database.BeginTransactionAsync(cancellationToken) : null;
        await VerificarMonedaOperacionAsync(cancellationToken);
        await ContabilidadAlcanceEstandar.ValidateWritesAsync(this, cancellationToken);
        await ValidateCentroCostoWritesAsync(cancellationToken);
        await ValidateCreditoClienteWritesAsync(cancellationToken);
        await QaCosteoOwnership.ValidateWritesAsync(this, cancellationToken);
        await QaCommercialOwnershipModel.ValidateWritesAsync(this, cancellationToken);
        var cacheSegments = DetectarInvalidacionesStorefront();

        await ValidarAislamientoComercialVentasAsync(cancellationToken);
        await PrepararValorizacionComprasAsync(cancellationToken);
        await QaCommercialOwnershipModel.ValidateWritesAsync(this, cancellationToken);
        QaNotaCreditoClienteModel.ValidarEscrituras(this);
        var guardados = await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
        if(monedaTx is not null)await monedaTx.CommitAsync(cancellationToken);
        _seleccionesMoneda.Clear();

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
                case ConfigEmpresa:
                case ConfiguracionWhatsAppEmpresa:
                    segments.Add(PublicStoreCacheSegments.Identity);
                    break;

                case TemaVisual:
                    segments.Add(PublicStoreCacheSegments.Theme);
                    break;

                case CategoriaGaleria:
                    segments.Add(PublicStoreCacheSegments.Categories);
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
                case Almacen:
                case UbicacionAlmacen:
                case Sucursal:
                case ReservaInventario:
                case ReservaInventarioDetalle:
                case Color:
                case Talla:
                case Marca:
                case Modelo:
                case Descuento:
                case DescuentoProducto:
                case DescuentoCategoria:
                case DescuentoCliente:
                case DescuentoRol:
                case HistorialUsoDescuento:
                    segments.Add(PublicStoreCacheSegments.Products);
                    segments.Add(PublicStoreCacheSegments.Featured);
                    break;
            }
        }

        return segments;
    }

    private async Task ValidarAislamientoComercialVentasAsync(CancellationToken cancellationToken)
    {
        var productoIds = ChangeTracker.Entries<VentaDetalle>()
            .Where(e => e.State is EntityState.Added or EntityState.Modified)
            .Select(e => e.Entity.ProductoId)
            .Where(id => id > 0)
            .ToHashSet();

        var ventasConfirmandose = ChangeTracker.Entries<Venta>()
            .Where(e => e.State == EntityState.Modified &&
                        e.OriginalValues.GetValue<EstadoDocumento>(nameof(Venta.Estado)) == EstadoDocumento.Borrador &&
                        e.Entity.Estado == EstadoDocumento.Confirmada)
            .Select(e => e.Entity.Id)
            .Where(id => id > 0)
            .ToList();

        if (ventasConfirmandose.Count > 0)
        {
            var idsPersistidos = await VentaDetalles
                .AsNoTracking()
                .Where(d => ventasConfirmandose.Contains(d.VentaId))
                .Select(d => d.ProductoId)
                .Distinct()
                .ToListAsync(cancellationToken);
            productoIds.UnionWith(idsPersistidos);
        }

        if (productoIds.Count == 0)
            return;

        var productosRastreados = ChangeTracker.Entries<Producto>()
            .Where(e => productoIds.Contains(e.Entity.Id))
            .Select(e => e.Entity)
            .ToList();

        var insumoRastreado = productosRastreados
            .FirstOrDefault(p => p.TipoInventario == TipoInventario.InsumoAdministrativo);
        if (insumoRastreado is not null)
        {
            throw new BusinessRuleException(
                $"El producto '{insumoRastreado.Nombre}' es un insumo administrativo y no puede venderse ni facturarse.");
        }

        var idsRastreados = productosRastreados.Select(p => p.Id).ToHashSet();
        var idsPorConsultar = productoIds.Where(id => !idsRastreados.Contains(id)).ToList();
        if (idsPorConsultar.Count == 0)
            return;

        var insumoPersistido = await Productos
            .IgnoreQueryFilters(new[] { QaCommercialOwnershipV1.SoftDeleteFilter })
            .AsNoTracking()
            .Where(p => idsPorConsultar.Contains(p.Id) &&
                        p.TipoInventario == TipoInventario.InsumoAdministrativo)
            .Select(p => new { p.Id, p.Nombre })
            .FirstOrDefaultAsync(cancellationToken);

        if (insumoPersistido is not null)
        {
            throw new BusinessRuleException(
                $"El producto '{insumoPersistido.Nombre}' es un insumo administrativo y no puede venderse ni facturarse.");
        }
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

    private async Task ValidateCentroCostoWritesAsync(CancellationToken cancellationToken)
    {
        if (!CommercialRequestRequiresTenant) return;
        foreach (var entry in ChangeTracker.Entries<CentroCosto>().Where(e =>
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToArray())
        {
            var owner = AuthorizedEmpresaId ?? throw new ForbiddenAccessException("Centro de costo sin empresa autorizada.");
            if (entry.State == EntityState.Deleted)
                throw new ForbiddenAccessException("La eliminación física de centros de costo no está autorizada.");
            var entity = entry.Entity;
            if (!Enum.IsDefined(entity.Tipo) || !entity.TieneAsociacionValida())
                throw new ForbiddenAccessException("Asociación de centro de costo inválida.");
            var changedAssociation = true;
            if (entry.State == EntityState.Added)
            {
                if (entity.EmpresaId.HasValue && entity.EmpresaId != owner)
                    throw new ForbiddenAccessException("Empresa de centro de costo inválida.");
                entity.EmpresaId = owner;
            }
            else
            {
                var persisted = await entry.GetDatabaseValuesAsync(cancellationToken);
                if (persisted is null || (int?)persisted[nameof(CentroCosto.EmpresaId)] != owner || entity.EmpresaId != owner)
                    throw new ForbiddenAccessException("Centro de costo fuera de la empresa autorizada.");
                changedAssociation = !Equals(persisted[nameof(CentroCosto.SucursalId)], entity.SucursalId) ||
                    !Equals(persisted[nameof(CentroCosto.Tipo)], entity.Tipo);
                entry.Property(x => x.EmpresaId).OriginalValue = owner;
                entry.Property(x => x.EmpresaId).IsModified = false;
            }
            if (entity.SucursalId is int branchId && !await Set<Sucursal>().IgnoreQueryFilters().AnyAsync(s =>
                s.Id == branchId && s.EmpresaId == owner && (!changedAssociation || !s.Eliminado), cancellationToken))
                throw new ForbiddenAccessException("Sucursal fuera de la empresa autorizada.");
        }
    }

    // Credit policies inherit immutable ownership from their persisted customer.
    // Public storefront or commercial read-only authority never grants access.
    private async Task ValidateCreditoClienteWritesAsync(CancellationToken ct)
    {
        if (!CommercialRequestRequiresTenant) return;
        foreach (var entry in ChangeTracker.Entries<CreditoCliente>().Where(e =>
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToArray())
        {
            var owner = AuthorizedEmpresaId ?? throw new ForbiddenAccessException("El crédito requiere autoridad empresarial privada.");
            if (entry.State == EntityState.Deleted)
                throw new ForbiddenAccessException("No se permite eliminar físicamente una política de crédito por HTTP.");
            var clienteId = entry.Entity.ClienteId;
            if (clienteId <= 0)
                throw new ForbiddenAccessException("Cliente de crédito inválido.");
            if (entry.State == EntityState.Modified)
            {
                var persisted = await entry.GetDatabaseValuesAsync(ct);
                if (persisted is null || persisted[nameof(CreditoCliente.ClienteId)] is not int persistedCliente ||
                    persistedCliente != clienteId)
                    throw new ForbiddenAccessException("No se permite reasignar el cliente de una política de crédito.");
                entry.Property(x => x.ClienteId).OriginalValue = persistedCliente;
                entry.Property(x => x.ClienteId).IsModified = false;
            }
            if (!await Set<Cliente>().IgnoreQueryFilters().AsNoTracking().AnyAsync(c =>
                c.Id == clienteId && EF.Property<int?>(c, "EmpresaId") == owner, ct))
                throw new ForbiddenAccessException("La política de crédito no pertenece a la empresa autorizada.");
        }
    }

    private void ConfigurePrivatePurchaseDocumentScope(ModelBuilder modelBuilder)
    {
        const string filter = "PrivatePurchaseTenant";

        // Purchase descendants inherit ownership through their required documents.
        // An HTTP context without verified private authority must see no documents.
        modelBuilder.Entity<FacturaProveedor>().HasQueryFilter(filter, f =>
            !CommercialRequestRequiresTenant || (AuthorizedEmpresaId.HasValue &&
                Set<OrdenCompra>().Any(o => o.Id == f.OrdenCompraId &&
                    o.ProveedorId == f.ProveedorId &&
                    EF.Property<int?>(o, "EmpresaId") == AuthorizedEmpresaId)));

        modelBuilder.Entity<DevolucionProveedor>().HasQueryFilter(filter, d =>
            !CommercialRequestRequiresTenant || (AuthorizedEmpresaId.HasValue &&
                Set<FacturaProveedor>().Any(f => f.Id == d.FacturaProveedorId &&
                    f.OrdenCompraId == d.OrdenCompraId && f.ProveedorId == d.ProveedorId) &&
                Set<RecepcionCompra>().Any(r => r.Id == d.RecepcionCompraId &&
                    r.OrdenCompraId == d.OrdenCompraId &&
                    EF.Property<int?>(r, "EmpresaId") == AuthorizedEmpresaId)));

        modelBuilder.Entity<NotaCreditoProveedor>().HasQueryFilter(filter, n =>
            !CommercialRequestRequiresTenant || (AuthorizedEmpresaId.HasValue &&
                Set<FacturaProveedor>().Any(f => f.Id == n.FacturaProveedorId &&
                    f.ProveedorId == n.ProveedorId) &&
                (!n.DevolucionProveedorId.HasValue || Set<DevolucionProveedor>().Any(d =>
                    d.Id == n.DevolucionProveedorId && d.FacturaProveedorId == n.FacturaProveedorId))));

        modelBuilder.Entity<EvaluacionProveedor>().HasQueryFilter(filter, e =>
            !CommercialRequestRequiresTenant || (AuthorizedEmpresaId.HasValue &&
                Set<OrdenCompra>().Any(o => o.Id == e.OrdenCompraId &&
                    o.ProveedorId == e.ProveedorId &&
                    EF.Property<int?>(o, "EmpresaId") == AuthorizedEmpresaId) &&
                Set<RecepcionCompra>().Any(r => r.Id == e.RecepcionCompraId &&
                    r.OrdenCompraId == e.OrdenCompraId &&
                    EF.Property<int?>(r, "EmpresaId") == AuthorizedEmpresaId)));

        modelBuilder.Entity<CuentaPorPagar>().HasQueryFilter(filter, c =>
            !CommercialRequestRequiresTenant || (AuthorizedEmpresaId.HasValue &&
                Set<FacturaProveedor>().Any(f => f.Id == c.FacturaProveedorId &&
                    f.ProveedorId == c.ProveedorId)));
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
        modelBuilder.Entity<global::Solqaryn.Domain.Entities.Bancos.LiquidacionMonetariaRegistro>()
            .HasQueryFilter("LiquidacionPrivada",r=>AuthorizedEmpresaId.HasValue&&AuthorizedEmpresaId==r.EmpresaId);
        modelBuilder.Entity<CampanaVitrina>().HasQueryFilter("VitrinaTenant", x=>!CommercialRequestRequiresTenant || AuthorizedEmpresaId==x.EmpresaId);
        modelBuilder.Entity<CampanaVitrinaProducto>().HasQueryFilter("VitrinaTenant", x=>!CommercialRequestRequiresTenant || AuthorizedEmpresaId==x.EmpresaId);
        modelBuilder.Entity<CampanaVitrinaCategoria>().HasQueryFilter("VitrinaTenant", x=>!CommercialRequestRequiresTenant || AuthorizedEmpresaId==x.EmpresaId);
        TelefonoContactoModel.Configure(modelBuilder);
        ConfigurarFiltrosRecuperacion(modelBuilder);
        ConfigurarFiltrosIntentos(modelBuilder);
        ConfigurarFiltrosMotorRecuperacion(modelBuilder);
        modelBuilder.Entity<AgendaRespaldoEmpresa>().HasQueryFilter("BackupPrivateTenant",x=>!CommercialRequestRequiresTenant||AuthorizedEmpresaId.HasValue&&x.EmpresaId==AuthorizedEmpresaId);
        modelBuilder.Entity<TrabajoRespaldoEmpresa>().HasQueryFilter("BackupPrivateTenant",x=>!CommercialRequestRequiresTenant||AuthorizedEmpresaId.HasValue&&x.EmpresaId==AuthorizedEmpresaId);
        var cajaTesoreria=modelBuilder.Entity<global::Solqaryn.Domain.Entities.Cajas.Caja>();
        cajaTesoreria.Property<int?>("EmpresaId");
        cajaTesoreria.HasIndex("EmpresaId").HasDatabaseName("IX_Cajas_Tesoreria_EmpresaId");
        cajaTesoreria.HasOne<Empresa>().WithMany().HasForeignKey("EmpresaId").OnDelete(DeleteBehavior.Restrict);
        cajaTesoreria.HasQueryFilter("CajaTesoreriaTenant", c => !CommercialRequestRequiresTenant ||
            AuthorizedEmpresaId.HasValue && EF.Property<int?>(c,"EmpresaId")==AuthorizedEmpresaId);
        modelBuilder.Entity<global::Solqaryn.Domain.Entities.Cajas.CajaSesion>()
            .HasQueryFilter("CajaSesionTesoreriaTenant", s => !CommercialRequestRequiresTenant ||
                AuthorizedEmpresaId.HasValue && EF.Property<int?>(s.Caja,"EmpresaId")==AuthorizedEmpresaId);
        modelBuilder.Entity<global::Solqaryn.Domain.Entities.Cajas.CajaMovimiento>()
            .HasQueryFilter("CajaMovimientoTesoreriaTenant", m => !CommercialRequestRequiresTenant ||
                AuthorizedEmpresaId.HasValue && EF.Property<int?>(m.Sesion.Caja,"EmpresaId")==AuthorizedEmpresaId);

        modelBuilder.Entity<PartidaTrazabilidadComercial>().HasQueryFilter("PrivateCustodiaTenant", p =>
            AuthorizedEmpresaId.HasValue && p.EmpresaId == AuthorizedEmpresaId.Value);
        modelBuilder.Entity<TransicionTrazabilidadComercial>().HasQueryFilter("PrivateCustodiaTenant", t =>
            AuthorizedEmpresaId.HasValue && t.EmpresaId == AuthorizedEmpresaId.Value);
        QaCommercialOwnershipModel.Configure(modelBuilder, this);
        QaHistorialCategoriaPhysicalContract.Configure(modelBuilder);
        modelBuilder.Entity<Venta>().HasIndex("EmpresaId",nameof(Venta.Estado),nameof(Venta.FechaConfirmacion),nameof(Venta.Id))
            .HasDatabaseName("IX_Ventas_QaRankingConfirmacion");
        // El índice documental usa la propiedad sombra EmpresaId declarada por el modelo de propiedad comercial.
        DocumentoContactoModel.Configure(modelBuilder);
        MonedaBaseModel.Configure(modelBuilder);
        DireccionNormalizadaModel.Configure(modelBuilder);
        LocalizacionRegionalModel.Configure(modelBuilder);
        FiscalRegionalModel.Configure(modelBuilder,Database.ProviderName=="Microsoft.EntityFrameworkCore.Sqlite");
        QaNotaCreditoClienteModel.Configure(modelBuilder, this);
        modelBuilder.Entity<PoliticaCosteoInventario>().HasQueryFilter("PrivateCosteoTenant", p =>
            !CommercialRequestRequiresTenant || (AuthorizedEmpresaId.HasValue && p.EmpresaId == AuthorizedEmpresaId && p.EmpresaConfiguracionId == null));
        ContabilidadAlcanceEstandar.Configure(modelBuilder, this);
        ConfigurePrivatePurchaseDocumentScope(modelBuilder);
        modelBuilder.Entity<CreditoCliente>().HasQueryFilter("PrivateCreditTenant", c =>
            !CommercialRequestRequiresTenant || (AuthorizedEmpresaId.HasValue &&
                Set<Cliente>().Any(cli => cli.Id == c.ClienteId &&
                    EF.Property<int?>(cli, "EmpresaId") == AuthorizedEmpresaId)));
        // A visible branch must also belong to the authorized company. Preserve
        // owned historical centers whose soft-deleted branch is no longer visible;
        // the physical owner FK and write validator protect those associations.
        modelBuilder.Entity<CentroCosto>().HasQueryFilter(c => !c.Eliminado &&
            (!CommercialRequestRequiresTenant || (AuthorizedEmpresaId.HasValue &&
                c.EmpresaId == AuthorizedEmpresaId &&
                (!c.SucursalId.HasValue || !Set<Sucursal>().Any(s =>
                    s.Id == c.SucursalId.Value &&
                    (!s.EmpresaId.HasValue || s.EmpresaId != AuthorizedEmpresaId))))));
        // SQLite se utiliza en pruebas relacionales; sus funciones JSON y la
        // representación del tipo array difieren de MySQL. Conservar el mismo
        // límite y validación de forma, sin alterar el CHECK ni la migración V8 de Oracle.
        if (Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite")
            modelBuilder.Entity<SucursalGaleria>().ToTable("SucursalesGalerias", t =>
                t.HasCheckConstraint("CK_SucursalesGalerias_Estado",
                    "length(`Version`) = 32 AND (CASE WHEN json_valid(`ImagenesJson`) = 1 AND json_valid(`PendientesRetiroJson`) = 1 THEN json_type(`ImagenesJson`) = 'array' AND json_array_length(`ImagenesJson`) <= 5 AND json_type(`PendientesRetiroJson`) = 'array' AND json_array_length(`PendientesRetiroJson`) <= 50 ELSE 0 END)"));
        // El mismo código ISO ASCII mayúsculo en el motor relacional de pruebas.
        // No altera las expresiones ASCII() de MySQL, su migración ni la restricción.
        if (Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite")
            modelBuilder.Entity<Pais>().ToTable("Paises", t =>
            {
                t.HasCheckConstraint("CK_Paises_Iso2", "length(`IsoAlfa2`) = 2 AND `IsoAlfa2` GLOB '[A-Z][A-Z]'");
                t.HasCheckConstraint("CK_Paises_Iso3", "length(`IsoAlfa3`) = 3 AND `IsoAlfa3` GLOB '[A-Z][A-Z][A-Z]'");
            });
        if (Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite")
        {
            modelBuilder.Entity<DivisionAdministrativa>().Property(x=>x.CodigoNormalizado).UseCollation("BINARY");
            modelBuilder.Entity<DivisionAdministrativa>().Property(x=>x.NombreNormalizado).UseCollation("BINARY");
            modelBuilder.Entity<LocalidadGeografica>().Property(x=>x.CodigoNormalizado).UseCollation("BINARY");
            modelBuilder.Entity<LocalidadGeografica>().Property(x=>x.NombreNormalizado).UseCollation("BINARY");
            modelBuilder.Entity<DivisionAdministrativa>().ToTable("DivisionesAdministrativas",t =>
                t.HasCheckConstraint("CK_Division_SinPadrePropio","`PadreId` IS NULL OR `PadreId` <> `Id`"));
        }
        // La autoridad pública de tienda y el contexto de lectura comercial
        // nunca autorizan fotografías privadas de sucursales.
        modelBuilder.Entity<SucursalGaleria>().HasQueryFilter(g => AuthorizedEmpresaId.HasValue &&
            g.EmpresaId == AuthorizedEmpresaId && Set<Sucursal>().Any(s =>
                s.Id == g.SucursalId && s.EmpresaId == g.EmpresaId && !s.Eliminado));
        base.OnModelCreating(modelBuilder);

        modelBuilder.HasAnnotation(RelationalAnnotationNames.MaxIdentifierLength, 64);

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
