using Solqaryn.Application.Interfaces;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Cajas;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Repositories;

/// <summary>
/// EF/MySQL repository for the Caja aggregate. Locking reads are fail-closed and require
/// an active transaction, matching the repository pattern used by other mutable ERP aggregates.
/// </summary>
public sealed class CajaRepository : ICajaRepository
{
    private readonly AppDbContext _context;

    public CajaRepository(AppDbContext context)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
    }

    private DbSet<Caja> Cajas => _context.Set<Caja>();
    private DbSet<CajaSesion> Sesiones => _context.Set<CajaSesion>();

    public async Task<IReadOnlyList<Caja>> ListarAsync() =>
        await Cajas.AsNoTracking().OrderBy(x => x.Nombre).ThenBy(x => x.Id).ToListAsync();

    public async Task<IReadOnlyList<CajaSesion>> ListarSesionesAsync(int cajaId,int? anterior) =>
        await Sesiones.AsNoTracking().Where(s=>s.CajaId==cajaId &&
            (!anterior.HasValue || s.Id<anterior.Value)).OrderByDescending(s=>s.Id).Take(25).ToListAsync();

    public async Task<Caja?> GetCajaByIdAsync(int id, bool tracking = false)
    {
        var query = tracking ? Cajas.AsTracking() : Cajas.AsNoTracking();
        return await query.FirstOrDefaultAsync(x => x.Id == id);
    }

    public async Task<Caja?> GetCajaByIdForUpdateAsync(int id)
    {
        RequireTransaction();
        return await Cajas
            .FromSqlInterpolated($"SELECT c.* FROM Cajas c WHERE c.Id = {id} FOR UPDATE")
            .AsTracking()
            .FirstOrDefaultAsync();
    }

    public async Task<CajaSesion?> GetSesionByIdAsync(int id, bool tracking = false)
    {
        var query = tracking ? Sesiones.AsTracking() : Sesiones.AsNoTracking();
        return await query
            .Include(x => x.Movimientos)
            .FirstOrDefaultAsync(x => x.Id == id);
    }

    public async Task<CajaSesion?> GetSesionByIdForUpdateAsync(int id)
    {
        RequireTransaction();
        var sesion = await Sesiones
            .FromSqlInterpolated($"SELECT s.* FROM CajaSesiones s WHERE s.Id = {id} FOR UPDATE")
            .AsTracking()
            .FirstOrDefaultAsync();

        if (sesion is not null)
            await _context.Entry(sesion).Collection(x => x.Movimientos).LoadAsync();

        return sesion;
    }

    public async Task<CajaSesion?> GetSesionActivaByCajaIdAsync(int cajaId, bool tracking = false)
    {
        var query = tracking ? Cajas.AsTracking() : Cajas.AsNoTracking();
        var sesionId = await query
            .Where(x => x.Id == cajaId)
            .Select(x => x.SesionActivaId)
            .FirstOrDefaultAsync();

        return sesionId.HasValue
            ? await GetSesionByIdAsync(sesionId.Value, tracking)
            : null;
    }

    public async Task AddCajaAsync(Caja caja)
    {
        var empresa = EmpresaAutorizada();
        if (!caja.IdentidadFisicaCompleta)
            throw new BusinessRuleException("La caja debe tener una identidad física completa.");
        await Cajas.AddAsync(caja);
        _context.Entry(caja).Property<int?>("EmpresaId").CurrentValue=empresa;
    }
    public Task AddSesionAsync(CajaSesion sesion) => Sesiones.AddAsync(sesion).AsTask();
    public void UpdateCaja(Caja caja) => Cajas.Update(caja);
    public void UpdateSesion(CajaSesion sesion) => Sesiones.Update(sesion);
    public async Task<bool> SaveChangesAsync() => await _context.SaveChangesAsync() > 0;

    public async Task BloquearEmpresaFisicaAsync()
    {
        RequireTransaction();
        var empresa = EmpresaAutorizada();
        var ids = await _context.Database.SqlQuery<int>(
            $"SELECT Id AS Value FROM Empresas WHERE Id={empresa} AND Activa=1 AND Eliminado=0 FOR UPDATE").ToListAsync();
        if (ids.Count != 1)
            throw new ForbiddenAccessException("La empresa de Caja no está autorizada o vigente.");
    }

    public async Task<int?> ResolverAlmacenUbicacionAsync(int sucursalId, int ubicacionAlmacenId)
    {
        RequireTransaction();
        var empresa = EmpresaAutorizada();
        // Se bloquea la cadena efectiva; la empresa y el almacén no llegan del cliente.
        var ids = await _context.Database.SqlQuery<int>(
            $"SELECT u.AlmacenId AS Value FROM UbicacionesAlmacen u JOIN Almacenes a ON a.Id=u.AlmacenId JOIN Sucursales s ON s.Id=a.SucursalId WHERE u.Id={ubicacionAlmacenId} AND s.Id={sucursalId} AND s.EmpresaId={empresa} AND u.Activa=1 AND u.Eliminado=0 AND a.Activo=1 AND a.Eliminado=0 AND s.Activa=1 AND s.Eliminado=0 FOR UPDATE").ToListAsync();
        return ids.Count == 1 ? ids[0] : null;
    }

    public async Task<bool> ResponsableValidoAsync(int usuarioId)
    {
        RequireTransaction();
        var empresa = EmpresaAutorizada();
        var ids = await _context.Database.SqlQuery<int>(
            $"SELECT ue.UsuarioId AS Value FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE ue.EmpresaId={empresa} AND ue.UsuarioId={usuarioId} AND ue.Activa=1 AND u.Activo=1 AND u.Eliminado=0 AND u.Bloqueado=0 FOR UPDATE").ToListAsync();
        return ids.Count == 1;
    }

    public async Task<bool> CodigoEnUsoAsync(string codigo, int? exceptoCajaId)
    {
        var empresa = EmpresaAutorizada();
        return await Cajas.AsNoTracking().AnyAsync(c =>
            EF.Property<int?>(c,"EmpresaId") == empresa && c.Codigo == codigo &&
            (!exceptoCajaId.HasValue || c.Id != exceptoCajaId.Value));
    }

    public async Task<CajaOpcionesFisicasDto> ListarOpcionesFisicasAsync()
    {
        var empresa = EmpresaAutorizada();
        var sucursales = await _context.Set<Sucursal>().AsNoTracking()
            .Where(s => s.EmpresaId == empresa && s.Activa && !s.Eliminado)
            .OrderBy(s => s.Nombre).ThenBy(s => s.Id)
            .Select(s => new CajaSucursalOpcionDto(s.Id,s.Codigo,s.Nombre)).ToListAsync();
        var ubicaciones = await _context.Set<UbicacionAlmacen>().AsNoTracking()
            .Where(u => u.Activa && !u.Eliminado && u.Almacen.Activo && !u.Almacen.Eliminado &&
                u.Almacen.Sucursal.EmpresaId == empresa && u.Almacen.Sucursal.Activa && !u.Almacen.Sucursal.Eliminado)
            .OrderBy(u => u.Almacen.Nombre).ThenBy(u => u.Nombre).ThenBy(u => u.Id)
            .Select(u => new CajaUbicacionOpcionDto(u.Id,u.Almacen.SucursalId,u.AlmacenId,u.Codigo,u.Nombre,u.Almacen.Nombre)).ToListAsync();
        var responsables = await (from ue in _context.Set<UsuarioEmpresa>().AsNoTracking()
                                  join u in _context.Set<Usuario>().AsNoTracking() on ue.UsuarioId equals u.Id
                                  where ue.EmpresaId == empresa && ue.Activa && u.Activo && !u.Eliminado && !u.Bloqueado
                                  orderby u.NombreCompleto, u.Id
                                  select new CajaResponsableOpcionDto(u.Id,u.NombreCompleto)).ToListAsync();
        return new CajaOpcionesFisicasDto { Sucursales=sucursales, Ubicaciones=ubicaciones, Responsables=responsables };
    }

    private int EmpresaAutorizada()
    {
        if (_context.AuthorizedEmpresaId is not > 0)
            throw new ForbiddenAccessException("Abra una empresa autorizada antes de gestionar la identidad física de Caja.");
        return _context.AuthorizedEmpresaId.Value;
    }

    private void RequireTransaction()
    {
        if (_context.Database.CurrentTransaction is null)
            throw new InvalidOperationException("La operación de Caja con bloqueo requiere una transacción activa.");
    }
}
