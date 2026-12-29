using Microsoft.AspNetCore.Http;
using Moq;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;
public sealed class SerieExpedienteServiceTests
{
    private static StorageTenantContext Scope()=>StorageTenantContext.Desde(new UsuarioTenantScopeActual(19,23,1,"Test",true));
    private static IdentidadExpedienteSerie Identidad(EstadoSerieInventario estado=EstadoSerieInventario.Disponible,int? lote=null)
        =>new(23,1,2,lote,estado,"SERIE-QA-0077");
    private static EventoExpedienteSerie Evento(int empresa=23,int variante=1,int serie=2,int? lote=null,int etapa=1)
        =>new(empresa,variante,serie,lote,5,3,etapa,6,7,8,"REC-QA",DateTime.UtcNow);
    private static EvidenciaSerieUpload Upload(TipoEvidenciaSerie tipo=TipoEvidenciaSerie.Condicion)
    {
        var stream=new MemoryStream(new byte[]{1,2,3});
        return new(){Id=Guid.NewGuid().ToString("N"),EventoId=3,Tipo=tipo,RetencionDias=5,
            Archivo=new FormFile(stream,0,stream.Length,"Archivo","test.png"){Headers=new HeaderDictionary(),ContentType="image/png"}};
    }
    [Theory]
    [InlineData(24,1,2)]
    [InlineData(23,9,2)]
    [InlineData(23,1,8)]
    public async Task EventoAjenoOHermano_NoTocaStorage(int empresa,int variante,int serie)
    {
        var t=Scope();var repo=new Mock<ISerieExpedienteRepository>(MockBehavior.Strict);
        repo.Setup(x=>x.IdentidadAsync(t,1,2,default)).ReturnsAsync(Identidad());
        repo.Setup(x=>x.EventoAsync(t,1,2,3,default)).ReturnsAsync(Evento(empresa,variante,serie));
        var storage=new Mock<ISerieExpedienteStorage>(MockBehavior.Strict);
        Assert.Null(await new SerieExpedienteService(repo.Object,storage.Object,new Mock<IPermisoService>().Object).AnexarAsync(t,1,2,3,Upload(),default));
        storage.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task SerieSinLote_HistorialExacto_YNumeroEnmascarado()
    {
        var t=Scope();var repo=new Mock<ISerieExpedienteRepository>(MockBehavior.Strict);
        var e=Evento(lote:null);
        repo.Setup(x=>x.IdentidadAsync(t,1,2,default)).ReturnsAsync(Identidad());
        repo.Setup(x=>x.EventosAsync(t,1,2,0,default)).ReturnsAsync(new[]{e});
        var storage=new Mock<ISerieExpedienteStorage>(MockBehavior.Strict);var perm=new Mock<IPermisoService>();
        var dto=await new SerieExpedienteService(repo.Object,storage.Object,perm.Object).ConsultarAsync(t,1,2,0,null,default);
        Assert.NotNull(dto);Assert.Null(dto.LoteId);Assert.Null(Assert.Single(dto.Eventos).LoteId);
        Assert.Equal(2,dto.SerieId);Assert.Equal("•••• 0077",dto.SerieVisible);
        Assert.False(dto.PuedeAnexar);Assert.False(dto.PuedeRetirar);storage.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task HistorialConLote_NoConstituyeNuevaIdentidad()
    {
        var t=Scope();var repo=new Mock<ISerieExpedienteRepository>(MockBehavior.Strict);
        repo.Setup(x=>x.IdentidadAsync(t,1,2,default)).ReturnsAsync(Identidad(lote:9));
        repo.Setup(x=>x.EventosAsync(t,1,2,0,default)).ReturnsAsync(new[]{Evento(lote:4)});
        var dto=await new SerieExpedienteService(repo.Object,new Mock<ISerieExpedienteStorage>(MockBehavior.Strict).Object,new Mock<IPermisoService>().Object).ConsultarAsync(t,1,2,0,null,default);
        Assert.NotNull(dto);Assert.Equal(9,dto.LoteId);Assert.Equal(4,Assert.Single(dto.Eventos).LoteId);
    }
    [Theory]
    [InlineData(EstadoSerieInventario.Vendida)]
    [InlineData(EstadoSerieInventario.Baja)]
    [InlineData(EstadoSerieInventario.EnCuarentena)]
    public async Task PostVentaOBaja_SinVentas_NoConsultaEventos(EstadoSerieInventario estado)
    {
        var t=Scope();var repo=new Mock<ISerieExpedienteRepository>(MockBehavior.Strict);
        repo.Setup(x=>x.IdentidadAsync(t,1,2,default)).ReturnsAsync(Identidad(estado));
        var storage=new Mock<ISerieExpedienteStorage>(MockBehavior.Strict);var p=new Mock<IPermisoService>();
        p.Setup(x=>x.VerificarPermisoAsync(23,ModuloSistema.Ventas,AccionPermiso.Ver)).ThrowsAsync(new ForbiddenAccessException("sin permiso postventa"));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>new SerieExpedienteService(repo.Object,storage.Object,p.Object).ConsultarAsync(t,1,2,0,null,default));
        repo.Verify(x=>x.IdentidadAsync(t,1,2,default),Times.Once);repo.VerifyNoOtherCalls();storage.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task Baja_NoAdmiteAnexoAunqueTengaPermisos()
    {
        var t=Scope();var repo=new Mock<ISerieExpedienteRepository>(MockBehavior.Strict);
        repo.Setup(x=>x.IdentidadAsync(t,1,2,default)).ReturnsAsync(Identidad(EstadoSerieInventario.Baja));
        var storage=new Mock<ISerieExpedienteStorage>(MockBehavior.Strict);
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>new SerieExpedienteService(repo.Object,storage.Object,new Mock<IPermisoService>().Object).AnexarAsync(t,1,2,3,Upload(),default));
        storage.VerifyNoOtherCalls();
    }
    [Fact]
    public async Task DespachoNoSeInfiereDeRecepcion()
    {
        var t=Scope();var repo=new Mock<ISerieExpedienteRepository>(MockBehavior.Strict);
        repo.Setup(x=>x.IdentidadAsync(t,1,2,default)).ReturnsAsync(Identidad());
        repo.Setup(x=>x.EventoAsync(t,1,2,3,default)).ReturnsAsync(Evento(etapa:1));
        var storage=new Mock<ISerieExpedienteStorage>(MockBehavior.Strict);
        await Assert.ThrowsAsync<BusinessRuleException>(()=>new SerieExpedienteService(repo.Object,storage.Object,new Mock<IPermisoService>().Object).AnexarAsync(t,1,2,3,Upload(TipoEvidenciaSerie.Despacho),default));
        storage.VerifyNoOtherCalls();
    }
}
