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
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;
namespace Solqaryn.Tests;
public sealed partial class QaGeo01CatalogoMySqlTests
{
    [Fact,Trait("Category","Integration")]
    public async Task GEO08_localizacion_fisica_A_B_y_dia_civil()
    {
        var opts=Opciones("test_qa_geo08_"+Guid.NewGuid().ToString("N"));var ct=CancellationToken.None;
        await using var seed=new AppDbContext(opts);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
            await QaLocalizacionRegionalPhysicalContract.VerificarAsync(seed,ct);
            await seed.Database.GetService<IMigrator>().MigrateAsync(QaDireccionesPhysicalContract.MigrationId,ct);
            Assert.Contains(QaLocalizacionRegionalPhysicalContract.MigrationId,await seed.Database.GetPendingMigrationsAsync(ct));
            await seed.Database.MigrateAsync(ct);await QaLocalizacionRegionalPhysicalContract.VerificarAsync(seed,ct);
            Assert.False(seed.Database.HasPendingModelChanges());
            var a=new Empresa("QA locale A");var b=new Empresa("QA locale B");seed.AddRange(a,b);await seed.SaveChangesAsync(ct);
            seed.AddRange(new ConfigEmpresa(a.Id),new ConfigEmpresa(b.Id));await seed.SaveChangesAsync(ct);
            var f=new FuenteCatalogoGeografico{Proveedor="QA",Version="GEO08",Documento="Fixture",Licencia="Sintético",Sha256=new string('b',64),FechaRegistroUtc=DateTime.UtcNow};
            seed.Add(f);await seed.SaveChangesAsync(ct);
            var region=new RegionGeografica{Codigo="901",Nombre="QA",FuenteId=f.Id};seed.Add(region);await seed.SaveChangesAsync(ct);
            async Task<LocalizacionRegionalEntrada> Crear(string iso2,string iso3,string idioma,string zona)
            {
                var p=new Pais{IsoAlfa2=iso2,IsoAlfa3=iso3,Nombre=iso2,RegionId=region.Id,FuenteId=f.Id};
                var i=new Idioma{Codigo=idioma,Nombre=idioma,FuenteId=f.Id};
                var z=new ZonaHoraria{Codigo=zona,FuenteId=f.Id};seed.AddRange(p,i,z);await seed.SaveChangesAsync(ct);
                seed.AddRange(new PaisIdioma{PaisId=p.Id,IdiomaId=i.Id,FuenteId=f.Id},new PaisZonaHoraria{PaisId=p.Id,ZonaHorariaId=z.Id,FuenteId=f.Id});await seed.SaveChangesAsync(ct);
                return new(p.Id,i.Id,z.Id);
            }
            var ra=await Crear("HN","HND","es","America/Tegucigalpa");var rb=await Crear("US","USA","en","America/New_York");
            LocalizacionRegionalService Service(AppDbContext db)=>new(db,Mock.Of<ICurrentUserService>(),Mock.Of<IUsuarioScopeService>(),new UnitOfWork(db),Mock.Of<IAuditoriaService>());
            await using(var dbA=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var s=Service(dbA);var cfg=await dbA.Set<ConfigEmpresa>().SingleAsync(x=>x.EmpresaId==a.Id,ct);
                Assert.Equal("es-HN",(await s.ResolverAsync(ra,ct)).Locale);
                await Assert.ThrowsAsync<BusinessRuleException>(()=>s.ResolverAsync(ra with{ZonaHorariaId=rb.ZonaHorariaId},ct));
                var r=await s.AplicarAsync(cfg,ra,ct);cfg.ZonaHoraria=r.ZonaHoraria!;cfg.Version++;await dbA.SaveChangesAsync(ct);
                Assert.Equal("America/Tegucigalpa",(await CalendarioEmpresa.ZonaAsync(dbA,a.Id,true,ct)).Id);
                cfg.IdiomaLocalizacionId=rb.IdiomaId;await Assert.ThrowsAsync<ForbiddenAccessException>(()=>dbA.SaveChangesAsync(ct));
            }
            await using(var dbB=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,b.Id)))
            {
                var s=Service(dbB);var cfg=await dbB.Set<ConfigEmpresa>().SingleAsync(x=>x.EmpresaId==b.Id,ct);
                var r=await s.AplicarAsync(cfg,rb,ct);cfg.ZonaHoraria=r.ZonaHoraria!;cfg.Version++;await dbB.SaveChangesAsync(ct);
                Assert.Equal("en-US",(await s.ResumenAsync(cfg,cfg.ZonaHoraria,ct)).Locale);
                var tz=await CalendarioEmpresa.ZonaAsync(dbB,b.Id,true,ct);
                var rango=Solqaryn.Domain.ValueObjects.LimitesDiaCivil.Calcular(new DateOnly(2026,3,8),tz);
                Assert.Equal(23d,(rango.FinExclusivo-rango.Inicio).TotalHours);
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>CalendarioEmpresa.ZonaAsync(dbB,a.Id,true,ct));
            }
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>seed.Database.ExecuteSqlInterpolatedAsync($"UPDATE ConfigEmpresas SET ZonaHorariaLocalizacionId={rb.ZonaHorariaId} WHERE EmpresaId={a.Id}",ct));
            var rolA=new Rol{Nombre="QA regional A",NombreNormalizado="QA REGIONAL A",EmpresaId=a.Id,Ambito=AmbitoAutorizacion.Empresa};
            var rolB=new Rol{Nombre="QA regional B",NombreNormalizado="QA REGIONAL B",EmpresaId=b.Id,Ambito=AmbitoAutorizacion.Empresa};
            var global=new Rol{Nombre="QA regional global",NombreNormalizado="QA REGIONAL GLOBAL",Ambito=AmbitoAutorizacion.Plataforma};
            seed.AddRange(rolA,rolB,global);await seed.SaveChangesAsync(ct);
            var actor=new Usuario{NombreUsuario="qa-regional-own",NombreCompleto="QA regional",PasswordHash=BCrypt.Net.BCrypt.HashPassword("QA-regional-fixture-only",workFactor:4),RolId=global.Id};
            seed.Add(actor);await seed.SaveChangesAsync(ct);
            seed.AddRange(new UsuarioEmpresa(actor.Id,a.Id,rolA.Id),new UsuarioEmpresa(actor.Id,b.Id,rolB.Id),new UsuarioRolPlataforma(actor.Id,global.Id));await seed.SaveChangesAsync(ct);
            LocalizacionRegionalService Propio(AppDbContext db,int? empresa,int rol,bool revision=false,bool autorizar=true)
            {
                var u=new Mock<ICurrentUserService>();u.SetupGet(x=>x.EstaAutenticado).Returns(true);u.SetupGet(x=>x.UsuarioId).Returns(actor.Id);
                u.SetupGet(x=>x.EmpresaEntradaId).Returns(empresa);u.SetupGet(x=>x.EsSesionPlataforma).Returns(empresa is null||revision);
                u.SetupGet(x=>x.RevisionPlataformaId).Returns(revision?"qa-revision":null);
                var scope=new Mock<IUsuarioScopeService>();
                scope.Setup(x=>x.TieneAccesoPlataformaAsync(It.IsAny<CancellationToken>())).ReturnsAsync(autorizar);
                if(empresa.HasValue&&autorizar)scope.Setup(x=>x.ObtenerActualAsync(empresa.Value,It.IsAny<CancellationToken>()))
                    .ReturnsAsync(new UsuarioTenantScopeActual(actor.Id,empresa.Value,rol,"QA",false){EsRevisionPlataforma=revision});
                return new(db,u.Object,scope.Object,new UnitOfWork(db),Mock.Of<IAuditoriaService>());
            }
            await using(var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var svc=Propio(db,a.Id,rolA.Id);
                Assert.Null((await svc.LeerPreferenciaPropiaAsync(ct)).Locale);
                Assert.Equal("en-US",(await svc.GuardarPreferenciaPropiaAsync(rb,ct)).Locale);
                var cfg=await db.Set<ConfigEmpresa>().AsNoTracking().SingleAsync(x=>x.EmpresaId==a.Id,ct);
                Assert.Equal(ra.IdiomaId,cfg.IdiomaLocalizacionId);
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Propio(db,a.Id,rolA.Id,true).GuardarPreferenciaPropiaAsync(ra,ct));
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Propio(db,a.Id,rolA.Id,false,false).LeerPreferenciaPropiaAsync(ct));
            }
            await using(var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,b.Id)))
            {
                var svc=Propio(db,b.Id,rolB.Id);
                Assert.Null((await svc.LeerPreferenciaPropiaAsync(ct)).Locale);
                Assert.Equal("es-HN",(await svc.GuardarPreferenciaPropiaAsync(ra,ct)).Locale);
            }
            await using(var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(true)))
            {
                var svc=Propio(db,null,global.Id);
                Assert.Null((await svc.LeerPreferenciaPropiaAsync(ct)).Locale);
                Assert.Equal("es-HN",(await svc.GuardarPreferenciaPropiaAsync(ra,ct)).Locale);
            }
            await using(var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
                Assert.Equal("en-US",(await Propio(db,a.Id,rolA.Id).LeerPreferenciaPropiaAsync(ct)).Locale);
            Assert.Equal(182,TenantBackupContract.Cargar().Tablas);
        }
        finally{await seed.Database.EnsureDeletedAsync(ct);}
    }
}
