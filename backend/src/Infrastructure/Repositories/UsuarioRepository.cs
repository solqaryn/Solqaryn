using Solqaryn.Application.Common;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Solqaryn.Infrastructure.Repositories;

public class UsuarioRepository : IUsuarioRepository
{
    private readonly AppDbContext _context;

    public UsuarioRepository(AppDbContext context)
    {
        _context = context;
    }

    public async Task<Usuario?> GetByNombreUsuarioAsync(string nombreUsuario)
    {
        var normalizado = nombreUsuario.Trim().ToLower();
        return await _context.Usuarios
            .Include(u => u.RolEntidad)
            .FirstOrDefaultAsync(u =>
                u.NombreUsuario.ToLower() == normalizado &&
                !u.Eliminado);
    }

    public async Task<Usuario?> GetByIdAsync(int id) =>
        await _context.Usuarios
            .Include(u => u.RolEntidad)
            .FirstOrDefaultAsync(u => u.Id == id && !u.Eliminado);

    public async Task<Usuario?> GetPendientePrimeraMembresiaAsync(int id, int creadorId)
    {
        if (id <= 0 || creadorId <= 0)
            return null;

        // Excepcion exclusiva para completar el alta del creador: el filtro
        // general impide enumerar identidades sin membresia desde el tenant.
        // Nunca abrir un usuario perteneciente a A/B ni creado por otra persona.
        return await _context.Usuarios
            .IgnoreQueryFilters()
            .Include(u => u.RolEntidad)
            .FirstOrDefaultAsync(u =>
                u.Id == id &&
                u.CreadoPorUsuarioId == creadorId &&
                !u.Eliminado &&
                !_context.UsuarioEmpresas.IgnoreQueryFilters()
                    .Any(m => m.UsuarioId == u.Id));
    }

    public async Task<List<Usuario>> GetAllAsync() =>
        await _context.Usuarios
            .Include(u => u.RolEntidad)
            .Where(u => !u.Eliminado)
            .OrderBy(u => u.NombreUsuario)
            .ToListAsync();

    public async Task<PagedResult<Usuario>> GetPagedAsync(PagedRequest request)
    {
        var query = _context.Usuarios.Include(u => u.RolEntidad).Where(u => !u.Eliminado);

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var termino = request.Search.Trim();
            query = query.Where(u =>
                u.NombreUsuario.Contains(termino) ||
                u.NombreCompleto.Contains(termino));
        }

        query = (request.SortBy, request.SortDirection?.ToLower()) switch
        {
            ("NombreUsuario", "desc") => query.OrderByDescending(u => u.NombreUsuario),
            ("NombreUsuario", _) => query.OrderBy(u => u.NombreUsuario),
            ("FechaCreacion", "desc") => query.OrderByDescending(u => u.FechaCreacion),
            ("FechaCreacion", _) => query.OrderBy(u => u.FechaCreacion),
            (_, "desc") => query.OrderByDescending(u => u.NombreCompleto),
            _ => query.OrderBy(u => u.NombreCompleto)
        };

        var total = await query.CountAsync();
        var items = await query.Skip((request.Page - 1) * request.PageSize).Take(request.PageSize).ToListAsync();
        return new PagedResult<Usuario>
        {
            Items = items,
            Page = request.Page,
            PageSize = request.PageSize,
            TotalCount = total
        };
    }

    public async Task<int> ContarAdministradoresActivosAsync(int? excluirUsuarioId = null) =>
        await _context.Usuarios
            .Include(u => u.RolEntidad)
            .CountAsync(u =>
                !u.Eliminado && u.Activo && !u.Bloqueado &&
                u.RolEntidad.EsAdministrador &&
                u.RolEntidad.Activo && !u.RolEntidad.Eliminado &&
                (excluirUsuarioId == null || u.Id != excluirUsuarioId));

    public async Task AddAsync(Usuario usuario) => await _context.Usuarios.AddAsync(usuario);
    public void Update(Usuario usuario) => _context.Usuarios.Update(usuario);

    public async Task<List<UsuarioEmpresa>> GetAuthenticationMembershipsAsync(
        int usuarioId, int rolId, int? empresaId)
    {
        if (usuarioId <= 0 || rolId <= 0 || empresaId is <= 0)
            return new List<UsuarioEmpresa>();

        var authorizedEmpresaId = _context.AuthorizedReadEmpresaId;
        // Read live SQL state, not tracked membership/role entities or client claims.
        // A template is not an authorization to any inactive or foreign company.
        return await (
            from membership in _context.UsuarioEmpresas.AsNoTracking()
            join user in _context.Usuarios.AsNoTracking() on membership.UsuarioId equals user.Id
            join company in _context.Set<Empresa>().AsNoTracking() on membership.EmpresaId equals company.Id
            join role in _context.Roles.AsNoTracking() on membership.RolId equals role.Id
            where membership.UsuarioId == usuarioId && membership.RolId == rolId &&
                  user.RolId == rolId && membership.Activa &&
                  user.Activo && !user.Bloqueado && !user.Eliminado &&
                  company.Activa && role.Activo && !role.Eliminado &&
                  role.Ambito == AmbitoAutorizacion.Empresa &&
                  (role.EmpresaId == company.Id || (role.EmpresaId == null && role.EsSistema)) &&
                  (!empresaId.HasValue || company.Id == empresaId.Value) &&
                  (!authorizedEmpresaId.HasValue || company.Id == authorizedEmpresaId.Value)
            orderby company.Id
            select membership).ToListAsync();
    }

    public async Task<List<UsuarioEmpresa>> GetEmpresasAsync(int usuarioId)
    {
        var empresaId = _context.AuthorizedReadEmpresaId;
        var tenantAutorizado = empresaId.HasValue && empresaId.Value > 0;
        // En administración tenant, incluir membresías inactivas para permitir
        // reactivación, pero nunca divulgar las de otra empresa.
        // La condición se evalúa fuera de Expression<Func<...>> para EF Core.
        return await _context.UsuarioEmpresas
            .Where(x => x.UsuarioId == usuarioId &&
                        (tenantAutorizado ? x.EmpresaId == empresaId : x.Activa))
            .OrderBy(x => x.EmpresaId)
            .ToListAsync();
    }

    public async Task<UsuarioEmpresa?> GetEmpresaAsync(int usuarioId, int empresaId) =>
        await _context.UsuarioEmpresas
            .FirstOrDefaultAsync(x =>
                x.UsuarioId == usuarioId &&
                x.EmpresaId == empresaId &&
                (_context.AuthorizedReadEmpresaId == null ||
                 _context.AuthorizedReadEmpresaId == empresaId));

    public async Task AddEmpresaAsync(UsuarioEmpresa usuarioEmpresa) =>
        await _context.UsuarioEmpresas.AddAsync(usuarioEmpresa);

    public void UpdateEmpresa(UsuarioEmpresa usuarioEmpresa) =>
        _context.UsuarioEmpresas.Update(usuarioEmpresa);

    public async Task<bool> SaveChangesAsync()
    {
        // A preference must never resurrect when the application revokes and later
        // reactivates a membership without an intervening preference read.
        var revocations = _context.ChangeTracker.Entries<UsuarioEmpresa>()
            .Where(e => e.State == EntityState.Deleted ||
                (e.State == EntityState.Modified && !e.Entity.Activa))
            .Select(e => (e.Entity.UsuarioId, e.Entity.EmpresaId))
            .Distinct().OrderBy(e => e.UsuarioId).ThenBy(e => e.EmpresaId).ToArray();
        if (revocations.Length == 0 || !_context.Database.IsRelational())
            return await _context.SaveChangesAsync() > 0;

        // The personal hint is a SQL-only store in the current Oracle migration.
        // Membership revocation and hint invalidation are one transaction; no
        // new grants, role, tenant context, or session authority are issued.
        var existing = _context.Database.CurrentTransaction;
        await using var owned = existing is null
            ? await _context.Database.BeginTransactionAsync()
            : null;
        var transaction = owned ?? existing!;
        var savepoint = existing is null ? null : "C0301_" + Guid.NewGuid().ToString("N");
        if (savepoint is not null)
        {
            if (!transaction.SupportsSavepoints)
                throw new InvalidOperationException("La revocación requiere una transacción con rollback.");
            await transaction.CreateSavepointAsync(savepoint);
        }

        try
        {
            // Same actor-first lock order as C0301PreferenciaEmpresaService,
            // including when there is no preference row yet.
            foreach (var actor in revocations.Select(e => e.UsuarioId).Distinct())
            {
                await using var command = _context.Database.GetDbConnection().CreateCommand();
                command.Transaction = transaction.GetDbTransaction();
                command.CommandText = "SELECT Id FROM Usuarios WHERE Id=@actor FOR UPDATE";
                var parameter = command.CreateParameter();
                parameter.ParameterName = "@actor";
                parameter.Value = actor;
                command.Parameters.Add(parameter);
                if (await command.ExecuteScalarAsync() is null)
                    throw new InvalidOperationException("No se encontró el usuario de la membresía.");
            }

            var saved = await _context.SaveChangesAsync(acceptAllChangesOnSuccess: false);
            var invalidated = 0;
            foreach (var membership in revocations)
            {
                invalidated += await _context.Database.ExecuteSqlInterpolatedAsync($"""
                    UPDATE PreferenciasEmpresaUsuario
                    SET RevocadaUtc=UTC_TIMESTAMP(6), Version=Version+1,
                        ActualizadoUtc=UTC_TIMESTAMP(6)
                    WHERE UsuarioId={membership.UsuarioId} AND EmpresaId={membership.EmpresaId}
                        AND RevocadaUtc IS NULL
                    """);
            }

            if (owned is not null) await owned.CommitAsync();
            else if (savepoint is not null) await transaction.ReleaseSavepointAsync(savepoint);
            _context.ChangeTracker.AcceptAllChanges();
            return saved > 0 || invalidated > 0;
        }
        catch
        {
            if (savepoint is not null)
                await transaction.RollbackToSavepointAsync(savepoint);
            // Disposal rolls back an owned, uncommitted transaction. Never
            // automatically replay an uncertain SQL commit.
            throw;
        }
    }
}
