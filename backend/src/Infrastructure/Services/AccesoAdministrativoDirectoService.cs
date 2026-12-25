using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// Los ámbitos provienen exclusivamente de asignaciones y grants activos en MySQL.
public sealed class AccesoAdministrativoDirectoService(AppDbContext db, IJwtService jwt)
{
    public async Task<(LoginResponseDto? Sesion, bool CredencialesValidas)> LoginAsync(LoginRequestDto dto, CancellationToken ct)
    {
        var nombre = (dto.NombreUsuario ?? string.Empty).Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(nombre) || string.IsNullOrEmpty(dto.Password)) return (null, false);
        var candidatos = await db.Usuarios.AsNoTracking().Where(u => !u.Eliminado && u.NombreUsuario.ToLower() == nombre).Take(2).ToListAsync(ct);
        if (candidatos.Count != 1) return (null, false);
        var usuario = candidatos[0];
        if (!AccesoEmpresaPublicaService.VerificarClave(dto.Password, usuario.PasswordHash) || !usuario.Activo || usuario.Bloqueado) return (null, false);
        var plataforma = await PlataformaAsync(usuario.Id, ct);
        if (plataforma is not null) return (CrearPlataforma(usuario, plataforma), true);
        // Si una identidad de plataforma perdió su grant, el enlace neutral no la desplaza a una empresa.
        if (await db.UsuarioRolesPlataforma.AsNoTracking().AnyAsync(a => a.UsuarioId == usuario.Id, ct)) return (null, true);
        var empresas = await UsuarioScopeService.ContextosTenantValidos(db, usuario.Id).Take(2).ToListAsync(ct);
        if (empresas.Count != 1) return (null, true);
        var empresa = empresas[0];
        var (token, expira) = jwt.GenerarTokenEmpresa(usuario, empresa);
        return (new LoginResponseDto { Token = token, NombreUsuario = usuario.NombreUsuario,
            NombreCompleto = usuario.NombreCompleto, Rol = empresa.RolNombre, FotoPerfilUrl = usuario.FotoPerfilUrl,
            ExpiraEn = expira, EmpresaEntradaId = empresa.EmpresaId }, true);
    }

    public async Task<LoginResponseDto?> RenovarPlataformaAsync(int usuarioId, CancellationToken ct)
    {
        var usuario = await db.Usuarios.AsNoTracking().SingleOrDefaultAsync(u => u.Id == usuarioId && u.Activo && !u.Bloqueado && !u.Eliminado, ct);
        if (usuario is null) return null;
        var contexto = await PlataformaAsync(usuarioId, ct);
        return contexto is null ? null : CrearPlataforma(usuario, contexto);
    }

    private LoginResponseDto CrearPlataforma(Usuario usuario, UsuarioScopeActual contexto)
    {
        var (token, expira) = jwt.GenerarTokenPlataforma(usuario, contexto);
        return new LoginResponseDto { Token = token, NombreUsuario = usuario.NombreUsuario,
            NombreCompleto = usuario.NombreCompleto, Rol = contexto.RolNombre, FotoPerfilUrl = usuario.FotoPerfilUrl,
            ExpiraEn = expira, SesionPlataforma = true };
    }

    private async Task<UsuarioScopeActual?> PlataformaAsync(int usuarioId, CancellationToken ct)
    {
        // El rol mostrado es una asignación real con permiso de entrada global.
        // Cada operación reevalúa su grant exacto; este rol no concede autoridad tenant.
        return await (
            from asignacion in db.UsuarioRolesPlataforma.AsNoTracking()
            join usuario in db.Usuarios.AsNoTracking() on asignacion.UsuarioId equals usuario.Id
            join rol in db.Roles.AsNoTracking() on asignacion.RolId equals rol.Id
            join grant in db.RolPermisos.AsNoTracking() on rol.Id equals grant.RolId
            join permiso in db.Permisos.AsNoTracking() on grant.PermisoId equals permiso.Id
            where asignacion.UsuarioId == usuarioId && asignacion.Activa
                && usuario.Activo && !usuario.Bloqueado && !usuario.Eliminado
                && rol.Activo && !rol.Eliminado && rol.Ambito == AmbitoAutorizacion.Plataforma && rol.EmpresaId == null
                && permiso.Activo && !permiso.Eliminado && permiso.Ambito == AmbitoAutorizacion.Plataforma
                && permiso.Modulo == ModuloSistema.ConfiguracionPlataforma && permiso.Accion == AccionPermiso.Ver
            orderby rol.Id
            select new UsuarioScopeActual(usuarioId, rol.Id, rol.Nombre, false)
        ).FirstOrDefaultAsync(ct);
    }
}
