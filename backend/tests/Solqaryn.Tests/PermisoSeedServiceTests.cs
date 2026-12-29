using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Solqaryn.Tests;

public class PermisoSeedServiceTests
{
    private static AppDbContext CrearContexto() => new(
        new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);

    [Fact]
    public async Task SeedDefaults_CreaGrantsExplicitosAdministrador_SinBypassNiFilasDenegadas()
    {
        await using var context = CrearContexto();
        var service = new SeedPermisoService(context);

        await service.SeedDefaultsAsync();

        var administrador = await context.Roles.IgnoreQueryFilters().SingleAsync(r => r.EsAdministrador);
        var vendedor = await context.Roles.IgnoreQueryFilters().SingleAsync(r => r.NombreNormalizado == "VENDEDOR");
        var permisosActivos = await context.Permisos.IgnoreQueryFilters().CountAsync(p => p.Ambito == AmbitoAutorizacion.Empresa && p.Activo && !p.Eliminado && p.Modulo != ModuloSistema.ActivosFijos);

        var grantsAdmin = await context.RolPermisos.CountAsync(rp => rp.RolId == administrador.Id);
        var grantsVendedor = await context.RolPermisos.CountAsync(rp => rp.RolId == vendedor.Id);

        Assert.True(permisosActivos > 0);
        Assert.Equal(permisosActivos, grantsAdmin);
        var patrimoniales = await context.Permisos.IgnoreQueryFilters()
            .Where(p => p.Modulo == ModuloSistema.ActivosFijos && p.Ambito == AmbitoAutorizacion.Empresa && p.Activo && !p.Eliminado)
            .Select(p => new { p.Id, p.Accion }).ToArrayAsync();
        Assert.Equal(8, patrimoniales.Length);
        Assert.Equal(new[] { AccionPermiso.Ver, AccionPermiso.Crear, AccionPermiso.Editar, AccionPermiso.Confirmar,
            AccionPermiso.Activar, AccionPermiso.Desactivar, AccionPermiso.CambiarEstado, AccionPermiso.ConsultarHistorial }
            .OrderBy(x => x).ToArray(), patrimoniales.Select(x => x.Accion).OrderBy(x => x).ToArray());
        var patrimonialesIds = patrimoniales.Select(x => x.Id).ToArray();
        Assert.False(await context.RolPermisos.AnyAsync(rp => patrimonialesIds.Contains(rp.PermisoId)));
        Assert.False(await context.Set<RolPermisoRevisionPlataforma>().AnyAsync(rp => patrimonialesIds.Contains(rp.PermisoEmpresaId)));
        Assert.Equal(0, grantsVendedor);
        Assert.Equal(grantsAdmin, await context.RolPermisos
            .Where(rp => rp.RolId == administrador.Id)
            .Select(rp => new { rp.RolId, rp.PermisoId })
            .Distinct()
            .CountAsync());
    }

    [Fact]
    public async Task SeedDefaults_EsIdempotente_YRestauraGrantAdministradorEliminado()
    {
        await using var context = CrearContexto();
        var service = new SeedPermisoService(context);
        await service.SeedDefaultsAsync();

        var administrador = await context.Roles.IgnoreQueryFilters().SingleAsync(r => r.EsAdministrador);
        var grant = await context.RolPermisos.FirstAsync(rp => rp.RolId == administrador.Id);
        var permisoId = grant.PermisoId;

        context.RolPermisos.Remove(grant);
        await context.SaveChangesAsync();
        Assert.False(await context.RolPermisos.AnyAsync(rp => rp.RolId == administrador.Id && rp.PermisoId == permisoId));

        await service.SeedDefaultsAsync();
        await service.SeedDefaultsAsync();

        Assert.Equal(1, await context.RolPermisos.CountAsync(rp =>
            rp.RolId == administrador.Id && rp.PermisoId == permisoId));
    }
}
