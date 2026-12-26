using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed partial class QaGeo01CatalogoMySqlTests
{
    internal static async Task<TelefonoEntradaDto> PrepararTelefonoCheckoutAsync(DbContextOptions<AppDbContext> opts)
    {
        await using var db=new AppDbContext(opts,httpContextAccessor:Contexto(true));
        var svc=Servicio(db,true);var ct=CancellationToken.None;
        var f=(await svc.RegistrarFuenteAsync(new("Fixture sintético QA","1","geo03-checkout","Prueba interna",new string('d',64)),ct)).Id;
        var r=(await svc.GuardarReferenciaAsync(GeoTipoReferencia.Region,null,new("029","Región QA",f,null),ct)).Id;
        var p=(await svc.GuardarReferenciaAsync(GeoTipoReferencia.Prefijo,null,new("77",null,f,null),ct)).Id;
        var i=(await svc.GuardarReferenciaAsync(GeoTipoReferencia.Idioma,null,new("en","Inglés",f,null),ct)).Id;
        var m=(await svc.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new("USD","Dólar",f,null),ct)).Id;
        var z=(await svc.GuardarReferenciaAsync(GeoTipoReferencia.ZonaHoraria,null,new("America/New_York",null,f,null),ct)).Id;
        var a=(await svc.GuardarPaisAsync(null,new("XX","XXX","País fixture",r,f,null,[new(p,f)],[new(i,f)],[new(m,f)],[new(z,f)]),ct)).Pais.Id;
        var regla=await svc.RegistrarReglaTelefonicaAsync(new(a,p,f,[new("2",8,8,null)]),ct);
        regla=await svc.CambiarEstadoReglaTelefonicaAsync(regla.Regla.Id,true,regla.Regla.Revision,ct);
        return new(regla.Regla.Id,regla.Regla.Revision,"21234567");
    }

    [Fact, Trait("Category","Integration")]
    public async Task GEO03_catalogo_compartido_version_permiso_y_normalizacion_real()
    {
        var opts=Opciones("test_qa_geo03_"+Guid.NewGuid().ToString("N"));var ct=CancellationToken.None;
        await using var db=new AppDbContext(opts,httpContextAccessor:Contexto(true));
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await QaTelefoniaInternacionalPhysicalContract.VerificarAsync(db);
            Assert.Empty(await db.Database.GetPendingMigrationsAsync(ct));
            var svc=Servicio(db,true);
            var f=(await svc.RegistrarFuenteAsync(new("Fixture sintético QA","1","geo03-fixture","Prueba interna",new string('d',64)),ct)).Id;
            var r=(await svc.GuardarReferenciaAsync(GeoTipoReferencia.Region,null,new("029","Región QA",f,null),ct)).Id;
            var p=(await svc.GuardarReferenciaAsync(GeoTipoReferencia.Prefijo,null,new("1",null,f,null),ct)).Id;
            var i=(await svc.GuardarReferenciaAsync(GeoTipoReferencia.Idioma,null,new("en","Inglés",f,null),ct)).Id;
            var m=(await svc.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new("USD","Dólar",f,null),ct)).Id;
            var z=(await svc.GuardarReferenciaAsync(GeoTipoReferencia.ZonaHoraria,null,new("America/New_York",null,f,null),ct)).Id;
            GeoPaisGuardarDto Pais(string iso2,string iso3)=>new(iso2,iso3,"País fixture "+iso2,r,f,null,[new(p,f)],[new(i,f)],[new(m,f)],[new(z,f)]);
            var a=(await svc.GuardarPaisAsync(null,Pais("US","USA"),ct)).Pais.Id;
            var b=(await svc.GuardarPaisAsync(null,Pais("CA","CAN"),ct)).Pais.Id;
            var ra=await svc.RegistrarReglaTelefonicaAsync(new(a,p,f,[new("202",10,10,null)]),ct);
            var rb=await svc.RegistrarReglaTelefonicaAsync(new(b,p,f,[new("416",10,10,null)]),ct);
            Assert.False(ra.Activa);Assert.False(rb.Activa);
            var telefono=new ContactoTelefonicoService(db);Assert.Empty((await telefono.ListarVigentesAsync(null,null,1,25,ct)).Items);
            ra=await svc.CambiarEstadoReglaTelefonicaAsync(ra.Regla.Id,true,ra.Regla.Revision,ct);
            rb=await svc.CambiarEstadoReglaTelefonicaAsync(rb.Regla.Id,true,rb.Regla.Revision,ct);
            Assert.Equal(2,(await telefono.ListarVigentesAsync(null,null,1,25,ct)).Total);
            var porPais=await telefono.ListarVigentesAsync(a,"US",1,1,ct);
            Assert.Equal(1,porPais.Total);Assert.Equal(ra.Regla.Id,Assert.Single(porPais.Items).Id);
            var paginado=await telefono.ListarVigentesAsync(null,"1",2,1,ct);
            Assert.Equal(2,paginado.Total);Assert.Single(paginado.Items);
            var admin=await svc.ListarTelefoniaPlataformaAsync(a,true,"US",1,25,ct);
            Assert.Equal(ra.Regla.Id,Assert.Single(admin.Items).Regla.Id);
            Assert.Null(await telefono.NormalizarAsync(null,false,ct));
            await Assert.ThrowsAsync<ConflictException>(()=>telefono.NormalizarAsync(new(ra.Regla.Id,ra.Regla.Revision+1,"2025550100"),true,ct));
            var siguiente=await svc.RegistrarReglaTelefonicaAsync(new(a,p,f,[new("202",10,10,null)]),ct);
            Assert.Equal(2,siguiente.Regla.Version);
            await Assert.ThrowsAsync<ConflictException>(()=>svc.CambiarEstadoReglaTelefonicaAsync(siguiente.Regla.Id,true,siguiente.Regla.Revision,ct));
            Assert.Equal("+12025550100",(await telefono.NormalizarAsync(new(ra.Regla.Id,ra.Regla.Revision,"2025550100"),true,ct))!.E164);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>telefono.NormalizarAsync(new(rb.Regla.Id,rb.Regla.Revision,"+12025550100"),true,ct));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio(db,true,solo:AccionPermiso.Ver).RegistrarReglaTelefonicaAsync(new(a,p,f,[new("202",10,10,null)]),ct));
        }
        finally {await db.Database.EnsureDeletedAsync();}
    }
}
