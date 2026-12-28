using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCom01VitrinaAuthorityTests
{
    private static GuardarCampanaVitrinaDto Entrada(EstadoCampanaVitrina estado=EstadoCampanaVitrina.Borrador,long version=0)
        =>new(version,TipoSeccionVitrina.Temporada,estado,ModoCampanaVitrina.Manual,"QA",1,5,null,null,[1],[]);
    private readonly Mock<ICampanaVitrinaRepository> repo=new(MockBehavior.Strict);
    private readonly Mock<IUsuarioScopeService> scope=new(MockBehavior.Strict);
    private readonly Mock<IPermisoService> permisos=new(MockBehavior.Strict);
    private readonly Mock<IAuditoriaService> auditoria=new(MockBehavior.Strict);

    private CampanaVitrinaService Servicio()=>new(repo.Object,scope.Object,permisos.Object,auditoria.Object,TimeProvider.System);
    private void Membresia(int empresa)
        =>scope.Setup(x=>x.ObtenerActualAsync(empresa,It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UsuarioTenantScopeActual(99,empresa,88,"Sintético",false));

    [Fact] public async Task PlataformaSinMembresiaNoPuedeLeerNiEscribirCampanas()
    {
        scope.Setup(x=>x.ObtenerActualAsync(7,It.IsAny<CancellationToken>())).ReturnsAsync((UsuarioTenantScopeActual?)null);
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio().ListarAsync(7));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio().GuardarAsync(7,null,Entrada()));
        repo.VerifyNoOtherCalls();permisos.VerifyNoOtherCalls();auditoria.VerifyNoOtherCalls();
    }
    [Fact] public async Task LectorNoCreaNiActiva()
    {
        Membresia(7);
        permisos.Setup(x=>x.VerificarPermisoAsync(7,ModuloSistema.VitrinaComercial,AccionPermiso.Crear))
            .ThrowsAsync(new ForbiddenAccessException("Sin permiso de crear."));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio().GuardarAsync(7,null,Entrada()));
        repo.VerifyNoOtherCalls();auditoria.VerifyNoOtherCalls();
    }
    [Fact] public async Task CrearNoConcedePublicar()
    {
        Membresia(7);
        permisos.Setup(x=>x.VerificarPermisoAsync(7,ModuloSistema.VitrinaComercial,AccionPermiso.Crear)).Returns(Task.CompletedTask);
        permisos.Setup(x=>x.VerificarPermisoAsync(7,ModuloSistema.VitrinaComercial,AccionPermiso.Activar))
            .ThrowsAsync(new ForbiddenAccessException("Sin permiso de publicar."));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio().GuardarAsync(7,null,Entrada(EstadoCampanaVitrina.Publicada)));
        repo.VerifyNoOtherCalls();auditoria.VerifyNoOtherCalls();
    }
    [Fact] public async Task EdicionPublicadaNoEludeActivacion()
    {
        Membresia(7);
        permisos.Setup(x=>x.VerificarPermisoAsync(7,ModuloSistema.VitrinaComercial,AccionPermiso.Editar)).Returns(Task.CompletedTask);
        permisos.Setup(x=>x.VerificarPermisoAsync(7,ModuloSistema.VitrinaComercial,AccionPermiso.Activar))
            .ThrowsAsync(new ForbiddenAccessException("Sin permiso de publicar."));
        repo.Setup(x=>x.ObtenerAsync(7,2,It.IsAny<CancellationToken>()))
            .ReturnsAsync(new CampanaVitrina{Id=2,EmpresaId=7,Estado=EstadoCampanaVitrina.Publicada,Version=1});
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio().GuardarAsync(7,2,Entrada(EstadoCampanaVitrina.Publicada,1)));
        repo.Verify(x=>x.GuardarAsync(It.IsAny<CampanaVitrina>(),It.IsAny<long>(),It.IsAny<Func<Task>>(),It.IsAny<CancellationToken>()),Times.Never);
        auditoria.VerifyNoOtherCalls();
    }
    [Fact] public async Task PausarRequierePermisoDeDesactivacion()
    {
        Membresia(7);
        permisos.Setup(x=>x.VerificarPermisoAsync(7,ModuloSistema.VitrinaComercial,AccionPermiso.Editar)).Returns(Task.CompletedTask);
        permisos.Setup(x=>x.VerificarPermisoAsync(7,ModuloSistema.VitrinaComercial,AccionPermiso.Desactivar))
            .ThrowsAsync(new ForbiddenAccessException("Sin permiso de pausar."));
        repo.Setup(x=>x.ObtenerAsync(7,2,It.IsAny<CancellationToken>()))
            .ReturnsAsync(new CampanaVitrina{Id=2,EmpresaId=7,Estado=EstadoCampanaVitrina.Publicada,Version=1});
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio().GuardarAsync(7,2,Entrada(EstadoCampanaVitrina.Pausada,1)));
        repo.Verify(x=>x.GuardarAsync(It.IsAny<CampanaVitrina>(),It.IsAny<long>(),It.IsAny<Func<Task>>(),It.IsAny<CancellationToken>()),Times.Never);
        auditoria.VerifyNoOtherCalls();
    }
}
