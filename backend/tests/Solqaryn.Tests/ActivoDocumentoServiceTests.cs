using Microsoft.AspNetCore.Http;
using Moq;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class ActivoDocumentoServiceTests
{
    private static StorageTenantContext Scope()=>StorageTenantContext.Desde(new UsuarioTenantScopeActual(19,23,1,"Test",true));
    private static ActivoDocumentoUpload Upload()=>new(){Id=Guid.NewGuid().ToString("N"),Tipo=1,Nombre="Documento",RetencionDias=1,
        Archivo=new FormFile(new MemoryStream(new byte[]{1,2,3}),0,3,"Archivo","qa.pdf"){Headers=new HeaderDictionary(),ContentType="application/pdf"}};
    [Fact] public async Task EmpresaAjenaOActivoInactivo_NoTocaR2()
    {
        var t=Scope();var repo=new Mock<IActivoDocumentoRepository>(MockBehavior.Strict);repo.Setup(x=>x.ExisteActivoAsync(t,8,true,default)).ReturnsAsync(false);
        var storage=new Mock<IActivoDocumentoStorage>(MockBehavior.Strict);
        Assert.Null(await new ActivoDocumentoService(repo.Object,storage.Object,new Mock<IPermisoService>().Object).AnexarAsync(t,8,Upload(),default));
        storage.VerifyNoOtherCalls();
    }
    [Fact] public async Task LectorNoPuedeAdjuntarNiRetirar()
    {
        var t=Scope();var repo=new Mock<IActivoDocumentoRepository>(MockBehavior.Strict);var storage=new Mock<IActivoDocumentoStorage>(MockBehavior.Strict);var permisos=new Mock<IPermisoService>();
        permisos.Setup(x=>x.VerificarPermisoAsync(t.EmpresaId,ModuloSistema.ActivosFijos,AccionPermiso.Editar)).ThrowsAsync(new ForbiddenAccessException("No autorizado."));
        var service=new ActivoDocumentoService(repo.Object,storage.Object,permisos.Object);
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>service.AnexarAsync(t,8,Upload(),default));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>service.RetirarAsync(t,8,Guid.NewGuid().ToString("N"),default));
        repo.VerifyNoOtherCalls();storage.VerifyNoOtherCalls();
    }
}
