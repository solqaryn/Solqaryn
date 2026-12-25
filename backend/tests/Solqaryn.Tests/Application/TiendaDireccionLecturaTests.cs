using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests.Application;

public sealed class TiendaDireccionLecturaTests
{
    [Fact]
    public async Task ResuelvePorPublicacionActivaYCompruebaVigenciaSinFallback()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        await using var db = new AppDbContext(options);
        var a = new Empresa("Empresa de prueba A");
        var b = new Empresa("Empresa de prueba B");
        db.Set<Empresa>().AddRange(a, b);
        await db.SaveChangesAsync();
        var ahora = new DateTime(2026, 12, 23, 0, 0, 0, DateTimeKind.Utc);
        var pa = new TiendaPublicacion {
            EmpresaId = a.Id, Slug = "empresa-uno", Publicada = true,
            SlugAutorizado=true, SlugHabilitado=true, SlugPrivadoHabilitado=true, SubdominioAutorizado=true, DominioPropioAutorizado=true, DominioPropioHabilitado=true,
            SubdominioHabilitado = true, DominioPropio = "empresa-uno.example.org",
            DominioProveedorVerificado="vercel-qa", DominioVerificadoUtc = ahora.AddHours(-1), DominioValidoHastaUtc = ahora.AddHours(23),
        };
        var pb = new TiendaPublicacion {
            EmpresaId = b.Id, Slug = "empresa-dos", Publicada = true,
            SlugAutorizado=true, SlugHabilitado=true, DominioPropioAutorizado=true, DominioPropioHabilitado=true,
            DominioPropio = "empresa-dos.example.org"
        };
        db.Set<TiendaPublicacion>().AddRange(pa, pb);
        await db.SaveChangesAsync();
        var sut = new TiendaDireccionLectura(db);
        Task<DireccionTiendaResuelta?> Buscar(ModalidadDireccionTienda modo, string clave) =>
            sut.BuscarPublicadaAsync(modo, clave, ahora, default);

        Assert.Equal(a.Id, (await Buscar(ModalidadDireccionTienda.Slug, pa.Slug))?.EmpresaId);
        Assert.Equal(a.Id, (await Buscar(ModalidadDireccionTienda.Subdominio, pa.Slug))?.EmpresaId);
        Assert.Equal(a.Id, (await Buscar(ModalidadDireccionTienda.Dominio, pa.DominioPropio!))?.EmpresaId);
        Assert.Equal(b.Id, (await Buscar(ModalidadDireccionTienda.Slug, pb.Slug))?.EmpresaId);
        Assert.Null(await Buscar(ModalidadDireccionTienda.Slug, "inexistente"));
        Assert.Null(await Buscar(ModalidadDireccionTienda.Subdominio, pb.Slug));
        Assert.Null(await Buscar(ModalidadDireccionTienda.Dominio, pb.DominioPropio!));

        pa.DominioValidoHastaUtc = ahora; // Inclusive expiry; not valid at boundary.
        await db.SaveChangesAsync();
        Assert.Null(await Buscar(ModalidadDireccionTienda.Dominio, pa.DominioPropio!));
        pa.SlugHabilitado=false; pa.SubdominioAutorizado=false; pa.SubdominioHabilitado=false;
        await db.SaveChangesAsync();
        Assert.Null(await Buscar(ModalidadDireccionTienda.Slug,pa.Slug));
        Assert.Equal(a.Id,(await sut.BuscarPrivadaAsync(ModalidadDireccionTienda.Slug,pa.Slug,ahora,default))?.EmpresaId);
        Assert.Null(await Buscar(ModalidadDireccionTienda.Subdominio,pa.Slug));
        Assert.DoesNotContain((await sut.BuscarAsync(null,1,ahora,default)).Empresas,e=>e.Slug==pa.Slug);
        pa.Publicada = false;
        await db.SaveChangesAsync();
        Assert.Null(await Buscar(ModalidadDireccionTienda.Slug, pa.Slug));
        Assert.Null(await Buscar(ModalidadDireccionTienda.Subdominio, pa.Slug));
        Assert.Equal(a.Id,(await sut.BuscarPrivadaAsync(ModalidadDireccionTienda.Slug,pa.Slug,ahora,default))?.EmpresaId);
        b.Desactivar();
        await db.SaveChangesAsync();
        Assert.Null(await Buscar(ModalidadDireccionTienda.Slug, pb.Slug));
    }
}
