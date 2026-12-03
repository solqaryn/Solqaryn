using Moq;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public sealed class N23RecepcionCompraFechasUtcTests
{
    [Fact]
    public async Task Lectura_DocumentoBorrador_PreservaFechasNulas()
    {
        var dto = await CrearServicio(CrearRecepcion()).GetByIdAsync(17);
        Assert.NotNull(dto);
        Assert.Null(dto!.FechaRecepcionUtc);
        Assert.Null(dto.FechaAnulacionUtc);
    }

    [Theory]
    [InlineData(DateTimeKind.Utc, 8)]
    [InlineData(DateTimeKind.Unspecified, 0)]
    public async Task Lectura_ConfirmacionYAnulacion_ConservanUtcYMicrosegundos(DateTimeKind kind, int ticksResiduales)
    {
        var recepcion = CrearRecepcion();
        var inicio = new DateTime(2026, 12, 3, 15, 23, 32, DateTimeKind.Utc).AddTicks(9652250);
        var fin = new DateTime(2026, 12, 3, 15, 23, 35, DateTimeKind.Utc).AddTicks(3722110);
        recepcion.Confirmar(7, "QA", DateTime.SpecifyKind(inicio.AddTicks(ticksResiduales), kind));
        recepcion.Anular(7, "QA", DateTime.SpecifyKind(fin.AddTicks(ticksResiduales), kind));

        var dto = await CrearServicio(recepcion).GetByIdAsync(17);
        Assert.NotNull(dto);
        Assert.Equal<DateTime?>(inicio, dto!.FechaRecepcionUtc);
        Assert.Equal<DateTime?>(fin, dto.FechaAnulacionUtc);
        Assert.Equal(DateTimeKind.Utc, dto.FechaRecepcionUtc!.Value.Kind);
        Assert.Equal(DateTimeKind.Utc, dto.FechaAnulacionUtc!.Value.Kind);
    }

    private static RecepcionCompra CrearRecepcion()
    {
        var detalle = new RecepcionCompraDetalle
        {
            OrdenCompraDetalleId = 100, ProductoId = 200, ProductoVarianteId = 300,
            AlmacenId = 400, CostoUnitarioSnapshot = 25m,
            ProductoSkuSnapshot = "SKU-001", ProductoNombreSnapshot = "Producto QA"
        };
        detalle.EstablecerCantidades(cantidadRecibida: 4m);
        return new RecepcionCompra
        {
            Id = 17, NumeroRecepcion = "RC-QA", OrdenCompraId = 10,
            Detalles = new List<RecepcionCompraDetalle> { detalle }
        };
    }

    private static RecepcionCompraService CrearServicio(RecepcionCompra recepcion)
    {
        var repository = new Mock<IRecepcionCompraRepository>();
        repository.Setup(x => x.GetByIdAsync(17, false)).ReturnsAsync(recepcion);
        var user = Mock.Of<ICurrentUserService>();
        return new RecepcionCompraService(repository.Object, Mock.Of<IOrdenCompraRepository>(),
            Mock.Of<IAlmacenRepository>(), Mock.Of<IUbicacionAlmacenRepository>(),
            Mock.Of<IMovimientoInventarioRepository>(),
            new RecepcionCompraExistenciaMaterializador(Mock.Of<IExistenciaVarianteConcurrencyService>()),
            new RecepcionCompraKardexRegistrar(Mock.Of<IKardexMovimientoWriter>(), user),
            user, Mock.Of<IUnitOfWork>(), Mock.Of<IAuditoriaService>());
    }
}
