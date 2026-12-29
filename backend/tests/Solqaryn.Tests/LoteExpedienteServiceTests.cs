using Microsoft.AspNetCore.Http;
using Moq;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
using Xunit;
namespace Solqaryn.Tests;
public sealed class LoteExpedienteServiceTests
{
    private static StorageTenantContext Scope()=>StorageTenantContext.Desde(new UsuarioTenantScopeActual(19,23,1,"Test",true));
    private static EvidenciaLoteUpload Upload()
    {
        var stream=new MemoryStream(new byte[]{1,2,3});
        return new(){Id=Guid.NewGuid().ToString("N"),EventoId=3,Tipo=TipoEvidenciaLote.Inspeccion,RetencionDias=5,
            Archivo=new FormFile(stream,0,stream.Length,"Archivo","test.png"){Headers=new HeaderDictionary(),ContentType="image/png"}};
    }
    [Fact]
    public async Task EventoAjeno_NoTocaStorage()
    {
        var repo=new Mock<ILoteExpedienteRepository>(MockBehavior.Strict);
        var storage=new Mock<ILoteExpedienteStorage>(MockBehavior.Strict);
        var permisos=new Mock<IPermisoService>();
        var t=Scope();repo.Setup(x=>x.EventoAsync(t,1,2,3,default)).ReturnsAsync((EventoExpedienteLote?)null);
        Assert.Null(await new LoteExpedienteService(repo.Object,storage.Object,permisos.Object).AnexarAsync(t,1,2,3,Upload(),default));
        storage.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task InventarioSinPermisoCompras_NoConsultaNiStorage()
    {
        var repo=new Mock<ILoteExpedienteRepository>(MockBehavior.Strict);
        var storage=new Mock<ILoteExpedienteStorage>(MockBehavior.Strict);
        var permisos=new Mock<IPermisoService>();
        permisos.Setup(x=>x.VerificarPermisoAsync(23,ModuloSistema.Compras,AccionPermiso.Ver)).ThrowsAsync(new ForbiddenAccessException("sin permiso"));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>new LoteExpedienteService(repo.Object,storage.Object,permisos.Object).ConsultarAsync(Scope(),1,2,0,null,default));
        repo.VerifyNoOtherCalls();storage.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task EventoDeVentas_SinLecturaOrigen_NoDescarga()
    {
        var t=Scope();var repo=new Mock<ILoteExpedienteRepository>(MockBehavior.Strict);
        repo.Setup(x=>x.EventoAsync(t,1,2,3,default)).ReturnsAsync(new EventoExpedienteLote(23,1,2,5,3,4,6,7,8,"REC-QA",DateTime.UtcNow));
        var storage=new Mock<ILoteExpedienteStorage>(MockBehavior.Strict);
        var permisos=new Mock<IPermisoService>();
        permisos.Setup(x=>x.VerificarPermisoAsync(23,ModuloSistema.Ventas,AccionPermiso.Ver)).ThrowsAsync(new ForbiddenAccessException("sin permiso"));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>new LoteExpedienteService(repo.Object,storage.Object,permisos.Object).DescargarAsync(t,1,2,3,Guid.NewGuid().ToString("N"),default));
        storage.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task RetencionNoValida_RechazoAntesDeConsultar()
    {
        var repo=new Mock<ILoteExpedienteRepository>(MockBehavior.Strict);var storage=new Mock<ILoteExpedienteStorage>(MockBehavior.Strict);
        var u=Upload();u.RetencionDias=-1;
        await Assert.ThrowsAsync<BusinessRuleException>(()=>new LoteExpedienteService(repo.Object,storage.Object,new Mock<IPermisoService>().Object).AnexarAsync(Scope(),1,2,3,u,default));
        repo.VerifyNoOtherCalls();storage.VerifyNoOtherCalls();
    }
}
