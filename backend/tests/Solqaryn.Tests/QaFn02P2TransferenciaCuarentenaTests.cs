using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn02P2TransferenciaCuarentenaTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task TrasladoNoReclasificaCuarentenaComoVendible(bool estabaEnTransito)
    {
        var linea = new TransferenciaInventarioDetalle { Id=14, ProductoVarianteId=8 };
        linea.EstablecerCantidadSolicitada(1);
        var transferencia = new TransferenciaInventario
        {
            Id=9, Numero="QA-P2-TR", AlmacenOrigenId=10, AlmacenDestinoId=11,
            AlmacenOrigen=new Almacen { Id=10, Tipo=TipoAlmacen.Cuarentena },
            AlmacenDestino=new Almacen { Id=11, Tipo=TipoAlmacen.Bodega },
            Detalles=new List<TransferenciaInventarioDetalle>{linea}
        };
        transferencia.Solicitar(1, DateTime.UtcNow);
        linea.AprobarCantidad(1);
        transferencia.Aprobar(1, DateTime.UtcNow);
        if (estabaEnTransito)
        {
            linea.RegistrarDespacho(1);
            transferencia.MarcarEnTransito(1,DateTime.UtcNow);
        }
        var repo=new Mock<ITransferenciaInventarioRepository>(MockBehavior.Strict);
        repo.Setup(x=>x.GetByIdForUpdateAsync(9)).ReturnsAsync(transferencia);
        var atomic=new Mock<IUnitOfWork>();
        atomic.Setup(x=>x.ExecuteInTransactionAsync(It.IsAny<Func<Task>>())).Returns((Func<Task> op)=>op());
        var usuario=new Mock<ICurrentUserService>();
        usuario.SetupGet(x=>x.UsuarioId).Returns(1);
        usuario.SetupGet(x=>x.EstaAutenticado).Returns(true);
        var saldos=new Mock<IExistenciaVarianteConcurrencyService>(MockBehavior.Strict);
        var kardex=new Mock<IKardexMovimientoWriter>(MockBehavior.Strict);
        var svc=new TransferenciaInventarioMovimientoService(repo.Object,
            new TransferenciaInventarioExistenciaService(saldos.Object),kardex.Object,usuario.Object,atomic.Object);

        var error=await Assert.ThrowsAsync<BusinessRuleException>(()=>estabaEnTransito
            ? svc.RecibirAsync(9,new RecibirTransferenciaInventarioDto())
            : svc.DespacharAsync(9,new DespacharTransferenciaInventarioDto()));
        Assert.Contains("Cuarentena",error.Message);
        Assert.Equal(estabaEnTransito?EstadoTransferenciaInventario.EnTransito:EstadoTransferenciaInventario.Aprobada,transferencia.Estado);
        saldos.VerifyNoOtherCalls();
        kardex.VerifyNoOtherCalls();
    }
}
