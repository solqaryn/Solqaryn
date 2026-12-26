using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using CatalogoMetodoPago = Solqaryn.Domain.Entities.Catalogos.MetodoPago;

namespace Solqaryn.Application.Services;

public partial class VentaService : IVentaService
{
    private readonly IVentaRepository _ventaRepository;
    private readonly IClienteRepository _clienteRepository;
    private readonly IProductoRepository _productoRepository;
    private readonly IProductoVarianteRepository _productoVarianteRepository;
    private readonly IInventarioConcurrencyService _inventarioConcurrency;
    private readonly IFacturaRepository _facturaRepository;
    private readonly VentaKardexMovimientoRegistrar _ventaKardexMovimientoRegistrar;
    private readonly IMovimientoFinancieroRepository _movimientoFinancieroRepository;
    private readonly IEmpresaConfiguracionService _empresaConfiguracionService;
    private readonly IEmpresaDocumentoIdentity? _empresaDocumentoIdentity;
    private readonly IMonedaOperacionService? _monedaOperacion;
    private readonly IFiscalInternoService? _fiscalInterno;
    private readonly ICalculoService _calculoService;
    private readonly ICurrentUserService _currentUser;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IAuditoriaService _auditoria;
    private readonly IContactoTelefonicoService? _telefonia;
    private readonly IDocumentoIdentidadService? _documentos;
    private readonly ITipoClientePredeterminadoResolver _predeterminadoResolver;
    private readonly IKardexMovimientoWriter _kardex;
    private readonly IPedidoVentaRepository? _pedidos;
    private readonly IReservaInventarioRepository? _reservasPedido;
    private readonly IPedidoTrazabilidadComercial? _trazabilidadPedidoDirecta;
    private readonly Func<IPedidoTrazabilidadComercial?>? _resolverIPedidoTrazabilidadComercial;
    private IPedidoTrazabilidadComercial? _trazabilidadPedido => _trazabilidadPedidoDirecta ?? _resolverIPedidoTrazabilidadComercial?.Invoke();
    private readonly IExistenciaVarianteConcurrencyService? _existenciasPedido;
    private readonly IAlmacenRepository? _almacenes;
    private readonly IDevolucionClienteRepository? _devoluciones;
    private readonly IPreparacionPedidoVentaRepository? _preparacionesPedido;
    private readonly ICosteoSalidaPedidoConfirmado? _costeoPedidoPredeterminado;
    private readonly Func<ICosteoSalidaPedidoConfirmado?>? _resolverICosteoSalidaPedidoConfirmado;
    private ICosteoSalidaPedidoConfirmado? _costeoPedido => _resolverICosteoSalidaPedidoConfirmado is null ? _costeoPedidoPredeterminado : _resolverICosteoSalidaPedidoConfirmado();

    public VentaService(
        IVentaRepository ventaRepository,
        IClienteRepository clienteRepository,
        IProductoRepository productoRepository,
        IProductoVarianteRepository productoVarianteRepository,
        IInventarioConcurrencyService inventarioConcurrency,
        IFacturaRepository facturaRepository,
        IMovimientoInventarioRepository movimientoInventarioRepository,
        IMovimientoFinancieroRepository movimientoFinancieroRepository,
        IEmpresaConfiguracionService empresaConfiguracionService,
        ICalculoService calculoService,
        ICurrentUserService currentUser,
        IUnitOfWork unitOfWork,
        IAuditoriaService auditoria,
        ITipoClientePredeterminadoResolver predeterminadoResolver,
        IKardexMovimientoWriter? kardexMovimientoWriter = null,
        IEmpresaDocumentoIdentity? empresaDocumentoIdentity = null,
        IPedidoVentaRepository? pedidos = null,
        IReservaInventarioRepository? reservasPedido = null,
        IExistenciaVarianteConcurrencyService? existenciasPedido = null,
        IPreparacionPedidoVentaRepository? preparacionesPedido = null,
        ICosteoSalidaPedidoConfirmado? costeoPedido = null,
        Func<ICosteoSalidaPedidoConfirmado?>? resolverICosteoSalidaPedidoConfirmado = null,
        IPedidoTrazabilidadComercial? trazabilidadPedido = null,
        Func<IPedidoTrazabilidadComercial?>? resolverIPedidoTrazabilidadComercial = null,
        IAlmacenRepository? almacenes = null,
        IDevolucionClienteRepository? devoluciones = null, IContactoTelefonicoService? telefonia=null, IDocumentoIdentidadService? documentos=null, IMonedaOperacionService? monedaOperacion = null,IFiscalInternoService? fiscalInterno=null)
    {
        _ventaRepository = ventaRepository;
        _clienteRepository = clienteRepository;
        _productoRepository = productoRepository;
        _productoVarianteRepository = productoVarianteRepository;
        _inventarioConcurrency = inventarioConcurrency;
        _facturaRepository = facturaRepository;
        _kardex = kardexMovimientoWriter ?? new KardexMovimientoWriter(movimientoInventarioRepository);
        _ventaKardexMovimientoRegistrar = new VentaKardexMovimientoRegistrar(_kardex);
        _pedidos = pedidos;
        _reservasPedido = reservasPedido;
        _trazabilidadPedidoDirecta = trazabilidadPedido;
        _resolverIPedidoTrazabilidadComercial = resolverIPedidoTrazabilidadComercial;
        _existenciasPedido = existenciasPedido;
        _almacenes = almacenes;
        _devoluciones = devoluciones;
        _preparacionesPedido = preparacionesPedido;
        _costeoPedidoPredeterminado = costeoPedido;
        _resolverICosteoSalidaPedidoConfirmado = resolverICosteoSalidaPedidoConfirmado;
        _movimientoFinancieroRepository = movimientoFinancieroRepository;
        _empresaConfiguracionService = empresaConfiguracionService;
        _empresaDocumentoIdentity = empresaDocumentoIdentity;
        _monedaOperacion = monedaOperacion;_fiscalInterno=fiscalInterno;
        _calculoService = calculoService;
        _currentUser = currentUser;
        _unitOfWork = unitOfWork;
        _auditoria = auditoria;
        _telefonia=telefonia;_documentos=documentos;
        _predeterminadoResolver = predeterminadoResolver;
    }

    public async Task<VentaDto?> GetByIdAsync(int id)
    {
        var venta = await _ventaRepository.GetByIdAsync(id);
        return venta is null ? null : ToDto(venta);
    }

    public async Task<PagedResult<VentaDto>> GetPagedAsync(PagedRequest request)
    {
        var (items, total) = await _ventaRepository.GetPagedAsync(request);
        return new PagedResult<VentaDto>
        {
            Items = items.Select(ToDto).ToList(),
            Page = request.Page,
            PageSize = request.PageSize,
            TotalCount = total
        };
    }

    public async Task<VentaDto> CreateAsync(CreateVentaDto dto)
    {
        ValidarEstadoPagoBorrador(dto.EstadoPago);
        var metodoPagoCatalogo = await ResolverMetodoPagoAsync(dto.MetodoPago);
        var venta = new Venta
        {
            NumeroVenta = CrearNumeroTemporal("VEN"),
            ClienteNombre = string.IsNullOrWhiteSpace(dto.ClienteNombre) ? "Cliente final" : dto.ClienteNombre,
            ClienteTelefono = dto.ClienteTelefono,
            ClienteIdentidadORTN = dto.ClienteIdentidadORTN,
            ClienteCorreo = dto.ClienteCorreo,
            ClienteDireccion = dto.ClienteDireccion,
            MetodoPagoId = metodoPagoCatalogo.Id,
            MetodoPagoCatalogo = metodoPagoCatalogo,
            MetodoPago = DerivarMetodoPagoLegacy(metodoPagoCatalogo),
            EstadoPago = EstadoPago.Pendiente,
            Estado = EstadoDocumento.Borrador,
            // Descuento/Impuesto NO se toman de dto: se recalculan abajo (sección 13).
            Notas = dto.Notas,
            CreadoPorUsuarioId = _currentUser.UsuarioId,
            CreadoPorNombreUsuario = _currentUser.NombreUsuario
        };

        await VincularClienteAsync(venta, dto);
        await ArmarDetallesAsync(venta, dto.Detalles, validarStock: false);
        venta.PerfilFiscalRegionalId=_fiscalInterno is null?null:await _fiscalInterno.PerfilOperacionAsync();
        await CalcularTotalesAsync(venta, dto.CodigoPromocional, dto.CostoEnvioId, dto.EnvioExonerado, dto.MotivoExoneracionEnvio);

        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            await _ventaRepository.AddAsync(venta);
            await _ventaRepository.SaveChangesAsync();

            // El identificador autoincremental es la única fuente de numeración.
            // El número temporal evita colisiones mientras MySQL asigna el Id.
            venta.NumeroVenta = $"VEN-{venta.Id:D6}";
            _ventaRepository.Update(venta);
            await _ventaRepository.SaveChangesAsync();
        });

        await _auditoria.RegistrarAsync(
            ModuloSistema.Ventas,
            AccionPermiso.Crear,
            $"Venta creada: {venta.NumeroVenta}",
            venta.Id,
            entidad: "Venta",
            valoresNuevos: new
            {
                venta.NumeroVenta,
                venta.ImporteBruto,
                venta.Subtotal,
                venta.Impuesto,
                venta.Descuento,
                venta.CostoEnvio,
                venta.EnvioExonerado,
                venta.MotivoExoneracionEnvio,
                venta.Total
            });

        return ToDto(venta);
    }

    public async Task<VentaDto?> UpdateAsync(int id, UpdateVentaDto dto)
    {
        var venta = await _ventaRepository.GetByIdAsync(id);
        if (venta is null) return null;

        if (venta.Estado != EstadoDocumento.Borrador)
            throw new BusinessRuleException("Solo se pueden editar ventas en estado Borrador.");

        ValidarEstadoPagoBorrador(dto.EstadoPago);
        var metodoPagoCatalogo = await ResolverMetodoPagoAsync(dto.MetodoPago);
        venta.ClienteNombre = string.IsNullOrWhiteSpace(dto.ClienteNombre) ? "Cliente final" : dto.ClienteNombre;
        venta.ClienteTelefono = dto.ClienteTelefono;
        venta.ClienteIdentidadORTN = dto.ClienteIdentidadORTN;
        venta.ClienteCorreo = dto.ClienteCorreo;
        venta.ClienteDireccion = dto.ClienteDireccion;
        venta.MetodoPagoId = metodoPagoCatalogo.Id;
        venta.MetodoPagoCatalogo = metodoPagoCatalogo;
        venta.MetodoPago = DerivarMetodoPagoLegacy(metodoPagoCatalogo);
        venta.EstadoPago = EstadoPago.Pendiente;
        venta.Notas = dto.Notas;
        venta.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
        venta.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
        venta.FechaActualizacion = DateTime.UtcNow;

        await VincularClienteAsync(venta, dto);
        venta.Detalles.Clear();
        venta.DescuentosAplicados.Clear();
        venta.ImpuestosAplicados.Clear();
        await ArmarDetallesAsync(venta, dto.Detalles, validarStock: false);
        venta.PerfilFiscalRegionalId=_fiscalInterno is null?null:await _fiscalInterno.PerfilOperacionAsync();
        await CalcularTotalesAsync(venta, dto.CodigoPromocional, dto.CostoEnvioId, dto.EnvioExonerado, dto.MotivoExoneracionEnvio);

        _ventaRepository.Update(venta);
        await _ventaRepository.SaveChangesAsync();
        await _auditoria.RegistrarAsync(ModuloSistema.Ventas, AccionPermiso.Editar, $"Venta actualizada: {venta.NumeroVenta}", venta.Id);

        return ToDto(venta);
    }

    public async Task<VentaDto?> ConfirmarAsync(int id)
    {
        string? numeroConfirmado = null;
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            var venta = await _ventaRepository.GetByIdForUpdateAsync(id);
            if (venta is null)
                throw new KeyNotFoundException($"Venta ID '{id}' no encontrada.");

            if (venta.Estado != EstadoDocumento.Borrador)
                throw new BusinessRuleException("Solo se pueden confirmar ventas en estado Borrador.");
            if(_fiscalInterno is not null&&venta.PerfilFiscalRegionalId!=await _fiscalInterno.PerfilOperacionAsync())
                throw new BusinessRuleException("El perfil fiscal cambió desde el borrador; revisa y guarda los datos antes de confirmar.");
            var empresa = _empresaDocumentoIdentity is not null
                ? await _empresaDocumentoIdentity.ObtenerAsync(escritura: true)
                : await _empresaConfiguracionService.GetActivaEntidadAsync();
            if (venta.ClienteId is int clienteId)
            {
                var cliente = await _clienteRepository.GetByIdAsync(clienteId)
                    ?? throw new BusinessRuleException("El cliente de la venta no está disponible.");
                if (cliente.DocumentoTipoId.HasValue)
                    venta.ClienteIdentidadORTN = await (_documentos??throw new InvalidOperationException("Protección de documento no disponible.")).FiscalClienteParaEmisionAsync(cliente);
            }
            if (venta.Detalles.Count == 0)
                throw new BusinessRuleException("La venta debe tener al menos un producto para confirmarse.");

            if (_almacenes is not null)
                foreach (var idAlmacen in venta.Detalles.Select(d => d.AlmacenId).OfType<int>().Distinct().Order())
                {
                    var almacen = await _almacenes.GetByIdAsync(idAlmacen);
                    if (almacen is null || almacen.Tipo == TipoAlmacen.Cuarentena)
                        throw new BusinessRuleException("El almacén no está disponible para venta; Cuarentena no es vendible.");
                }

            var fisico = _costeoPedido is null ? null : _existenciasPedido
                ?? throw new InvalidOperationException("No está configurado el inventario físico de venta.");
            var llaves = fisico is null ? null : DocumentoInventarioFisico.Resolver(venta.Detalles
                .Select(d => (d.ProductoId, d.ProductoVarianteId, d.AlmacenId, d.UbicacionAlmacenId, d.Cantidad)));
            if (_costeoPedido is not null) await _costeoPedido.PrepararAsync();
            var demanda = venta.Detalles
                .Select(d => new InventarioDemanda(d.ProductoId, d.ProductoVarianteId, d.Cantidad))
                .ToList();
            var inventario = await _inventarioConcurrency.BloquearYValidarInventarioAsync(demanda, esDeduccion: true);

            var saldos = fisico is null ? null : await fisico.BloquearYValidarExistenciasAsync(llaves!);
            saldos?.ExigirStockFueraDeCuarentena();
            if (saldos is not null && inventario.Variantes.Values.Any(v => v.RequiereTrazabilidad))
                throw new BusinessRuleException("Las variantes trazables requieren un flujo con lote o serie.");

            foreach (var productoGrupo in inventario.Demandas.GroupBy(x => x.ProductoId))
            {
                var producto = inventario.Productos[productoGrupo.Key];
                producto.Cantidad -= productoGrupo.Sum(x => x.Cantidad);
                _productoRepository.Update(producto);
            }

            foreach (var item in inventario.Demandas)
            {
                var producto = inventario.Productos[item.ProductoId];
                var detallesClave = venta.Detalles
                    .Where(d => d.ProductoId == item.ProductoId && d.ProductoVarianteId == item.ProductoVarianteId)
                    .ToList();
                var detalle = detallesClave[0];
                var precioUnitarioMovimiento = detallesClave.Sum(d => d.Subtotal) / item.Cantidad;
                var costoUnitarioMovimiento = detallesClave.Sum(d => d.CostoUnitarioSnapshot * d.Cantidad) / item.Cantidad;

                var stockAnteriorMovimiento = producto.Cantidad + item.Cantidad;
                var stockNuevoMovimiento = producto.Cantidad;

                if (item.ProductoVarianteId.HasValue)
                {
                    var variante = inventario.Variantes[item.ProductoVarianteId.Value];
                    if (!variante.Activo)
                        throw new BusinessRuleException($"La variante '{variante.Sku}' está inactiva y no puede venderse.");

                    stockAnteriorMovimiento = variante.Cantidad;
                    variante.Cantidad -= item.Cantidad;
                    stockNuevoMovimiento = variante.Cantidad;
                    _productoVarianteRepository.Update(variante);
                }

                if (fisico is not null) continue;
                await _ventaKardexMovimientoRegistrar.RegistrarConfirmacionAsync(venta.Id, new MovimientoInventario
                {
                    ProductoId = producto.Id,
                    ProductoVarianteId = item.ProductoVarianteId,
                    ProductoMarcaSnapshot = detalle.ProductoMarcaSnapshot,
                    ProductoModeloSnapshot = detalle.ProductoModeloSnapshot,
                    ProductoColorSnapshot = detalle.ProductoColorSnapshot,
                    ProductoTallaSnapshot = detalle.ProductoTallaSnapshot,
                    ProductoSkuSnapshot = detalle.ProductoSkuSnapshot,
                    Tipo = TipoMovimientoInventario.Salida,
                    Cantidad = item.Cantidad,
                    StockAnterior = stockAnteriorMovimiento,
                    StockNuevo = stockNuevoMovimiento,
                    PrecioUnitario = precioUnitarioMovimiento,
                    CostoUnitario = costoUnitarioMovimiento,
                    Descripcion = $"Salida por venta {venta.NumeroVenta}",
                    CreadoPorUsuarioId = _currentUser.UsuarioId,
                    CreadoPorNombreUsuario = _currentUser.NombreUsuario
                });
            }

            if (fisico is not null)
            {
                decimal costo = 0m;
                foreach (var h in llaves!)
                {
                    var existencia = saldos!.Existencias[h.Clave];
                    var anterior = existencia.StockFisico;
                    var posterior = checked(anterior - h.Cantidad);
                    await fisico.AjustarStockFisicoPesimistaAsync(h.Clave, anterior, posterior);
                    var lineas = venta.Detalles.Where(d => d.ProductoId == h.ProductoId &&
                        d.ProductoVarianteId == h.ProductoVarianteId && d.AlmacenId == h.AlmacenId &&
                        d.UbicacionAlmacenId == h.UbicacionAlmacenId).ToArray();
                    var primera = lineas[0];
                    var movimiento = new MovimientoInventario
                    {
                        ProductoId = h.ProductoId, Tipo = TipoMovimientoInventario.Salida,
                        Causa = CausaMovimientoInventario.Venta, Cantidad = h.Cantidad,
                        StockAnterior = anterior, StockNuevo = posterior,
                        PrecioUnitario = decimal.Round(lineas.Sum(d => d.Subtotal) / h.Cantidad, 2, MidpointRounding.AwayFromZero),
                        CostoUnitario = primera.CostoUnitarioSnapshot,
                        ProductoSkuSnapshot = primera.ProductoSkuSnapshot, ProductoMarcaSnapshot = primera.ProductoMarcaSnapshot,
                        ProductoModeloSnapshot = primera.ProductoModeloSnapshot, ProductoColorSnapshot = primera.ProductoColorSnapshot,
                        ProductoTallaSnapshot = primera.ProductoTallaSnapshot,
                        Descripcion = $"Salida por venta directa {venta.NumeroVenta}",
                        CreadoPorUsuarioId = _currentUser.UsuarioId, CreadoPorNombreUsuario = _currentUser.NombreUsuario
                    };
                    await _kardex.RegistrarFisicoAsync(movimiento, OrigenMovimientoInventario.DesdeVenta(venta.Id),
                        ContextoFisicoMovimientoInventario.Crear(h.ProductoVarianteId, h.AlmacenId, h.UbicacionAlmacenId,
                            KardexCorrelationId.VentaConfirmar(venta.Id)));
                    costo += DistribucionCosteoVenta.Aplicar(await _costeoPedido!.ValorarAsync(movimiento), lineas);
                }
                var variacionCosto = costo - venta.CostoTotal;
                venta.CostoTotal = costo;
                venta.UtilidadBruta -= variacionCosto;
            }
            await EmitirConfirmacionAsync(venta, empresa);
            numeroConfirmado = venta.NumeroVenta;
        });

        // Conservar auditoría de la escritura autorizada aunque la lectura posterior falle.
        var numero = numeroConfirmado ?? throw new ConflictException(ResultadoDocumentoConfirmado.Mensaje);
        await _auditoria.RegistrarAsync(ModuloSistema.Ventas, AccionPermiso.Confirmar, $"Venta confirmada: {numero}", id);
        var actualizada = await ResultadoDocumentoConfirmado.LeerAsync(() => _ventaRepository.GetByIdAsync(id));
        return ToDto(actualizada);
    }

    // The direct sale and confirmed order share the canonical issuance transaction.
    private async Task<Factura> EmitirConfirmacionAsync(Venta venta, EmpresaConfiguracion empresa,
        PedidoVenta? pedido = null, IReadOnlyList<decimal>? descuentosExactos = null)
    {
        // La emisión no registra un cobro: la autoridad es Factura/FacturaPago.
        // Un borrador anterior puede traer un estado editable, no un pago aplicado.
        venta.EstadoPago = EstadoPago.Pendiente;
        await _movimientoFinancieroRepository.AddAsync(new MovimientoFinanciero
        {
            Tipo = TipoMovimientoFinanciero.Ingreso,
            Categoria = CategoriaMovimientoFinanciero.Venta,
            Concepto = $"Venta {venta.NumeroVenta} - {venta.ClienteNombre}",
            Monto = venta.Total,
            Estado = EstadoMovimientoFinanciero.Pendiente,
            MetodoPagoId = venta.MetodoPagoId,
            MetodoPagoCatalogo = venta.MetodoPagoCatalogo,
            MetodoPago = venta.MetodoPagoCatalogo is null ? null : DerivarMetodoPagoLegacy(venta.MetodoPagoCatalogo),
            EsAutomatico = true,
            ModuloOrigen = "Venta",
            ReferenciaId = venta.Id,
            VentaId = venta.Id,
            CreadoPorUsuarioId = _currentUser.UsuarioId,
            CreadoPorNombreUsuario = _currentUser.NombreUsuario
        });

        venta.Estado = EstadoDocumento.Confirmada;
        venta.ConfirmadoPorUsuarioId = _currentUser.UsuarioId;
        venta.ConfirmadoPorNombreUsuario = _currentUser.NombreUsuario;
        venta.FechaConfirmacion = DateTime.UtcNow;
        _ventaRepository.Update(venta);

        var reservaFiscal=_fiscalInterno is null?null:await _fiscalInterno.ReservarAsync(venta);
        var factura = new Factura
        {
            PerfilFiscalRegionalId=reservaFiscal?.PerfilId,ReglaDocumentoPerfilFiscalId=reservaFiscal?.ReglaDocumentoId,
            NumeroSerieInterna=reservaFiscal?.Numero,CorrelativoInterno=reservaFiscal?.Correlativo,SucursalFiscalId=reservaFiscal?.SucursalFiscalId,
            VentaId = venta.Id,
            NumeroFactura = CrearNumeroTemporal("FAC"),
            Estado = EstadoFactura.Emitida,
            Moneda = empresa.Moneda,
            Referencia = pedido is null ? null : $"PED-{pedido.Id}",
            EmpresaNombre = empresa.NombreComercial,
            EmpresaRTN = empresa.RTN,
            EmpresaTelefono = empresa.Telefono,
            EmpresaCorreo = empresa.Correo,
            EmpresaDireccion = empresa.Direccion,
            ClienteNombre = venta.ClienteNombre,
            ClienteTelefono = venta.ClienteTelefono,
            ClienteIdentidadORTN = venta.ClienteIdentidadORTN,
            ClienteCorreo = venta.ClienteCorreo,
            ClienteDireccion = venta.ClienteDireccion,
            VendedorUsuarioId = _currentUser.UsuarioId ?? 0,
            VendedorNombreUsuario = _currentUser.NombreCompleto ?? _currentUser.NombreUsuario ?? "—",
            GeneradaPorUsuarioId = _currentUser.UsuarioId,
            GeneradaPorNombreUsuario = _currentUser.NombreCompleto ?? _currentUser.NombreUsuario,
            ImporteBruto = venta.ImporteBruto,
            Subtotal = venta.Subtotal,
            Descuento = venta.Descuento,
            Impuesto = venta.Impuesto,
            CostoEnvioId = venta.CostoEnvioId,
            CostoEnvioNombreSnapshot = venta.CostoEnvioNombreSnapshot,
            CostoEnvioDepartamentoSnapshot = venta.CostoEnvioDepartamentoSnapshot,
            CostoEnvioCiudadSnapshot = venta.CostoEnvioCiudadSnapshot,
            CostoEnvioZonaSnapshot = venta.CostoEnvioZonaSnapshot,
            CostoEnvioModalidadSnapshot = venta.CostoEnvioModalidadSnapshot,
            CostoEnvioMontoSnapshot = venta.CostoEnvioMontoSnapshot,
            CostoEnvio = venta.CostoEnvio,
            EnvioExonerado = venta.EnvioExonerado,
            MotivoExoneracionEnvio = venta.MotivoExoneracionEnvio,
            Total = venta.Total,
            SaldoPendiente = venta.Total,
            MetodoPagoCodigoSnapshot = venta.MetodoPagoCatalogo?.Codigo,
            MetodoPagoNombreSnapshot = venta.MetodoPagoCatalogo?.Nombre,
            Detalles = venta.Detalles.Select(d => new FacturaDetalle
            {
                ProductoId = d.ProductoId,
                ProductoVarianteId = d.ProductoVarianteId,
                ProductoNombre = d.ProductoNombreSnapshot,
                ProductoMarca = d.ProductoMarcaSnapshot,
                ProductoModelo = d.ProductoModeloSnapshot,
                VarianteColor = d.ProductoColorSnapshot,
                VarianteTalla = d.ProductoTallaSnapshot,
                VarianteSku = d.ProductoSkuSnapshot,
                Cantidad = d.Cantidad,
                PrecioUnitario = d.PrecioUnitario,
                Subtotal = d.Subtotal
            }).ToList()
        };

        if (descuentosExactos is null)
            await _facturaRepository.AddAsync(factura);
        else
            await _facturaRepository.AddDesdePedidoAsync(factura, descuentosExactos);
        await _facturaRepository.SaveChangesAsync();

        factura.NumeroFactura = $"FAC-{factura.Id:D6}";
        _facturaRepository.Update(factura);

        await _calculoService.RegistrarUsoVentaAsync(
            venta.Id, venta.ClienteId,
            venta.DescuentosAplicados.ToList(),
            venta.ImpuestosAplicados.ToList());

        await _ventaRepository.SaveChangesAsync();
        return factura;
    }

    public async Task<VentaDto?> AnularAsync(int id, string motivo)
    {
        if (string.IsNullOrWhiteSpace(motivo))
            throw new BusinessRuleException("El motivo de anulación es obligatorio.");

        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            var venta = await _ventaRepository.GetByIdForUpdateAsync(id);
            if (venta is null)
                throw new ResourceNotFoundException($"Venta ID '{id}' no encontrada.");

            if (await _facturaRepository.TieneCreditoVigenteEnVentaAsync(venta.Id))
                throw new BusinessRuleException("Revierta las aplicaciones y anule la nota de crédito antes de anular la venta.");
            if (_devoluciones is not null && await _devoluciones.TieneReingresoVigenteParaVentaAsync(venta.Id))
                throw new BusinessRuleException("Anula primero las devoluciones físicas vigentes de esta venta.");
            if (_reservasPedido is not null && await _reservasPedido.TienePedidoParaVentaAsync(venta.Id))
            {
                if (_costeoPedido is null)
                    throw new BusinessRuleException("La venta de un pedido requiere un flujo de reversión fiscal y física integrado.");
                await AnularPedidoInternoFacturadoAsync(venta, motivo.Trim());
                return;
            }
            if (_costeoPedido is not null && venta.Detalles.Any(d => d.AlmacenId.HasValue))
            {
                await AnularVentaDirectaValoradaAsync(venta, motivo.Trim());
                return;
            }
            if (_currentUser.UsuarioId is not int usuario || usuario <= 0)
                throw new ForbiddenAccessException("La anulación requiere un usuario autorizado.");
            var factura = await _facturaRepository.GetByVentaIdAsync(venta.Id)
                ?? throw new BusinessRuleException("No se encontró la factura original de la venta.");
            if (venta.Estado == EstadoDocumento.Anulada && factura.Estado == EstadoFactura.Anulada &&
                venta.MotivoAnulacion == motivo.Trim())
                return;
            if (venta.Estado != EstadoDocumento.Confirmada || venta.EstadoPago != EstadoPago.Pendiente ||
                factura.Estado is not (EstadoFactura.Emitida or EstadoFactura.Vencida) ||
                factura.TotalPagado != 0m || factura.Pagos.Count != 0 ||
                factura.SaldoPendiente != factura.Total || factura.Total != venta.Total || venta.CostoEnvio > 0m)
                throw new BusinessRuleException("La reversión histórica solo admite una factura interna sin cobros, historial de pagos ni envíos.");
            var ingreso = await _movimientoFinancieroRepository.GetByVentaIdAsync(venta.Id);
            if (ingreso is null || !ingreso.EsAutomatico || ingreso.Tipo != TipoMovimientoFinanciero.Ingreso ||
                ingreso.Categoria != CategoriaMovimientoFinanciero.Venta || ingreso.Estado != EstadoMovimientoFinanciero.Pendiente ||
                ingreso.Monto != venta.Total)
                throw new BusinessRuleException("No se acreditó el ingreso original pendiente para anular sin reembolso.");
            await _movimientoFinancieroRepository.VerificarIngresoVentaSinConciliacionAsync(ingreso.Id);

            var demanda = venta.Detalles
                .Select(d => new InventarioDemanda(d.ProductoId, d.ProductoVarianteId, d.Cantidad))
                .ToList();
            var inventario = await _inventarioConcurrency.BloquearYValidarInventarioAsync(demanda, esDeduccion: false);

            foreach (var productoGrupo in inventario.Demandas.GroupBy(x => x.ProductoId))
            {
                var producto = inventario.Productos[productoGrupo.Key];
                producto.Cantidad += productoGrupo.Sum(x => x.Cantidad);
                _productoRepository.Update(producto);
            }

            foreach (var item in inventario.Demandas)
            {
                var producto = inventario.Productos[item.ProductoId];
                var detallesClave = venta.Detalles
                    .Where(d => d.ProductoId == item.ProductoId && d.ProductoVarianteId == item.ProductoVarianteId)
                    .ToList();
                var detalle = detallesClave[0];
                var precioUnitarioMovimiento = detallesClave.Sum(d => d.Subtotal) / item.Cantidad;
                var costoUnitarioMovimiento = detallesClave.Sum(d => d.CostoUnitarioSnapshot * d.Cantidad) / item.Cantidad;

                var stockAnteriorMovimiento = producto.Cantidad - item.Cantidad;
                var stockNuevoMovimiento = producto.Cantidad;

                if (item.ProductoVarianteId.HasValue)
                {
                    var variante = inventario.Variantes[item.ProductoVarianteId.Value];
                    stockAnteriorMovimiento = variante.Cantidad;
                    variante.Cantidad += item.Cantidad;
                    stockNuevoMovimiento = variante.Cantidad;
                    _productoVarianteRepository.Update(variante);
                }

                await _ventaKardexMovimientoRegistrar.RegistrarAnulacionAsync(venta.Id, new MovimientoInventario
                {
                    ProductoId = producto.Id,
                    ProductoVarianteId = item.ProductoVarianteId,
                    ProductoMarcaSnapshot = detalle.ProductoMarcaSnapshot,
                    ProductoModeloSnapshot = detalle.ProductoModeloSnapshot,
                    ProductoColorSnapshot = detalle.ProductoColorSnapshot,
                    ProductoTallaSnapshot = detalle.ProductoTallaSnapshot,
                    ProductoSkuSnapshot = detalle.ProductoSkuSnapshot,
                    Tipo = TipoMovimientoInventario.Entrada,
                    Causa = CausaMovimientoInventario.AnulacionVenta,
                    Cantidad = item.Cantidad,
                    StockAnterior = stockAnteriorMovimiento,
                    StockNuevo = stockNuevoMovimiento,
                    PrecioUnitario = precioUnitarioMovimiento,
                    CostoUnitario = costoUnitarioMovimiento,
                    Descripcion = $"Entrada por anulación de venta {venta.NumeroVenta}. Motivo: {motivo}",
                    CreadoPorUsuarioId = _currentUser.UsuarioId,
                    CreadoPorNombreUsuario = _currentUser.NombreUsuario
                });
            }

            ingreso.Estado = EstadoMovimientoFinanciero.Anulado;
            _movimientoFinancieroRepository.Update(ingreso);

            venta.Estado = EstadoDocumento.Anulada;
            venta.AnuladoPorUsuarioId = _currentUser.UsuarioId;
            venta.AnuladoPorNombreUsuario = _currentUser.NombreUsuario;
            venta.FechaAnulacion = DateTime.UtcNow;
            venta.MotivoAnulacion = motivo.Trim();
            _ventaRepository.Update(venta);

            factura.Estado = EstadoFactura.Anulada;
            factura.FechaAnulacion = venta.FechaAnulacion;
            factura.AnuladaPorUsuarioId = usuario;
            factura.AnuladaPorNombreUsuario = _currentUser.NombreUsuario;
            factura.MotivoAnulacion = motivo.Trim();
            factura.SaldoPendiente = 0m;
            _facturaRepository.Update(factura);

            await _ventaRepository.SaveChangesAsync();
            await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Ventas, AccionPermiso.Anular,
                "Venta histórica anulada con reposición y sin egreso.", venta.Id, nameof(Venta),
                valoresNuevos: new { FacturaId = factura.Id, IngresoId = ingreso.Id }, motivo: motivo.Trim());
        });

        var actualizada = await ResultadoDocumentoConfirmado.LeerAsync(() => _ventaRepository.GetByIdAsync(id));
        return ToDto(actualizada);
    }

    private async Task AnularVentaDirectaValoradaAsync(Venta venta, string motivo)
    {
        if (_currentUser.UsuarioId is not int usuario || usuario <= 0)
            throw new ForbiddenAccessException("La anulación requiere un usuario autorizado.");
        var factura = await _facturaRepository.GetByVentaIdAsync(venta.Id)
            ?? throw new BusinessRuleException("No se encontró la factura original de la venta.");
        if (venta.Estado == EstadoDocumento.Anulada && factura.Estado == EstadoFactura.Anulada && venta.MotivoAnulacion == motivo)
            return;
        if (venta.Estado != EstadoDocumento.Confirmada || venta.EstadoPago != EstadoPago.Pendiente ||
            factura.Estado is not (EstadoFactura.Emitida or EstadoFactura.Vencida) || venta.CostoEnvio > 0m ||
            factura.TotalPagado != 0m || factura.Pagos.Count != 0 || factura.SaldoPendiente != factura.Total)
            throw new BusinessRuleException("Esta reversión solo admite facturas internas sin cobros ni envíos.");
        var ingreso = await _movimientoFinancieroRepository.GetByVentaIdAsync(venta.Id);
        if (ingreso is null || !ingreso.EsAutomatico || ingreso.Tipo != TipoMovimientoFinanciero.Ingreso ||
            ingreso.Categoria != CategoriaMovimientoFinanciero.Venta || ingreso.Estado != EstadoMovimientoFinanciero.Pendiente ||
            ingreso.Monto != venta.Total)
            throw new BusinessRuleException("No se acreditó un ingreso pendiente para anular sin reembolso.");
        await _movimientoFinancieroRepository.VerificarIngresoVentaSinConciliacionAsync(ingreso.Id);
        var existencia = _existenciasPedido ?? throw new InvalidOperationException("Inventario físico no configurado.");
        var costeo = _costeoPedido ?? throw new InvalidOperationException("Costeo no configurado.");
        await costeo.ValidarDocumentosReversiblesAsync(venta.Id, factura.Id);
        await costeo.PrepararAsync();
        var huellas = DocumentoInventarioFisico.Resolver(venta.Detalles.Select(d =>
            (d.ProductoId, d.ProductoVarianteId, d.AlmacenId, d.UbicacionAlmacenId, d.Cantidad)));
        var demanda = venta.Detalles.Select(d => new InventarioDemanda(d.ProductoId, d.ProductoVarianteId, d.Cantidad));
        var stock = await _inventarioConcurrency.BloquearInventarioParaReversionAsync(demanda);
        var saldos = await existencia.BloquearExistenciasParaReversionAsync(huellas);
        foreach (var g in huellas.GroupBy(h => h.ProductoId))
        {
            var producto = stock.Productos[g.Key];
            producto.Cantidad = checked(producto.Cantidad + g.Sum(x => x.Cantidad));
            _productoRepository.Update(producto);
        }
        foreach (var g in huellas.GroupBy(h => h.ProductoVarianteId))
        {
            var variante = stock.Variantes[g.Key];
            variante.Cantidad = checked(variante.Cantidad + g.Sum(x => x.Cantidad));
            _productoVarianteRepository.Update(variante);
        }
        var total = 0m;
        foreach (var h in huellas)
        {
            var anterior = saldos.Existencias[h.Clave].StockFisico;
            var posterior = checked(anterior + h.Cantidad);
            await existencia.AjustarStockFisicoPesimistaAsync(h.Clave, anterior, posterior);
            var mov = new MovimientoInventario
            {
                ProductoId = h.ProductoId, Tipo = TipoMovimientoInventario.Entrada,
                Causa = CausaMovimientoInventario.AnulacionVenta, Cantidad = h.Cantidad,
                StockAnterior = anterior, StockNuevo = posterior, Descripcion = $"Anulación de venta directa {venta.NumeroVenta}",
                CreadoPorUsuarioId = usuario, CreadoPorNombreUsuario = _currentUser.NombreUsuario
            };
            await _kardex.RegistrarFisicoAsync(mov, OrigenMovimientoInventario.DesdeVenta(venta.Id),
                ContextoFisicoMovimientoInventario.Crear(h.ProductoVarianteId, h.AlmacenId, h.UbicacionAlmacenId,
                    KardexCorrelationId.VentaAnular(venta.Id)));
            total += (await costeo.RevertirAsync(mov)).CostoTotal;
        }
        if (total != venta.CostoTotal)
            throw new BusinessRuleException("El costo revertido no coincide con la venta original.");
        var fecha = DateTime.UtcNow;
        ingreso.Estado = EstadoMovimientoFinanciero.Anulado;
        _movimientoFinancieroRepository.Update(ingreso);
        venta.Estado = EstadoDocumento.Anulada;
        venta.FechaAnulacion = fecha;
        venta.AnuladoPorUsuarioId = usuario;
        venta.AnuladoPorNombreUsuario = _currentUser.NombreUsuario;
        venta.MotivoAnulacion = motivo;
        _ventaRepository.Update(venta);
        factura.Estado = EstadoFactura.Anulada;
        factura.FechaAnulacion = fecha;
        factura.AnuladaPorUsuarioId = usuario;
        factura.AnuladaPorNombreUsuario = _currentUser.NombreUsuario;
        factura.MotivoAnulacion = motivo;
        factura.SaldoPendiente = 0m;
        _facturaRepository.Update(factura);
        await _ventaRepository.SaveChangesAsync();
        await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Ventas, AccionPermiso.Anular,
            "Venta directa anulada con reposición física y costo original.", venta.Id, nameof(Venta),
            valoresNuevos: new { FacturaId = factura.Id, CostoRevertido = total }, motivo: motivo);
    }

    public async Task<bool> DeleteBorradorAsync(int id)
    {
        var venta = await _ventaRepository.GetByIdAsync(id);
        if (venta is null) return false;

        if (venta.Estado != EstadoDocumento.Borrador)
            throw new BusinessRuleException("Solo se pueden eliminar ventas en estado Borrador.");

        venta.Detalles.Clear();
        _ventaRepository.Update(venta);
        var eliminado = await _ventaRepository.SaveChangesAsync();
        if (eliminado)
            await _auditoria.RegistrarAsync(ModuloSistema.Ventas, AccionPermiso.Eliminar, $"Borrador de venta eliminado: {venta.NumeroVenta}", venta.Id);
        return eliminado;
    }

    private async Task VincularClienteAsync(Venta venta, CreateVentaDto dto)
    {
        Cliente? cliente = null;
        if (_documentos is not null && !dto.ClienteId.HasValue && !string.IsNullOrWhiteSpace(dto.ClienteIdentidadORTN))
            throw new BusinessRuleException("Selecciona explícitamente la persona y registra su documento protegido en el mantenimiento correspondiente.");


        if (dto.ClienteId.HasValue)
        {
            cliente = await _clienteRepository.GetByIdAsync(dto.ClienteId.Value)
                ?? throw new BusinessRuleException("El cliente seleccionado no existe.");

            if (_documentos is not null && !string.IsNullOrWhiteSpace(dto.ClienteIdentidadORTN) &&
                (cliente.DocumentoTipoId.HasValue || !string.Equals(dto.ClienteIdentidadORTN.Trim(),cliente.IdentidadORTN,StringComparison.Ordinal)))
                throw new BusinessRuleException("El documento de la persona se administra en su registro protegido.");
            if (!cliente.Activo)
                throw new BusinessRuleException("El cliente seleccionado está inactivo.");
        }
        else if (dto.ClienteTelefonoEntrada is not null || DebeGestionarCliente(dto.ClienteNombre, dto.ClienteIdentidadORTN, dto.ClienteCorreo, dto.ClienteTelefono))
        {
            ContactoTelefonicoCambio? contacto=null;
            if(dto.ClienteTelefonoEntrada is not null)
                contacto=await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,dto.ClienteTelefonoEntrada,dto.ClienteTelefono,null,null,null);
            cliente = await _clienteRepository.BuscarCoincidenciaActivaAsync(
                dto.ClienteIdentidadORTN,
                dto.ClienteCorreo,
                contacto?.E164??dto.ClienteTelefono,
                dto.ClienteNombre);

            if (_documentos is not null && cliente?.DocumentoTipoId is not null)
                throw new BusinessRuleException("La coincidencia requiere seleccionar explícitamente la persona.");
            if (cliente is null)
            {
                contacto??=await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,null,dto.ClienteTelefono,null,null,null);
                int tipoClienteId = await _predeterminadoResolver.ResolverIdPredeterminadoAsync();

                cliente = new Cliente
                {
                    Nombre = dto.ClienteNombre.Trim(),
                    Telefono=contacto.Valor, TelefonoE164=contacto.E164, TelefonoReglaId=contacto.ReglaId,
                    IdentidadORTN = dto.ClienteIdentidadORTN,
                    Correo = dto.ClienteCorreo,
                    Direccion = dto.ClienteDireccion,
                    Activo = true,
                    TipoClienteId = tipoClienteId,
                    CreadoPorUsuarioId = _currentUser.UsuarioId,
                    CreadoPorNombreUsuario = _currentUser.NombreUsuario
                };
                await _clienteRepository.AddAsync(cliente);
            }
        }

        if (cliente is null)
        {
            venta.ClienteId = null;
            venta.Cliente = null;
            venta.ClienteNombre = string.IsNullOrWhiteSpace(dto.ClienteNombre) ? "Cliente final" : dto.ClienteNombre.Trim();
            return;
        }

        venta.Cliente = cliente;
        venta.ClienteId = cliente.Id == 0 ? null : cliente.Id;
        venta.ClienteNombre = cliente.Nombre;
        venta.ClienteTelefono = cliente.Telefono;
        venta.ClienteIdentidadORTN = cliente.IdentidadORTN;
        venta.ClienteCorreo = cliente.Correo;
        venta.ClienteDireccion = cliente.Direccion;
    }

    private static bool DebeGestionarCliente(string? nombre, string? identidad, string? correo, string? telefono)
    {
        var nombreNormalizado = nombre?.Trim().ToLower() ?? string.Empty;
        return !string.IsNullOrWhiteSpace(identidad)
            || !string.IsNullOrWhiteSpace(correo)
            || !string.IsNullOrWhiteSpace(telefono)
            || (!string.IsNullOrWhiteSpace(nombreNormalizado) && nombreNormalizado != "cliente final");
    }

    private async Task ArmarDetallesAsync(Venta venta, List<VentaDetalleInputDto> detallesInput, bool validarStock)
    {
        if (detallesInput.Count == 0)
            throw new BusinessRuleException("La venta debe tener al menos un producto.");

        foreach (var input in detallesInput)
        {
            if (input.Cantidad <= 0)
                throw new BusinessRuleException("La cantidad de cada producto debe ser mayor a 0.");
            var producto = await _productoRepository.GetByIdAsync(input.ProductoId)
                ?? throw new BusinessRuleException($"El producto con id {input.ProductoId} no existe.");

            ProductoVariante variante;
            if (input.ProductoVarianteId.HasValue)
            {
                variante = await ObtenerVarianteAsync(input.ProductoVarianteId.Value, producto.Id, exigirActiva: true);
            }
            else
            {
                var tecnica = producto.Variantes.SingleOrDefault(v => v.EsTecnica && v.Activo && !v.Eliminado);
                if (tecnica is null && producto.Variantes.Any(v => !v.EsTecnica && v.Activo && !v.Eliminado))
                    throw new BusinessRuleException($"Debes seleccionar una variante para el producto '{producto.Nombre}'.");
                variante = tecnica
                    ?? throw new BusinessRuleException($"El producto '{producto.Nombre}' no tiene una variante operativa activa. Corrige el inventario antes de venderlo.");
            }

            if (validarStock && variante.Cantidad < input.Cantidad)
                throw new BusinessRuleException(
                    $"Stock insuficiente para '{producto.Nombre}' / '{variante.Sku}': disponible {variante.Cantidad}, solicitado {input.Cantidad}.");

            var costoUnitario = variante.Costo ?? 0m;
            var precioUnitario = ResolverPrecioAutorizado(producto, variante);
            var subtotal = input.Cantidad * precioUnitario;
            var costoTotal = input.Cantidad * costoUnitario;

            venta.Detalles.Add(new VentaDetalle
            {
                ProductoId = producto.Id,
                ProductoVarianteId = variante.Id,
                AlmacenId = input.AlmacenId,
                UbicacionAlmacenId = input.UbicacionAlmacenId,
                Cantidad = input.Cantidad,
                PrecioUnitario = precioUnitario,
                CostoUnitarioSnapshot = costoUnitario,
                Subtotal = subtotal,
                UtilidadBruta = subtotal - costoTotal,
                ProductoNombreSnapshot = producto.Nombre,
                ProductoMarcaSnapshot = variante.Marca?.Nombre ?? string.Empty,
                ProductoModeloSnapshot = variante.Modelo?.Nombre ?? string.Empty,
                ProductoColorSnapshot = variante.Color?.Nombre,
                ProductoTallaSnapshot = variante.Talla?.Nombre,
                ProductoSkuSnapshot = variante.Sku
            });
        }
    }

    private async Task<ProductoVariante> ObtenerVarianteAsync(int varianteId, int productoId, bool exigirActiva)
    {
        var variante = await _productoVarianteRepository.GetByIdAsync(varianteId)
            ?? throw new BusinessRuleException("La variante seleccionada no existe.");
        if (variante.ProductoId != productoId)
            throw new BusinessRuleException("La variante seleccionada no pertenece al producto indicado.");
        if (exigirActiva && !variante.Activo)
            throw new BusinessRuleException($"La variante '{variante.Sku}' está inactiva.");
        return variante;
    }

    public async Task<ResultadoCalculoDto> CalcularVistaPreviaAsync(CalcularVentaRequest request)
    {
        if (request.Detalles.Count == 0)
            throw new BusinessRuleException("La venta debe tener al menos un producto.");

        var entradas = new List<DetalleCalculoInput>();
        foreach (var d in request.Detalles)
        {
            if (d.Cantidad <= 0)
                throw new BusinessRuleException("La cantidad de cada producto debe ser mayor a 0.");

            var producto = await _productoRepository.GetByIdAsync(d.ProductoId)
                ?? throw new BusinessRuleException($"El producto con id {d.ProductoId} no existe.");
            if (!producto.Activo)
                throw new BusinessRuleException($"El producto '{producto.Nombre}' está inactivo.");

            ProductoVariante variante;
            if (d.ProductoVarianteId.HasValue)
            {
                variante = await ObtenerVarianteAsync(d.ProductoVarianteId.Value, producto.Id, exigirActiva: true);
            }
            else
            {
                var tecnica = producto.Variantes.SingleOrDefault(v => v.EsTecnica && v.Activo && !v.Eliminado);
                if (tecnica is null && producto.Variantes.Any(v => !v.EsTecnica && v.Activo && !v.Eliminado))
                    throw new BusinessRuleException($"Debes seleccionar una variante para el producto '{producto.Nombre}'.");
                variante = tecnica
                    ?? throw new BusinessRuleException($"El producto '{producto.Nombre}' no tiene una variante operativa activa. Corrige el inventario antes de cotizarlo.");
            }

            var precioUnitario = ResolverPrecioAutorizado(producto, variante);

            entradas.Add(new DetalleCalculoInput
            {
                ProductoId = producto.Id,
                CategoriaId = producto.CategoriaId,
                Cantidad = d.Cantidad,
                PrecioUnitario = precioUnitario
            });
        }

        return await _calculoService.CalcularVentaAsync(entradas, request.ClienteId, _currentUser.RolId, request.CodigoPromocional, request.CostoEnvioId, request.EnvioExonerado, request.MotivoExoneracionEnvio);
    }

    private static decimal ResolverPrecioAutorizado(Producto producto, ProductoVariante variante)
    {
        var precio = variante.Precio ?? producto.Precio;
        if (precio <= 0)
            throw new BusinessRuleException(
                $"El producto '{producto.Nombre}' no tiene un precio de venta vigente configurado.");
        return precio;
    }

    private async Task CalcularTotalesAsync(Venta venta, string? codigoPromocional, int? costoEnvioId, bool envioExonerado, string? motivoExoneracionEnvio)
    {
        var entradas = venta.Detalles.Select(d => new DetalleCalculoInput
        {
            ProductoId = d.ProductoId,
            CategoriaId = null,
            Cantidad = d.Cantidad,
            PrecioUnitario = d.PrecioUnitario
        }).ToList();

        foreach (var entrada in entradas)
        {
            var producto = await _productoRepository.GetByIdAsync(entrada.ProductoId);
            entrada.CategoriaId = producto?.CategoriaId;
        }

        var resultado = await _calculoService.CalcularVentaAsync(
            entradas, venta.ClienteId, _currentUser.RolId, codigoPromocional, costoEnvioId, envioExonerado, motivoExoneracionEnvio);

        venta.ImporteBruto = resultado.ImporteBruto;
        venta.ImporteProductos = resultado.ImporteProductos;
        venta.Subtotal = resultado.Subtotal;
        venta.Descuento = resultado.TotalDescuento;
        venta.Impuesto = resultado.TotalImpuesto;
        venta.CostoEnvioId = resultado.CostoEnvioId;
        venta.CostoEnvioNombreSnapshot = resultado.CostoEnvioNombre;
        venta.CostoEnvioDepartamentoSnapshot = resultado.CostoEnvioDepartamento;
        venta.CostoEnvioCiudadSnapshot = resultado.CostoEnvioCiudad;
        venta.CostoEnvioZonaSnapshot = resultado.CostoEnvioZona;
        venta.CostoEnvioModalidadSnapshot = resultado.CostoEnvioModalidad;
        venta.CostoEnvioMontoSnapshot = resultado.CostoEnvio;
        venta.CostoEnvio = resultado.CostoEnvio;
        venta.EnvioExonerado = resultado.EnvioExonerado;
        venta.MotivoExoneracionEnvio = resultado.MotivoExoneracionEnvio;
        venta.Total = resultado.Total;
        venta.CostoTotal = venta.Detalles.Sum(d => d.CostoUnitarioSnapshot * d.Cantidad);
        venta.UtilidadBruta = venta.Detalles.Sum(d => d.UtilidadBruta) - venta.Descuento;

        venta.DescuentosAplicados = resultado.DescuentosAplicados.Select(d => new VentaDescuento
        {
            DescuentoId = d.DescuentoId,
            DescuentoNombreSnapshot = d.Nombre,
            DescuentoCodigoSnapshot = d.Codigo ?? string.Empty,
            TipoSnapshot = Enum.Parse<TipoDescuento>(d.Tipo),
            ValorSnapshot = d.Valor,
            MontoAplicado = d.Monto
        }).ToList();

        venta.ImpuestosAplicados = resultado.ImpuestosAplicados.Select(i => new VentaImpuesto
        {
            ImpuestoId = i.ImpuestoId,ReglaImpuestoPerfilFiscalId=i.ReglaImpuestoPerfilFiscalId,
            ImpuestoNombreSnapshot = i.Nombre,
            ImpuestoCodigoSnapshot = i.Codigo,
            TasaSnapshot = i.Tasa,
            BaseImponible = i.BaseImponible,
            MontoAplicado = i.Monto,
            IncluidoEnPrecioSnapshot = i.IncluidoEnPrecio
        }).ToList();

        if (venta.Total < 0)
            throw new BusinessRuleException("El total de la venta no puede ser negativo.");
    }

    private async Task<CatalogoMetodoPago> ResolverMetodoPagoAsync(string valor)
    {
        if (string.IsNullOrWhiteSpace(valor))
            throw new BusinessRuleException("El método de pago es obligatorio.");

        var metodoPago = await _ventaRepository.GetMetodoPagoPorCodigoONombreAsync(valor.Trim());
        return metodoPago
            ?? throw new BusinessRuleException($"El método de pago '{valor.Trim()}' no existe en el catálogo.");
    }

    private static MetodoPago DerivarMetodoPagoLegacy(CatalogoMetodoPago metodoPago)
    {
        if (Enum.TryParse<MetodoPago>(metodoPago.Codigo, true, out var porCodigo))
            return porCodigo;
        if (Enum.TryParse<MetodoPago>(metodoPago.Nombre, true, out var porNombre))
            return porNombre;

        // Compatibilidad transitoria: un método administrable nuevo no representable por el enum
        // se proyecta en la columna legacy como Otro. La FK MetodoPagoId sigue siendo la autoridad.
        return MetodoPago.Otro;
    }

    private static string CrearNumeroTemporal(string prefijo)
    {
        var token = Guid.NewGuid().ToString("N")[..12].ToUpperInvariant();
        return $"{prefijo}-TMP-{token}";
    }

    private static void ValidarEstadoPagoBorrador(string? estado)
    {
        if (!string.IsNullOrWhiteSpace(estado) &&
            !string.Equals(estado.Trim(), nameof(EstadoPago.Pendiente), StringComparison.OrdinalIgnoreCase))
            throw new BusinessRuleException("El estado de pago no se edita en el borrador. Registra el cobro en la factura emitida.");
    }

    private static VentaDto ToDto(Venta v) => new()
    {
        Id = v.Id,
        NumeroVenta = v.NumeroVenta,
        Fecha = v.Fecha,
        ClienteId = v.ClienteId,
        ClienteNombre = v.ClienteNombre,
        ClienteTelefono = v.ClienteTelefono,
        ClienteIdentidadORTN = v.ClienteIdentidadORTN,
        ClienteCorreo = v.ClienteCorreo,
        ClienteDireccion = v.ClienteDireccion,
        Estado = v.Estado.ToString(),
        EstadoPago = v.EstadoPago.ToString(),
        MetodoPago = v.MetodoPagoCatalogo?.Nombre ?? string.Empty,
        ImporteBruto = v.ImporteBruto,
        ImporteProductos = v.ImporteProductos,
        Subtotal = v.Subtotal,
        Descuento = v.Descuento,
        Impuesto = v.Impuesto,
        CostoEnvio = v.CostoEnvio,
        CostoEnvioId = v.CostoEnvioId,
        CostoEnvioNombre = v.CostoEnvioNombreSnapshot,
        CostoEnvioDepartamento = v.CostoEnvioDepartamentoSnapshot,
        CostoEnvioCiudad = v.CostoEnvioCiudadSnapshot,
        CostoEnvioZona = v.CostoEnvioZonaSnapshot,
        CostoEnvioModalidad = v.CostoEnvioModalidadSnapshot,
        EnvioExonerado = v.EnvioExonerado,
        MotivoExoneracionEnvio = v.MotivoExoneracionEnvio,
        Total = v.Total,
        CostoTotal = v.CostoTotal,
        UtilidadBruta = v.UtilidadBruta,
        Notas = v.Notas,
        Detalles = v.Detalles.Select(d => new VentaDetalleDto
        {
            Id = d.Id,
            ProductoId = d.ProductoId,
            ProductoVarianteId = d.ProductoVarianteId,
            AlmacenId = d.AlmacenId,
            UbicacionAlmacenId = d.UbicacionAlmacenId,
            ProductoNombre = d.ProductoNombreSnapshot,
            ProductoMarca = d.ProductoMarcaSnapshot,
            ProductoModelo = d.ProductoModeloSnapshot,
            ProductoColor = d.ProductoColorSnapshot,
            ProductoTalla = d.ProductoTallaSnapshot,
            ProductoSku = d.ProductoSkuSnapshot,
            ProductoImagenPrincipalUrl = d.Producto?.ImagenPrincipal?.Url,
            Cantidad = d.Cantidad,
            PrecioUnitario = d.PrecioUnitario,
            Subtotal = d.Subtotal,
            UtilidadBruta = d.UtilidadBruta
        }).ToList(),
        DescuentosAplicados = v.DescuentosAplicados.Select(d => new DescuentoAplicadoDto
        {
            DescuentoId = d.DescuentoId,
            Nombre = d.DescuentoNombreSnapshot,
            Codigo = d.DescuentoCodigoSnapshot,
            Tipo = d.TipoSnapshot.ToString(),
            Valor = d.ValorSnapshot,
            Monto = d.MontoAplicado
        }).ToList(),
        ImpuestosAplicados = v.ImpuestosAplicados.Select(i => new ImpuestoAplicadoDto
        {
            ImpuestoId = i.ImpuestoId,ReglaImpuestoPerfilFiscalId=i.ReglaImpuestoPerfilFiscalId,
            Nombre = i.ImpuestoNombreSnapshot,
            Codigo = i.ImpuestoCodigoSnapshot,
            Tasa = i.TasaSnapshot,
            BaseImponible = i.BaseImponible,
            Monto = i.MontoAplicado,
            IncluidoEnPrecio = i.IncluidoEnPrecioSnapshot
        }).ToList(),
        FacturaId = v.Factura?.Id,
        NumeroFactura = v.Factura?.NumeroFactura,
        CreadoPorNombreUsuario = v.CreadoPorNombreUsuario,
        FechaCreacion = v.FechaCreacion,
        ConfirmadoPorNombreUsuario = v.ConfirmadoPorNombreUsuario,
        FechaConfirmacion = v.FechaConfirmacion,
        AnuladoPorNombreUsuario = v.AnuladoPorNombreUsuario,
        FechaAnulacion = v.FechaAnulacion,
        MotivoAnulacion = v.MotivoAnulacion
    };
}
