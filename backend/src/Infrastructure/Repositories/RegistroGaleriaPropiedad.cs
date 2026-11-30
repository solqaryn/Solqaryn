using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

// Lectura privada explícita. Los query filters existentes siguen activos.
// No concede permisos de módulo ni sustituye el lock transaccional futuro.
public sealed class RegistroGaleriaPropiedad(AppDbContext db) : IRegistroGaleriaPropiedad
{
    public async Task<bool> PerteneceAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ct.ThrowIfCancellationRequested();
        if (!clave.EsValida || db.AuthorizedEmpresaId != tenant.EmpresaId) return false;
        var id = clave.RegistroId;
        var empresa = tenant.EmpresaId;
        return clave.Tipo switch
        {
            TipoRegistroGaleria.Almacen => await db.Set<Almacen>().AsNoTracking().AnyAsync(a =>
                a.Id == id && !a.Eliminado && !a.Sucursal.Eliminado && a.Sucursal.EmpresaId == empresa, ct),
            TipoRegistroGaleria.UbicacionAlmacen => await db.Set<UbicacionAlmacen>().AsNoTracking().AnyAsync(u =>
                u.Id == id && !u.Eliminado && !u.Almacen.Eliminado && !u.Almacen.Sucursal.Eliminado &&
                u.Almacen.Sucursal.EmpresaId == empresa, ct),
            TipoRegistroGaleria.Proveedor => await db.Set<Proveedor>().AsNoTracking().AnyAsync(p =>
                p.Id == id && EF.Property<int?>(p, "EmpresaId") == empresa, ct),
            _ => false
        };
    }
}
