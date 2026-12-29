using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
using Xunit;
namespace Solqaryn.Tests;
public sealed class ActivoCicloServiceTests
{
    [Fact] public async Task SinTenantYRevisionPlataforma_NoMutanNiConsultanSinAutoridad()
    {
        var repo=new Mock<IActivoCicloRepository>(MockBehavior.Strict);
        var scope=new Mock<IUsuarioScopeService>();var perms=new Mock<IPermisoService>(MockBehavior.Strict);
        var audit=new Mock<IAuditoriaService>(MockBehavior.Strict);
        var servicio=new ActivoCicloService(repo.Object,scope.Object,perms.Object,audit.Object);
        var ct=CancellationToken.None;
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>servicio.EstadoAsync(1,1,ct));
        scope.Setup(x=>x.ObtenerActualAsync(1,ct)).ReturnsAsync(new UsuarioTenantScopeActual(7,1,9,"Lector",false){EsRevisionPlataforma=true});
        var d=new RegistrarActivoEventoDto(Guid.NewGuid().ToString("N"),1,5,new DateOnly(2026,12,29),"QA",null,null,null,null,null,null,null,null,null,null,null,null,null);
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>servicio.RegistrarAsync(1,1,d,false,ct));
        repo.VerifyNoOtherCalls();perms.VerifyNoOtherCalls();audit.VerifyNoOtherCalls();
    }
    [Fact] public async Task LectorNoPuedeRegistrarNiDisponerYConfirmacionEsSeparada()
    {
        var repo=new Mock<IActivoCicloRepository>(MockBehavior.Strict);
        var scope=new Mock<IUsuarioScopeService>();var perms=new Mock<IPermisoService>(MockBehavior.Strict);
        var audit=new Mock<IAuditoriaService>(MockBehavior.Strict);var ct=CancellationToken.None;
        scope.Setup(x=>x.ObtenerActualAsync(1,ct)).ReturnsAsync(new UsuarioTenantScopeActual(7,1,9,"Lector",false));
        perms.Setup(x=>x.VerificarPermisoAsync(1,ModuloSistema.ActivosFijos,AccionPermiso.Ver)).Returns(Task.CompletedTask);
        perms.Setup(x=>x.VerificarPermisoAsync(1,ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial)).Returns(Task.CompletedTask);
        perms.Setup(x=>x.VerificarPermisoAsync(1,ModuloSistema.ActivosFijos,AccionPermiso.CambiarEstado)).ThrowsAsync(new ForbiddenAccessException("Sin permiso."));
        perms.Setup(x=>x.VerificarPermisoAsync(1,ModuloSistema.ActivosFijos,AccionPermiso.Confirmar)).ThrowsAsync(new ForbiddenAccessException("Sin autorización de disposición."));
        repo.Setup(x=>x.EstadoCicloAsync(1,1,ct)).ReturnsAsync((ActivoCicloDto?)null);
        var servicio=new ActivoCicloService(repo.Object,scope.Object,perms.Object,audit.Object);
        var d=new RegistrarActivoEventoDto(Guid.NewGuid().ToString("N"),1,5,new DateOnly(2026,12,29),"QA",null,null,null,null,null,null,null,null,null,null,null,null,null);
        Assert.Null(await servicio.EstadoAsync(1,1,ct));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>servicio.RegistrarAsync(1,1,d,false,ct));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>servicio.RegistrarAsync(1,1,d with{Tipo=10},true,ct));
        repo.Verify(x=>x.EstadoCicloAsync(1,1,ct),Times.Once);repo.VerifyNoOtherCalls();audit.VerifyNoOtherCalls();
    }
}
