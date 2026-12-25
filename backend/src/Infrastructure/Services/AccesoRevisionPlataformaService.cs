using System.Data;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Una revisión es una autoridad temporal explícita, no una membresía ni una identidad empresarial.</summary>
public sealed class AccesoRevisionPlataformaService(AppDbContext db, ICurrentUserService current, IUsuarioScopeService scope,
    IJwtService jwt, AccesoAdministrativoDirectoService acceso)
{
    public async Task<CatalogoRevisionPlataformaDto> CatalogoAsync(CancellationToken ct=default)
    {
        if(!current.EstaAutenticado || !current.EsSesionPlataforma || current.UsuarioId is not int uid ||
            !await scope.TienePermisoPlataformaAsync(ModuloSistema.RevisionPlataforma,AccionPermiso.Ver,ct))
            throw new ForbiddenAccessException("Se requiere autorización global de consulta de revisión.");
        var grants=await UsuarioScopeService.GrantsRevisionVigentes(db,uid).Select(g=>new{g.Modulo,g.Accion}).Distinct().ToListAsync(ct);
        var empresas=await db.Set<Empresa>().AsNoTracking().Where(e=>e.Activa).OrderBy(e=>e.Nombre)
            .Select(e=>new EmpresaRevisionResumenDto(e.Id,e.Nombre)).ToListAsync(ct);
        return new CatalogoRevisionPlataformaDto(empresas,grants.Select(g=>$"{g.Modulo}:{g.Accion}").ToArray());
    }

    public async Task<LoginResponseDto> AbrirAsync(int empresaId,string motivo,CancellationToken ct=default)
    {
        if(!current.EstaAutenticado || !current.EsSesionPlataforma || current.EmpresaEntradaId.HasValue ||
            current.RevisionPlataformaId is not null || current.UsuarioId is not int uid || uid<=0 ||
            !await scope.TienePermisoPlataformaAsync(ModuloSistema.RevisionPlataforma,AccionPermiso.Crear,ct) ||
            !await scope.TienePermisoPlataformaAsync(ModuloSistema.RevisionPlataforma,AccionPermiso.Ver,ct))
            throw new ForbiddenAccessException("Se requiere autoridad global de revisión vigente.");
        if(empresaId<=0 || string.IsNullOrWhiteSpace(motivo) || motivo.Trim().Length>250)
            throw new BusinessRuleException("Seleccione una empresa válida y un motivo de hasta 250 caracteres.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var usuario=await db.Usuarios.SingleOrDefaultAsync(u=>u.Id==uid && u.Activo && !u.Bloqueado && !u.Eliminado,ct);
        var rol=await UsuarioScopeService.GrantsRevisionVigentes(db,uid).OrderBy(g=>g.RolId).FirstOrDefaultAsync(ct);
        if(usuario is null || rol is null || !await db.Set<Empresa>().AnyAsync(e=>e.Id==empresaId && e.Activa,ct))
            throw new ForbiddenAccessException("No existe una autoridad de revisión válida para la empresa.");
        var ahora=DateTime.UtcNow;
        var anteriores=await db.SesionesRevisionPlataforma.Where(s=>s.UsuarioId==uid && s.RevocadaUtc==null && s.ExpiraUtc>ahora).ToListAsync(ct);
        foreach(var anterior in anteriores)
        {
            anterior.Revocar(ahora);
            Registrar(usuario,anterior,"Revisión anterior revocada por cambio explícito de contexto.",AccionPermiso.Editar);
        }
        var sesion=new SesionRevisionPlataforma(uid,empresaId,motivo,ahora);
        db.SesionesRevisionPlataforma.Add(sesion);
        Registrar(usuario,sesion,"Apertura de sesión temporal de revisión.",AccionPermiso.Crear);
        var respuesta=CrearRespuesta(usuario,new UsuarioTenantScopeActual(uid,empresaId,rol.RolId,rol.RolNombre,false){EsRevisionPlataforma=true},sesion);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return respuesta;
    }

    public async Task<LoginResponseDto?> RenovarAsync(CancellationToken ct=default)
    {
        var estado=await ResolverAsync(ct);
        return estado is null?null:CrearRespuesta(estado.Value.usuario,estado.Value.contexto,estado.Value.sesion);
    }

    public async Task<LoginResponseDto?> CerrarAsync(CancellationToken ct=default)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var estado=await ResolverAsync(ct);
        if(estado is null)return null;
        var (usuario,_,sesion)=estado.Value;
        sesion.Revocar(DateTime.UtcNow);
        Registrar(usuario,sesion,"Cierre de sesión temporal de revisión.",AccionPermiso.Editar);
        var respuesta=await acceso.RenovarPlataformaAsync(usuario.Id,ct);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        return respuesta;
    }

    private async Task<(Usuario usuario,UsuarioTenantScopeActual contexto,SesionRevisionPlataforma sesion)?> ResolverAsync(CancellationToken ct)
    {
        if(!current.EstaAutenticado || current.EsSesionPlataforma || current.UsuarioId is not int uid ||
            current.EmpresaEntradaId is not int empresa || current.RevisionPlataformaId is not string revision)return null;
        var contexto=await scope.ObtenerActualAsync(empresa,ct);
        if(contexto is not {EsRevisionPlataforma:true} || contexto.UsuarioId!=uid)return null;
        var sesion=await db.SesionesRevisionPlataforma.SingleOrDefaultAsync(s=>s.Id==revision && s.UsuarioId==uid && s.EmpresaObjetivoId==empresa,ct);
        var usuario=await db.Usuarios.AsNoTracking().SingleOrDefaultAsync(u=>u.Id==uid && u.Activo && !u.Bloqueado && !u.Eliminado,ct);
        return sesion is not null && sesion.Vigente(DateTime.UtcNow) && usuario is not null?(usuario,contexto,sesion):null;
    }

    private LoginResponseDto CrearRespuesta(Usuario usuario,UsuarioTenantScopeActual contexto,SesionRevisionPlataforma sesion)
    {
        var (token,expira)=jwt.GenerarTokenRevision(usuario,contexto,sesion);
        return new LoginResponseDto{Token=token,NombreUsuario=usuario.NombreUsuario,NombreCompleto=usuario.NombreCompleto,
            Rol=contexto.RolNombre,FotoPerfilUrl=usuario.FotoPerfilUrl,ExpiraEn=expira,EmpresaEntradaId=contexto.EmpresaId,
            RevisionPlataformaId=sesion.Id,SesionPlataforma=false};
    }

    private void Registrar(Usuario usuario,SesionRevisionPlataforma sesion,string descripcion,AccionPermiso accion)
    {
        db.RegistrosAuditoria.Add(new RegistroAuditoria{UsuarioId=usuario.Id,NombreUsuario=usuario.NombreUsuario,
            EmpresaId=sesion.EmpresaObjetivoId,AmbitoAutoridad=AmbitoAutorizacion.Plataforma,OrigenAutorizacion=OrigenAutorizacion.RolPlataforma,
            Modulo=ModuloSistema.RevisionPlataforma,Accion=accion,Entidad="SesionRevisionPlataforma",ReferenciaId=sesion.EmpresaObjetivoId,
            Descripcion=descripcion,Motivo=sesion.Motivo,
            ValoresNuevos=System.Text.Json.JsonSerializer.Serialize(new{sesion.Id,sesion.EmpresaObjetivoId,sesion.ExpiraUtc,sesion.RevocadaUtc})});
    }
}
