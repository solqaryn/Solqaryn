using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using System.Data;
using Xunit;

namespace Solqaryn.Tests;
public sealed partial class QaGeo01CatalogoMySqlTests
{
    [Fact,Trait("Category","Integration")]
    public async Task GEO06_tasas_versionadas_con_dos_empresas_historia_y_reintento()
    {
        var opts=Opciones("test_qa_geo06_"+Guid.NewGuid().ToString("N"));var ct=CancellationToken.None;
        await using var seed=new AppDbContext(opts);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
            await QaTiposCambioPhysicalContract.VerificarAsync(seed,ct);
            await seed.Database.GetService<IMigrator>().MigrateAsync(QaMonedaBasePhysicalContract.MigrationId,ct);
            Assert.Contains(QaTiposCambioPhysicalContract.MigrationId,await seed.Database.GetPendingMigrationsAsync(ct));
            await seed.Database.MigrateAsync(ct);
            await QaTiposCambioPhysicalContract.VerificarAsync(seed,ct);
            Assert.False(seed.Database.HasPendingModelChanges());
            var a=new Empresa("QA FX A");var b=new Empresa("QA FX B");
            seed.AddRange(a,b);await seed.SaveChangesAsync(ct);
            seed.AddRange(new ConfigEmpresa(a.Id),new ConfigEmpresa(b.Id));await seed.SaveChangesAsync(ct);
            int paisA,paisB,fuente;MonedaEspecificacionPlataformaDto ra,rb;
            var ahora=DateTime.UtcNow;ahora=new DateTime(ahora.Ticks/10*10,DateTimeKind.Utc);
            TipoCambioReferenciaDto primera;
            await using(var global=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(true)))
            {
                var s=Servicio(global,true);
                fuente=(await s.RegistrarFuenteAsync(new("QA fuente FX","1","geo06","prueba interna",new string('e',64)),ct)).Id;
                var region=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Region,null,new("029","QA",fuente,null),ct)).Id;
                var prefijo=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Prefijo,null,new("1",null,fuente,null),ct)).Id;
                var idioma=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Idioma,null,new("en","QA",fuente,null),ct)).Id;
                var zona=(await s.GuardarReferenciaAsync(GeoTipoReferencia.ZonaHoraria,null,new("America/New_York",null,fuente,null),ct)).Id;
                var ma=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new("JPY","Unidad entera QA",fuente,null),ct)).Id;
                var mb=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new("HNL","Unidad decimal QA",fuente,null),ct)).Id;
                GeoPaisGuardarDto Pais(string i2,string i3,int m)=>new(i2,i3,"País QA "+i2,region,fuente,null,[new(prefijo,fuente)],[new(idioma,fuente)],[new(m,fuente)],[new(zona,fuente)]);
                paisA=(await s.GuardarPaisAsync(null,Pais("XX","XXX",ma),ct)).Pais.Id;
                paisB=(await s.GuardarPaisAsync(null,Pais("YY","YYY",mb),ct)).Pais.Id;
                ra=await s.RegistrarEspecificacionAsync(new(ma,"¥",0,fuente),ct);
                rb=await s.RegistrarEspecificacionAsync(new(mb,"L",2,fuente),ct);
                ra=await s.CambiarEstadoEspecificacionAsync(ra.Regla.Id,true,ra.Regla.Revision,ct);
                rb=await s.CambiarEstadoEspecificacionAsync(rb.Regla.Id,true,rb.Regla.Revision,ct);
                var dto=new TipoCambioRegistrarDto(ra.Regla.Id,rb.Regla.Id,fuente,"2.535",ahora.AddMinutes(-2),ahora.AddHours(1));
                await Assert.ThrowsAsync<BusinessRuleException>(()=>s.RegistrarTipoCambioAsync(dto with {DestinoPorOrigen="2e3"},ct));
                primera=await s.RegistrarTipoCambioAsync(dto,ct);
                Assert.Equal(primera.Id,(await s.RegistrarTipoCambioAsync(dto,ct)).Id);
                Assert.Single((await s.ListarTiposCambioAsync(null,null,null,1,25,ct)).Items);
                primera=await s.CambiarEstadoTipoCambioAsync(primera.Id,true,primera.Revision,ct);
                Assert.NotNull(primera.PublicadaUtc);
                await Assert.ThrowsAsync<ConflictException>(()=>s.CambiarEstadoTipoCambioAsync(primera.Id,false,1,ct));
            }
            MonedaBaseService Moneda(AppDbContext db,int empresa,bool permitido=true)
            {
                var current=new Mock<ICurrentUserService>();current.SetupGet(x=>x.EstaAutenticado).Returns(true);
                current.SetupGet(x=>x.EmpresaEntradaId).Returns(empresa);
                var scope=new Mock<IUsuarioScopeService>();scope.Setup(x=>x.ObtenerActualAsync(empresa,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(10,empresa,2,"QA",false));
                var permiso=new Mock<IPermisoService>();permiso.Setup(x=>x.VerificarPermisoAsync(empresa,ModuloSistema.Configuracion,It.IsAny<AccionPermiso>())).Returns(permitido?Task.CompletedTask:Task.FromException(new ForbiddenAccessException("Sin permiso")));
                return new MonedaBaseService(db,current.Object,scope.Object,permiso.Object);
            }
            async Task Seleccionar(int empresa,int pais,MonedaEspecificacionPlataformaDto r)
            {
                await using var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,empresa));
                await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
                var cfg=await db.Set<ConfigEmpresa>().SingleAsync(x=>x.EmpresaId==empresa,ct);
                await Moneda(db,empresa).AplicarEmpresaAsync(cfg,new(pais,r.Regla.Id,r.Regla.Revision),ct);
                cfg.Version++;await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
            }
            await Seleccionar(a.Id,paisA,ra);await Seleccionar(b.Id,paisB,rb);
            TipoCambioCotizacionDto snapshot;
            await using(var dbA=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var c=new CotizadorTipoCambioService(dbA,Moneda(dbA,a.Id));
                Assert.Single((await c.ListarDestinosAsync(null,1,25,ct)).Items);
                snapshot=await c.CotizarAsync(new(rb.Regla.Id,"3"),ct);
                Assert.Equal("7.61",snapshot.ImporteDestino);Assert.Equal("2.535",snapshot.Tasa);
                Assert.Equal("JPY",snapshot.CodigoOrigen);Assert.Equal("HNL",snapshot.CodigoDestino);
                Assert.Equal(primera.Id,snapshot.TasaId);
                await Assert.ThrowsAsync<BusinessRuleException>(()=>c.CotizarAsync(new(rb.Regla.Id,"1.5"),ct));
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio(dbA,false,a.Id).ListarTiposCambioAsync(null,null,null,1,25,ct));
                var sinPermiso=new CotizadorTipoCambioService(dbA,Moneda(dbA,a.Id,false));
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>sinPermiso.ListarDestinosAsync(null,1,25,ct));
            }
            await using(var dbB=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,b.Id)))
            {
                var c=new CotizadorTipoCambioService(dbB,Moneda(dbB,b.Id));
                Assert.Empty((await c.ListarDestinosAsync(null,1,25,ct)).Items);
                await Assert.ThrowsAsync<ConflictException>(()=>c.CotizarAsync(new(ra.Regla.Id,"3.20"),ct));
            }
            await using(var global=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(true)))
            {
                var s=Servicio(global,true);
                var siguiente=await s.RegistrarTipoCambioAsync(new(ra.Regla.Id,rb.Regla.Id,fuente,"3",ahora.AddMinutes(-1),ahora.AddHours(2)),ct);
                await Assert.ThrowsAsync<ConflictException>(()=>s.CambiarEstadoTipoCambioAsync(siguiente.Id,true,siguiente.Revision,ct));
                var retirada=await s.CambiarEstadoTipoCambioAsync(primera.Id,false,primera.Revision,ct);
                Assert.NotNull(retirada.RetiradaUtc);Assert.Equal("2.535",retirada.DestinoPorOrigen);
                await s.CambiarEstadoTipoCambioAsync(siguiente.Id,true,siguiente.Revision,ct);
            }
            await using(var dbA=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var c=new CotizadorTipoCambioService(dbA,Moneda(dbA,a.Id));var nueva=await c.CotizarAsync(new(rb.Regla.Id,"3"),ct);
                Assert.Equal("9",nueva.ImporteDestino);Assert.NotEqual(snapshot.TasaId,nueva.TasaId);Assert.Equal("7.61",snapshot.ImporteDestino);
            }
            // Una publicación futura no autoriza cotizar antes de su vigencia;
            // una tasa inversa sólo puede existir como otra versión explícita.
            TipoCambioReferenciaDto futura;
            await using(var global=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(true)))
            {
                var s=Servicio(global,true);
                futura=await s.RegistrarTipoCambioAsync(new(rb.Regla.Id,ra.Regla.Id,fuente,"2",ahora.AddHours(3),ahora.AddHours(4)),ct);
                futura=await s.CambiarEstadoTipoCambioAsync(futura.Id,true,futura.Revision,ct);
            }
            await using(var dbB=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,b.Id)))
            {
                var c=new CotizadorTipoCambioService(dbB,Moneda(dbB,b.Id));
                Assert.Empty((await c.ListarDestinosAsync(null,1,25,ct)).Items);
                await Assert.ThrowsAsync<ConflictException>(()=>c.CotizarAsync(new(ra.Regla.Id,"3.20"),ct));
            }
            await using(var global=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(true)))
            {
                var s=Servicio(global,true);
                await s.CambiarEstadoTipoCambioAsync(futura.Id,false,futura.Revision,ct);
                var inversa=await s.RegistrarTipoCambioAsync(new(rb.Regla.Id,ra.Regla.Id,fuente,"2",ahora.AddMinutes(-2),ahora.AddHours(1)),ct);
                await s.CambiarEstadoTipoCambioAsync(inversa.Id,true,inversa.Revision,ct);
            }
            await using(var dbB=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,b.Id)))
            {
                var c=new CotizadorTipoCambioService(dbB,Moneda(dbB,b.Id));var q=await c.CotizarAsync(new(ra.Regla.Id,"3.25"),ct);
                Assert.Equal("7",q.ImporteDestino);Assert.Equal("HNL",q.CodigoOrigen);Assert.Equal("JPY",q.CodigoDestino);
                dbB.ParesTipoCambio.Add(new ParTipoCambio(ra.Regla.Id,rb.Regla.Id));
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>dbB.SaveChangesAsync(ct));
            }
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>seed.Database.ExecuteSqlInterpolatedAsync($"UPDATE TiposCambioReferencia SET DestinoPorOrigen=42 WHERE Id={primera.Id}",ct));
            Assert.Equal(4,await seed.TiposCambioReferencia.CountAsync(ct));
            Assert.Empty(await seed.Facturas.ToListAsync(ct));
            Assert.Empty(await seed.MovimientosFinancieros.ToListAsync(ct));
            Assert.Equal(182,TenantBackupContract.Cargar().Tablas);
        }
        finally{await seed.Database.EnsureDeletedAsync(ct);}
    }
}
