using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Enums;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Moq;
using Xunit;

namespace Solqaryn.Tests;

public sealed class N26DevolucionProveedorQaRegressionTests
{
    [Fact]
    public async Task Confirmar_repetido_no_persiste_ni_duplica_auditoria()
    {
        var devolucion = CrearDevolucionValida();
        devolucion.Confirmar(7, "qa", DateTime.UtcNow);

        var repository = new Mock<IDevolucionProveedorRepository>(MockBehavior.Strict);
        repository.Setup(x => x.GetByIdForUpdateAsync(91)).ReturnsAsync(devolucion);
        repository.Setup(x => x.GetByIdAsync(91, false)).ReturnsAsync(devolucion);

        var auditoria = new Mock<IAuditoriaService>(MockBehavior.Strict);
        var service = CrearService(repository.Object, auditoria.Object, anulada: false);

        var resultado = await service.ConfirmarAsync(91);

        Assert.Equal(devolucion.Id, resultado.Id);
        Assert.Equal(devolucion.Estado, resultado.Estado);
        repository.Verify(x => x.SaveChangesAsync(), Times.Never);
        auditoria.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Anular_repetido_no_persiste_ni_duplica_auditoria()
    {
        var devolucion = CrearDevolucionValida();
        devolucion.Confirmar(7, "qa", DateTime.UtcNow.AddMinutes(-1));
        devolucion.Anular(7, "Motivo QA", DateTime.UtcNow);

        var repository = new Mock<IDevolucionProveedorRepository>(MockBehavior.Strict);
        repository.Setup(x => x.GetByIdForUpdateAsync(91)).ReturnsAsync(devolucion);
        repository.Setup(x => x.GetByIdAsync(91, false)).ReturnsAsync(devolucion);

        var auditoria = new Mock<IAuditoriaService>(MockBehavior.Strict);
        var service = CrearService(repository.Object, auditoria.Object, anulada: true);

        var resultado = await service.AnularAsync(91, new AnularDevolucionProveedorDto { Motivo = "Motivo repetido" });

        Assert.Equal(devolucion.Id, resultado.Id);
        Assert.Equal(devolucion.Estado, resultado.Estado);
        Assert.Equal("Motivo QA", devolucion.MotivoAnulacion);
        repository.Verify(x => x.SaveChangesAsync(), Times.Never);
        auditoria.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Anular_historica_sin_salida_original_no_crea_stock_ni_edita_documento()
    {
        var devolucion = CrearDevolucionValida();
        devolucion.Confirmar(7, "qa", DateTime.UtcNow);
        var repository = new Mock<IDevolucionProveedorRepository>(MockBehavior.Strict);
        repository.Setup(x => x.GetByIdForUpdateAsync(91)).ReturnsAsync(devolucion);
        repository.Setup(x => x.GetByIdAsync(91, false)).ReturnsAsync(devolucion);
        var auditoria = new Mock<IAuditoriaService>(MockBehavior.Strict);
        var service = CrearService(repository.Object, auditoria.Object, anulada: false, sinHuella: true);
        await Assert.ThrowsAsync<BusinessRuleException>(() => service.AnularAsync(91,
            new AnularDevolucionProveedorDto { Motivo = "Sin evidencia" }));
        Assert.Equal(EstadoDevolucionProveedor.Confirmada, devolucion.Estado);
        repository.Verify(x => x.SaveChangesAsync(), Times.Never);
        auditoria.VerifyNoOtherCalls();
    }

    private static DevolucionProveedorService CrearService(
        IDevolucionProveedorRepository repository,
        IAuditoriaService auditoria, bool anulada, bool sinHuella = false)
    {
        var currentUser = new Mock<ICurrentUserService>(MockBehavior.Strict);
        currentUser.SetupGet(x => x.UsuarioId).Returns(7);

        var unitOfWork = new Mock<IUnitOfWork>(MockBehavior.Strict);
        unitOfWork
            .Setup(x => x.ExecuteInTransactionAsync(It.IsAny<Func<Task>>()))
            .Returns((Func<Task> operation) => operation());

        var lockOrigen = new Mock<IDevolucionProveedorBloqueoOrigen>(MockBehavior.Strict);
        lockOrigen.Setup(x => x.BloquearAsync(101, 30, 20, 40, 10)).Returns(Task.CompletedTask);
        var movimientos = new Mock<IMovimientoInventarioRepository>(MockBehavior.Strict);
        var existentes = new List<MovimientoInventario>();
        if (!sinHuella)
        {
            existentes.Add(Movimiento(false));
            if (anulada) existentes.Add(Movimiento(true));
        }
        movimientos.Setup(x => x.GetMovimientosDevolucionProveedorAsync(91))
            .ReturnsAsync(existentes);
        var traza = new Mock<IDevolucionProveedorTrazabilidad>(MockBehavior.Strict);
        traza.Setup(x => x.VerificarReintentoAsync(It.IsAny<IReadOnlyDictionary<int, MovimientoInventario>>(), null))
            .Returns(Task.CompletedTask);
        var operacion = new DevolucionProveedorOperacionFisica(() => 101, e => e == 101, lockOrigen.Object,
            new DevolucionProveedorExistenciaMaterializador(Mock.Of<IExistenciaVarianteConcurrencyService>(MockBehavior.Strict)),
            new DevolucionProveedorKardexRegistrar(Mock.Of<IKardexMovimientoWriter>(MockBehavior.Strict),
                movimientos.Object, currentUser.Object),
            traza.Object, () => null);

        return new DevolucionProveedorService(
            repository,
            Mock.Of<IRecepcionCompraRepository>(),
            Mock.Of<IFacturaProveedorRepository>(),
            currentUser.Object,
            unitOfWork.Object,
            auditoria, operacion);
    }

    private static MovimientoInventario Movimiento(bool reverso) => new()
    {
        Id = reverso ? 3 : 2,
        DevolucionProveedorId = 91,
        ProductoId = 500,
        ProductoVarianteId = 600,
        AlmacenId = 700,
        Cantidad = 1,
        StockAnterior = reverso ? 4 : 5,
        StockNuevo = reverso ? 5 : 4,
        Tipo = reverso ? TipoMovimientoInventario.Entrada : TipoMovimientoInventario.Salida,
        Causa = reverso ? CausaMovimientoInventario.AnulacionDevolucionProveedor : CausaMovimientoInventario.DevolucionProveedor,
        CorrelationId = DevolucionProveedorKardexRegistrar.Correlacion(91, 201, reverso)
    };

    private static DevolucionProveedor CrearDevolucionValida() => new()
    {
        Id = 91,
        NumeroDevolucion = "DVP-QA-000091",
        ProveedorId = 10,
        OrdenCompraId = 40,
        RecepcionCompraId = 20,
        FacturaProveedorId = 30,
        ProveedorNombreSnapshot = "Proveedor QA",
        Moneda = "HNL",
        Motivo = "QA regresión",
        Detalles = new List<DevolucionProveedorDetalle>
        {
            new()
            {
                Id = 201,
                DevolucionProveedorId = 91,
                RecepcionCompraDetalleId = 200,
                OrdenCompraDetalleId = 400,
                ProductoId = 500,
                ProductoVarianteId = 600,
                AlmacenId = 700,
                Cantidad = 1m,
                CostoUnitarioSnapshot = 10m,
                ImpuestoUnitarioSnapshot = 1.5m,
                ProductoNombreSnapshot = "Producto QA"
            }
        }
    };
}
