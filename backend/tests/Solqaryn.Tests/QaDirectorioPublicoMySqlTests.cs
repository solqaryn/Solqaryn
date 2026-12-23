using Microsoft.EntityFrameworkCore;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;
[Trait("Category","Integration")]
public sealed class QaDirectorioPublicoMySqlTests
{
    [Fact]
    public async Task Directorio_IdentidadPublica_PrincipalVigente_BusquedaPaginada_NoFuga()
    {
        var options=new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_p6_{Guid.NewGuid():N};User=root;Password=root;",
            mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var db=new AppDbContext(options);
        var ahora=DateTime.UtcNow;
        try {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var a=new Empresa("P6 Empresa A");var b=new Empresa("P6 Empresa B");var c=new Empresa("P6 Empresa C");var d=new Empresa("P6 Empresa D");var e=new Empresa("P6 Empresa E");
            d.Desactivar();db.AddRange(a,b,c,d,e);await db.SaveChangesAsync();
            db.Set<TiendaPublicacion>().AddRange(
               new(){EmpresaId=a.Id,Slug="p6empresa-a",Publicada=true,SubdominioHabilitado=true,Principal="dominio",DominioPropio="p6-a.example.com",DominioVerificadoUtc=ahora.AddMinutes(-1),DominioValidoHastaUtc=ahora.AddHours(1),DesafioDns="SECRETO-SINTETICO",Version="a"},
               new(){EmpresaId=b.Id,Slug="p6empresa-b",Publicada=true,SubdominioHabilitado=true,Principal="subdominio",Version="b"},
               new(){EmpresaId=c.Id,Slug="p6empresa-c",Publicada=false,Version="c"},
               new(){EmpresaId=d.Id,Slug="p6empresa-d",Publicada=true,Version="d"},
               new(){EmpresaId=e.Id,Slug="p6empresa-e",Publicada=true,Principal="dominio",DominioPropio="p6-e.example.com",DominioVerificadoUtc=ahora.AddHours(-2),DominioValidoHastaUtc=ahora,Version="e"});
            await db.SaveChangesAsync();
            var sut=new TiendaDireccionLectura(db);
            var pagina=await sut.BuscarAsync("P6 Empresa",1,ahora,default);
            Assert.Equal(new[]{"p6empresa-a","p6empresa-b","p6empresa-e"},pagina.Empresas.Select(x=>x.Slug));
            Assert.Equal(new[]{"dominio","subdominio","slug"},pagina.Empresas.Select(x=>x.Principal));
            Assert.Equal("p6-a.example.com",pagina.Empresas[0].DominioPrincipal);Assert.Null(pagina.Empresas[2].DominioPrincipal);
            Assert.False(pagina.HayMas);Assert.Empty((await sut.BuscarAsync("P6 Empresa",2,ahora,default)).Empresas);
            Assert.Single((await sut.BuscarAsync("p6empresa-b",1,ahora,default)).Empresas);
            Assert.Empty((await sut.BuscarAsync("' OR 1=1 --",1,ahora,default)).Empresas);
            var json=System.Text.Json.JsonSerializer.Serialize(pagina);Assert.DoesNotContain("SECRETO-SINTETICO",json);Assert.DoesNotContain("EmpresaId",json);Assert.DoesNotContain("DesafioDns",json);
            foreach(var (modo,clave) in new[]{(ModalidadDireccionTienda.Slug,"p6empresa-a"),(ModalidadDireccionTienda.Subdominio,"p6empresa-a"),(ModalidadDireccionTienda.Dominio,"p6-a.example.com")}) {
                var r=await sut.BuscarPublicadaAsync(modo,clave,ahora,default);Assert.NotNull(r);Assert.Equal(a.Id,r.EmpresaId);Assert.Equal("dominio",r.Principal);Assert.Equal("p6-a.example.com",r.DominioPrincipal);
            }
            Assert.Null(await sut.BuscarPublicadaAsync(ModalidadDireccionTienda.Dominio,"p6-e.example.com",ahora,default));
        }finally{await db.Database.EnsureDeletedAsync();}
    }
}
