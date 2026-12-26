using Microsoft.AspNetCore.Http;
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
    // Cada contexto simula una petición distinta. HttpContextAccessor usa
    // AsyncLocal estático y reemplazarlo dentro de Seleccionar retiraba también
    // el contexto de la petición anterior, antes de comprobar el conflicto.
    private static IHttpContextAccessor ContextoMonetario(bool global,int? empresa=null)
    {
        var http=new DefaultHttpContext();
        if(global)http.Items["SOLQARYN_AUTHORIZED_PLATFORM"]=true;
        if(empresa.HasValue)http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa.Value;
        var acceso=new Mock<IHttpContextAccessor>();
        acceso.SetupGet(x=>x.HttpContext).Returns(http);
        return acceso.Object;
    }

    // Catálogo y configuración reales, únicamente dentro de una base de pruebas desechable.
    internal static async Task PrepararUsdCheckoutAsync(DbContextOptions<AppDbContext> opts,int empresa)
    {
        var ct=CancellationToken.None; int pais; MonedaEspecificacionPlataformaDto regla;
        await using(var global=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(true)))
        {
            var s=Servicio(global,true);
            var fuente=(await s.RegistrarFuenteAsync(new("QA fixture","GEO11 USD","Prueba sintética ISO4217","Prueba interna",new string('d',64)),ct)).Id;
            var region=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Region,null,new("021","QA región",fuente,null),ct)).Id;
            var prefijo=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Prefijo,null,new("1",null,fuente,null),ct)).Id;
            // El fixture telefónico ya creó estas tres referencias globales.
            // Las relaciones de otro país usan las referencias únicas existentes.
            var idioma=await global.Idiomas.Where(x=>x.Codigo=="en"&&x.Activo).Select(x=>x.Id).SingleAsync(ct);
            var zona=await global.ZonasHorarias.Where(x=>x.Codigo=="America/New_York"&&x.Activa).Select(x=>x.Id).SingleAsync(ct);
            var moneda=await global.Monedas.Where(x=>x.Codigo=="USD"&&x.Activa).Select(x=>x.Id).SingleAsync(ct);
            pais=(await s.GuardarPaisAsync(null,new("US","USA","Estados Unidos",region,fuente,null,[new(prefijo,fuente)],[new(idioma,fuente)],[new(moneda,fuente)],[new(zona,fuente)]),ct)).Pais.Id;
            regla=await s.RegistrarEspecificacionAsync(new(moneda,"$",2,fuente),ct);
            regla=await s.CambiarEstadoEspecificacionAsync(regla.Regla.Id,true,regla.Regla.Revision,ct);
        }
        await using var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,empresa));
        var current=new Mock<ICurrentUserService>();current.SetupGet(c=>c.EstaAutenticado).Returns(true);current.SetupGet(c=>c.EmpresaEntradaId).Returns(empresa);
        var scope=new Mock<IUsuarioScopeService>();scope.Setup(c=>c.ObtenerActualAsync(empresa,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(10,empresa,2,"QA",false));
        var permiso=new Mock<IPermisoService>();permiso.Setup(c=>c.VerificarPermisoAsync(empresa,ModuloSistema.Configuracion,It.IsAny<AccionPermiso>())).Returns(Task.CompletedTask);
        var svc=new MonedaBaseService(db,current.Object,scope.Object,permiso.Object);
        await using(var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct))
        {
            var cfg=await db.Set<ConfigEmpresa>().SingleAsync(c=>c.EmpresaId==empresa,ct);
            await svc.AplicarEmpresaAsync(cfg,new(pais,regla.Regla.Id,regla.Regla.Revision),ct);
            cfg.Version++;await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        }
        var r=await svc.ResolverEmpresaAsync(empresa,ct);
        Assert.Equal("USD",r.Codigo);Assert.Equal(2,r.Decimales);Assert.False(r.Legado);
    }

    [Fact,Trait("Category","Integration")]
    public async Task GEO05_migracion_catalogo_moneda_y_seleccion_AB()
    {
        var opts=Opciones("test_qa_geo05_"+Guid.NewGuid().ToString("N"));var ct=CancellationToken.None;
        await using var seed=new AppDbContext(opts);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
            await QaMonedaBasePhysicalContract.VerificarAsync(seed,ct);
            await seed.Database.GetService<IMigrator>().MigrateAsync(QaDocumentosPaisPhysicalContract.MigrationId,ct);
            Assert.Contains(QaMonedaBasePhysicalContract.MigrationId,await seed.Database.GetPendingMigrationsAsync(ct));
            await seed.Database.MigrateAsync(ct);await QaMonedaBasePhysicalContract.VerificarAsync(seed,ct);
            Assert.False(seed.Database.HasPendingModelChanges());
            var a=new Empresa("QA moneda A");var b=new Empresa("QA moneda B");seed.AddRange(a,b);await seed.SaveChangesAsync(ct);
            seed.AddRange(new ConfigEmpresa(a.Id),new ConfigEmpresa(b.Id));await seed.SaveChangesAsync(ct);
            int paisA,paisB;MonedaEspecificacionPlataformaDto ra,rb;
            await using(var global=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(true)))
            {
                var s=Servicio(global,true);
                var fuente=(await s.RegistrarFuenteAsync(new("QA fixture","1","geo05","prueba interna",new string('f',64)),ct)).Id;
                var region=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Region,null,new("029","QA",fuente,null),ct)).Id;
                var prefijo=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Prefijo,null,new("1",null,fuente,null),ct)).Id;
                var idioma=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Idioma,null,new("en","QA",fuente,null),ct)).Id;
                var zona=(await s.GuardarReferenciaAsync(GeoTipoReferencia.ZonaHoraria,null,new("America/New_York",null,fuente,null),ct)).Id;
                var monedaA=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new("JPY","Fixture sin decimales",fuente,null),ct)).Id;
                var monedaB=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new("HNL","Fixture dos decimales",fuente,null),ct)).Id;
                GeoPaisGuardarDto Pais(string i2,string i3,int m)=>new(i2,i3,"País QA "+i2,region,fuente,null,[new(prefijo,fuente)],[new(idioma,fuente)],[new(m,fuente)],[new(zona,fuente)]);
                paisA=(await s.GuardarPaisAsync(null,Pais("XX","XXX",monedaA),ct)).Pais.Id;
                paisB=(await s.GuardarPaisAsync(null,Pais("YY","YYY",monedaB),ct)).Pais.Id;
                ra=await s.RegistrarEspecificacionAsync(new(monedaA,"¥",0,fuente),ct);
                rb=await s.RegistrarEspecificacionAsync(new(monedaB,"L",2,fuente),ct);
                ra=await s.CambiarEstadoEspecificacionAsync(ra.Regla.Id,true,ra.Regla.Revision,ct);
                rb=await s.CambiarEstadoEspecificacionAsync(rb.Regla.Id,true,rb.Regla.Revision,ct);
                Assert.Single((await s.ListarMonedasVigentesAsync(paisA,null,1,25,ct)).Items);
            }
            MonedaBaseService ServicioEmpresa(AppDbContext db,int empresa)
            {
                var current=new Mock<ICurrentUserService>();current.SetupGet(c=>c.EstaAutenticado).Returns(true);current.SetupGet(c=>c.EmpresaEntradaId).Returns(empresa);
                var scope=new Mock<IUsuarioScopeService>();scope.Setup(c=>c.ObtenerActualAsync(empresa,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(10,empresa,2,"QA",false));
                var permiso=new Mock<IPermisoService>();permiso.Setup(c=>c.VerificarPermisoAsync(empresa,ModuloSistema.Configuracion,It.IsAny<AccionPermiso>())).Returns(Task.CompletedTask);
                return new MonedaBaseService(db,current.Object,scope.Object,permiso.Object);
            }
            async Task Seleccionar(int empresa,int pais,MonedaEspecificacionPlataformaDto r)
            {
                await using var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,empresa));
                var svc=ServicioEmpresa(db,empresa);
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>svc.ValidarSeleccionEmpresaAsync(empresa==a.Id?b.Id:a.Id,new(pais,r.Regla.Id,r.Regla.Revision),ct));
                await Assert.ThrowsAsync<BusinessRuleException>(()=>svc.ValidarSeleccionEmpresaAsync(empresa,new(pais==paisA?paisB:paisA,r.Regla.Id,r.Regla.Revision),ct));
                await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
                var config=await db.Set<ConfigEmpresa>().SingleAsync(c=>c.EmpresaId==empresa,ct);
                await svc.AplicarEmpresaAsync(config,new(pais,r.Regla.Id,r.Regla.Revision),ct);config.Version++;await db.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
                var res=await svc.ResolverEmpresaAsync(empresa,ct);
                Assert.Equal(r.Regla.Codigo,res.Codigo);Assert.Equal(r.Regla.Decimales,res.Decimales);
            }
            await Seleccionar(a.Id,paisA,ra);await Seleccionar(b.Id,paisB,rb);
            // A captures an old unit. Another authorized transaction changes it
            // while no amounts exist. A must not write under the obsolete unit.
            await using(var vieja=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                Assert.Equal("JPY",(await ServicioEmpresa(vieja,a.Id).ResolverOperacionAsync(ct)).Codigo);
                await Seleccionar(a.Id,paisB,rb);
                Assert.Equal(a.Id,vieja.AuthorizedEmpresaId);
                Assert.Equal(a.Id,vieja.CommercialWriteEmpresaId);
                vieja.Productos.Add(new Producto{Nombre="Escritura obsoleta",Precio=100,Costo=80});
                await Assert.ThrowsAsync<ConflictException>(()=>vieja.SaveChangesAsync(ct));
            }
            await Seleccionar(a.Id,paisA,ra);
            await using(var invalida=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                await ServicioEmpresa(invalida,a.Id).ResolverOperacionAsync(ct);
                invalida.Productos.Add(new Producto{Nombre="Fracción inválida",Precio=100.5m,Costo=80});
                await Assert.ThrowsAsync<BusinessRuleException>(()=>invalida.SaveChangesAsync(ct));
            }
            int productoA;
            await using(var valida=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                await ServicioEmpresa(valida,a.Id).ResolverOperacionAsync(ct);
                var p=new Producto{Nombre="Precio unidad entera",Precio=100,Costo=80};
                valida.Productos.Add(p);await valida.SaveChangesAsync(ct);productoA=p.Id;
            }
            await using(var ajena=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,b.Id)))
            {
                Assert.Equal("HNL",(await ServicioEmpresa(ajena,b.Id).ResolverOperacionAsync(ct)).Codigo);
                Assert.False(await ajena.Productos.AnyAsync(p=>p.Id==productoA,ct));
                ajena.Productos.Add(new Producto{Nombre="Precio dos decimales",Precio=100.5m,Costo=80});
                await ajena.SaveChangesAsync(ct);
            }
            var banco=new Solqaryn.Domain.Entities.Catalogos.Banco{Codigo="GEO05-QA",Nombre="Banco prueba"};
            seed.Add(banco);await seed.SaveChangesAsync(ct);
            int cuentaA;
            await using(var banca=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var unidad=await ServicioEmpresa(banca,a.Id).ResolverOperacionAsync(ct);
                var cuenta=new Solqaryn.Domain.Entities.Bancos.CuentaBancaria(banco.Id,"Cuenta propia","QA-A","JPY",150);
                cuenta.VincularMoneda(unidad.MonedaId!.Value,unidad.EspecificacionId!.Value);
                banca.CuentasBancarias.Add(cuenta);await banca.SaveChangesAsync(ct);cuentaA=cuenta.Id;
            }
            await using(var bancaAjena=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,b.Id)))
            {
                Assert.False(await bancaAjena.CuentasBancarias.AnyAsync(x=>x.Id==cuentaA,ct));
                await ServicioEmpresa(bancaAjena,b.Id).ResolverOperacionAsync(ct);
                var cuenta=new Solqaryn.Domain.Entities.Bancos.CuentaBancaria(banco.Id,"Cuenta ajena","QA-X","JPY",150);
                cuenta.VincularMoneda(ra.Regla.MonedaId,ra.Regla.Id);
                bancaAjena.CuentasBancarias.Add(cuenta);
                await Assert.ThrowsAsync<BusinessRuleException>(()=>bancaAjena.SaveChangesAsync(ct));
            }
            // Real dependency, application guard and physical trigger both block relabelling.
            await using(var bloqueo=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                await using var tx=await bloqueo.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
                var config=await bloqueo.Set<ConfigEmpresa>().SingleAsync(x=>x.EmpresaId==a.Id,ct);
                await Assert.ThrowsAsync<ConflictException>(()=>ServicioEmpresa(bloqueo,a.Id)
                    .AplicarEmpresaAsync(config,new(paisB,rb.Regla.Id,rb.Regla.Revision),ct));
                await tx.RollbackAsync(ct);
            }
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>seed.Database.ExecuteSqlInterpolatedAsync(
                $"UPDATE ConfigEmpresas SET PaisMonedaBaseId={paisB},MonedaCatalogoId={rb.Regla.MonedaId},MonedaEspecificacionId={rb.Regla.Id},Moneda={rb.Regla.Codigo} WHERE EmpresaId={a.Id}",ct));
            await using(var global=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(true)))
            {
                await Assert.ThrowsAsync<ConflictException>(()=>Servicio(global,true).CambiarEstadoEspecificacionAsync(ra.Regla.Id,false,ra.Regla.Revision,ct));
            }
            Assert.Equal(100m,await seed.Productos.AsNoTracking().Where(p=>p.Id==productoA).Select(p=>p.Precio).SingleAsync(ct));
            Assert.Equal(178,TenantBackupContract.Cargar().Tablas);
        }
        finally{await seed.Database.EnsureDeletedAsync(ct);}
    }
}
