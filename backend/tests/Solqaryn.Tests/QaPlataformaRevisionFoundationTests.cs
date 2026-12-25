using Microsoft.EntityFrameworkCore;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaPlataformaRevisionFoundationTests
{
    [Fact]
    public void SesionDeRevision_ExpiraYRevocaSinMembresia()
    {
        var ahora=DateTime.UtcNow;
        var sesion=new SesionRevisionPlataforma(9,12,"Revisión QA",ahora);
        Assert.True(sesion.Vigente(ahora));
        Assert.False(sesion.Vigente(ahora.AddMinutes(20)));
        Assert.Equal(32,sesion.Id.Length);
        sesion.Revocar(ahora.AddMinutes(1));
        Assert.False(sesion.Vigente(ahora.AddMinutes(2)));
        sesion.Revocar(ahora.AddMinutes(3));
        Assert.Equal(ahora.AddMinutes(1),sesion.RevocadaUtc);
        Assert.Throws<ArgumentException>(()=>new SesionRevisionPlataforma(9,12," ",ahora));
    }

    [Fact]
    [Trait("Category","Integration")]
    public async Task MySql_GrantsDeRevision_SeparacionFisicaYSesionSinMembresia()
    {
        var options=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(
            $"Server=localhost;Port=3306;Database=test_qa_revision_{Guid.NewGuid():N};User=root;Password=root;",
            mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var db=new AppDbContext(options);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await new SeedPermisoService(db).SeedDefaultsAsync();
            Assert.Equal(23,await db.Permisos.CountAsync(p=>p.Ambito==AmbitoAutorizacion.Plataforma && p.Activo && !p.Eliminado));
            Assert.Empty(await db.RolPermisosRevisionPlataforma.ToListAsync());
            Assert.Empty(await db.RolPermisos.Where(p=>p.RolEntidad.Ambito==AmbitoAutorizacion.Plataforma).ToListAsync());
            var a=new Empresa("QA revisión física");
            db.Add(a);await db.SaveChangesAsync();
            var plataforma=new Rol{Nombre="QA revisión global",NombreNormalizado="QA REVISION GLOBAL",Ambito=AmbitoAutorizacion.Plataforma,Activo=true};
            var empresa=new Rol{Nombre="QA revisión empresa",NombreNormalizado="QA REVISION EMPRESA",Ambito=AmbitoAutorizacion.Empresa,EmpresaId=a.Id,Activo=true};
            db.Roles.AddRange(plataforma,empresa);await db.SaveChangesAsync();
            var ep=await db.Permisos.SingleAsync(p=>p.Codigo=="DASHBOARD.VER" && p.Ambito==AmbitoAutorizacion.Empresa);
            var gp=await db.Permisos.SingleAsync(p=>p.Codigo=="REVISIONPLATAFORMA.CREAR" && p.Ambito==AmbitoAutorizacion.Plataforma);
            var grant=new RolPermisoRevisionPlataforma{RolPlataformaId=plataforma.Id,PermisoEmpresaId=ep.Id};
            db.RolPermisosRevisionPlataforma.Add(grant);await db.SaveChangesAsync();
            Assert.Single(await db.RolPermisosRevisionPlataforma.ToListAsync());
            var rolAjeno=new RolPermisoRevisionPlataforma{RolPlataformaId=empresa.Id,PermisoEmpresaId=ep.Id};
            db.Add(rolAjeno);await Assert.ThrowsAsync<DbUpdateException>(()=>db.SaveChangesAsync());db.Entry(rolAjeno).State=EntityState.Detached;
            var permisoAjeno=new RolPermisoRevisionPlataforma{RolPlataformaId=plataforma.Id,PermisoEmpresaId=gp.Id};
            db.Add(permisoAjeno);await Assert.ThrowsAsync<DbUpdateException>(()=>db.SaveChangesAsync());db.Entry(permisoAjeno).State=EntityState.Detached;
            var usuario=new Usuario{NombreUsuario="qa-revision-sin-membresia",NombreCompleto="QA revisión",RolId=plataforma.Id,PasswordHash="fixture-solo-modelo",Activo=true};
            db.Add(usuario);await db.SaveChangesAsync();var ahora=DateTime.UtcNow;
            var sesion=new SesionRevisionPlataforma(usuario.Id,a.Id,"QA prueba de integridad",ahora);
            db.SesionesRevisionPlataforma.Add(sesion);await db.SaveChangesAsync();
            Assert.False(await db.UsuarioEmpresas.AnyAsync(x=>x.UsuarioId==usuario.Id));
            Assert.True((await db.SesionesRevisionPlataforma.AsNoTracking().SingleAsync(x=>x.Id==sesion.Id)).Vigente(ahora.AddSeconds(1)));
            Assert.Single(await db.RolPermisosRevisionPlataforma.ToListAsync());
            sesion.Revocar(ahora.AddSeconds(2));await db.SaveChangesAsync();
            Assert.False((await db.SesionesRevisionPlataforma.AsNoTracking().SingleAsync(x=>x.Id==sesion.Id)).Vigente(ahora.AddSeconds(3)));
        }
        finally{await db.Database.EnsureDeletedAsync();}
    }

    [Fact]
    [Trait("Category","Integration")]
    public async Task MySql_BootstrapMaestro_ExplicitoTotal_SinEmpresa_YNoElevaExistentes()
    {
        var options=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(
            $"Server=localhost;Port=3306;Database=test_qa_maestro_{Guid.NewGuid():N};User=root;Password=root;",
            mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var db=new AppDbContext(options);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var seed=new SeedPermisoService(db);await seed.SeedDefaultsAsync();
            Assert.False(await seed.ProvisionarAdministradorMaestroInicialAsync(null,null));
            Assert.Empty(await db.Usuarios.ToListAsync());
            Assert.True(await seed.ProvisionarAdministradorMaestroInicialAsync(null,"QA-Initial-Provision-Only!2026"));
            var usuario=await db.Usuarios.SingleAsync();
            Assert.Equal("admin",usuario.NombreUsuario);
            Assert.True(BCrypt.Net.BCrypt.Verify("QA-Initial-Provision-Only!2026",usuario.PasswordHash));
            var hash=usuario.PasswordHash;
            var rol=await db.Roles.SingleAsync(r=>r.Id==usuario.RolId);
            Assert.Equal(AmbitoAutorizacion.Plataforma,rol.Ambito);Assert.True(rol.EsSistema && rol.EsAdministrador);
            Assert.Single(await db.UsuarioRolesPlataforma.Where(g=>g.UsuarioId==usuario.Id && g.RolId==rol.Id && g.Activa).ToListAsync());
            Assert.Empty(await db.UsuarioEmpresas.ToListAsync());
            Assert.Equal(await db.Permisos.CountAsync(p=>p.Ambito==AmbitoAutorizacion.Plataforma && p.Activo && !p.Eliminado),await db.RolPermisos.CountAsync(p=>p.RolId==rol.Id));
            Assert.Equal(await db.Permisos.CountAsync(p=>p.Ambito==AmbitoAutorizacion.Empresa && p.Activo && !p.Eliminado),await db.RolPermisosRevisionPlataforma.CountAsync(p=>p.RolPlataformaId==rol.Id));
            Assert.False(await seed.ProvisionarAdministradorMaestroInicialAsync("otro","QA-No-Elevation-Secret!2026"));
            Assert.False(await seed.ProvisionarAdministradorMaestroInicialAsync("admin","QA-No-Overwrite-Secret!2026"));
            Assert.Equal(hash,(await db.Usuarios.SingleAsync()).PasswordHash);
        }
        finally {await db.Database.EnsureDeletedAsync();}
    }

    [Fact]
    [Trait("Category","Integration")]
    public async Task MySql_IdentidadDiferenciada_NombreRolPorPropietario_VersionYConversionFisicas()
    {
        var options=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(
            $"Server=localhost;Port=3306;Database=test_qa_identidad_{Guid.NewGuid():N};User=root;Password=root;",
            mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var db=new AppDbContext(options);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var a=new Empresa("QA roles A");var b=new Empresa("QA roles B");db.AddRange(a,b);await db.SaveChangesAsync();
            Rol Nuevo(int? empresa,AmbitoAutorizacion ambito=AmbitoAutorizacion.Empresa)=>new(){Nombre="Soporte QA",NombreNormalizado="SOPORTE QA",EmpresaId=empresa,Ambito=ambito};
            var ra=Nuevo(a.Id);var rb=Nuevo(b.Id);var rp=Nuevo(null,AmbitoAutorizacion.Plataforma);
            db.Roles.AddRange(ra,rb,rp);await db.SaveChangesAsync();
            var repo=new RolRepository(db);Assert.True(await repo.ExisteNombreEmpresaAsync(a.Id,"SOPORTE QA"));
            Assert.False(await repo.ExisteNombreEmpresaAsync(a.Id,"SOPORTE QA",ra.Id));
            var duplicado=Nuevo(a.Id);db.Roles.Add(duplicado);
            await Assert.ThrowsAsync<DbUpdateException>(()=>db.SaveChangesAsync());db.Entry(duplicado).State=EntityState.Detached;
            var duplataforma=Nuevo(null,AmbitoAutorizacion.Plataforma);db.Roles.Add(duplataforma);
            await Assert.ThrowsAsync<DbUpdateException>(()=>db.SaveChangesAsync());db.Entry(duplataforma).State=EntityState.Detached;
            var u=new Usuario{NombreUsuario="qa-identidad-version",NombreCompleto="QA versión",RolId=ra.Id,PasswordHash="fixture"};
            db.Usuarios.Add(u);await db.SaveChangesAsync();Assert.Equal(1,u.VersionSesion);
            u.RevocarSesiones();await db.SaveChangesAsync();Assert.Equal(2,(await db.Usuarios.AsNoTracking().SingleAsync(x=>x.Id==u.Id)).VersionSesion);
            var m=new UsuarioEmpresa(u.Id,a.Id,ra.Id);db.UsuarioEmpresas.Add(m);await db.SaveChangesAsync();
            db.ConversionesIdentidadEmpresa.Add(new ConversionIdentidadEmpresa(m.Id,u.Id,DateTime.UtcNow,"Fixture de contrato físico"));
            await db.SaveChangesAsync();Assert.Single(await db.ConversionesIdentidadEmpresa.ToListAsync());
            var invalida=new ConversionIdentidadEmpresa(999999,u.Id,DateTime.UtcNow,"Fixture inválida");
            db.ConversionesIdentidadEmpresa.Add(invalida);await Assert.ThrowsAsync<DbUpdateException>(()=>db.SaveChangesAsync());
        }
        finally{await db.Database.EnsureDeletedAsync();}
    }
}
