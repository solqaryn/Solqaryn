using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;
namespace Solqaryn.Tests;
public sealed partial class QaGeo01CatalogoMySqlTests
{
    [Fact,Trait("Category","Integration")]
    public async Task GEO07_domicilios_tarifas_y_checkout_referencias_aisladas()
    {
        var opts=Opciones("test_qa_geo07_"+Guid.NewGuid().ToString("N"));var ct=CancellationToken.None;
        await using var seed=new AppDbContext(opts);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
            await QaDireccionesPhysicalContract.VerificarAsync(seed,ct);
            await seed.Database.GetService<IMigrator>().MigrateAsync(QaTiposCambioPhysicalContract.MigrationId,ct);
            Assert.Contains(QaDireccionesPhysicalContract.MigrationId,await seed.Database.GetPendingMigrationsAsync(ct));
            await seed.Database.MigrateAsync(ct);await QaDireccionesPhysicalContract.VerificarAsync(seed,ct);
            Assert.False(seed.Database.HasPendingModelChanges());
            var a=new Empresa("QA domicilio A");var b=new Empresa("QA domicilio B");seed.AddRange(a,b);await seed.SaveChangesAsync(ct);
            var sa=new Sucursal{EmpresaId=a.Id,Codigo="A",Nombre="QA A",Direccion="Texto anterior A",ZonaHoraria="America/Tegucigalpa",Activa=true};
            var sb=new Sucursal{EmpresaId=b.Id,Codigo="B",Nombre="QA B",Direccion="Texto anterior B",ZonaHoraria="America/Tegucigalpa",Activa=true};
            seed.AddRange(sa,sb);await seed.SaveChangesAsync(ct);
            int pa,pb,da,dbb,la,lb;
            await using(var global=new AppDbContext(opts,httpContextAccessor:Contexto(true)))
            {
                var f=new FuenteCatalogoGeografico{Proveedor="QA",Version="GEO07",Documento="Fixture",Licencia="Sintético",Sha256=new string('a',64),FechaRegistroUtc=DateTime.UtcNow};
                global.Add(f);await global.SaveChangesAsync(ct);
                var r=new RegionGeografica{Codigo="900",Nombre="QA",FuenteId=f.Id};global.Add(r);await global.SaveChangesAsync(ct);
                var p1=new Pais{IsoAlfa2="XX",IsoAlfa3="XXX",Nombre="QA A",RegionId=r.Id,FuenteId=f.Id};
                var p2=new Pais{IsoAlfa2="YY",IsoAlfa3="YYY",Nombre="QA B",RegionId=r.Id,FuenteId=f.Id};
                global.AddRange(p1,p2);await global.SaveChangesAsync(ct);pa=p1.Id;pb=p2.Id;
                var s=Servicio(global,true);
                async Task<(int Division,int Localidad)> Crear(int p)
                {
                    var nivel=await s.GuardarTerritorialAsync(GeoTipoTerritorial.Nivel,null,new(p,null,null,null,1,"DEP","Departamento","Departamentos",f.Id,null),ct);
                    var div=await s.GuardarTerritorialAsync(GeoTipoTerritorial.Division,null,new(p,nivel.Registro.Id,null,null,null,"01","Centro",null,f.Id,null),ct);
                    var loc=await s.GuardarTerritorialAsync(GeoTipoTerritorial.Localidad,null,new(p,null,null,div.Registro.Id,null,"01","Ciudad",null,f.Id,null),ct);
                    return(div.Registro.Id,loc.Registro.Id);
                }
                (da,la)=await Crear(pa);(dbb,lb)=await Crear(pb);
            }
            var ea=new DireccionGeograficaEntrada(pa,da,la,"Zona",null,null);
            var eb=new DireccionGeograficaEntrada(pb,dbb,lb,"Zona",null,null);
            CostoEnvioService Tarifas(AppDbContext db)=>new(new CostoEnvioRepository(db),Mock.Of<ICurrentUserService>(),Mock.Of<IAuditoriaService>(),new DireccionGeograficaResolver(db));
            await using(var dbA=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var resolver=new DireccionGeograficaResolver(dbA);
                Assert.Equal("Ciudad",(await resolver.ResolverAsync(ea,ct)).LocalidadNombre);
                await Assert.ThrowsAsync<BusinessRuleException>(()=>resolver.ResolverAsync(ea with{LocalidadId=lb},ct));
                await Assert.ThrowsAsync<BusinessRuleException>(()=>resolver.ResolverAsync(ea with{DivisionId=dbb},ct));
                Assert.Null((await resolver.ResolverAsync(new(pa,null,null,null,null,null),ct)).LocalidadId);
                var suc=await new SucursalRepository(dbA).GetByIdAsync(sa.Id);
                Assert.NotNull(suc);await resolver.AplicarAsync(suc!,ea,ct);await dbA.SaveChangesAsync(ct);
                Assert.Equal("Texto anterior A",suc!.Direccion);
                var tarifas=Tarifas(dbA);
                // Semantics include explicit default, order, zero, and no same-name fallback across countries.
                await tarifas.CreateAsync(new(){Nombre="General",Monto=12,EsPredeterminado=true,Activo=true});
                await tarifas.CreateAsync(new(){Nombre="Legado",Monto=3,Departamento="Centro",Ciudad="Ciudad",Activo=true});
                await tarifas.CreateAsync(new(){Nombre="Pais",Monto=8,CoberturaEntrada=new(pa,null,null,null,null,null),Activo=true});
                await tarifas.CreateAsync(new(){Nombre="Localidad",Monto=0,CoberturaEntrada=ea,Activo=true});
                var tarifa=await tarifas.ResolverAsync(new(){DestinoGeografico=ea});
                Assert.NotNull(tarifa);Assert.Equal(0m,tarifa!.Monto);Assert.Equal(pa,tarifa.DestinoResuelto!.PaisId);
                Assert.Equal(12m,(await tarifas.ResolverAsync(new(){DestinoGeografico=eb}))!.Monto);
                Assert.Equal(3m,(await tarifas.ResolverAsync(new(){Departamento="Centro",Ciudad="Ciudad"}))!.Monto);
                suc!.PaisDireccionId=pb;
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>dbA.SaveChangesAsync(ct));
            }
            await using(var dbB=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,b.Id)))
            {
                Assert.Null(await new SucursalRepository(dbB).GetByIdAsync(sa.Id));
                Assert.Empty(await Tarifas(dbB).GetAllAsync());
                var suc=await new SucursalRepository(dbB).GetByIdAsync(sb.Id);
                Assert.NotNull(suc);await new DireccionGeograficaResolver(dbB).AplicarAsync(suc!,eb,ct);await dbB.SaveChangesAsync(ct);
            }
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>seed.Database.ExecuteSqlInterpolatedAsync($"UPDATE Sucursales SET PaisDireccionId={pb} WHERE Id={sa.Id}",ct));
            await using(var recarga=new AppDbContext(opts))
            {
                var actual=await recarga.Set<Sucursal>().AsNoTracking().SingleAsync(x=>x.Id==sa.Id,ct);
                Assert.Equal(pa,actual.PaisDireccionId);Assert.Equal(la,actual.LocalidadDireccionId);Assert.Equal("Texto anterior A",actual.Direccion);
            }
            Assert.Equal(182,TenantBackupContract.Cargar().Tablas);
        }
        finally{await seed.Database.EnsureDeletedAsync(ct);}
    }
}
