using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed partial class QaGeo01CatalogoMySqlTests
{
    [Fact, Trait("Category","Integration")]
    public async Task GEO02_jerarquia_migracion_padres_aislamiento_codigo_y_bajas()
    {
        var opts=Opciones("test_qa_geo02_"+Guid.NewGuid().ToString("N"));
        var ct=CancellationToken.None;
        await using var db=new AppDbContext(opts,httpContextAccessor:Contexto(true));
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await QaJerarquiaTerritorialPhysicalContract.VerificarAsync(db);
            // Only disposable DB: exercise exact transition from GEO-01, preserving its countries.
            var fuente=new FuenteCatalogoGeografico{Proveedor="QA",Version="GEO02",Documento="Fixture",Licencia="Sintético",Sha256=new string('b',64),FechaRegistroUtc=DateTime.UtcNow};
            db.Add(fuente);await db.SaveChangesAsync(ct);
            var region=new RegionGeografica{Codigo="900",Nombre="QA",FuenteId=fuente.Id};db.Add(region);await db.SaveChangesAsync(ct);
            var pa=new Pais{IsoAlfa2="XX",IsoAlfa3="XXX",Nombre="QA A",RegionId=region.Id,FuenteId=fuente.Id};
            var pb=new Pais{IsoAlfa2="YY",IsoAlfa3="YYY",Nombre="QA B",RegionId=region.Id,FuenteId=fuente.Id};
            db.AddRange(pa,pb);await db.SaveChangesAsync(ct);
            await db.Database.GetService<IMigrator>().MigrateAsync(QaJerarquiaTerritorialPhysicalContract.MigrationId);
                await db.Database.ExecuteSqlRawAsync("DROP TABLE LocalidadesGeograficas, DivisionesAdministrativas, NivelesDivisionAdministrativa");
            await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM __EFMigrationsHistory WHERE MigrationId={QaJerarquiaTerritorialPhysicalContract.MigrationId}");
            Assert.Contains(QaJerarquiaTerritorialPhysicalContract.MigrationId,await db.Database.GetPendingMigrationsAsync(ct));
            await db.Database.MigrateAsync(ct);await QaJerarquiaTerritorialPhysicalContract.VerificarAsync(db);
            Assert.Equal(2,await db.Paises.CountAsync(ct));
            var svc=Servicio(db,true);
            GeoTerritorialGuardarDto Nivel(int p,int orden,string code,string name)=>new(p,null,null,null,orden,code,name,name+"s",fuente.Id,null);
            GeoTerritorialGuardarDto Division(int p,int nivel,int? padre,string? code,string name)=>new(p,nivel,padre,null,null,code,name,null,fuente.Id,null);
            GeoTerritorialGuardarDto Localidad(int p,int division,string? code,string name)=>new(p,null,null,division,null,code,name,null,fuente.Id,null);
            async Task<GeoTerritorialPlataformaDto> Alta(GeoTipoTerritorial t,GeoTerritorialGuardarDto dto)=>await svc.GuardarTerritorialAsync(t,null,dto,ct);
            var a1=await Alta(GeoTipoTerritorial.Nivel,Nivel(pa.Id,1,"DEP","Departamento"));
            var a2=await Alta(GeoTipoTerritorial.Nivel,Nivel(pa.Id,2,"MUN","Municipio"));
            var a3=await Alta(GeoTipoTerritorial.Nivel,Nivel(pa.Id,3,"DIST","Distrito"));
            var b1=await Alta(GeoTipoTerritorial.Nivel,Nivel(pb.Id,1,"EST","Estado"));
            var b2=await Alta(GeoTipoTerritorial.Nivel,Nivel(pb.Id,2,"CIU","Ciudad"));
            await Assert.ThrowsAsync<ConflictException>(()=>Alta(GeoTipoTerritorial.Nivel,Nivel(pa.Id,1,"OTRO","Duplicado")));
            var d1=await Alta(GeoTipoTerritorial.Division,Division(pa.Id,a1.Registro.Id,null,"08","Departamento A"));
            var d2=await Alta(GeoTipoTerritorial.Division,Division(pa.Id,a1.Registro.Id,null,"09","Departamento B"));
            var otro=await Alta(GeoTipoTerritorial.Division,Division(pb.Id,b1.Registro.Id,null,"08","Estado B"));
            var dc=await Alta(GeoTipoTerritorial.Division,Division(pa.Id,a2.Registro.Id,d1.Registro.Id,"0801","Distrito Central"));
            Assert.Equal("0801",dc.Registro.Codigo);
            var dc2=await Alta(GeoTipoTerritorial.Division,Division(pa.Id,a2.Registro.Id,d2.Registro.Id,"0801","Distrito Central"));
            Assert.NotEqual(dc.Registro.Id,dc2.Registro.Id);
            await Assert.ThrowsAsync<ConflictException>(()=>Alta(GeoTipoTerritorial.Division,Division(pa.Id,a2.Registro.Id,d1.Registro.Id,null,"distrito central")));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Alta(GeoTipoTerritorial.Division,Division(pa.Id,b2.Registro.Id,d1.Registro.Id,"01","Nivel ajeno")));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Alta(GeoTipoTerritorial.Division,Division(pa.Id,a2.Registro.Id,otro.Registro.Id,"01","Padre ajeno")));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Alta(GeoTipoTerritorial.Division,Division(pa.Id,a3.Registro.Id,d1.Registro.Id,"01","Salto de nivel")));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Alta(GeoTipoTerritorial.Division,Division(pa.Id,a2.Registro.Id,null,"01","Raíz inválida")));
            var localidad=await Alta(GeoTipoTerritorial.Localidad,Localidad(pa.Id,dc.Registro.Id,"0001","Tegucigalpa"));
            await Alta(GeoTipoTerritorial.Localidad,Localidad(pa.Id,dc.Registro.Id,"0002","Comayagüela"));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Alta(GeoTipoTerritorial.Localidad,Localidad(pb.Id,dc.Registro.Id,"0001","Ajena")));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>svc.GuardarTerritorialAsync(GeoTipoTerritorial.Division,dc.Registro.Id,Division(pa.Id,a2.Registro.Id,dc.Registro.Id,"0801","Ciclo") with {Revision=dc.Revision},ct));
            await Assert.ThrowsAsync<ConflictException>(()=>svc.GuardarTerritorialAsync(GeoTipoTerritorial.Localidad,localidad.Registro.Id,Localidad(pa.Id,dc.Registro.Id,"0001","Modificada") with {Revision=99},ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>svc.CambiarEstadoTerritorialAsync(GeoTipoTerritorial.Division,dc.Registro.Id,false,dc.Revision,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>svc.CambiarEstadoTerritorialAsync(GeoTipoTerritorial.Nivel,a1.Registro.Id,false,a1.Revision,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>svc.CambiarEstadoPaisAsync(pa.Id,false,pa.Revision,ct));
            Assert.Equal(2,(await svc.ListarTerritorialPlataformaAsync(GeoTipoTerritorial.Localidad,pa.Id,null,null,dc.Registro.Id,null,true,1,25,ct)).Total);
            await svc.CambiarEstadoTerritorialAsync(GeoTipoTerritorial.Localidad,localidad.Registro.Id,false,localidad.Revision,ct);
            Assert.Single((await svc.ListarTerritorialPlataformaAsync(GeoTipoTerritorial.Localidad,pa.Id,null,null,dc.Registro.Id,null,true,1,25,ct)).Items);
            var acento=await Alta(GeoTipoTerritorial.Localidad,Localidad(pa.Id,dc.Registro.Id,"0003","Tegucigalpá"));
            Assert.NotEqual(localidad.Registro.Id,acento.Registro.Id);
            await Assert.ThrowsAsync<ConflictException>(()=>Alta(GeoTipoTerritorial.Localidad,Localidad(pa.Id,dc.Registro.Id,"0004","TEGUCIGALPÁ")));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio(db,true,solo:AccionPermiso.Ver).GuardarTerritorialAsync(GeoTipoTerritorial.Nivel,null,Nivel(pb.Id,3,"NUEVO","Nuevo"),ct));
            // The physical schema independently rejects cross-country FK and self/incorrect parent level.
            var physical=await Assert.ThrowsAsync<MySql.Data.MySqlClient.MySqlException>(()=>db.Database.ExecuteSqlInterpolatedAsync($"UPDATE DivisionesAdministrativas SET PadreId={otro.Registro.Id},PadreClave={otro.Registro.Id} WHERE Id={dc.Registro.Id}",ct));
            Assert.Contains(physical.Number,new[]{1644,1452});
            var contrato=TenantBackupContract.Cargar();Assert.Equal(172,contrato.Tablas);
            Assert.DoesNotContain(contrato.Preparar(contrato.EsquemaEsperado(),contrato.MigracionBase),x=>x.Tabla=="LocalidadesGeograficas"||x.Tabla=="DivisionesAdministrativas"||x.Tabla=="NivelesDivisionAdministrativa");
        }
        finally{await db.Database.EnsureDeletedAsync(ct);}
    }
}
