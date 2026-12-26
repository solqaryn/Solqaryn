using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// Los ámbitos provienen exclusivamente de asignaciones y grants activos en MySQL.
public sealed class AccesoAdministrativoDirectoService(AppDbContext db, IJwtService jwt,IIntentosAccesoService? intentos=null)
{
    public async Task<(LoginResponseDto? Sesion, bool CredencialesValidas)> LoginAsync(LoginRequestDto dto, CancellationToken ct)
    {
        var nombre = (dto.NombreUsuario ?? string.Empty).Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(nombre) || string.IsNullOrEmpty(dto.Password)) return (null, false);
        var candidatos = await db.Usuarios.AsNoTracking().Where(u => !u.Eliminado && u.NombreUsuario.ToLower() == nombre).Take(2).ToListAsync(ct);
        if (candidatos.Count != 1){intentos?.Simular(dto.Password);return (null,false);}
        var usuario = candidatos[0];
        if(intentos is not null)
        {
            var resultado=await intentos.PersonalAsync<LoginResponseDto>(usuario.Id,null,dto.Password,CrearAutorizadoAsync,ct);
            return(resultado.Resultado,resultado.CredencialValida);
        }
        if(db.RequierePoliticaIntentos&&intentos is null)throw new InvalidOperationException("Política de acceso no disponible.");
        if (!AccesoEmpresaPublicaService.VerificarClave(dto.Password, usuario.PasswordHash) || !usuario.Activo || usuario.Bloqueado) return (null, false);
        var autorizada=await CrearAutorizadoAsync(usuario,ct);
        return(autorizada,true);
    }

    private async Task<LoginResponseDto?> CrearAutorizadoAsync(Usuario usuario,CancellationToken ct)
    {
        var plataforma = await PlataformaAsync(usuario.Id, ct);
        if (plataforma is not null) return CrearPlataforma(usuario, plataforma);
        // Una revocación global no implica conversión. Sólo la conversión explícita
        // registrada en la membresía puede permitir el nuevo ámbito empresarial.
        if(await db.UsuarioRolesPlataforma.AsNoTracking().AnyAsync(a=>a.UsuarioId==usuario.Id,ct))
        {
            if(await db.UsuarioRolesPlataforma.AsNoTracking().AnyAsync(a=>a.UsuarioId==usuario.Id && a.Activa,ct))return null;
            var convertida=await (from m in db.UsuarioEmpresas.AsNoTracking()
                join c in db.ConversionesIdentidadEmpresa.AsNoTracking() on m.Id equals c.UsuarioEmpresaId
                where m.UsuarioId==usuario.Id && m.Activa select m.Id).AnyAsync(ct);
            if(!convertida)return null;
        }
        var empresas = await UsuarioScopeService.ContextosTenantValidos(db, usuario.Id).Take(2).ToListAsync(ct);
        if (empresas.Count != 1) return null;
        var empresa = empresas[0];
        var (token, expira) = jwt.GenerarTokenEmpresa(usuario, empresa);
        return new LoginResponseDto { Token = token, NombreUsuario = usuario.NombreUsuario,
            NombreCompleto = usuario.NombreCompleto, Rol = empresa.RolNombre, FotoPerfilUrl = usuario.FotoPerfilUrl,
            ExpiraEn = expira, EmpresaEntradaId = empresa.EmpresaId };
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
        return await UsuarioScopeService.GrantsPlataformaVigentes(db, usuarioId)
            .OrderBy(grant => grant.RolId)
            .Select(grant => new UsuarioScopeActual(usuarioId, grant.RolId, grant.RolNombre, false))
            .FirstOrDefaultAsync(ct);
    }
}
