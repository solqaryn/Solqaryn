using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Cajas;
using Solqaryn.Domain.Enums.Cajas;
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
            TipoRegistroGaleria.Caja => await db.Set<Caja>().AsNoTracking().AnyAsync(c =>
                c.Id == id && EF.Property<int?>(c,"EmpresaId")==empresa, ct),
            TipoRegistroGaleria.ActivoFijo => await db.Database.SqlQuery<long>($"SELECT COUNT(*) AS Value FROM ActivosFijos WHERE Id={id} AND EmpresaId={empresa}").SingleAsync(ct)==1,
            _ => false
        };
    }
    public async Task<bool> PuedeEditarCajaAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        ct.ThrowIfCancellationRequested();
        if(clave.Tipo!=TipoRegistroGaleria.Caja||!clave.EsValida||db.AuthorizedEmpresaId!=tenant.EmpresaId)return false;
        return await db.Set<Caja>().AsNoTracking().AnyAsync(c=>c.Id==clave.RegistroId &&
            EF.Property<int?>(c,"EmpresaId")==tenant.EmpresaId && c.Estado==EstadoCaja.Activa &&
            c.Codigo!=null && c.SucursalId!=null && c.AlmacenId!=null &&
            c.UbicacionAlmacenId!=null && c.ResponsableUsuarioId!=null,ct);
    }
    public async Task<bool> PuedeEditarActivoFijoAsync(StorageTenantContext tenant,RegistroGaleriaClave clave,CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if(clave.Tipo!=TipoRegistroGaleria.ActivoFijo||!clave.EsValida||db.AuthorizedEmpresaId!=tenant.EmpresaId)return false;
        return await db.Database.SqlQuery<long>($"SELECT COUNT(*) AS Value FROM ActivosFijos WHERE Id={clave.RegistroId} AND EmpresaId={tenant.EmpresaId} AND Activo=1").SingleAsync(ct)==1;
    }
}
