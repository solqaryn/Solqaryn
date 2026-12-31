using MySql.EntityFrameworkCore.Extensions;
using System.IO.Compression;
using System.Net;
using System.Text;
using System.Threading.RateLimiting;
using FluentValidation;
using Solqaryn.API.Configuration;
using Solqaryn.API.Middleware;
using Solqaryn.API.Observability;
using Solqaryn.API.Services;
using Solqaryn.Application.Common;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Interfaces.Services;
using Solqaryn.Application.Services;
using Solqaryn.Application.Validators;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Solqaryn.Infrastructure.Services.Media;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using Microsoft.Net.Http.Headers;

if (args is ["--qa-recuperacion-sms-worker"])
{
    await RecuperacionSmsHost.EjecutarQaAsync();
    return;
}
if (args is ["--qa-recuperacion-whatsapp-worker"])
{
    await RecuperacionWhatsAppHost.EjecutarQaAsync();
    return;
}
if (args is ["--qa-recuperacion-correo-worker"])
{
    await RecuperacionCorreoHost.EjecutarQaAsync();
    return;
}
var builder = WebApplication.CreateBuilder(args);
var port = Environment.GetEnvironmentVariable("PORT");
var isRender = string.Equals(Environment.GetEnvironmentVariable("RENDER"), "true", StringComparison.OrdinalIgnoreCase);
var isVps = builder.Configuration["TiendaPublicacion:ProveedorHosting"]=="hostinger-vps";
if(isVps&&(isRender||!builder.Environment.IsStaging()||Environment.GetEnvironmentVariable("SOLQARYN_ENV")!="QA"))throw new InvalidOperationException("Hostinger sólo autorizado para candidato QA configurado.");
var useR2 = builder.Configuration["MediaStorage:Provider"]=="r2";
var renderSharedQa = isRender && R2QaRuntimeBinding.IsSharedRenderQa(builder.Configuration);
if(isRender && builder.Environment.IsStaging() && !renderSharedQa)
    throw new InvalidOperationException("Render QA requiere la base activa compartida y R2 privado.");
if(useR2 && (!(isVps || renderSharedQa) || builder.Configuration["MediaStorage:Environment"]!="qa"))
    throw new InvalidOperationException("R2 sólo autorizado en QA Hostinger o Render QA compartido.");
RenderEnvironmentContractSnapshot? renderEnvironmentContract = null;
if (isRender) renderEnvironmentContract = RenderEnvironmentContractGuard.ValidateProcessEnvironment(builder.Environment.EnvironmentName);
if (!string.IsNullOrWhiteSpace(port)) builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
builder.Services.AddControllers(options =>
{
    options.Filters.Add<Solqaryn.API.Filters.MedirRendimientoBusquedaFilter>();
    options.Filters.Add<Solqaryn.API.Filters.FluentValidationActionFilter>();
    if(useR2)options.Filters.Add<Solqaryn.API.Filters.R2VisualResultFilter>();
});
builder.Services.Configure<FormOptions>(options => options.MultipartBodyLengthLimit = 30 * 1024 * 1024);
builder.Services.AddValidatorsFromAssemblyContaining<CreateProductoValidator>();
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection") ?? throw new InvalidOperationException("ConnectionStrings:DefaultConnection no configurado.");
if (isRender) EnvironmentDatabaseGuard.ValidateRenderBinding(builder.Environment.EnvironmentName, connectionString);
IPAddress? proxyVps=null;
if(isVps)
{
    var mysql=new MySql.Data.MySqlClient.MySqlConnectionStringBuilder(connectionString);
    if(mysql.Database!="solqaryn_qa"||mysql.Server!="mysql"||mysql.SslMode!=MySql.Data.MySqlClient.MySqlSslMode.VerifyFull||mysql.AllowLoadLocalInfile||string.Equals(mysql.UserID,"root",StringComparison.OrdinalIgnoreCase))throw new InvalidOperationException("Conexión privada QA Hostinger no autorizada.");
    if(!IPAddress.TryParse(builder.Configuration["TiendaPublicacion:VpsGatewayIp"],out proxyVps)||proxyVps.AddressFamily!=System.Net.Sockets.AddressFamily.InterNetwork||!proxyVps.ToString().StartsWith("172.29.20.",StringComparison.Ordinal))throw new InvalidOperationException("Gateway QA no autorizado.");
}
builder.Services.AddHttpContextAccessor();
builder.Services.AddMemoryCache();
builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
    options.MimeTypes = ResponseCompressionDefaults.MimeTypes.Concat(new[]
    {
        "application/json",
        "application/problem+json"
    });
});
builder.Services.Configure<BrotliCompressionProviderOptions>(options => options.Level = CompressionLevel.Fastest);
builder.Services.Configure<GzipCompressionProviderOptions>(options => options.Level = CompressionLevel.Fastest);
builder.Services.AddSingleton<IPublicStoreCache, PublicStoreMemoryCache>();
builder.Services.AddScoped<IPublicStoreTenantKeyProvider, PublicStoreTenantKeyProvider>();
builder.Services.AddSingleton<DbQueryTimingInterceptor>();
builder.Services.AddDbContext<AppDbContext>((serviceProvider, options) =>
    options
        .UseMySQL(connectionString, mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
        .AddInterceptors(serviceProvider.GetRequiredService<DbQueryTimingInterceptor>()));
builder.Services.Configure<ObservabilityOptions>(builder.Configuration.GetSection("Observability"));
builder.Services.AddSingleton<RequestObservability>();
builder.Services.AddScoped<ICurrentUserService, CurrentUserService>();
builder.Services.AddScoped<IUsuarioScopeService, UsuarioScopeService>();
builder.Services.AddScoped<IMensajeOutboxRepository, MensajeOutboxRepository>();
builder.Services.AddScoped<IMensajeOutboxService, MensajeOutboxService>();
builder.Services.AddScoped<IEmpresaRepository, EmpresaRepository>();
builder.Services.AddScoped<IProductoRepository, ProductoRepository>();
builder.Services.AddScoped<IProductoCatalogoPublicoRepository, ProductoCatalogoPublicoRepository>();
builder.Services.AddScoped<IProductoVarianteRepository, ProductoVarianteRepository>();
builder.Services.AddScoped<ICategoriaRepository, CategoriaRepository>();
builder.Services.AddScoped<ISucursalRepository, SucursalRepository>();
builder.Services.AddScoped<ISucursalGaleriaRepository, SucursalGaleriaRepository>();
if(!useR2) builder.Services.AddScoped<ISucursalGaleriaStorage>(sp => new CloudinarySucursalGaleriaStorage(sp.GetRequiredService<IConfiguration>()));
builder.Services.AddScoped<ISucursalGaleriaService, SucursalGaleriaService>();
// QA-only registry gallery routes resolve these lazily after flag and tenant checks.
builder.Services.AddScoped<IRegistroGaleriaPropiedad, RegistroGaleriaPropiedad>();
builder.Services.AddScoped<IRegistroGaleriaRepository, RegistroGaleriaRepository>();
if(!useR2) builder.Services.AddScoped<IRegistroGaleriaStorage>(sp => new CloudinaryRegistroGaleriaStorage(sp.GetRequiredService<IConfiguration>()));
builder.Services.AddScoped<IRegistroGaleriaService, RegistroGaleriaService>();
builder.Services.AddScoped<IHistorialComercialRepository, HistorialComercialRepository>();
builder.Services.AddScoped<HistorialComercialService>();
builder.Services.AddScoped<ICentroCostoRepository, CentroCostoRepository>();
builder.Services.AddScoped<IAlmacenRepository, AlmacenRepository>();
builder.Services.AddScoped<IUbicacionAlmacenRepository, UbicacionAlmacenRepository>();
builder.Services.AddScoped<IExistenciaVarianteRepository, ExistenciaVarianteRepository>();
builder.Services.AddScoped<IConteoInventarioRepository, ConteoInventarioRepository>();
builder.Services.AddScoped<ITransferenciaInventarioRepository, TransferenciaInventarioRepository>();
builder.Services.AddScoped<ISolicitudCompraRepository, SolicitudCompraRepository>();
builder.Services.AddScoped<IOrdenCompraRepository, OrdenCompraRepository>();
builder.Services.AddScoped<IRecepcionCompraRepository, RecepcionCompraRepository>();
builder.Services.AddScoped<IFacturaProveedorRepository, FacturaProveedorRepository>();
builder.Services.AddScoped<IDevolucionProveedorRepository, DevolucionProveedorRepository>();
builder.Services.AddScoped<IReservaInventarioRepository, ReservaInventarioRepository>();
builder.Services.AddScoped<IDevolucionClienteRepository, DevolucionClienteRepository>();
builder.Services.AddScoped<ICreditoClienteRepository, CreditoClienteRepository>();
builder.Services.AddScoped<INotaCreditoClienteRepository, NotaCreditoClienteRepository>();
builder.Services.AddScoped<IPreparacionPedidoVentaRepository, PreparacionPedidoVentaRepository>();
builder.Services.AddScoped<ITrazabilidadInventarioRepository, TrazabilidadInventarioRepository>();
builder.Services.AddScoped<ILoteExpedienteRepository,LoteExpedienteRepository>();
builder.Services.AddScoped<ITransferenciaSerieCustodia, TransferenciaSerieCustodia>();
builder.Services.AddScoped<ISerieExpedienteRepository,SerieExpedienteRepository>();
builder.Services.AddScoped<IPoliticaCosteoInventarioRepository, PoliticaCosteoInventarioRepository>();
builder.Services.AddScoped<ICatalogoProductoRepository, CatalogoProductoRepository>();
builder.Services.AddScoped<IProveedorRepository, ProveedorRepository>();
builder.Services.AddScoped<IClienteRepository, ClienteRepository>();
builder.Services.AddScoped<ICotizacionRepository, CotizacionRepository>();
builder.Services.AddScoped<IPedidoVentaRepository, PedidoVentaRepository>();
builder.Services.AddScoped<ITipoClienteRepository, TipoClienteRepository>();
builder.Services.AddScoped<IConsumoInsumoRepository, ConsumoInsumoRepository>();
builder.Services.AddScoped<IAjusteInventarioRepository, AjusteInventarioRepository>();
builder.Services.AddScoped<IAuditoriaRepository, AuditoriaRepository>();
builder.Services.AddScoped<IRolPermisoRepository, RolPermisoRepository>();
builder.Services.AddScoped<IRolRepository, RolRepository>();
builder.Services.AddScoped<IRolService, RolService>();
builder.Services.AddScoped<IPermisoRepository, PermisoRepository>();
builder.Services.AddScoped<IPermisoCatalogoService, PermisoCatalogoService>();
builder.Services.AddScoped<IDescuentoRepository, DescuentoRepository>();
builder.Services.AddScoped<IDescuentoService, DescuentoService>();
builder.Services.AddScoped<IPromocionPublicaService, PromocionPublicaService>();
builder.Services.AddScoped<ICheckoutTiendaService, CheckoutTiendaService>();
builder.Services.AddScoped<ICatalogoPublicoService, CatalogoPublicoService>();
builder.Services.AddScoped<IWhatsAppPublicoService, WhatsAppPublicoService>();
builder.Services.AddScoped<ITiendaBootstrapService, TiendaBootstrapService>();
builder.Services.AddScoped<IImpuestoRepository, ImpuestoRepository>();
builder.Services.AddScoped<IImpuestoService, ImpuestoService>();
builder.Services.AddScoped<ICostoEnvioRepository, CostoEnvioRepository>();
builder.Services.AddScoped<ICostoEnvioService, CostoEnvioService>();
builder.Services.AddScoped<ICalculoService, CalculoService>();
builder.Services.AddScoped<IPerfilService, PerfilService>();
builder.Services.AddScoped<IIntentosAccesoService,IntentosAccesoService>();
// El opt-in de ensayo es excepcional y sólo en el Render QA compartido acreditado.
builder.Services.AddMotorRecuperacion(builder.Configuration,builder.Environment.IsStaging()&&renderSharedQa);
builder.Services.AddScoped<IPoliticaIntentosService,PoliticaIntentosService>();
builder.Services.AddScoped<ContactoRecuperacionService>();
builder.Services.AddScoped<IContactoRecuperacionPersonalService>(sp=>sp.GetRequiredService<ContactoRecuperacionService>());
builder.Services.AddScoped<IContactoRecuperacionClienteService>(sp=>sp.GetRequiredService<ContactoRecuperacionService>());
builder.Services.AddSingleton<ContactoRecuperacionClaves>();
builder.Services.RegistrarVerificacionContactoCorreoQa(builder.Configuration,builder.Environment.IsStaging()&&renderSharedQa);
if(!useR2) builder.Services.AddScoped<IPerfilImagenStorageService, CloudinaryPerfilImagenStorageService>();
builder.Services.AddScoped<IUsuarioRepository, UsuarioRepository>();
builder.Services.AddScoped<IEmpresaService, EmpresaService>();
builder.Services.AddScoped<IProductoService, ProductoService>();
builder.Services.AddScoped<IProductoVarianteService, ProductoVarianteService>();
builder.Services.AddScoped<IProductoVarianteImagenService, ProductoVarianteImagenService>();
builder.Services.AddScoped<IProductoEscanerService, ProductoEscanerService>();
builder.Services.AddScoped<ICategoriaService, CategoriaService>();
builder.Services.AddScoped<ICategoriaGaleriaRepository, CategoriaGaleriaRepository>();
builder.Services.AddScoped<ICategoriaGaleriaService, CategoriaGaleriaService>();
builder.Services.AddScoped<ISucursalService, SucursalService>();
builder.Services.AddScoped<ICentroCostoService, CentroCostoService>();
builder.Services.AddScoped<IAlmacenService, AlmacenService>();
builder.Services.AddScoped<IUbicacionAlmacenService, UbicacionAlmacenService>();
builder.Services.AddScoped<IExistenciaVarianteService, ExistenciaVarianteService>();
builder.Services.AddScoped<IInventarioPublicoService, InventarioPublicoService>();
builder.Services.AddScoped<IConteoInventarioService, ConteoInventarioService>();
builder.Services.AddScoped<IExistenciaVarianteConcurrencyService, ExistenciaVarianteConcurrencyService>();
builder.Services.AddScoped<AjusteInventarioExistenciaCutoverService>();
builder.Services.AddScoped<TransferenciaInventarioExistenciaService>();
builder.Services.AddScoped<RecepcionCompraExistenciaMaterializador>();
builder.Services.AddScoped<ITransferenciaInventarioMovimientoService, TransferenciaInventarioMovimientoService>();
builder.Services.AddScoped<ITransferenciaCosteo, CosteoTransferenciaInventario>();
builder.Services.AddScoped<ITransferenciaInventarioService, TransferenciaInventarioService>();
builder.Services.AddScoped<ISolicitudCompraService, SolicitudCompraService>();
builder.Services.AddScoped<IDependenciasAnulacionCompra, DependenciasAnulacionCompra>();
builder.Services.AddScoped<IOrdenCompraService, OrdenCompraService>();
builder.Services.AddScoped<RecepcionCompraKardexRegistrar>();
builder.Services.AddScoped<IRecepcionCompraService, RecepcionCompraService>();
builder.Services.AddScoped<IFacturaProveedorService, FacturaProveedorService>();
builder.Services.AddScoped<IThreeWayMatchService, ThreeWayMatchService>();
builder.Services.AddScoped<IReservaInventarioService, ReservaInventarioService>();
builder.Services.AddScoped<IDevolucionClienteService, DevolucionClienteService>();
builder.Services.AddScoped<ICreditoClienteService, CreditoClienteService>();
builder.Services.AddScoped<INotaCreditoClienteService, NotaCreditoClienteService>();
builder.Services.AddScoped<IPreparacionPedidoVentaService, PreparacionPedidoVentaService>();
builder.Services.AddScoped<ITrazabilidadInventarioService, TrazabilidadInventarioService>();
if(useR2) { builder.Services.AddScoped<LoteExpedienteService>(); builder.Services.AddScoped<SerieExpedienteService>(); }
builder.Services.AddScoped<IPoliticaCosteoInventarioService, PoliticaCosteoInventarioService>();
builder.Services.AddScoped<IRecepcionTrazaPantalla, RecepcionTrazaPantalla>();
builder.Services.AddScoped<ICatalogoProductoService, CatalogoProductoService>();
builder.Services.AddScoped<IProveedorService, ProveedorService>();
builder.Services.AddScoped<IClienteService, ClienteService>();
builder.Services.AddScoped<ICotizacionService, CotizacionService>();
builder.Services.AddScoped<IPedidoVentaService, PedidoVentaService>();
builder.Services.AddScoped<ITipoClienteService, TipoClienteService>();
builder.Services.AddScoped<IConsumoInsumoService, ConsumoInsumoService>();
builder.Services.AddScoped<IAjusteInventarioService, AjusteInventarioService>();
builder.Services.AddScoped<IAjusteInventarioConsultaService, AjusteInventarioConsultaService>();
builder.Services.AddScoped<ITipoClientePredeterminadoResolver, TipoClientePredeterminadoResolver>();
builder.Services.AddScoped<IAuditoriaService, AuditoriaService>();
builder.Services.AddScoped<IPermisoService, PermisoService>();
builder.Services.AddScoped<IUsuarioService, UsuarioService>();
builder.Services.AddScoped<IUsuarioAdministracionEmpresaService, UsuarioAdministracionEmpresaService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddSingleton<EntradasEmpresaPublica>();
builder.Services.AddScoped<AccesoEmpresaPublicaService>();
builder.Services.AddScoped<AccesoAdministrativoDirectoService>();
builder.Services.AddScoped<AccesoRevisionPlataformaService>();
builder.Services.AddScoped<AdministracionPlataformaService>();
builder.Services.AddScoped<ICatalogoGeograficoService, CatalogoGeograficoService>();
builder.Services.AddScoped<ICatalogoMonedaService, CatalogoGeograficoService>();
builder.Services.AddScoped<IMonedaBaseService, MonedaBaseService>();
builder.Services.AddScoped<IMonedaOperacionService, MonedaBaseService>();
builder.Services.AddScoped<IMonedaCuentaBancariaService, MonedaCuentaBancariaService>();
builder.Services.AddScoped<ICatalogoTipoCambioService, CatalogoGeograficoService>();
builder.Services.AddScoped<ICotizadorTipoCambioService, CotizadorTipoCambioService>();
builder.Services.AddScoped<IDireccionCatalogoLectura, DireccionCatalogoLectura>();
builder.Services.AddScoped<DireccionGeograficaResolver>();
builder.Services.AddScoped<ILocalizacionRegionalService,LocalizacionRegionalService>();
builder.Services.AddScoped<IPerfilFiscalRegionalService,PerfilFiscalRegionalService>();
builder.Services.AddScoped<IFiscalInternoService,FiscalInternoService>();
builder.Services.AddScoped<IDireccionGeograficaService>(sp=>sp.GetRequiredService<DireccionGeograficaResolver>());
builder.Services.AddScoped<IContactoTelefonicoService, ContactoTelefonicoService>();
builder.Services.AddDocumentosIdentidad();
builder.Services.AddScoped<IDashboardService, DashboardService>();
builder.Services.AddScoped<IJwtService, JwtService>();
if(!useR2) builder.Services.AddScoped<IImageStorageService, CloudinaryImageStorageService>();
if(!useR2) builder.Services.AddScoped<ICompraDocumentoStorageService, CloudinaryCompraDocumentoStorageService>();
if(useR2)
{
    builder.Services.AddR2QaMedia(builder.Configuration);
    builder.Services.AddScoped<R2VisualAuthority>();
    builder.Services.AddSingleton<R2VisualCapability>();
}
builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();
builder.Services.AddScoped<IContabilidadTransaccional, ContabilidadTransaccional>();
builder.Services.AddScoped<ICompraRepository, CompraRepository>();
builder.Services.AddScoped<ICompraDocumentoRepository, CompraDocumentoRepository>();
builder.Services.AddScoped<ICompraDocumentoService, CompraDocumentoService>();
builder.Services.AddScoped<IMovimientoInventarioRepository, MovimientoInventarioRepository>();
builder.Services.AddScoped<IKardexMovimientoWriter, KardexMovimientoWriter>();
builder.Services.AddScoped<IMovimientoFinancieroRepository, MovimientoFinancieroRepository>();
builder.Services.AddScoped<ICompraService, CompraService>();
builder.Services.AddScoped<IVentaRepository, VentaRepository>();
builder.Services.AddScoped<IFacturaRepository, FacturaRepository>();
builder.Services.AddScoped<IMetodoPagoRepository, MetodoPagoRepository>();
builder.Services.AddScoped<IMetodoPagoService, MetodoPagoService>();
builder.Services.AddScoped<IEmpresaConfiguracionRepository, EmpresaConfiguracionRepository>();
builder.Services.AddScoped<IRevisionFinancieraRepository, RevisionFinancieraRepository>();
builder.Services.AddScoped<IVentaService, VentaService>();
var trazaQa = QaTrazabilidadComercialActivation.Resolver(isRender, renderEnvironmentContract?.Environment,
    builder.Environment.EnvironmentName, builder.Configuration, Environment.GetEnvironmentVariable("RENDER_GIT_COMMIT"));
if (trazaQa is not null)
{
    builder.Services.AddScoped<RecepcionTrazabilidadComercial>();
    builder.Services.AddScoped<PedidoTrazabilidadComercial>();
    builder.Services.AddScoped<ConsultaTrazabilidadComercial>();
    builder.Services.AddScoped<Func<IRecepcionTrazabilidadComercial?>>(sp => trazaQa.Diferir<IRecepcionTrazabilidadComercial>(
        () => sp.GetRequiredService<AppDbContext>().AuthorizedEmpresaId,
        () => sp.GetRequiredService<RecepcionTrazabilidadComercial>()));
    builder.Services.AddScoped<Func<IPedidoTrazabilidadComercial?>>(sp => trazaQa.Diferir<IPedidoTrazabilidadComercial>(
        () => sp.GetRequiredService<AppDbContext>().AuthorizedEmpresaId,
        () => sp.GetRequiredService<PedidoTrazabilidadComercial>()));
    builder.Services.AddScoped<Func<IConsultaTrazabilidadComercial?>>(sp => trazaQa.Diferir<IConsultaTrazabilidadComercial>(
        () => sp.GetRequiredService<AppDbContext>().AuthorizedEmpresaId,
        () => sp.GetRequiredService<ConsultaTrazabilidadComercial>()));
}

var devolucionQa = QaDevolucionProveedorActivation.Resolver(isRender, renderEnvironmentContract?.Environment,
    builder.Environment.EnvironmentName, builder.Configuration, Environment.GetEnvironmentVariable("RENDER_GIT_COMMIT"));
var devolucionLocal = Environment.GetEnvironmentVariable("SOLQARYN_FN01_P1_LOCAL_FIXTURE") == "1";
var devolucionBarridoLocal = Environment.GetEnvironmentVariable("SOLQARYN_QA_SWEEP_DEVOLUCION_FIXTURE") == "1";
var devolucionFixture = devolucionLocal || devolucionBarridoLocal;
if (devolucionFixture && (isRender || !builder.Environment.IsDevelopment() ||
    (devolucionLocal && Environment.GetEnvironmentVariable("SOLQARYN_P1_API_FIXTURE") != "1") ||
    (devolucionBarridoLocal && Environment.GetEnvironmentVariable("CI") != "true") ||
    Environment.GetEnvironmentVariable("GITHUB_ACTIONS") != "true" ||
    Environment.GetEnvironmentVariable("GITHUB_REPOSITORY") != "solqaryn/Solqaryn" ||
    Environment.GetEnvironmentVariable("GITHUB_REF") != "refs/heads/qa" ||
    !connectionString.StartsWith("Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;", StringComparison.Ordinal)))
    throw new InvalidOperationException("El fixture de devoluciones se limita al runner QA con MySQL local.");

builder.Services.AddScoped<CosteoDevolucionProveedor>();
builder.Services.AddScoped<DevolucionProveedorOperacionFisica>(sp =>
{
    var db = sp.GetRequiredService<AppDbContext>();
    return new DevolucionProveedorOperacionFisica(
        () => db.AuthorizedEmpresaId,
        empresa => devolucionFixture || devolucionQa?.IncluyeEmpresa(empresa) == true,
        new DevolucionProveedorBloqueoOrigen(db),
        new DevolucionProveedorExistenciaMaterializador(sp.GetRequiredService<IExistenciaVarianteConcurrencyService>()),
        new DevolucionProveedorKardexRegistrar(sp.GetRequiredService<IKardexMovimientoWriter>(),
            sp.GetRequiredService<IMovimientoInventarioRepository>(), sp.GetRequiredService<ICurrentUserService>()),
        new DevolucionProveedorTrazabilidad(db),
        () => devolucionLocal || db.AuthorizedEmpresaId is int empresa && devolucionQa?.IncluyeEmpresa(empresa) == true
            ? sp.GetRequiredService<CosteoDevolucionProveedor>() : null);
});

var devolucionClienteQa = QaDevolucionClienteActivation.Resolver(isRender, renderEnvironmentContract?.Environment,
    builder.Environment.EnvironmentName, builder.Configuration, Environment.GetEnvironmentVariable("RENDER_GIT_COMMIT"));
var devolucionClienteLocal = Environment.GetEnvironmentVariable("SOLQARYN_FN02_P2_LOCAL_FIXTURE") == "1";
if (devolucionClienteLocal && (isRender || !builder.Environment.IsDevelopment() ||
    Environment.GetEnvironmentVariable("SOLQARYN_P1_API_FIXTURE") != "1" ||
    Environment.GetEnvironmentVariable("GITHUB_ACTIONS") != "true" ||
    Environment.GetEnvironmentVariable("GITHUB_REPOSITORY") != "solqaryn/Solqaryn" ||
    Environment.GetEnvironmentVariable("GITHUB_REF") != "refs/heads/qa" ||
    !connectionString.StartsWith("Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;", StringComparison.Ordinal)))
    throw new InvalidOperationException("El fixture de devolución de cliente solo admite MySQL descartable del runner QA.");
if (devolucionClienteLocal || devolucionClienteQa is not null)
{
    builder.Services.AddScoped<DevolucionClientePosicionReingreso>();
    builder.Services.AddScoped<DevolucionClienteCostoPersistido>();
    builder.Services.AddScoped<DevolucionClienteStockKardex>();
    builder.Services.AddScoped<DevolucionClienteCustodiaTrazable>();
    builder.Services.AddScoped<DevolucionClienteProyeccionVendible>();
    builder.Services.AddScoped<DevolucionClienteOperacionFisica>();
    builder.Services.AddScoped<Func<IDevolucionClienteReingresoFisico?>>(sp => () =>
        sp.GetRequiredService<AppDbContext>().AuthorizedEmpresaId is int empresa && empresa > 0 &&
        (devolucionClienteLocal || devolucionClienteQa?.IncluyeEmpresa(empresa) == true)
            ? sp.GetRequiredService<DevolucionClienteOperacionFisica>() : null);
}

if (Environment.GetEnvironmentVariable("SOLQARYN_P1_API_FIXTURE") == "1")
{
    if (isRender || !builder.Environment.IsDevelopment() ||
        Environment.GetEnvironmentVariable("GITHUB_ACTIONS") != "true" ||
        Environment.GetEnvironmentVariable("GITHUB_REPOSITORY") != "solqaryn/Solqaryn" ||
        Environment.GetEnvironmentVariable("GITHUB_REF") != "refs/heads/qa" ||
        !connectionString.StartsWith("Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;", StringComparison.Ordinal))
        throw new InvalidOperationException("La activación temporal de costeo se limita al runner QA con MySQL local.");
    builder.Services.AddScoped<ICosteoSalidaPedidoConfirmado, CosteoSalidaPedidoConfirmado>();
    builder.Services.AddScoped<ICosteoCompraConfirmada, CosteoCompraConfirmada>();
    builder.Services.AddScoped<ICosteoRecepcionConfirmada, CosteoRecepcionConfirmada>();
    builder.Services.AddScoped<RecepcionCompraProyeccionExistencias>();
    if (devolucionClienteLocal)
        builder.Services.AddScoped<IPedidoTrazabilidadComercial, PedidoTrazabilidadComercial>();
    if (devolucionLocal || devolucionClienteLocal)
    {
        builder.Services.AddScoped<IRecepcionTrazabilidadComercial, RecepcionTrazabilidadComercial>();
        builder.Services.AddScoped<IConsultaTrazabilidadComercial, ConsultaTrazabilidadComercial>();
    }
}
else
{
    var costeoQa = QaCosteoActivation.Resolver(isRender, renderEnvironmentContract?.Environment,
        builder.Environment.EnvironmentName, builder.Configuration,
        Environment.GetEnvironmentVariable("RENDER_GIT_COMMIT"));
    if (costeoQa is not null || trazaQa is not null)
    {
        bool CosteoActivo(int? empresa) => costeoQa?.IncluyeEmpresa(empresa) == true ||
            trazaQa?.IncluyeEmpresa(empresa) == true;
        Func<T?> DiferirCosteo<T>(IServiceProvider sp, Func<T> resolver) where T : class =>
            () => CosteoActivo(sp.GetRequiredService<AppDbContext>().AuthorizedEmpresaId) ? resolver() : null;

        builder.Services.AddScoped<CosteoSalidaPedidoConfirmado>();
        builder.Services.AddScoped<CosteoCompraConfirmada>();
        builder.Services.AddScoped<CosteoRecepcionConfirmada>();
        builder.Services.AddScoped<Func<ICosteoSalidaPedidoConfirmado?>>(sp =>
            DiferirCosteo<ICosteoSalidaPedidoConfirmado>(sp, () => sp.GetRequiredService<CosteoSalidaPedidoConfirmado>()));
        builder.Services.AddScoped<Func<ICosteoCompraConfirmada?>>(sp =>
            DiferirCosteo<ICosteoCompraConfirmada>(sp, () => sp.GetRequiredService<CosteoCompraConfirmada>()));
        builder.Services.AddScoped<Func<ICosteoRecepcionConfirmada?>>(sp =>
            DiferirCosteo<ICosteoRecepcionConfirmada>(sp, () => sp.GetRequiredService<CosteoRecepcionConfirmada>()));
        builder.Services.AddScoped<Func<RecepcionCompraProyeccionExistencias?>>(sp =>
        {
            var instancia = new Lazy<RecepcionCompraProyeccionExistencias>(
                () => ActivatorUtilities.CreateInstance<RecepcionCompraProyeccionExistencias>(sp));
            return DiferirCosteo(sp, () => instancia.Value);
        });
    }
}

builder.Services.AddScoped<IReporteVentasService, ReporteVentasService>();
builder.Services.AddScoped<IReporteComprasService, ReporteComprasService>();
builder.Services.AddScoped<IRentabilidadVentasService, RentabilidadVentasService>();
builder.Services.AddScoped<IFacturaService, FacturaService>();
builder.Services.AddScoped<IFacturaPdfService, QuestPdfFacturaService>();
builder.Services.AddScoped<IFacturaCompartirRepository, FacturaCompartirRepository>();
builder.Services.AddScoped<IFacturaCompartirService, FacturaCompartirService>();
builder.Services.AddScoped<IEmailService, SmtpEmailService>();
builder.Services.AddScoped<ITemaVisualRepository, TemaVisualRepository>();
builder.Services.AddScoped<ITemaVisualService, TemaVisualService>();
builder.Services.AddScoped<ICampanaVitrinaRepository, CampanaVitrinaRepository>();
builder.Services.AddScoped<ICampanaPublicaRepository, CampanaVitrinaRepository>();
builder.Services.AddScoped<CampanaPublicaService>();
builder.Services.AddScoped<CampanaVitrinaService>();
builder.Services.AddScoped<ActivoFijoRepository>();
builder.Services.AddScoped<IActivoFijoRepository>(sp=>sp.GetRequiredService<ActivoFijoRepository>());
builder.Services.AddScoped<IActivoCicloRepository>(sp=>sp.GetRequiredService<ActivoFijoRepository>());
builder.Services.AddScoped<ActivoCicloService>();
builder.Services.AddScoped<IActivoContableService,ActivoContableService>();
builder.Services.AddScoped<ActivoFijoService>();
builder.Services.AddScoped<IActivoDocumentoRepository,ActivoDocumentoRepository>();
if(useR2)builder.Services.AddScoped<ActivoDocumentoService>();
builder.Services.AddScoped<ITemaCalendarioRepository, TemaCalendarioRepository>();
builder.Services.AddScoped<TemaCalendarioService>();
builder.Services.AddScoped<IEmpresaConfiguracionService, EmpresaConfiguracionService>();
builder.Services.AddScoped<ITiendaPublicacionStore, TiendaPublicacionStore>();
builder.Services.AddScoped<TiendaPublicacionService>();
builder.Services.AddScoped<ITiendaDireccionLectura, TiendaDireccionLectura>();
builder.Services.AddScoped<ITiendaDirectorioLectura, TiendaDireccionLectura>();
builder.Services.AddScoped<TiendaDireccionResolver>();
builder.Services.AddSingleton<TimeProvider>(TimeProvider.System);
builder.Services.AddSingleton(_=>TenantBackupContract.Cargar());
builder.Services.AddScoped<TenantBackupEntitlement>();
builder.Services.AddScoped<ITenantBackupAttachmentWriter,TenantBackupAttachmentWriter>();
builder.Services.AddScoped<TenantBackupSnapshotWriter>();
builder.Services.AddSingleton<TenantBackupKeyRing>();
builder.Services.AddScoped<TenantBackupFileStore>(sp=>new TenantBackupFileStore(sp.GetRequiredService<IConfiguration>()["RespaldoEmpresa:Directorio"]??throw new InvalidOperationException("Volumen de respaldo no provisionado.")));
builder.Services.AddScoped<TenantBackupManagementService>();
if(builder.Configuration.GetValue<bool>("TiendaPublicacion:VpsReconciliadorActivo"))builder.Services.AddHostedService<HostingerIngressReconciler>();
if(isVps&&builder.Configuration.GetValue<bool>("Database:ApplyMigrationsOnStartup"))throw new InvalidOperationException("Las migraciones VPS requieren respaldo y autorización previa.");
if(builder.Configuration.GetValue<bool>("RespaldoEmpresa:TrabajadorActivo"))
    builder.Services.AddHostedService<TenantBackupWorker>();
builder.Services.AddHttpClient<VercelTiendaDominioVerifier>(client =>
    {
        client.Timeout = TimeSpan.FromSeconds(12);
        client.MaxResponseContentBufferSize = 64 * 1024;
    }).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddHttpClient<HostingerVpsDominioVerifier>(client =>
    {
        client.Timeout = TimeSpan.FromSeconds(12);
        client.MaxResponseContentBufferSize = 64 * 1024;
    }).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddScoped<ITiendaDominioVerifier>(sp => (sp.GetRequiredService<IConfiguration>()["TiendaPublicacion:ProveedorHosting"] ?? "vercel-qa") switch
{
    "hostinger-vps" => sp.GetRequiredService<HostingerVpsDominioVerifier>(),
    "vercel-qa" => sp.GetRequiredService<VercelTiendaDominioVerifier>(),
    _ => throw new InvalidOperationException("Proveedor de publicación no reconocido.")
});
builder.Services.AddScoped<IEmpresaDocumentoIdentity, EmpresaDocumentoIdentity>();
builder.Services.AddScoped<IFinanzasRegistroAtomico, FinanzasRegistroAtomico>();
builder.Services.AddScoped<IFinanzasService, FinanzasService>();
builder.Services.AddScoped<IMovimientoInventarioService, MovimientoInventarioService>();
builder.Services.AddScoped<ICargaMasivaService, CargaMasivaService>();
builder.Services.AddScoped<IReporteAdministrativoService, ReporteAdministrativoService>();
builder.Services.AddScoped<IInventarioConcurrencyService, InventarioConcurrencyService>();
builder.Services.AddScoped<IInventarioAjusteService, InventarioAjusteService>();
builder.Services.AddScoped<ICajaRepository, CajaRepository>();
builder.Services.AddScoped<ICajaService, CajaService>();
builder.Services.AddScoped<ICuentaBancariaRepository, CuentaBancariaRepository>();
builder.Services.AddScoped<ICuentaBancariaService, CuentaBancariaService>();
builder.Services.AddScoped<ICuentaContableRepository, CuentaContableRepository>();
builder.Services.AddScoped<ICuentaContableService, CuentaContableService>();
builder.Services.AddScoped<IPeriodoContableRepository, PeriodoContableRepository>();
builder.Services.AddScoped<IPeriodoContableService, PeriodoContableService>();
builder.Services.AddScoped<IEstadoFinancieroService, EstadoFinancieroService>();
builder.Services.AddScoped<IConciliacionBancariaRepository, ConciliacionBancariaRepository>();
builder.Services.AddScoped<IOperacionBancariaService, Solqaryn.Application.Bancos.OperacionBancariaService>();
builder.Services.AddScoped<IConciliacionBancariaService, ConciliacionBancariaService>();
var jwtSecret = builder.Configuration["Jwt:Secret"] ?? throw new InvalidOperationException("Jwt:Secret no configurado.");
var jwtIssuer = builder.Configuration["Jwt:Issuer"];
var jwtAudience = builder.Configuration["Jwt:Audience"];
if (jwtSecret.Contains("CHANGE_ME", StringComparison.OrdinalIgnoreCase) || Encoding.UTF8.GetByteCount(jwtSecret) < 32) throw new InvalidOperationException("Jwt:Secret debe ser un secreto real de al menos 32 bytes.");
if (string.IsNullOrWhiteSpace(jwtIssuer) || string.IsNullOrWhiteSpace(jwtAudience)) throw new InvalidOperationException("Jwt:Issuer y Jwt:Audience son obligatorios.");
builder.Services.AddAuthentication(options => { options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme; options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme; }).AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters { ValidateIssuer = true, ValidateAudience = true, ValidateLifetime = true, ValidateIssuerSigningKey = true, ValidIssuer = jwtIssuer, ValidAudience = jwtAudience, IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret)), ClockSkew = TimeSpan.Zero };
    options.Events = new JwtBearerEvents { OnAuthenticationFailed = async context => { if (context.Exception is SecurityTokenExpiredException) { var auditoria = context.HttpContext.RequestServices.GetService<IAuditoriaService>(); if (auditoria is not null) await auditoria.RegistrarAsync(ModuloSistema.Usuarios, AccionPermiso.ConsultarHistorial, "Intento de uso de token expirado.", entidad: "Sesion", resultado: "Rechazado", error: "Token expirado"); } } };
});
builder.Services.AddAuthorization();
var loginRateLimitPerMinute = Math.Clamp(builder.Configuration.GetValue<int?>("Security:LoginRateLimitPerMinute") ?? 60, 5, 300);
builder.Services.AddRateLimiter(options => { options.RejectionStatusCode = StatusCodes.Status429TooManyRequests; options.OnRejected = async (context, cancellationToken) => { context.HttpContext.Response.ContentType = "application/json"; await context.HttpContext.Response.WriteAsJsonAsync(ApiResponse<object>.Fail("Demasiados intentos de acceso. Espera un minuto e intenta nuevamente."), cancellationToken); }; options.AddPolicy("AuthLogin", httpContext => RateLimitPartition.GetFixedWindowLimiter(partitionKey: TrustedClientIpResolver.Resolve(httpContext, isRender), factory: _ => new FixedWindowRateLimiterOptions { AutoReplenishment = true, PermitLimit = loginRateLimitPerMinute, QueueLimit = 0, Window = TimeSpan.FromMinutes(1) })); options.AddPolicy("R2Visual", httpContext => RateLimitPartition.GetFixedWindowLimiter(partitionKey: TrustedClientIpResolver.Resolve(httpContext, isRender), factory: _ => new FixedWindowRateLimiterOptions { AutoReplenishment = true, PermitLimit = 240, QueueLimit = 0, Window = TimeSpan.FromMinutes(1) })); options.AddPolicy("AuthRecuperacion", httpContext => RateLimitPartition.GetFixedWindowLimiter(partitionKey: TrustedClientIpResolver.Resolve(httpContext, isRender), factory: _ => new FixedWindowRateLimiterOptions { AutoReplenishment = true, PermitLimit = loginRateLimitPerMinute, QueueLimit = 0, Window = TimeSpan.FromMinutes(1) })); });
var corsOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();
if (corsOrigins.Length == 0 || corsOrigins.Any(string.IsNullOrWhiteSpace)) throw new InvalidOperationException("Cors:AllowedOrigins debe contener al menos un origen válido.");
builder.Services.AddCors(options => options.AddPolicy("FrontendPolicy", policy => policy.WithOrigins(corsOrigins).AllowAnyHeader().AllowAnyMethod()));
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo { Title = "Solqaryn API", Version = "v1" });
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Ingresa: Bearer {tu token}"
    });
    options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
    {
        [new OpenApiSecuritySchemeReference("Bearer", document)] = []
    });
});
var app = builder.Build();
if (renderEnvironmentContract is not null)
{
    app.Logger.LogInformation(
        "RENDER_ENV_CONTRACT=PASS environment={Environment} managed_keys={ManagedKeyCount} keyset_fingerprint={KeySetFingerprint} shared_fingerprint={SharedConfigurationFingerprint}",
        renderEnvironmentContract.Environment,
        renderEnvironmentContract.ManagedKeyCount,
        renderEnvironmentContract.KeySetFingerprint,
        renderEnvironmentContract.SharedConfigurationFingerprint);
}
if (isRender)
{
    app.Use(async (context, next) =>
    {
        context.Request.Scheme = Uri.UriSchemeHttps;
        await next();
    });
}
else
{
    var forwardedHeadersOptions = new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto, ForwardLimit = 1 };
    if(isVps)
    {
        forwardedHeadersOptions.KnownProxies.Clear();
        forwardedHeadersOptions.KnownIPNetworks.Clear();
        forwardedHeadersOptions.KnownProxies.Add(proxyVps!);
        app.Use(async(context,next)=>
        {
            var remote=context.Connection.RemoteIpAddress;
            if(remote?.IsIPv4MappedToIPv6==true)remote=remote.MapToIPv4();
            if(remote?.Equals(proxyVps)!=true&&!(remote is not null&&IPAddress.IsLoopback(remote)&&context.Request.Path=="/health")){context.Response.StatusCode=403;return;}
            await next();
        });
    }
    app.UseForwardedHeaders(forwardedHeadersOptions);
}
if (!app.Environment.IsDevelopment()) app.UseHsts();
app.UseResponseCompression();
app.Use(async (context, next) =>
{
    context.Response.OnStarting(() =>
    {
        if (!context.Response.Headers.ContainsKey(HeaderNames.CacheControl))
            context.Response.Headers[HeaderNames.CacheControl] = "private, no-store, max-age=0";

        return Task.CompletedTask;
    });

    await next();
});
app.UseMiddleware<CorrelationIdMiddleware>();
app.UseMiddleware<RequestObservabilityMiddleware>();
app.UseMiddleware<ExceptionHandlingMiddleware>();
app.Use(async (context, next) => { context.Response.Headers.TryAdd("X-Content-Type-Options", "nosniff"); context.Response.Headers.TryAdd("X-Frame-Options", "DENY"); context.Response.Headers.TryAdd("Referrer-Policy", "no-referrer"); context.Response.Headers.TryAdd("Permissions-Policy", "camera=(), microphone=(), geolocation=()"); await next(); });
var swaggerEnabled = app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("Swagger:Enabled"); if (swaggerEnabled) { app.UseSwagger(); app.UseSwaggerUI(); }
if (!isRender && !isVps) app.UseHttpsRedirection();
app.UseCors("FrontendPolicy"); app.UseRateLimiter();
var maintenanceEnabled = app.Configuration.GetValue<bool>("Maintenance:Enabled");
if (maintenanceEnabled)
{
    app.Use(async (context, next) =>
    {
        if (context.Request.Path.StartsWithSegments("/health"))
        {
            await next();
            return;
        }

        context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
        context.Response.Headers["Retry-After"] = "300";
        await context.Response.WriteAsJsonAsync(new
        {
            status = 503,
            title = "Servicio temporalmente en mantenimiento",
            detail = "Solqaryn se encuentra temporalmente en mantenimiento programado."
        });
    });
}
app.UseAuthentication();
// Sessions issued from a public company address remain pinned on every ERP request.
// Do not allow a missing/forged X-Empresa-Id to fall back to a different membership.
app.Use(async (context, next) =>
{
    if (context.User.Identity?.IsAuthenticated==true && context.User.HasClaim(c => c.Type == "id" || c.Type == "empresaEntrada" || c.Type == "sesionPlataforma" || c.Type=="revisionPlataforma") &&
        !await EntradaEmpresaBinding.AplicarAsync(context, context.RequestServices.GetRequiredService<IUsuarioScopeService>()))
    {
        context.Response.StatusCode = context.Items.ContainsKey("SOLQARYN_SESSION_REVOKED") ? StatusCodes.Status401Unauthorized : StatusCodes.Status403Forbidden;
        context.Response.Headers.CacheControl = "private, no-store";
        return;
    }
    await next();
});
app.UseAuthorization();
// Public catalog context is resolved from the existing configured storefront,
// never from a request's company selector. Ambiguous resolution fails closed.
app.Use(async (context, next) =>
{
    if (PublicStoreAddressBinding.Requested(context.Request))
    {
        var db = context.RequestServices.GetRequiredService<AppDbContext>();
        var direccion = db.CommercialReadEmpresaId.HasValue
            ? null
            : await PublicStoreAddressBinding.ResolveAsync(context,
                context.RequestServices.GetRequiredService<TiendaDireccionResolver>(), context.RequestAborted);
        if (direccion is null)
        {
            context.Response.Headers["Cache-Control"] = "private, no-store, max-age=0";
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }
        // Resolver revalidates published status and custom-domain verification
        // every request. The two markers provide tenant cache/read and narrow
        // public checkout/account authority; neither grants ERP authorization.
        context.Items[AppDbContext.PublicStoreRegistryTenantItemKey] = direccion.EmpresaId;
        context.Items[AppDbContext.PublicStoreTenantItemKey] = direccion.EmpresaId;
        context.Response.Headers["Cache-Control"] = "private, no-store, max-age=0";
        try { await next(); }
        finally
        {
            context.Items.Remove(AppDbContext.PublicStoreRegistryTenantItemKey);
            context.Items.Remove(AppDbContext.PublicStoreTenantItemKey);
        }
        return;
    }
    if (context.Request.Path.StartsWithSegments("/tienda"))
    {
        // Deployed QA must never fall back to the historical global storefront.
        // Legacy HTTP redirects are attributed at the public edge; direct API
        // requests without verified address authority fail closed.
        if (isRender && app.Environment.IsStaging())
        {
            context.Response.Headers["Cache-Control"] = "private, no-store, max-age=0";
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }
        var resolver = context.RequestServices.GetRequiredService<IPublicStoreTenantKeyProvider>();
        var key = await resolver.GetTenantKeyAsync(context.RequestAborted);
        if (key.StartsWith("empresa:", StringComparison.Ordinal) &&
            int.TryParse(key.AsSpan("empresa:".Length), out var empresaId) && empresaId > 0)
            context.Items[AppDbContext.PublicStoreTenantItemKey] = empresaId;
    }
    await next();
});
app.MapGet("/health", (HttpContext context) =>
{
    if (isRender && app.Environment.IsStaging())
    {
        var sha = Environment.GetEnvironmentVariable("RENDER_GIT_COMMIT");
        if (sha is { Length: 40 } && sha.All(Uri.IsHexDigit))
            context.Response.Headers["X-Solqaryn-Backend-Commit"] = sha.ToLowerInvariant();
        context.Response.Headers["Cache-Control"] = "no-store";
    }
    return Results.Ok(new { status = "ok", service = "Solqaryn API" });
}).ExcludeFromDescription();
app.MapGet("/health/ready", async (AppDbContext db, CancellationToken cancellationToken) => { var databaseReady = false; try { databaseReady = await db.Database.CanConnectAsync(cancellationToken); } catch { databaseReady = false; } return databaseReady ? Results.Ok(new { status = "ready", database = "connected" }) : Results.Json(new { status = "not_ready", database = "unavailable" }, statusCode: StatusCodes.Status503ServiceUnavailable); }).ExcludeFromDescription();
app.MapControllers();
// V11 is applied through the authorized QA procedure before this runtime is served.
if (isRender && app.Environment.IsStaging())
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if(renderSharedQa)
    {
        var expectedUuid=builder.Configuration["SOLQARYN_QA_SHARED_DB_UUID"];
        if(!Guid.TryParseExact(expectedUuid,"D",out var expected))
            throw new InvalidOperationException("Falta la identidad de la base QA activa.");
        await db.Database.OpenConnectionAsync();
        try
        {
            await using var command=db.Database.GetDbConnection().CreateCommand();
            command.CommandText="SELECT @@server_uuid";
            var actual=Convert.ToString(await command.ExecuteScalarAsync());
            if(!Guid.TryParse(actual,out var observed)||observed!=expected)
                throw new InvalidOperationException("La base QA compartida no coincide con la instancia activa autorizada.");
            _=scope.ServiceProvider.GetRequiredService<IR2VisualDelivery>();
            _=scope.ServiceProvider.GetRequiredService<R2VisualCapability>();
        }
        finally { await db.Database.CloseConnectionAsync(); }
    }
    var applied = await db.Database.GetAppliedMigrationsAsync();
    if (!applied.Contains(CanonicalMySqlPhysicalContract.StorefrontAccountMigrationId))
        throw new InvalidOperationException("QA requires the authorized storefront account tenant migration.");
    await CanonicalMySqlPhysicalContract.VerifyStorefrontAccountsAsync(db);
    if (!applied.Contains(QaAccountingOwnershipV11.MigrationId))
        throw new InvalidOperationException("V11 requires the authorized QA schema application before deployment.");
    await QaAccountingOwnershipV11.VerifyPhysicalAsync(db);
    if (!applied.Contains(QaCosteoOwnership.MigrationId))
        throw new InvalidOperationException("Costeo requires the authorized QA schema application before deployment.");
    await QaCosteoOwnership.VerifyPhysicalAsync(db);
    if (!applied.Contains(QaTemaCalendarioPhysicalContract.MigrationId))
        throw new InvalidOperationException("VIS06 requiere migración QA autorizada antes del despliegue.");
    await QaTemaCalendarioPhysicalContract.VerificarAsync(db);
    if (!applied.Contains(QaCampanasVitrinaPhysicalContract.MigrationId))
        throw new InvalidOperationException("COM01 requiere migración QA autorizada antes del despliegue.");
    await QaCampanasVitrinaPhysicalContract.VerificarAsync(db);
}
if (trazaQa is not null)
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var aplicadas = await db.Database.GetAppliedMigrationsAsync();
    if (!aplicadas.Contains(QaTrazabilidadComercialSchema.MigrationId))
        throw new InvalidOperationException("La trazabilidad requiere el esquema de QA aprobado antes del despliegue.");
    await QaTrazabilidadComercialSchema.VerifyPhysicalAsync(db);
}
if (app.Configuration.GetValue<bool>("Database:ApplyMigrationsOnStartup"))
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains(QaCentroCostoOwnershipV10.MigrationId))
        throw new InvalidOperationException("V10 requires the authorized QA backup and migration rehearsal before deployment.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains(QaAccountingOwnershipV11.MigrationId))
        throw new InvalidOperationException("V11 cannot be applied automatically on QA startup.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains(QaCosteoOwnership.MigrationId))
        throw new InvalidOperationException("Costeo cannot be applied automatically on QA startup.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains(QaTrazabilidadComercialSchema.MigrationId))
        throw new InvalidOperationException("Trazabilidad comercial no puede migrar automáticamente al iniciar QA.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains("20261225044500_QaAutoridadRevisionPlataforma"))
        throw new InvalidOperationException("Autoridad de revisión requiere respaldo y ensayo autorizado en QA.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains("20261225052500_QaIdentidadDiferenciada"))
        throw new InvalidOperationException("Identidad diferenciada requiere respaldo y ensayo autorizado en QA.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains("20261226030000_QaCatalogoGeografico"))
        throw new InvalidOperationException("GEO-01 requiere respaldo y ensayo autorizado en QA; aplicación coordinada en GEO-11.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains("20261226053000_QaDocumentosPais"))
        throw new InvalidOperationException("GEO-04 requiere integración, claves y migración QA autorizadas en GEO-11.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains("20261226044000_QaTelefoniaInternacional"))
        throw new InvalidOperationException("GEO-03 requiere integración y migración QA previamente autorizadas.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains("20261226040000_QaJerarquiaTerritorial"))
        throw new InvalidOperationException("GEO-02 requiere respaldo y ensayo autorizado en QA; aplicación coordinada en GEO-11.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains(QaTemaCalendarioPhysicalContract.MigrationId))
        throw new InvalidOperationException("VIS06 no permite migración automática en QA.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains(QaCampanasVitrinaPhysicalContract.MigrationId))
        throw new InvalidOperationException("COM01 no permite migración automática en QA.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains(QaActivoFijoPhysicalContract.MigrationId))
        throw new InvalidOperationException("PHY05 no permite migración automática en QA; exige respaldo y ensayo exacto.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains(QaActivoCicloPhysicalContract.MigrationId))
        throw new InvalidOperationException("PHY06 no permite migración automática en QA; exige respaldo y ensayo exacto.");
    if (app.Environment.IsStaging() && (await db.Database.GetPendingMigrationsAsync()).Contains(QaActivoContablePhysicalContract.MigrationId))
        throw new InvalidOperationException("PHY07 no permite migración automática en QA; exige respaldo y ensayo exacto.");
    await db.Database.MigrateAsync();
    var repairService = new ProductionDataRepairService(db);
    var repairResult = await repairService.RepairAsync();
    app.Logger.LogInformation(
        "ProductionDataRepair EmpresasTotales={EmpresasTotales} EmpresaConfiguracionesActivas={EmpresaConfiguracionesActivas} EmpresaMaterializadaId={EmpresaMaterializadaId} MembresiasLegacyCreadas={MembresiasLegacyCreadas}",
        repairResult.EmpresasTotales,
        repairResult.EmpresaConfiguracionesActivas,
        repairResult.EmpresaMaterializadaId,
        repairResult.MembresiasLegacyCreadas);
    var seedPermisoService = new SeedPermisoService(db); await seedPermisoService.SeedDefaultsAsync();
    await seedPermisoService.ProvisionarAdministradorMaestroInicialAsync(
        app.Configuration["SeedAdmin:Username"], app.Configuration["SeedAdmin:Password"]);
    // No inferir jurisdicción, régimen ni impuestos en el arranque.
    // Los impuestos existentes se conservan. Los nuevos se gestionan mediante
    // perfil fiscal explícito y configuración autorizada de cada empresa.
}
// Explicit, short-lived QA-only provider diagnostic. No database or user mutation.
if (QaPerfilProviderProbe.Autorizado(isRender, renderEnvironmentContract?.Environment,
        app.Environment.EnvironmentName, app.Configuration,
        Environment.GetEnvironmentVariable("RENDER_GIT_COMMIT"), DateTimeOffset.UtcNow))
{
    using var profileProbeClient = new HttpClient(new SocketsHttpHandler { AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromSeconds(30),
        MaxResponseContentBufferSize = 5 * 1024 * 1024
    };
    await QaPerfilProviderProbe.RunAsync(app.Configuration, profileProbeClient, app.Logger);
}
await app.RunAsync();

public static class TrustedClientIpResolver
{
    public static string Resolve(HttpContext context, bool isRender)
    {
        if (isRender &&
            context.Request.Headers.TryGetValue("CF-Connecting-IP", out var values) &&
            values.Count == 1)
        {
            var raw = values[0]?.Trim();
            if (!string.IsNullOrWhiteSpace(raw) && IPAddress.TryParse(raw, out var parsed))
                return parsed.ToString();
        }

        return context.Connection.RemoteIpAddress?.ToString() ?? "ip-desconocida";
    }
}
