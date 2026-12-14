using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Moq;
using Xunit;

namespace Solqaryn.Tests;

public class VentaServiceTests
{
    private readonly Mock<IVentaRepository> _ventaRepoMock = new();
    private readonly Mock<IClienteRepository> _clienteRepoMock = new();
    private readonly Mock<IProductoRepository> _productoRepoMock = new();
    private readonly Mock<IProductoVarianteRepository> _varianteRepoMock = new();
    private readonly Mock<IInventarioConcurrencyService> _inventarioConcurrencyMock = new();
    private readonly Mock<IFacturaRepository> _facturaRepoMock = new();
    private readonly Mock<IMovimientoInventarioRepository> _movInvRepoMock = new();
    private readonly Mock<IMovimientoFinancieroRepository> _movFinRepoMock = new();
    private readonly Mock<IEmpresaConfiguracionService> _empresaMock = new();
    private readonly Mock<ICalculoService> _calculoMock = new();
    private readonly Mock<ICurrentUserService> _currentUserMock = new();
    private readonly Mock<IAuditoriaService> _auditoriaMock = new();
    private readonly Mock<ITipoClientePredeterminadoResolver> _predeterminadoResolverMock = new();
    private readonly VentaService _service;

    public VentaServiceTests()
    {
        _currentUserMock.Setup(c => c.UsuarioId).Returns(4);
        _currentUserMock.Setup(c => c.NombreUsuario).Returns("vendedor1");
        _currentUserMock.Setup(c => c.NombreCompleto).Returns("Vendedor Uno");
        _ventaRepoMock.Setup(r => r.SaveChangesAsync()).ReturnsAsync(true);
        _empresaMock.Setup(e => e.GetActivaEntidadAsync()).ReturnsAsync(new EmpresaConfiguracion());
        _predeterminadoResolverMock.Setup(r => r.ResolverIdPredeterminadoAsync()).ReturnsAsync(1);

        _service = new VentaService(
            _ventaRepoMock.Object,
            _clienteRepoMock.Object,
            _productoRepoMock.Object,
            _varianteRepoMock.Object,
            _inventarioConcurrencyMock.Object,
            _facturaRepoMock.Object,
            _movInvRepoMock.Object,
            _movFinRepoMock.Object,
            _empresaMock.Object,
            _calculoMock.Object,
            _currentUserMock.Object,
            new FakeUnitOfWork(),
            _auditoriaMock.Object,
            _predeterminadoResolverMock.Object);
    }

    private static Producto ProductoDePrueba(int id = 1, int cantidad = 10) =>
        new() { Id = id, Nombre = "Mouse", Marca = "Logitech", Modelo = "M185", Cantidad = cantidad, Costo = 5, Precio = 10 };

    private static Venta VentaDePrueba(int cantidadDetalle = 3, decimal precio = 10, int? varianteId = null)
    {
        var venta = new Venta { Id = 1, NumeroVenta = "VEN-000001", ClienteNombre = "Cliente final", Estado = EstadoDocumento.Borrador };
        venta.Detalles.Add(new VentaDetalle
        {
            ProductoId = 1,
            ProductoVarianteId = varianteId,
            Cantidad = cantidadDetalle,
            PrecioUnitario = precio,
            CostoUnitarioSnapshot = 5,
            Subtotal = cantidadDetalle * precio,
            UtilidadBruta = cantidadDetalle * (precio - 5),
            ProductoNombreSnapshot = "Mouse",
            ProductoMarcaSnapshot = "Logitech",
            ProductoModeloSnapshot = "M185",
            ProductoColorSnapshot = varianteId.HasValue ? "Negro" : null,
            ProductoSkuSnapshot = varianteId.HasValue ? "M185-BLK" : null
        });
        venta.Total = cantidadDetalle * precio;
        return venta;
    }

    private void PrepararBloqueos(Venta venta, Producto producto, ProductoVariante? variante = null)
    {
        _ventaRepoMock.Setup(r => r.GetByIdForUpdateAsync(venta.Id)).ReturnsAsync(venta);
        _ventaRepoMock.Setup(r => r.GetByIdAsync(venta.Id)).ReturnsAsync(venta);

        var productos = new Dictionary<int, Producto> { [producto.Id] = producto };
        var variantes = variante is null
            ? new Dictionary<int, ProductoVariante>()
            : new Dictionary<int, ProductoVariante> { [variante.Id] = variante };

        _inventarioConcurrencyMock
            .Setup(c => c.BloquearYValidarInventarioAsync(
                It.IsAny<IEnumerable<InventarioDemanda>>(),
                It.IsAny<bool>()))
            .ReturnsAsync(new InventarioLockSet(
                productos,
                variantes,
                venta.Detalles
                    .Select(d => new InventarioDemanda(d.ProductoId, d.ProductoVarianteId, d.Cantidad))
                    .ToList()));
    }

    [Fact]
    public async Task ServicioComercial_VentaFacturaYAnulacion_NoMueveExistencias()
    {
        var http = new Microsoft.AspNetCore.Http.DefaultHttpContext();
        http.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 17;
        var accessor = new Microsoft.AspNetCore.Http.HttpContextAccessor { HttpContext = http };
        var producto = new Producto { Id = 18, EmpresaId = 17, Nombre = "Servicio", Activo = true,
            TipoInventario = TipoInventario.ServicioNoInventariable, Precio = 75m, Costo = 5m };
        _productoRepoMock.Setup(r => r.GetByIdAsync(18)).ReturnsAsync(producto);
        _productoRepoMock.Setup(r => r.GetByIdsForReadLockAsync(It.IsAny<IEnumerable<int>>()))
            .ReturnsAsync(new List<Producto> { producto });
        _varianteRepoMock.Setup(r => r.GetByProductoIdAsync(18, true)).ReturnsAsync(new List<ProductoVariante>());
        _ventaRepoMock.Setup(r => r.GetMetodoPagoPorCodigoONombreAsync("Efectivo"))
            .ReturnsAsync(new Solqaryn.Domain.Entities.Catalogos.MetodoPago { Id = 1, Codigo = "Efectivo", Nombre = "Efectivo", Activo = true });
        _calculoMock.Setup(c => c.CalcularVentaAsync(
                It.IsAny<List<DetalleCalculoInput>>(), It.IsAny<int?>(), It.IsAny<int?>(),
                It.IsAny<string?>(), It.IsAny<int?>(), It.IsAny<bool>(), It.IsAny<string?>()))
            .ReturnsAsync(new ResultadoCalculoDto { Subtotal = 150m, Total = 150m });
        _empresaMock.Setup(e => e.GetTenantAsync(17, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ConfigEmpresaTenantDto { EmpresaId = 17, Nombre = "Empresa 17" });
        Venta? venta = null;
        Factura? factura = null;
        _ventaRepoMock.Setup(r => r.AddAsync(It.IsAny<Venta>()))
            .Callback<Venta>(v => { v.Id = 99; venta = v; }).Returns(Task.CompletedTask);
        _ventaRepoMock.Setup(r => r.GetByIdForUpdateAsync(99)).ReturnsAsync(() => venta);
        _ventaRepoMock.Setup(r => r.GetByIdAsync(99)).ReturnsAsync(() => venta);
        _facturaRepoMock.Setup(r => r.AddAsync(It.IsAny<Factura>()))
            .Callback<Factura>(f => { f.Id = 100; factura = f; }).Returns(Task.CompletedTask);
        _facturaRepoMock.Setup(r => r.GetByVentaIdAsync(99)).ReturnsAsync(() => factura);
        var service = new VentaService(_ventaRepoMock.Object, _clienteRepoMock.Object,
            _productoRepoMock.Object, _varianteRepoMock.Object, _inventarioConcurrencyMock.Object,
            _facturaRepoMock.Object, _movInvRepoMock.Object, _movFinRepoMock.Object, _empresaMock.Object,
            _calculoMock.Object, _currentUserMock.Object, new FakeUnitOfWork(), _auditoriaMock.Object,
            _predeterminadoResolverMock.Object, tenantHttpContextAccessor: accessor);
        var dto = new CreateVentaDto { ClienteNombre = "Cliente final", MetodoPago = "Efectivo",
            Detalles = [new VentaDetalleInputDto { ProductoId = 18, Cantidad = 2, PrecioUnitario = 1m }] };
        foreach (var vigente in new[]
        {
            new Producto { Id = 18, EmpresaId = 17, Nombre = "Servicio", Activo = true,
                TipoInventario = TipoInventario.ServicioNoInventariable, Precio = 80m, Costo = 5m },
            new Producto { Id = 18, EmpresaId = 17, Nombre = "Servicio", Activo = true,
                TipoInventario = TipoInventario.ServicioNoInventariable, Precio = 75m, Costo = 6m },
            new Producto { Id = 18, EmpresaId = 17, Nombre = "Servicio renombrado", Activo = true,
                TipoInventario = TipoInventario.ServicioNoInventariable, Precio = 75m, Costo = 5m }
        })
        {
            _productoRepoMock.Setup(r => r.GetByIdsForReadLockAsync(It.IsAny<IEnumerable<int>>()))
                .ReturnsAsync(new List<Producto> { vigente });
            await Assert.ThrowsAsync<BusinessRuleException>(() => service.CreateAsync(dto));
        }
        _ventaRepoMock.Verify(r => r.AddAsync(It.IsAny<Venta>()), Times.Never);
        var productoVigente = new Producto { Id = 18, EmpresaId = 17, Nombre = "Servicio", Activo = true,
            TipoInventario = TipoInventario.ServicioNoInventariable, Precio = 75m, Costo = 5m, CategoriaId = 23 };
        _productoRepoMock.Setup(r => r.GetByIdsForReadLockAsync(It.IsAny<IEnumerable<int>>()))
            .ReturnsAsync(new List<Producto> { productoVigente });
        var creada = await service.CreateAsync(dto);
        _auditoriaMock.Verify(a => a.RegistrarEstrictoAsync(ModuloSistema.Ventas, AccionPermiso.Crear,
            It.IsAny<string>(), 99, "Venta", null, It.IsAny<object>(), null, "Exito", null), Times.Once);
        _calculoMock.Verify(c => c.CalcularVentaAsync(
            It.Is<List<DetalleCalculoInput>>(lines => lines.Count == 1 && lines[0].CategoriaId == 23),
            It.IsAny<int?>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<int?>(),
            It.IsAny<bool>(), It.IsAny<string?>()), Times.Once);
        // El control histórico de confirmación vuelve a observar el catálogo real.
        _productoRepoMock.Setup(r => r.GetByIdsForReadLockAsync(It.IsAny<IEnumerable<int>>()))
            .ReturnsAsync(new List<Producto> { producto });
        Assert.Equal(TipoInventario.ServicioNoInventariable, creada.Detalles.Single().TipoInventarioSnapshot);
        Assert.Equal(75m, creada.Detalles.Single().PrecioUnitario);
        Assert.Null(creada.Detalles.Single().ProductoVarianteId);
        producto.Cantidad = 1;
        await Assert.ThrowsAsync<BusinessRuleException>(() => service.ConfirmarAsync(99));
        Assert.Null(factura);
        producto.Cantidad = 0;
        producto.Precio = 90m;
        await service.ConfirmarAsync(99);
        Assert.NotNull(factura);
        Assert.Equal(TipoInventario.ServicioNoInventariable, factura!.Detalles.Single().TipoInventarioSnapshot);
        Assert.Equal(150m, factura.Total);
        Assert.Equal(75m, factura.Detalles.Single().PrecioUnitario);
        await service.AnularAsync(99, "Reversión comercial");
        _auditoriaMock.Verify(a => a.RegistrarEstrictoAsync(ModuloSistema.Ventas, AccionPermiso.Confirmar,
            It.IsAny<string>(), 99, "Venta", null, null, null, "Exito", null), Times.Once);
        _auditoriaMock.Verify(a => a.RegistrarEstrictoAsync(ModuloSistema.Ventas, AccionPermiso.Anular,
            It.IsAny<string>(), 99, "Venta", null, null, "Reversión comercial", "Exito", null), Times.Once);
        Assert.Equal(0, producto.Cantidad);
        _inventarioConcurrencyMock.Verify(c => c.BloquearYValidarInventarioAsync(
            It.IsAny<IEnumerable<InventarioDemanda>>(), It.IsAny<bool>()), Times.Never);
        accessor.HttpContext = null;
    }

    [Fact]
    public async Task DeleteBorradorAsync_ServicioSinEmpresaVerificada_NoMutaSnapshot()
    {
        var venta = VentaDePrueba();
        venta.EmpresaId = 17;
        venta.Detalles.Single().TipoInventarioSnapshot = TipoInventario.ServicioNoInventariable;
        _ventaRepoMock.Setup(r => r.GetByIdForUpdateAsync(venta.Id)).ReturnsAsync(venta);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => _service.DeleteBorradorAsync(venta.Id));
        Assert.False(venta.Eliminado);
        Assert.Single(venta.Detalles);
        _ventaRepoMock.Verify(r => r.SaveChangesAsync(), Times.Never);
    }

    [Fact]
    public async Task CreateAsync_ClienteAutomatico_HeredaTenantRBAC_NoHeader()
    {
        var http = new Microsoft.AspNetCore.Http.DefaultHttpContext();
        http.Items[Solqaryn.Application.Security.VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = 17;
        http.Request.Headers["X-Empresa-Id"] = "99";
        var accessor = new Microsoft.AspNetCore.Http.HttpContextAccessor { HttpContext = http };
        var producto = ProductoDePrueba();
        producto.Variantes.Add(new ProductoVariante
        {
            Id = 8, ProductoId = producto.Id, Sku = "TEC-CLIENTE", Cantidad = 10,
            Costo = 5, Precio = 10, EsTecnica = true, Activo = true
        });
        _productoRepoMock.Setup(r => r.GetByIdAsync(producto.Id)).ReturnsAsync(producto);
        _ventaRepoMock.Setup(r => r.GetMetodoPagoPorCodigoONombreAsync("Efectivo"))
            .ReturnsAsync(new Solqaryn.Domain.Entities.Catalogos.MetodoPago
            {
                Id = 1, Codigo = "Efectivo", Nombre = "Efectivo", Activo = true
            });
        _calculoMock.Setup(c => c.CalcularVentaAsync(
                It.IsAny<List<DetalleCalculoInput>>(), It.IsAny<int?>(), It.IsAny<int?>(),
                It.IsAny<string?>(), It.IsAny<int?>(), It.IsAny<bool>(), It.IsAny<string?>()))
            .ReturnsAsync(new ResultadoCalculoDto { Subtotal = 10, Total = 10 });
        Cliente? clienteCreado = null;
        Venta? ventaCreada = null;
        _clienteRepoMock.Setup(r => r.AddAsync(It.IsAny<Cliente>()))
            .Callback<Cliente>(c => clienteCreado = c).Returns(Task.CompletedTask);
        _ventaRepoMock.Setup(r => r.AddAsync(It.IsAny<Venta>()))
            .Callback<Venta>(v => ventaCreada = v).Returns(Task.CompletedTask);
        var servicio = new VentaService(
            _ventaRepoMock.Object, _clienteRepoMock.Object, _productoRepoMock.Object,
            _varianteRepoMock.Object, _inventarioConcurrencyMock.Object, _facturaRepoMock.Object,
            _movInvRepoMock.Object, _movFinRepoMock.Object, _empresaMock.Object,
            _calculoMock.Object, _currentUserMock.Object, new FakeUnitOfWork(),
            _auditoriaMock.Object, _predeterminadoResolverMock.Object,
            tenantHttpContextAccessor: accessor);

        await servicio.CreateAsync(new CreateVentaDto
        {
            ClienteNombre = "Cliente de la empresa 17",
            ClienteCorreo = "cliente17@example.invalid",
            Detalles = new List<VentaDetalleInputDto>
            {
                new() { ProductoId = producto.Id, Cantidad = 1, PrecioUnitario = 10 }
            }
        });

        Assert.NotNull(clienteCreado);
        Assert.NotNull(ventaCreada);
        Assert.Equal(17, ventaCreada!.EmpresaId);
        Assert.Equal(17, clienteCreado!.EmpresaId);
        Assert.Same(clienteCreado, ventaCreada.Cliente);
        Assert.NotEqual(99, clienteCreado.EmpresaId);
    }

    [Fact]
    public async Task ConfirmarAsync_Reduce_Stock_Y_Guarda_Vendedor()
    {
        var producto = ProductoDePrueba(cantidad: 10);
        var venta = VentaDePrueba(cantidadDetalle: 3);
        PrepararBloqueos(venta, producto);

        var resultado = await _service.ConfirmarAsync(1);

        Assert.Equal(7, producto.Cantidad);
        Assert.Equal("Confirmada", resultado!.Estado);
        Assert.Equal(4, venta.ConfirmadoPorUsuarioId);
        Assert.Equal("vendedor1", venta.ConfirmadoPorNombreUsuario);
        _movInvRepoMock.Verify(r => r.AddConOrigenTipadoAsync(
            It.Is<MovimientoInventario>(m => m.Tipo == TipoMovimientoInventario.Salida && m.Cantidad == 3),
            It.Is<OrigenMovimientoInventario>(o => o.VentaId == venta.Id && o.CompraId == null && o.ConsumoInsumoId == null)), Times.Once);
        _movInvRepoMock.Verify(r => r.AddAsync(It.IsAny<MovimientoInventario>()), Times.Never);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task MutacionConfirmada_SinRelecturaVisible_NoDevuelveDtoNiRepiteMovimiento(bool anular)
    {
        var producto = ProductoDePrueba(cantidad: anular ? 7 : 10);
        var venta = VentaDePrueba(cantidadDetalle: 3);
        if (anular)
            venta.Estado = EstadoDocumento.Confirmada;
        PrepararBloqueos(venta, producto);
        _ventaRepoMock.Setup(r => r.GetByIdAsync(venta.Id)).ReturnsAsync((Venta?)null);

        var resultado = anular
            ? await _service.AnularAsync(venta.Id, "Relectura no visible")
            : await _service.ConfirmarAsync(venta.Id);

        Assert.Null(resultado);
        Assert.Equal(anular ? EstadoDocumento.Anulada : EstadoDocumento.Confirmada, venta.Estado);
        Assert.Equal(anular ? 10 : 7, producto.Cantidad);
        _ventaRepoMock.Verify(r => r.GetByIdForUpdateAsync(venta.Id), Times.Once);
        _ventaRepoMock.Verify(r => r.GetByIdAsync(venta.Id), Times.Once);
        _movInvRepoMock.Verify(r => r.AddConOrigenTipadoAsync(
            It.IsAny<MovimientoInventario>(), It.IsAny<OrigenMovimientoInventario>()), Times.Once);
    }

    [Fact]
    public async Task ConfirmarAsync_Variante_Reduce_Stock_Exacto_Y_Consolidado()
    {
        var producto = ProductoDePrueba(cantidad: 10);
        var variante = new ProductoVariante { Id = 8, ProductoId = 1, Sku = "M185-BLK", Cantidad = 6, Activo = true };
        var venta = VentaDePrueba(cantidadDetalle: 2, varianteId: variante.Id);
        PrepararBloqueos(venta, producto, variante);

        var resultado = await _service.ConfirmarAsync(1);

        Assert.Equal(4, variante.Cantidad);
        Assert.Equal(8, producto.Cantidad);
        Assert.Equal("M185-BLK", resultado!.Detalles.Single().ProductoSku);
        _movInvRepoMock.Verify(r => r.AddConOrigenTipadoAsync(
            It.Is<MovimientoInventario>(m => m.ProductoVarianteId == 8 && m.StockAnterior == 6 && m.StockNuevo == 4),
            It.Is<OrigenMovimientoInventario>(o => o.VentaId == venta.Id)), Times.Once);
    }

    [Fact]
    public async Task ConfirmarAsync_Variante_Sin_Stock_No_Confirma()
    {
        var producto = ProductoDePrueba(cantidad: 10);
        var variante = new ProductoVariante { Id = 8, ProductoId = 1, Sku = "M185-BLK", Cantidad = 1, Activo = true };
        var venta = VentaDePrueba(cantidadDetalle: 2, varianteId: variante.Id);
        PrepararBloqueos(venta, producto, variante);
        _inventarioConcurrencyMock
            .Setup(c => c.BloquearYValidarInventarioAsync(It.IsAny<IEnumerable<InventarioDemanda>>(), true))
            .ThrowsAsync(new BusinessRuleException("Stock insuficiente."));

        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.ConfirmarAsync(1));
        Assert.Equal(1, variante.Cantidad);
        Assert.Equal(10, producto.Cantidad);
    }

    [Fact]
    public async Task ConfirmarAsync_Sin_Stock_Suficiente_No_Confirma()
    {
        var producto = ProductoDePrueba(cantidad: 2);
        var venta = VentaDePrueba(cantidadDetalle: 5);
        PrepararBloqueos(venta, producto);
        _inventarioConcurrencyMock
            .Setup(c => c.BloquearYValidarInventarioAsync(It.IsAny<IEnumerable<InventarioDemanda>>(), true))
            .ThrowsAsync(new BusinessRuleException("Stock insuficiente."));

        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.ConfirmarAsync(1));

        Assert.Equal(2, producto.Cantidad);
        Assert.Equal(EstadoDocumento.Borrador, venta.Estado);
        _movInvRepoMock.Verify(r => r.AddConOrigenTipadoAsync(It.IsAny<MovimientoInventario>(), It.IsAny<OrigenMovimientoInventario>()), Times.Never);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(99)]
    public async Task ConfirmarAsync_TipoNoVendible_RechazaAntesDeMutarInventario(int tipo)
    {
        var producto = ProductoDePrueba(cantidad: 10);
        producto.TipoInventario = (TipoInventario)tipo;
        var variante = new ProductoVariante { Id = 8, ProductoId = 1, Sku = "M185-BLK", Cantidad = 6, Activo = true };
        var venta = VentaDePrueba(cantidadDetalle: 2, varianteId: variante.Id);
        PrepararBloqueos(venta, producto, variante);

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => _service.ConfirmarAsync(venta.Id));

        Assert.Contains("no puede venderse ni facturarse", error.Message);
        Assert.Equal(10, producto.Cantidad);
        Assert.Equal(6, variante.Cantidad);
        Assert.Equal(EstadoDocumento.Borrador, venta.Estado);
        _productoRepoMock.Verify(r => r.Update(It.IsAny<Producto>()), Times.Never);
        _varianteRepoMock.Verify(r => r.Update(It.IsAny<ProductoVariante>()), Times.Never);
        _movInvRepoMock.Verify(r => r.AddConOrigenTipadoAsync(It.IsAny<MovimientoInventario>(), It.IsAny<OrigenMovimientoInventario>()), Times.Never);
        _movFinRepoMock.Verify(r => r.AddAsync(It.IsAny<MovimientoFinanciero>()), Times.Never);
        _facturaRepoMock.Verify(r => r.AddAsync(It.IsAny<Factura>()), Times.Never);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(99)]
    public async Task CalcularVistaPreviaAsync_TipoNoVendible_NoConsultaVarianteNiCalcula(int tipo)
    {
        var producto = ProductoDePrueba();
        producto.TipoInventario = (TipoInventario)tipo;
        _productoRepoMock.Setup(r => r.GetByIdAsync(producto.Id)).ReturnsAsync(producto);

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => _service.CalcularVistaPreviaAsync(new CalcularVentaRequest
        {
            Detalles = { new VentaDetalleInputDto { ProductoId = producto.Id, ProductoVarianteId = 8, Cantidad = 1 } }
        }));

        Assert.Contains("no puede venderse ni facturarse", error.Message);
        _varianteRepoMock.Verify(r => r.GetByIdAsync(It.IsAny<int>()), Times.Never);
        _calculoMock.Verify(c => c.CalcularVentaAsync(It.IsAny<List<DetalleCalculoInput>>(),
            It.IsAny<int?>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<int?>(), It.IsAny<bool>(), It.IsAny<string?>()), Times.Never);
    }

    [Fact]
    public async Task ConfirmarAsync_Genera_Factura_Con_Vendedor_Correcto()
    {
        var producto = ProductoDePrueba(cantidad: 10);
        var venta = VentaDePrueba(cantidadDetalle: 2);
        PrepararBloqueos(venta, producto);
        Factura? facturaCreada = null;
        _facturaRepoMock.Setup(r => r.AddAsync(It.IsAny<Factura>()))
            .Callback<Factura>(f => { f.Id = 1; facturaCreada = f; })
            .Returns(Task.CompletedTask);

        await _service.ConfirmarAsync(1);

        Assert.NotNull(facturaCreada);
        Assert.Equal("FAC-000001", facturaCreada!.NumeroFactura);
        Assert.Equal("Vendedor Uno", facturaCreada.VendedorNombreUsuario);
        Assert.Equal(4, facturaCreada.GeneradaPorUsuarioId);
    }

    [Fact]
    public async Task AnularAsync_Revierte_Stock_Y_Anula_Factura()
    {
        var producto = ProductoDePrueba(cantidad: 7);
        var venta = VentaDePrueba(cantidadDetalle: 3);
        venta.Estado = EstadoDocumento.Confirmada;
        var factura = new Factura { Id = 1, VentaId = 1, NumeroFactura = "FAC-000001", Estado = EstadoFactura.Emitida };
        PrepararBloqueos(venta, producto);
        _facturaRepoMock.Setup(r => r.GetByVentaIdAsync(1)).ReturnsAsync(factura);

        var resultado = await _service.AnularAsync(1, "Cliente se arrepintió");

        Assert.Equal(10, producto.Cantidad);
        Assert.Equal("Anulada", resultado!.Estado);
        Assert.Equal(EstadoFactura.Anulada, factura.Estado);
        Assert.Equal("Cliente se arrepintió", factura.MotivoAnulacion);
        _movInvRepoMock.Verify(r => r.AddConOrigenTipadoAsync(
            It.Is<MovimientoInventario>(m => m.Causa == CausaMovimientoInventario.AnulacionVenta && m.Tipo == TipoMovimientoInventario.Entrada),
            It.Is<OrigenMovimientoInventario>(o => o.VentaId == venta.Id)), Times.Once);
    }

    [Fact]
    public async Task AnularAsync_Variante_Restaura_Stock_Exacto()
    {
        var producto = ProductoDePrueba(cantidad: 8);
        var variante = new ProductoVariante { Id = 8, ProductoId = 1, Sku = "M185-BLK", Cantidad = 4, Activo = false };
        var venta = VentaDePrueba(cantidadDetalle: 2, varianteId: 8);
        venta.Estado = EstadoDocumento.Confirmada;
        PrepararBloqueos(venta, producto, variante);

        await _service.AnularAsync(1, "Anulación controlada");

        Assert.Equal(6, variante.Cantidad);
        Assert.Equal(10, producto.Cantidad);
    }

    [Fact]
    public async Task GetByIdAsync_Incluye_Imagen_Principal_Del_Producto()
    {
        var producto = ProductoDePrueba();
        producto.Imagenes.Add(new ProductoImagen { Id = 11, Url = "https://res.cloudinary.com/demo/image/upload/producto-venta.webp", EsPrincipal = true, Orden = 0 });
        var venta = VentaDePrueba(cantidadDetalle: 1);
        venta.Detalles.Single().Producto = producto;
        _ventaRepoMock.Setup(r => r.GetByIdAsync(1)).ReturnsAsync(venta);

        var resultado = await _service.GetByIdAsync(1);

        Assert.Equal("https://res.cloudinary.com/demo/image/upload/producto-venta.webp", resultado!.Detalles.Single().ProductoImagenPrincipalUrl);
    }

    [Fact]
    public async Task CalcularVistaPreviaAsync_Usa_Precio_Autorizado_EIgnora_Precio_Cliente()
    {
        var producto = ProductoDePrueba();
        var variante = new ProductoVariante
        {
            Id = 8,
            ProductoId = producto.Id,
            Sku = "M185-BLK",
            Precio = 200m,
            Cantidad = 10,
            Activo = true
        };
        producto.Variantes.Add(variante);
        _productoRepoMock.Setup(r => r.GetByIdAsync(producto.Id)).ReturnsAsync(producto);
        _varianteRepoMock.Setup(r => r.GetByIdAsync(variante.Id)).ReturnsAsync(variante);
        _calculoMock.Setup(c => c.CalcularVentaAsync(
                It.Is<List<DetalleCalculoInput>>(d => d.Count == 1 && d[0].PrecioUnitario == 200m),
                It.IsAny<int?>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<int?>(), It.IsAny<bool>(), It.IsAny<string?>()))
            .ReturnsAsync(new ResultadoCalculoDto { Subtotal = 200m, Total = 200m });

        await _service.CalcularVistaPreviaAsync(new CalcularVentaRequest
        {
            Detalles =
            {
                new VentaDetalleInputDto
                {
                    ProductoId = producto.Id,
                    ProductoVarianteId = variante.Id,
                    Cantidad = 1,
                    PrecioUnitario = 1m
                }
            }
        });

        _calculoMock.Verify(c => c.CalcularVentaAsync(
            It.Is<List<DetalleCalculoInput>>(d => d.Single().PrecioUnitario == 200m),
            It.IsAny<int?>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<int?>(), It.IsAny<bool>(), It.IsAny<string?>()), Times.Once);
    }

    [Fact]
    public async Task CalcularVistaPreviaAsync_Rechaza_Producto_Sin_Precio_Vigente()
    {
        var producto = ProductoDePrueba();
        producto.Precio = 0m;
        var variante = new ProductoVariante
        {
            Id = 8,
            ProductoId = producto.Id,
            Sku = "M185-BLK",
            Precio = null,
            Cantidad = 10,
            Activo = true
        };
        producto.Variantes.Add(variante);
        _productoRepoMock.Setup(r => r.GetByIdAsync(producto.Id)).ReturnsAsync(producto);
        _varianteRepoMock.Setup(r => r.GetByIdAsync(variante.Id)).ReturnsAsync(variante);

        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.CalcularVistaPreviaAsync(new CalcularVentaRequest
        {
            Detalles =
            {
                new VentaDetalleInputDto
                {
                    ProductoId = producto.Id,
                    ProductoVarianteId = variante.Id,
                    Cantidad = 1,
                    PrecioUnitario = 999999m
                }
            }
        }));
    }
}
