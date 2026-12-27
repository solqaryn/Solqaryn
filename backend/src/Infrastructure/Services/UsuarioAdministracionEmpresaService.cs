using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>
/// Identidad global y membresía empresarial no son intercambiables. Lecturas
/// proyectan el rol efectivo del tenant; cambios globales sólo sobre identidad
/// exclusiva sin autoridad de plataforma. Mutaciones y auditoría son atómicas.
/// </summary>
public sealed class UsuarioAdministracionEmpresaService : IUsuarioAdministracionEmpresaService
{
    private readonly AppDbContext _db;
    private readonly IUsuarioScopeService _scope;
    private readonly IPermisoService _permisos;
    private readonly ICurrentUserService _actual;

    public UsuarioAdministracionEmpresaService(AppDbContext db, IUsuarioScopeService scope,
        IPermisoService permisos, ICurrentUserService actual)
    {
        _db = db;
        _scope = scope;
        _permisos = permisos;
        _actual = actual;
    }

    private async Task<int> ExigirAsync(int empresaId, AccionPermiso accion, CancellationToken ct, bool administrar = true)
    {
        if (empresaId <= 0 || !_actual.EstaAutenticado || _actual.UsuarioId is not > 0)
            throw new ForbiddenAccessException("Se requiere una empresa y sesión autorizadas.");
        var actor = await _scope.ObtenerActualAsync(empresaId, ct);
        if (actor is null || actor.EmpresaId != empresaId || actor.UsuarioId != _actual.UsuarioId)
            throw new ForbiddenAccessException("Se requiere autoridad vigente en esta empresa.");
        if (!actor.EsRevisionPlataforma && !await RolesEmpresa(empresaId).AnyAsync(r => r.Id == actor.RolId && r.Activo && !r.Eliminado, ct))
            throw new ForbiddenAccessException("El rol efectivo no pertenece al ámbito empresarial autorizado.");
        await _permisos.VerificarPermisoAsync(empresaId, ModuloSistema.Usuarios, accion);
        return actor.UsuarioId;
    }

    private IQueryable<Rol> RolesEmpresa(int empresaId) => _db.Roles.Where(r =>
        r.Ambito == AmbitoAutorizacion.Empresa &&
        (r.EmpresaId == empresaId || (r.EmpresaId == null && r.EsSistema)));

    // Una membresía global histórica no concede visibilidad ni permite
    // reactivar la identidad desde el tenant. La conversión explícita es la
    // única que transfiere una identidad de plataforma al ámbito empresarial.
    private IQueryable<UsuarioEmpresa> MembresiasAdministrables(int empresaId) =>
        _db.UsuarioEmpresas.Where(m => m.EmpresaId == empresaId &&
            (!_db.UsuarioRolesPlataforma.Any(g => g.UsuarioId == m.UsuarioId) ||
             (!_db.UsuarioRolesPlataforma.Any(g => g.UsuarioId == m.UsuarioId && g.Activa) &&
              _db.ConversionesIdentidadEmpresa.Any(c => c.UsuarioEmpresaId == m.Id))));

    // Se conserva la vinculación activa legítima de una identidad compartida
    // para poder retirarla; al desvincularla deja de ser consultable en el tenant.
    private IQueryable<UsuarioEmpresa> MembresiasVisibles(int empresaId) =>
        _db.UsuarioEmpresas.Where(m => m.EmpresaId == empresaId &&
            (m.Activa || MembresiasAdministrables(empresaId).Any(e => e.Id == m.Id)));

    private IQueryable<UsuarioDetalleDto> UsuariosEmpresa(int empresaId) =>
        from m in MembresiasVisibles(empresaId).AsNoTracking()
        join u in _db.Usuarios.AsNoTracking() on m.UsuarioId equals u.Id
        join r in RolesEmpresa(empresaId).AsNoTracking() on m.RolId equals r.Id
        where m.EmpresaId == empresaId && !u.Eliminado && !r.Eliminado
        select new UsuarioDetalleDto
        {
            Id = u.Id, NombreUsuario = u.NombreUsuario, NombreCompleto = u.NombreCompleto,
            Rol = r.Nombre, RolId = r.Id, RolNombre = r.Nombre,
            Activo = u.Activo && m.Activa, Bloqueado = u.Bloqueado,
            MotivoBloqueo = _db.UsuarioEmpresas.Count(x => x.UsuarioId == u.Id) == 1 &&
                (!_db.UsuarioRolesPlataforma.Any(g => g.UsuarioId == u.Id) ||
                     (!_db.UsuarioRolesPlataforma.Any(g=>g.UsuarioId==u.Id && g.Activa) &&
                      _db.ConversionesIdentidadEmpresa.Any(c=>c.UsuarioEmpresaId==m.Id))) ? u.MotivoBloqueo : null,
            FechaBloqueo = u.FechaBloqueo, FechaCreacion = u.FechaCreacion,
            FechaActualizacion = u.FechaActualizacion
        };

    private static UsuarioDto Resumen(UsuarioDetalleDto u) => new()
    {
        Id = u.Id, NombreUsuario = u.NombreUsuario, NombreCompleto = u.NombreCompleto,
        Rol = u.Rol, RolId = u.RolId, Activo = u.Activo,
        Bloqueado = u.Bloqueado, FechaCreacion = u.FechaCreacion
    };

    private static UsuarioDto Resumen(Usuario u, UsuarioEmpresa m, Rol r) => new()
    {
        Id = u.Id, NombreUsuario = u.NombreUsuario, NombreCompleto = u.NombreCompleto,
        Rol = r.Nombre, RolId = m.RolId, Activo = u.Activo && m.Activa,
        Bloqueado = u.Bloqueado, FechaCreacion = u.FechaCreacion
    };

    public async Task<List<UsuarioDto>> GetAllAsync(int empresaId, CancellationToken ct = default)
    {
        await ExigirAsync(empresaId, AccionPermiso.Ver, ct, administrar: false);
        return (await UsuariosEmpresa(empresaId).OrderBy(u => u.NombreUsuario).ThenBy(u => u.Id)
            .ToListAsync(ct)).Select(Resumen).ToList();
    }

    public async Task<PagedResult<UsuarioDto>> GetPagedAsync(int empresaId, PagedRequest request, CancellationToken ct = default)
    {
        await ExigirAsync(empresaId, AccionPermiso.Ver, ct, administrar: false);
        var query = UsuariosEmpresa(empresaId);
        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var search = request.Search.Trim();
            query = query.Where(u => u.NombreUsuario.Contains(search) || u.NombreCompleto.Contains(search));
        }
        var ordered = (request.SortBy, request.SortDirection?.ToLowerInvariant()) switch
        {
            ("NombreUsuario", "desc") => query.OrderByDescending(u => u.NombreUsuario),
            ("NombreUsuario", _) => query.OrderBy(u => u.NombreUsuario),
            ("FechaCreacion", "desc") => query.OrderByDescending(u => u.FechaCreacion),
            ("FechaCreacion", _) => query.OrderBy(u => u.FechaCreacion),
            (_, "desc") => query.OrderByDescending(u => u.NombreCompleto),
            _ => query.OrderBy(u => u.NombreCompleto)
        };
        var total = await query.CountAsync(ct);
        var skip = (int)Math.Min((long)(request.Page - 1) * request.PageSize, int.MaxValue);
        var rows = await ordered.ThenBy(u => u.Id).Skip(skip).Take(request.PageSize).ToListAsync(ct);
        return new PagedResult<UsuarioDto>
        {
            Items = rows.Select(Resumen).ToList(), Page = request.Page, PageSize = request.PageSize, TotalCount = total
        };
    }

    public async Task<UsuarioDetalleDto?> GetByIdAsync(int empresaId, int id, CancellationToken ct = default)
    {
        await ExigirAsync(empresaId, AccionPermiso.Ver, ct, administrar: false);
        return await UsuariosEmpresa(empresaId).SingleOrDefaultAsync(u => u.Id == id, ct);
    }

    private async Task<Rol> RolValidoAsync(int empresaId,int? id,CancellationToken ct)
    {
        var rol=await RolesEmpresa(empresaId).SingleOrDefaultAsync(r=>r.Id==id && r.Activo && !r.Eliminado,ct)
            ??throw new ForbiddenAccessException("Seleccione un rol empresarial vigente y autorizado.");
        if(!await _scope.PuedeDelegarRolEmpresaAsync(empresaId,rol.Id,ct))
            throw new ForbiddenAccessException("El rol solicitado supera la autoridad efectiva del actor.");
        return rol;
    }

    private async Task<(Usuario Usuario, UsuarioEmpresa Membresia)> ExigirMembresiaAsync(int empresaId, int id, CancellationToken ct)
    {
        var m = await MembresiasVisibles(empresaId).SingleOrDefaultAsync(x => x.UsuarioId == id, ct);
        if (m is null) throw new ForbiddenAccessException("La membresía no pertenece a la empresa autorizada.");
        var u = await _db.Usuarios.SingleOrDefaultAsync(x => x.Id == id && !x.Eliminado, ct);
        if (u is null) throw new ForbiddenAccessException("La membresía no está disponible.");
        return (u, m);
    }

    private async Task<(Usuario Usuario, UsuarioEmpresa Membresia)> ExigirIdentidadExclusivaAsync(int empresaId, int id, CancellationToken ct)
    {
        var result = await ExigirMembresiaAsync(empresaId, id, ct);
        if (await _db.UsuarioEmpresas.CountAsync(m => m.UsuarioId == id, ct) != 1 ||
            !await MembresiasAdministrables(empresaId).AnyAsync(m => m.Id == result.Membresia.Id, ct) ||
            !await RolesEmpresa(empresaId).AnyAsync(r => r.Id == result.Usuario.RolId, ct))
            throw new ForbiddenAccessException("No se puede modificar una identidad ajena, compartida o de plataforma.");
        if(!await _scope.PuedeDelegarRolEmpresaAsync(empresaId,result.Membresia.RolId,ct))
            throw new ForbiddenAccessException("No se modifica una identidad con autoridad superior.");
        return result;
    }

    private async Task ExigirNombreDisponibleAsync(string nombre, int? id, CancellationToken ct)
    {
        var normalized = nombre.ToLowerInvariant();
        if (await _db.Usuarios.AnyAsync(u => (!id.HasValue || u.Id != id.Value) && u.NombreUsuario.ToLower() == normalized, ct))
            throw new BusinessRuleException("El nombre de usuario no está disponible.");
    }

    private void Audit(int empresaId, int actor, int id, AccionPermiso accion, string entidad, string descripcion, object datos)
    {
        _db.RegistrosAuditoria.Add(new RegistroAuditoria
        {
            UsuarioId = actor, NombreUsuario = _actual.NombreUsuario ?? $"Usuario:{actor}",
            EmpresaId = empresaId,
            AmbitoAutoridad = _actual.RevisionPlataformaId is null ? AmbitoAutorizacion.Empresa : AmbitoAutorizacion.Plataforma,
            OrigenAutorizacion = _actual.RevisionPlataformaId is null ? OrigenAutorizacion.MembresiaEmpresa : OrigenAutorizacion.RolPlataforma,
            Modulo = ModuloSistema.Usuarios, Accion = accion, Entidad = entidad,
            ReferenciaId = id, Descripcion = descripcion, ValoresNuevos = JsonSerializer.Serialize(datos)
        });
    }

    private void Marcar(Usuario u, int actor)
    {
        u.ActualizadoPorUsuarioId = actor;
        u.FechaActualizacion = DateTime.UtcNow;
    }

    private void Marcar(UsuarioEmpresa m, int actor)
    {
        m.ActualizadoPorUsuarioId = actor;
        m.FechaActualizacion = DateTime.UtcNow;
    }

    public async Task<UsuarioDto> CrearAsync(int empresaId, CreateUsuarioDto dto, CancellationToken ct = default)
    {
        await using var tx = _db.Database.IsRelational() ?
            await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct) : null;
        var actor = await ExigirAsync(empresaId, AccionPermiso.Crear, ct);
        await _permisos.VerificarPermisoAsync(empresaId, ModuloSistema.Usuarios, AccionPermiso.AsignarRol);
        var r = await RolValidoAsync(empresaId, dto.RolId, ct);
        var nombre = ValidacionIdentidadUsuario.NormalizarNombreUsuario(dto.NombreUsuario);
        await ExigirNombreDisponibleAsync(nombre, null, ct);
        var u = new Usuario
        {
            NombreUsuario = nombre, NombreCompleto = ValidacionIdentidadUsuario.NormalizarNombreCompleto(dto.NombreCompleto),
            PasswordHash = ValidacionIdentidadUsuario.HashPassword(dto.Password), RolId = r.Id,
            Activo = true, CreadoPorUsuarioId = actor
        };
        _db.Usuarios.Add(u);
        await _db.SaveChangesAsync(ct);
        var m = new UsuarioEmpresa(u.Id, empresaId, r.Id) { CreadoPorUsuarioId = actor };
        _db.UsuarioEmpresas.Add(m);
        Audit(empresaId, actor, u.Id, AccionPermiso.Crear, nameof(Usuario),
            "Alta de identidad y membresía empresarial.", new { EmpresaId = empresaId, RolId = r.Id });
        await _db.SaveChangesAsync(ct);
        if (tx is not null) await tx.CommitAsync(ct);
        return Resumen(u, m, r);
    }

    public async Task<UsuarioDto?> ActualizarAsync(int empresaId, int id, UpdateUsuarioDto dto, CancellationToken ct = default)
    {
        await using var tx = _db.Database.IsRelational() ?
            await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct) : null;
        var actor = await ExigirAsync(empresaId, AccionPermiso.Editar, ct);
        var (u, m) = await ExigirIdentidadExclusivaAsync(empresaId, id, ct);
        if (!m.Activa) throw new ForbiddenAccessException("La membresía empresarial debe estar activa para editar la identidad.");
        var r = await RolValidoAsync(empresaId, dto.RolId, ct);
        if (actor == id && !r.EsAdministrador)
            throw new BusinessRuleException("No puedes retirar tu propia autoridad administrativa.");
        if (m.RolId != r.Id || u.RolId != r.Id)
            await _permisos.VerificarPermisoAsync(empresaId, ModuloSistema.Usuarios, AccionPermiso.AsignarRol);
        var nombre = ValidacionIdentidadUsuario.NormalizarNombreUsuario(dto.NombreUsuario);
        await ExigirNombreDisponibleAsync(nombre, id, ct);
        var completo = ValidacionIdentidadUsuario.NormalizarNombreCompleto(dto.NombreCompleto);
        string? hash = null;
        if (!string.IsNullOrWhiteSpace(dto.NuevaPassword))
        {
            await _permisos.VerificarPermisoAsync(empresaId, ModuloSistema.Usuarios, AccionPermiso.RestablecerContrasena);
            if (BCrypt.Net.BCrypt.Verify(dto.NuevaPassword, u.PasswordHash))
                throw new BusinessRuleException("La nueva contraseña debe ser diferente de la actual.");
            hash = ValidacionIdentidadUsuario.HashPassword(dto.NuevaPassword);
        }
        var revocar=u.NombreUsuario!=nombre || u.RolId!=r.Id || m.RolId!=r.Id || hash is not null;
        u.NombreUsuario = nombre;
        u.NombreCompleto = completo;
        u.RolId = r.Id;
        if(revocar)u.RevocarSesiones();
        if (hash is not null) u.PasswordHash = hash;
        m.CambiarRol(r.Id);
        Marcar(u, actor);
        Marcar(m, actor);
        Audit(empresaId, actor, id, AccionPermiso.Editar, nameof(Usuario),
            "Edición de identidad empresarial exclusiva.", new { EmpresaId = empresaId, RolId = r.Id, PasswordRestablecida = hash is not null });
        await _db.SaveChangesAsync(ct);
        if (tx is not null) await tx.CommitAsync(ct);
        return Resumen(u, m, r);
    }

    public Task<UsuarioDto> UpdateEstadoAsync(int empresaId, int id, bool activo, CancellationToken ct = default) =>
        MutarIdentidadAsync(empresaId, id, activo ? AccionPermiso.Activar : AccionPermiso.Desactivar,
            "Cambio de estado de identidad empresarial exclusiva.", (u, m, actor) =>
            {
                if (!activo && id == actor) throw new BusinessRuleException("No puedes desactivar tu propia cuenta.");
                u.Activo = activo;
            }, ct);

    public Task<UsuarioDto> BloquearAsync(int empresaId, int id, string motivo, CancellationToken ct = default) =>
        MutarIdentidadAsync(empresaId, id, AccionPermiso.Desactivar,
            "Bloqueo de identidad empresarial exclusiva.", (u, m, actor) =>
            {
                if (id == actor) throw new BusinessRuleException("No puedes bloquear tu propia cuenta.");
                if (string.IsNullOrWhiteSpace(motivo) || motivo.Trim().Length > 300)
                    throw new BusinessRuleException("Indique un motivo de bloqueo válido.");
                u.Bloqueado = true; u.MotivoBloqueo = motivo.Trim();
                u.FechaBloqueo = DateTime.UtcNow; u.BloqueadoPorUsuarioId = actor;
            }, ct);

    public Task<UsuarioDto> DesbloquearAsync(int empresaId, int id, CancellationToken ct = default) =>
        MutarIdentidadAsync(empresaId, id, AccionPermiso.Activar,
            "Desbloqueo de identidad empresarial exclusiva.", (u, m, actor) =>
            {
                u.Bloqueado = false; u.MotivoBloqueo = null;
                u.FechaBloqueo = null; u.BloqueadoPorUsuarioId = null;
            }, ct);

    public async Task<bool> DesbloquearIntentosClienteAsync(int empresaId,int clienteId,CancellationToken ct=default)
    {
        if(_actual.RevisionPlataformaId is not null||_actual.EsSesionPlataforma||clienteId<=0)
            throw new ForbiddenAccessException("Autoridad empresarial de seguridad no acreditada.");
        async Task<int> Autorizar()
        {
            var actor=await ExigirAsync(empresaId,AccionPermiso.RestablecerContrasena,ct);
            await _permisos.VerificarPermisoAsync(empresaId,ModuloSistema.Clientes,AccionPermiso.Ver);
            await _permisos.VerificarPermisoAsync(empresaId,ModuloSistema.Clientes,AccionPermiso.Editar);
            return actor;
        }
        await Autorizar();
        var cuentas=await _db.TiendaCuentasCliente.AsNoTracking()
            .Where(c=>c.EmpresaId==empresaId&&c.ClienteId==clienteId&&c.Activa)
            .Select(c=>c.Id).Take(2).ToListAsync(ct);
        if(cuentas.Count!=1)throw new ForbiddenAccessException("Cuenta cliente no disponible.");
        var cuenta=cuentas[0];
        await using var tx=await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        await DesbloqueoTemporal.BloquearClienteAsync(_db,empresaId,cuenta,ct);
        var actor=await Autorizar();
        if(!await _db.TiendaCuentasCliente.AsNoTracking().AnyAsync(c=>c.Id==cuenta&&c.EmpresaId==empresaId&&c.ClienteId==clienteId&&c.Activa&&
            _db.Clientes.Any(cl=>cl.Id==clienteId&&EF.Property<int?>(cl,"EmpresaId")==empresaId&&cl.Activo),ct))
            throw new ForbiddenAccessException("Cuenta cliente no disponible.");
        var cambio=await DesbloqueoTemporal.ClienteAsync(_db,empresaId,clienteId,cuenta,ct);
        if(cambio)
        {
            Audit(empresaId,actor,cuenta,AccionPermiso.RestablecerContrasena,nameof(Solqaryn.Domain.Security.CuentaClienteEstadoIntentos),
                "Desbloqueo temporal de intentos de acceso de cliente.",new { Proposito="Login", BloqueoTemporalEliminado=true });
            await _db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);return cambio;
    }

    public async Task<bool> DesbloquearIntentosAsync(int empresaId,int id,CancellationToken ct=default)
    {
        if(_actual.RevisionPlataformaId is not null||_actual.EsSesionPlataforma||id<=0||id==_actual.UsuarioId)
            throw new ForbiddenAccessException("Autoridad empresarial de seguridad no acreditada.");
        await ExigirAsync(empresaId,AccionPermiso.RestablecerContrasena,ct);
        await using var tx=await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        await DesbloqueoTemporal.BloquearUsuarioAsync(_db,id,ct);
        var actor=await ExigirAsync(empresaId,AccionPermiso.RestablecerContrasena,ct);
        var (u,m)=await ExigirIdentidadExclusivaAsync(empresaId,id,ct);
        if(!u.Activo||u.Bloqueado||!m.Activa)
            throw new ForbiddenAccessException("La identidad no se encuentra habilitada administrativamente.");
        var cambio=await DesbloqueoTemporal.PersonalAsync(_db,empresaId,id,ct);
        if(cambio)
        {
            Audit(empresaId,actor,id,AccionPermiso.RestablecerContrasena,nameof(Solqaryn.Domain.Security.UsuarioEstadoIntentos),
                "Desbloqueo temporal de intentos de acceso.",new { Proposito="Login", BloqueoTemporalEliminado=true });
            await _db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);return cambio;
    }

    public async Task EliminarAsync(int empresaId, int id, CancellationToken ct = default)
    {
        await MutarIdentidadAsync(empresaId, id, AccionPermiso.EliminarLogico,
            "Eliminación lógica de identidad empresarial exclusiva.", (u, m, actor) =>
            {
                if (id == actor) throw new BusinessRuleException("No puedes eliminar tu propia cuenta.");
                u.Eliminado = true; u.Activo = false; u.FechaEliminacion = DateTime.UtcNow;
                u.EliminadoPorUsuarioId = actor; m.Desactivar(); Marcar(m, actor);
            }, ct);
    }

    private async Task<UsuarioDto> MutarIdentidadAsync(int empresaId, int id, AccionPermiso accion,
        string descripcion, Action<Usuario, UsuarioEmpresa, int> mutar, CancellationToken ct)
    {
        await using var tx = _db.Database.IsRelational() ?
            await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct) : null;
        var actor = await ExigirAsync(empresaId, accion, ct);
        var (u, m) = await ExigirIdentidadExclusivaAsync(empresaId, id, ct);
        var r = await RolesEmpresa(empresaId).SingleOrDefaultAsync(x => x.Id == m.RolId, ct)
            ?? throw new ForbiddenAccessException("La membresía no posee un rol empresarial válido.");
        var anterior=(u.Activo,u.Bloqueado,u.Eliminado);
        mutar(u, m, actor);
        if(anterior!=(u.Activo,u.Bloqueado,u.Eliminado))u.RevocarSesiones();
        Marcar(u, actor);
        Audit(empresaId, actor, id, accion, nameof(Usuario), descripcion,
            new { EmpresaId = empresaId, u.Activo, u.Bloqueado, u.Eliminado, MembresiaActiva = m.Activa });
        await _db.SaveChangesAsync(ct);
        if (tx is not null) await tx.CommitAsync(ct);
        return Resumen(u, m, r);
    }

    private static UsuarioEmpresaDto MembresiaDto(UsuarioEmpresa m) => new()
    { Id = m.Id, UsuarioId = m.UsuarioId, EmpresaId = m.EmpresaId, RolId = m.RolId, Activa = m.Activa };

    public async Task<List<UsuarioEmpresaDto>> GetEmpresasAsync(int empresaId, int id, CancellationToken ct = default)
    {
        await ExigirAsync(empresaId, AccionPermiso.Ver, ct, administrar: false);
        return (await MembresiasVisibles(empresaId).AsNoTracking()
            .Where(m => m.UsuarioId == id &&
                _db.Usuarios.Any(u => u.Id == id && !u.Eliminado))
            .ToListAsync(ct)).Select(MembresiaDto).ToList();
    }

    // Alta de identidad crea su propia membresía; no se permite apropiarse de
    // identidades ajenas por ID. Una membresía previa del tenant puede restaurarse.
    public Task<UsuarioEmpresaDto> AsignarEmpresaAsync(int empresaId, int id, int rolId, CancellationToken ct = default) =>
        MutarMembresiaAsync(empresaId, id, AccionPermiso.AsignarRol, rolId, true, restaurar: true, ct);

    public Task<UsuarioEmpresaDto> CambiarRolEmpresaAsync(int empresaId, int id, int rolId, CancellationToken ct = default) =>
        MutarMembresiaAsync(empresaId, id, AccionPermiso.AsignarRol, rolId, null, restaurar: false, ct);

    public Task<UsuarioEmpresaDto> CambiarEstadoEmpresaAsync(int empresaId, int id, bool activa, CancellationToken ct = default) =>
        MutarMembresiaAsync(empresaId, id, activa ? AccionPermiso.Activar : AccionPermiso.Desactivar, null, activa, restaurar: false, ct);

    private async Task<UsuarioEmpresaDto> MutarMembresiaAsync(int empresaId, int id, AccionPermiso accion,
        int? rolId, bool? activa, bool restaurar, CancellationToken ct)
    {
        await using var tx = _db.Database.IsRelational() ?
            await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct) : null;
        var actor = await ExigirAsync(empresaId, accion, ct);
        var (u, m) = await ExigirMembresiaAsync(empresaId, id, ct);
        // El tenant puede retirar una vinculación global vigente, pero no
        // apropiarse de ella, cambiarle el rol ni restaurarla por identificador.
        if ((rolId.HasValue || activa == true) &&
            !await MembresiasAdministrables(empresaId).AnyAsync(e => e.Id == m.Id, ct))
            throw new ForbiddenAccessException("La membresía no está disponible.");
        if(!await _scope.PuedeDelegarRolEmpresaAsync(empresaId,m.RolId,ct))
            throw new ForbiddenAccessException("La membresía tiene una autoridad superior a la propia.");
        if (restaurar)
        {
            if (m.Activa) throw new BusinessRuleException("La membresía ya está activa.");
            await _permisos.VerificarPermisoAsync(empresaId, ModuloSistema.Usuarios, AccionPermiso.Activar);
        }
        if (activa == true && (!u.Activo || u.Bloqueado))
            throw new BusinessRuleException("No puede activarse una membresía de un usuario inactivo o bloqueado.");
        Rol? r = null;
        if (rolId.HasValue || activa == true)
            r = await RolValidoAsync(empresaId, rolId ?? m.RolId, ct);
        if (actor == id && (activa == false || (r is not null && !r.EsAdministrador)))
            throw new BusinessRuleException("No puedes retirar tu propia membresía o autoridad administrativa.");
        if (rolId.HasValue) m.CambiarRol(r!.Id);
        if (activa == true) m.Activar();
        if (activa == false) m.Desactivar();
        Marcar(m, actor);
        Audit(empresaId, actor, id, accion, nameof(UsuarioEmpresa),
            "Cambio de membresía en la empresa autorizada.", new { EmpresaId = empresaId, m.RolId, m.Activa });
        await _db.SaveChangesAsync(ct);
        if (tx is not null) await tx.CommitAsync(ct);
        return MembresiaDto(m);
    }
}
