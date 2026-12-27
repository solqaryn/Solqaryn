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

/// <summary>Administración global explícita. Reutiliza Usuarios, Roles, Permisos y sus relaciones;
/// nunca interpreta una cuenta empresarial como usuario de plataforma.</summary>
public sealed class AdministracionPlataformaService(AppDbContext db, ICurrentUserService current, IUsuarioScopeService scope)
{
    private async Task<int> ExigirAsync(ModuloSistema modulo,AccionPermiso accion,CancellationToken ct)
    {
        if(!current.EstaAutenticado || !current.EsSesionPlataforma || current.EmpresaEntradaId.HasValue ||
            current.RevisionPlataformaId is not null || current.UsuarioId is not int actor || actor<=0 ||
            !await scope.TienePermisoPlataformaAsync(modulo,accion,ct))
            throw new ForbiddenAccessException("Se requiere autoridad global explícita para esta acción.");
        return actor;
    }

    private IQueryable<Rol> RolesGlobales()=>db.Roles.Where(r=>r.Ambito==AmbitoAutorizacion.Plataforma && r.EmpresaId==null && !r.Eliminado);
    private async Task<Rol> ObtenerRolAsync(int id,CancellationToken ct)
        => await RolesGlobales().SingleOrDefaultAsync(r=>r.Id==id,ct) ?? throw new ForbiddenAccessException("Rol global no disponible.");
    private static bool Protegido(Rol r)=>r.EsSistema || r.EsAdministrador;
    private static string Clave(Permiso p)=>$"{p.Modulo}:{p.Accion}";
    private async Task<(HashSet<string> global,HashSet<string> revision)> AutoridadAsync(int actor,CancellationToken ct)
    {
        var globales=(await scope.ObtenerPermisosPlataformaAsync(ct)).ToHashSet(StringComparer.Ordinal);
        var revisiones=await UsuarioScopeService.GrantsRevisionVigentes(db,actor).Select(g=>new{g.Modulo,g.Accion}).Distinct().ToListAsync(ct);
        return (globales,revisiones.Select(g=>$"{g.Modulo}:{g.Accion}").ToHashSet(StringComparer.Ordinal));
    }
    private async Task ExigirDelegableAsync(Rol rol,int actor,CancellationToken ct,bool proteger=true)
    {
        if(proteger && Protegido(rol))throw new ForbiddenAccessException("El rol maestro de instalación no se modifica ni asigna a otras cuentas.");
        var (global,revision)=await AutoridadAsync(actor,ct);
        var g=await db.RolPermisos.AsNoTracking().Include(x=>x.Permiso).Where(x=>x.RolId==rol.Id).ToListAsync(ct);
        var r=await db.RolPermisosRevisionPlataforma.AsNoTracking().Include(x=>x.PermisoEmpresa).Where(x=>x.RolPlataformaId==rol.Id).ToListAsync(ct);
        if(g.Any(x=>x.Permiso.Ambito!=AmbitoAutorizacion.Plataforma || x.Permiso.Activo && !x.Permiso.Eliminado && !global.Contains(Clave(x.Permiso))) ||
            r.Any(x=>x.PermisoEmpresa.Ambito!=AmbitoAutorizacion.Empresa || x.PermisoEmpresa.Activo && !x.PermisoEmpresa.Eliminado && !revision.Contains(Clave(x.PermisoEmpresa))))
            throw new ForbiddenAccessException("No se puede delegar ni modificar un rol con una autoridad superior a la propia.");
    }

    private void Auditar(int actor,ModuloSistema modulo,AccionPermiso accion,string entidad,int referencia,string descripcion,object datos,int? empresaId=null)
    {
        db.RegistrosAuditoria.Add(new RegistroAuditoria{UsuarioId=actor,NombreUsuario=current.NombreUsuario??$"Usuario:{actor}",
            EmpresaId=empresaId,AmbitoAutoridad=AmbitoAutorizacion.Plataforma,OrigenAutorizacion=OrigenAutorizacion.RolPlataforma,
            Modulo=modulo,Accion=accion,Entidad=entidad,ReferenciaId=referencia,Descripcion=descripcion,
            ValoresNuevos=JsonSerializer.Serialize(datos)});
    }
    private async Task<RolDto> MapRolAsync(Rol rol,CancellationToken ct)=>new()
    {
        Id=rol.Id,Nombre=rol.Nombre,Descripcion=rol.Descripcion,EsSistema=rol.EsSistema,EsAdministrador=rol.EsAdministrador,
        Activo=rol.Activo,FechaCreacion=rol.FechaCreacion,FechaActualizacion=rol.FechaActualizacion,
        CantidadUsuarios=await db.UsuarioRolesPlataforma.CountAsync(g=>g.RolId==rol.Id && g.Activa,ct),
        CantidadPermisos=await db.RolPermisos.CountAsync(g=>g.RolId==rol.Id,ct)+await db.RolPermisosRevisionPlataforma.CountAsync(g=>g.RolPlataformaId==rol.Id,ct)
    };
    private static (string nombre,string? descripcion) ValidarRol(string? nombre,string? descripcion)
    {
        var n=nombre?.Trim()??"";var d=descripcion?.Trim();
        if(n.Length<3 || n.Length>80 || d?.Length>300)throw new BusinessRuleException("Nombre de rol de 3 a 80 caracteres; descripción hasta 300.");
        return(n,d);
    }
    private async Task ExigirNombreRolDisponible(string nombre,int? id,CancellationToken ct)
    {
        var normalizado=nombre.ToUpperInvariant();
        if(await db.Roles.IgnoreQueryFilters().AnyAsync(r=>r.Ambito==AmbitoAutorizacion.Plataforma && r.EmpresaId==null && r.NombreNormalizado==normalizado && (!id.HasValue || r.Id!=id.Value),ct))
            throw new BusinessRuleException("El nombre del rol no está disponible.");
    }

    public async Task<List<RolDto>> ListarRolesAsync(CancellationToken ct=default)
    {
        await ExigirAsync(ModuloSistema.RolesPlataforma,AccionPermiso.Ver,ct);
        var roles=await RolesGlobales().AsNoTracking().OrderBy(r=>r.Nombre).ToListAsync(ct);
        var resultado=new List<RolDto>();foreach(var r in roles)resultado.Add(await MapRolAsync(r,ct));return resultado;
    }
    public async Task<RolDto> CrearRolAsync(CrearRolDto dto,CancellationToken ct=default)
    {
        var actor=await ExigirAsync(ModuloSistema.RolesPlataforma,AccionPermiso.Crear,ct);
        if(dto.EsAdministrador)throw new BusinessRuleException("El rol maestro no se duplica: asigne permisos explícitos al rol personalizado.");
        var(n,d)=ValidarRol(dto.Nombre,dto.Descripcion);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        await ExigirNombreRolDisponible(n,null,ct);
        var rol=new Rol{Nombre=n,NombreNormalizado=n.ToUpperInvariant(),Descripcion=d,Ambito=AmbitoAutorizacion.Plataforma,
            EsSistema=false,EsAdministrador=false,Activo=true,CreadoPorUsuarioId=actor};
        db.Roles.Add(rol);await db.SaveChangesAsync(ct);
        Auditar(actor,ModuloSistema.RolesPlataforma,AccionPermiso.Crear,"Rol",rol.Id,"Creación de rol global sin grants implícitos.",new{rol.Nombre});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        return await MapRolAsync(rol,ct);
    }
    public async Task<RolDto> EditarRolAsync(int id,ActualizarRolDto dto,CancellationToken ct=default)
    {
        var actor=await ExigirAsync(ModuloSistema.RolesPlataforma,AccionPermiso.Editar,ct);var(n,d)=ValidarRol(dto.Nombre,dto.Descripcion);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var rol=await ObtenerRolAsync(id,ct);await ExigirDelegableAsync(rol,actor,ct);await ExigirNombreRolDisponible(n,id,ct);
        rol.Nombre=n;rol.NombreNormalizado=n.ToUpperInvariant();rol.Descripcion=d;rol.ActualizadoPorUsuarioId=actor;rol.FechaActualizacion=DateTime.UtcNow;
        Auditar(actor,ModuloSistema.RolesPlataforma,AccionPermiso.Editar,"Rol",rol.Id,"Edición de rol global.",new{rol.Nombre});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return await MapRolAsync(rol,ct);
    }
    public async Task<RolDto> EstadoRolAsync(int id,bool activo,CancellationToken ct=default)
    {
        var accion=activo?AccionPermiso.Activar:AccionPermiso.Desactivar;
        var actor=await ExigirAsync(ModuloSistema.RolesPlataforma,accion,ct);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var rol=await ObtenerRolAsync(id,ct);await ExigirDelegableAsync(rol,actor,ct);
        if(!activo && await db.UsuarioRolesPlataforma.AnyAsync(g=>g.UsuarioId==actor && g.RolId==id && g.Activa,ct))
            throw new ForbiddenAccessException("No se desactiva el rol con el que se ejerce la propia autoridad.");
        rol.Activo=activo;rol.ActualizadoPorUsuarioId=actor;rol.FechaActualizacion=DateTime.UtcNow;
        Auditar(actor,ModuloSistema.RolesPlataforma,accion,"Rol",id,"Estado del rol global actualizado.",new{activo});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return await MapRolAsync(rol,ct);
    }
    public async Task<MatrizPlataformaDto> MatrizAsync(int id,CancellationToken ct=default)
    {
        var actor=await ExigirAsync(ModuloSistema.RolesPlataforma,AccionPermiso.Ver,ct);
        var rol=await ObtenerRolAsync(id,ct);var(global,revision)=await AutoridadAsync(actor,ct);
        var definiciones=await db.Permisos.AsNoTracking().Where(p=>p.Activo && !p.Eliminado).OrderBy(p=>p.Modulo).ThenBy(p=>p.Accion).ToListAsync(ct);
        var globalAsignados=(await db.RolPermisos.AsNoTracking().Where(g=>g.RolId==id).Select(g=>g.PermisoId).ToListAsync(ct)).ToHashSet();
        var revisionAsignados=(await db.RolPermisosRevisionPlataforma.AsNoTracking().Where(g=>g.RolPlataformaId==id).Select(g=>g.PermisoEmpresaId).ToListAsync(ct)).ToHashSet();
        PermisoMatrizItemDto Item(Permiso p,bool elegido)=>new(){Rol=rol.Nombre,Modulo=p.Modulo.ToString(),Accion=p.Accion.ToString(),Permitido=elegido};
        return new MatrizPlataformaDto{
            Globales=definiciones.Where(p=>p.Ambito==AmbitoAutorizacion.Plataforma && global.Contains(Clave(p))).Select(p=>Item(p,globalAsignados.Contains(p.Id))).ToList(),
            Revision=definiciones.Where(p=>p.Ambito==AmbitoAutorizacion.Empresa && revision.Contains(Clave(p))).Select(p=>Item(p,revisionAsignados.Contains(p.Id))).ToList(),
            Protegida=Protegido(rol)};
    }
    public async Task<MatrizPlataformaDto> GuardarMatrizAsync(int id,MatrizPlataformaDto dto,CancellationToken ct=default)
    {
        if(dto.Globales is null || dto.Revision is null)throw new BusinessRuleException("La matriz debe especificar ambos ámbitos.");
        var actor=await ExigirAsync(ModuloSistema.RolesPlataforma,AccionPermiso.Administrar,ct);
        await ExigirAsync(ModuloSistema.RolesPlataforma,AccionPermiso.Ver,ct);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var rol=await ObtenerRolAsync(id,ct);await ExigirDelegableAsync(rol,actor,ct);
        if(!rol.Activo || await db.UsuarioRolesPlataforma.AnyAsync(g=>g.RolId==id && g.UsuarioId==actor && g.Activa,ct))
            throw new ForbiddenAccessException("No se modifica la propia matriz global ni la de un rol inactivo.");
        var (global,revision)=await AutoridadAsync(actor,ct);
        var catalogo=await db.Permisos.AsNoTracking().Where(p=>p.Activo && !p.Eliminado).ToListAsync(ct);
        HashSet<int> Resolver(List<PermisoMatrizItemDto> items,AmbitoAutorizacion ambito,HashSet<string> autoridad)
        {
            var ids=new HashSet<int>();foreach(var item in items.Where(i=>i.Permitido))
            {
                var clave=$"{item.Modulo}:{item.Accion}";
                var p=catalogo.SingleOrDefault(x=>x.Ambito==ambito && Clave(x)==clave);
                if(p is null || !autoridad.Contains(clave))throw new ForbiddenAccessException("El permiso solicitado excede catálogo o autoridad del actor.");
                if(!ids.Add(p.Id))throw new BusinessRuleException("Permiso duplicado en la matriz.");
            }
            return ids;
        }
        var nuevosGlobales=Resolver(dto.Globales,AmbitoAutorizacion.Plataforma,global);
        var nuevasRevisiones=Resolver(dto.Revision,AmbitoAutorizacion.Empresa,revision);
        if(nuevasRevisiones.Count>0 && (!catalogo.Any(p=>nuevosGlobales.Contains(p.Id) && p.Modulo==ModuloSistema.RevisionPlataforma && p.Accion==AccionPermiso.Crear) ||
            !catalogo.Any(p=>nuevosGlobales.Contains(p.Id) && p.Modulo==ModuloSistema.RevisionPlataforma && p.Accion==AccionPermiso.Ver)))
            throw new BusinessRuleException("Los grants de revisión requieren consulta y apertura globales explícitas en el mismo rol.");
        var actuales=await db.RolPermisos.Where(g=>g.RolId==id).ToListAsync(ct);
        var revisiones=await db.RolPermisosRevisionPlataforma.Where(g=>g.RolPlataformaId==id).ToListAsync(ct);
        var antes=actuales.Select(g=>g.PermisoId).ToHashSet();var antesRevision=revisiones.Select(g=>g.PermisoEmpresaId).ToHashSet();
        db.RolPermisos.RemoveRange(actuales.Where(g=>!nuevosGlobales.Contains(g.PermisoId)));
        db.RolPermisos.AddRange(nuevosGlobales.Except(antes).Select(pid=>new RolPermiso{RolId=id,PermisoId=pid}));
        db.RolPermisosRevisionPlataforma.RemoveRange(revisiones.Where(g=>!nuevasRevisiones.Contains(g.PermisoEmpresaId)));
        db.RolPermisosRevisionPlataforma.AddRange(nuevasRevisiones.Except(antesRevision).Select(pid=>new RolPermisoRevisionPlataforma{RolPlataformaId=id,PermisoEmpresaId=pid}));
        Auditar(actor,ModuloSistema.RolesPlataforma,AccionPermiso.Administrar,"Rol",id,"Matriz global y de revisión actualizada.",new{Globales=nuevosGlobales,Revision=nuevasRevisiones});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        return await MatrizAsync(id,ct);
    }

    public async Task<List<UsuarioDto>> ListarUsuariosAsync(CancellationToken ct=default)
    {
        await ExigirAsync(ModuloSistema.UsuariosPlataforma,AccionPermiso.Ver,ct);
        // La conversión empresarial conserva los grants globales como historia,
        // no como identidad visible en plataforma. Un global desactivado sin
        // conversión sigue administrable (no confundir bloqueo con conversión).
        var ids=await db.UsuarioRolesPlataforma.AsNoTracking()
            .Where(g=>g.Activa || !db.UsuarioEmpresas.Any(m=>m.UsuarioId==g.UsuarioId &&
                db.ConversionesIdentidadEmpresa.Any(c=>c.UsuarioEmpresaId==m.Id)))
            .Select(g=>g.UsuarioId).Distinct().ToListAsync(ct);
        var usuarios=await db.Usuarios.AsNoTracking().Where(u=>ids.Contains(u.Id) && !u.Eliminado).OrderBy(u=>u.NombreUsuario).ToListAsync(ct);
        var grants=await (from a in db.UsuarioRolesPlataforma.AsNoTracking() join r in RolesGlobales().AsNoTracking() on a.RolId equals r.Id
                         where ids.Contains(a.UsuarioId) select new{a.UsuarioId,a.RolId,a.Activa,r.Nombre,r.Activo}).ToListAsync(ct);
        return usuarios.Select(u=>{
            var g=grants.Where(a=>a.UsuarioId==u.Id).OrderByDescending(a=>a.Activa && a.Activo).ThenBy(a=>a.RolId).FirstOrDefault();
            return Resumen(u,g?.RolId,g?.Nombre,u.Activo && grants.Any(a=>a.UsuarioId==u.Id && a.Activa && a.Activo));}).ToList();
    }
    private static UsuarioDto Resumen(Usuario u,int? rolId,string? nombre,bool? activo=null)=>new()
    {Id=u.Id,NombreUsuario=u.NombreUsuario,NombreCompleto=u.NombreCompleto,RolId=rolId,Rol=nombre??"",Activo=activo??u.Activo,Bloqueado=u.Bloqueado,FechaCreacion=u.FechaCreacion};
    private async Task<Usuario> UsuarioGlobalExclusivoAsync(int id,int actor,CancellationToken ct)
    {
        if(!await db.UsuarioRolesPlataforma.AnyAsync(g=>g.UsuarioId==id,ct) || await db.UsuarioEmpresas.AnyAsync(m=>m.UsuarioId==id,ct))
            throw new ForbiddenAccessException("No se modifica una identidad empresarial, compartida o ajena al ámbito de plataforma.");
        var usuario=await db.Usuarios.SingleOrDefaultAsync(u=>u.Id==id && !u.Eliminado,ct)??throw new ForbiddenAccessException("Usuario no disponible.");
        var roles=await (from a in db.UsuarioRolesPlataforma.AsNoTracking() join r in RolesGlobales() on a.RolId equals r.Id where a.UsuarioId==id select new{Rol=r,a.Activa}).ToListAsync(ct);
        foreach(var rol in roles){if(Protegido(rol.Rol))throw new ForbiddenAccessException("La identidad maestra está protegida.");if(rol.Activa)await ExigirDelegableAsync(rol.Rol,actor,ct);}
        return usuario;
    }
    private async Task<Rol> RolAsignableAsync(int? rolId,int actor,CancellationToken ct)
    {
        if(!rolId.HasValue)throw new BusinessRuleException("Seleccione un rol global explícito.");
        var rol=await ObtenerRolAsync(rolId.Value,ct);
        if(!rol.Activo)throw new ForbiddenAccessException("El rol global no está vigente.");
        await ExigirDelegableAsync(rol,actor,ct);return rol;
    }
    private async Task ExigirNombreUsuarioDisponible(string nombre,int? id,CancellationToken ct)
    {
        var clave=nombre.ToLowerInvariant();
        if(await db.Usuarios.IgnoreQueryFilters().AnyAsync(u=>u.NombreUsuario.ToLower()==clave && (!id.HasValue || u.Id!=id.Value),ct))
            throw new BusinessRuleException("El nombre de usuario no está disponible.");
    }
    private async Task RevocarRevisionesAsync(int usuarioId,CancellationToken ct)
    {
        var ahora=DateTime.UtcNow;
        var revisiones=await db.SesionesRevisionPlataforma.Where(s=>s.UsuarioId==usuarioId && s.RevocadaUtc==null && s.ExpiraUtc>ahora).ToListAsync(ct);
        foreach(var r in revisiones)r.Revocar(ahora);
    }
    public async Task<UsuarioDto> CrearUsuarioAsync(CreateUsuarioDto dto,CancellationToken ct=default)
    {
        var actor=await ExigirAsync(ModuloSistema.UsuariosPlataforma,AccionPermiso.Crear,ct);
        await ExigirAsync(ModuloSistema.UsuariosPlataforma,AccionPermiso.AsignarRol,ct);
        var nombre=ValidacionIdentidadUsuario.NormalizarNombreUsuario(dto.NombreUsuario);
        var completo=ValidacionIdentidadUsuario.NormalizarNombreCompleto(dto.NombreCompleto);
        var hash=ValidacionIdentidadUsuario.HashPassword(dto.Password);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var rol=await RolAsignableAsync(dto.RolId,actor,ct);await ExigirNombreUsuarioDisponible(nombre,null,ct);
        var u=new Usuario{NombreUsuario=nombre,NombreCompleto=completo,PasswordHash=hash,RolId=rol.Id,Activo=true,CreadoPorUsuarioId=actor};
        db.Usuarios.Add(u);await db.SaveChangesAsync(ct);
        db.UsuarioRolesPlataforma.Add(new UsuarioRolPlataforma(u.Id,rol.Id){CreadoPorUsuarioId=actor});
        Auditar(actor,ModuloSistema.UsuariosPlataforma,AccionPermiso.Crear,"Usuario",u.Id,"Alta de usuario de plataforma sin empresa.",new{u.NombreUsuario,RolId=rol.Id});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return Resumen(u,rol.Id,rol.Nombre);
    }
    public async Task<UsuarioDto> EditarUsuarioAsync(int id,UpdateUsuarioDto dto,CancellationToken ct=default)
    {
        var actor=await ExigirAsync(ModuloSistema.UsuariosPlataforma,AccionPermiso.Editar,ct);
        if(actor==id)throw new ForbiddenAccessException("La propia identidad se administra desde el perfil personal.");
        var nombre=ValidacionIdentidadUsuario.NormalizarNombreUsuario(dto.NombreUsuario);
        var completo=ValidacionIdentidadUsuario.NormalizarNombreCompleto(dto.NombreCompleto);
        string? hash=null;if(!string.IsNullOrEmpty(dto.NuevaPassword))
        {await ExigirAsync(ModuloSistema.UsuariosPlataforma,AccionPermiso.RestablecerContrasena,ct);hash=ValidacionIdentidadUsuario.HashPassword(dto.NuevaPassword);}
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var u=await UsuarioGlobalExclusivoAsync(id,actor,ct);await ExigirNombreUsuarioDisponible(nombre,id,ct);
        var rol=await RolAsignableAsync(dto.RolId??u.RolId,actor,ct);
        var revocar=rol.Id!=u.RolId || u.NombreUsuario!=nombre || hash is not null;
        if(rol.Id!=u.RolId)
        {
            await ExigirAsync(ModuloSistema.UsuariosPlataforma,AccionPermiso.AsignarRol,ct);
            var grants=await db.UsuarioRolesPlataforma.Where(g=>g.UsuarioId==id).ToListAsync(ct);
            foreach(var g in grants.Where(g=>g.Activa && g.RolId!=rol.Id))g.Desactivar();
            var seleccionado=grants.SingleOrDefault(g=>g.RolId==rol.Id);
            if(seleccionado is null)db.UsuarioRolesPlataforma.Add(new UsuarioRolPlataforma(id,rol.Id){CreadoPorUsuarioId=actor});
            else seleccionado.Activar();
            u.RolId=rol.Id;await RevocarRevisionesAsync(id,ct);
        }
        u.NombreUsuario=nombre;u.NombreCompleto=completo;
        if(hash is not null){u.PasswordHash=hash;await RevocarRevisionesAsync(id,ct);}
        if(revocar)u.RevocarSesiones();
        u.ActualizadoPorUsuarioId=actor;u.FechaActualizacion=DateTime.UtcNow;
        Auditar(actor,ModuloSistema.UsuariosPlataforma,AccionPermiso.Editar,"Usuario",id,"Edición de usuario de plataforma.",new{u.NombreUsuario,u.RolId,PasswordRestablecida=hash is not null});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return Resumen(u,rol.Id,rol.Nombre);
    }
    public async Task<bool> DesbloquearIntentosAsync(int id,CancellationToken ct=default)
    {
        var permiso=AccionPermiso.RestablecerContrasena;
        var modulo=ModuloSistema.UsuariosPlataforma;
        var actor=await ExigirAsync(modulo,permiso,ct);
        if(id<=0||id==actor)throw new ForbiddenAccessException("Identidad de seguridad no disponible.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        await DesbloqueoTemporal.BloquearUsuarioAsync(db,id,ct);
        actor=await ExigirAsync(modulo,permiso,ct);
        var u=await UsuarioGlobalExclusivoAsync(id,actor,ct);
        var rol=await ObtenerRolAsync(u.RolId,ct);
        if(!u.Activo||u.Bloqueado||!rol.Activo||
            !await db.UsuarioRolesPlataforma.AnyAsync(g=>g.UsuarioId==id&&g.Activa,ct))
            throw new ForbiddenAccessException("La identidad no se encuentra habilitada administrativamente.");
        var cambio=await DesbloqueoTemporal.PersonalAsync(db,null,id,ct);
        if(cambio)
        {
            Auditar(actor,modulo,permiso,nameof(Solqaryn.Domain.Security.UsuarioEstadoIntentos),id,
                "Desbloqueo temporal de intentos de acceso.",new{Proposito="Login",BloqueoTemporalEliminado=true});
            await db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);return cambio;
    }
    public async Task<UsuarioDto> EstadoUsuarioAsync(int id,bool activo,CancellationToken ct=default)
    {
        var accion=activo?AccionPermiso.Activar:AccionPermiso.Desactivar;
        var actor=await ExigirAsync(ModuloSistema.UsuariosPlataforma,accion,ct);
        if(actor==id)throw new ForbiddenAccessException("No se desactiva la identidad que ejerce la propia autoridad.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var u=await UsuarioGlobalExclusivoAsync(id,actor,ct);var rol=await ObtenerRolAsync(u.RolId,ct);
        await ExigirDelegableAsync(rol,actor,ct);
        if(activo && !rol.Activo)throw new ForbiddenAccessException("El usuario necesita un rol vigente.");
        if(u.Activo!=activo)u.RevocarSesiones();
        u.Activo=activo;u.ActualizadoPorUsuarioId=actor;u.FechaActualizacion=DateTime.UtcNow;
        if(!activo)await RevocarRevisionesAsync(id,ct);
        Auditar(actor,ModuloSistema.UsuariosPlataforma,accion,"Usuario",id,"Estado de usuario global actualizado.",new{activo});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return Resumen(u,rol.Id,rol.Nombre);
    }

    private async Task<Rol> RolAdministradorEmpresaAsync(int empresaId,int actor,CancellationToken ct)
    {
        if(empresaId<=0 || !await db.Set<Empresa>().AnyAsync(e=>e.Id==empresaId && e.Activa,ct))
            throw new ForbiddenAccessException("La empresa seleccionada no está activa.");
        var ahora=DateTime.UtcNow;
        var planes=await db.Set<Suscripcion>().AsNoTracking().Where(s=>s.EmpresaId==empresaId && s.Estado==EstadoSuscripcion.Activa &&
            s.InicioUtc<=ahora && (!s.FinUtc.HasValue || s.FinUtc.Value>ahora)).Select(s=>s.PlanId).Take(2).ToListAsync(ct);
        if(planes.Count!=1)throw new BusinessRuleException("Asigne primero un plan vigente con sus módulos autorizados.");
        var plan=await db.Set<Plan>().AsNoTracking().SingleOrDefaultAsync(p=>p.Id==planes[0] && p.Activo,ct);
        if(plan is null)throw new BusinessRuleException("El plan asignado no está vigente.");
        var claves=(await db.Set<PlanModulo>().AsNoTracking().Where(r=>r.PlanId==plan.Id && r.PlanCodigo==plan.Codigo && r.Activo)
            .Select(r=>r.ModuloClave).ToListAsync(ct)).ToHashSet(StringComparer.Ordinal);
        if(!claves.Contains("USUARIOS") || !claves.Contains("ROLES") || !claves.Contains("PERMISOS"))
            throw new BusinessRuleException("El plan debe autorizar explícitamente la administración de usuarios, roles y permisos.");
        var catalogo=await db.Permisos.AsNoTracking().Where(p=>p.Ambito==AmbitoAutorizacion.Empresa && p.Activo && !p.Eliminado).ToListAsync(ct);
        var (_,revision)=await AutoridadAsync(actor,ct);
        if(TieneLimitesRespaldo(plan))await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.GestionarRespaldos,ct);
        if(catalogo.Any(p=>!EsPermisoRespaldo(p)&&claves.Contains(p.Codigo.Split('.')[0]) && !revision.Contains(Clave(p))))
            throw new ForbiddenAccessException("No se puede provisionar una empresa con módulos que exceden la autoridad de revisión del actor.");
        var roles=await db.Roles.Where(r=>r.Ambito==AmbitoAutorizacion.Empresa && r.EsSistema && r.EsAdministrador && r.EmpresaId==null && r.Activo && !r.Eliminado).Take(2).ToListAsync(ct);
        return roles.Count==1?roles[0]:throw new InvalidOperationException("No existe un rol administrador empresarial institucional inequívoco.");
    }
    public async Task<UsuarioDto> CrearAdministradorEmpresaAsync(int empresaId,CreateUsuarioDto dto,CancellationToken ct=default)
    {
        var actor=await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,ct);
        await ExigirAsync(ModuloSistema.UsuariosPlataforma,AccionPermiso.Crear,ct);
        await ExigirAsync(ModuloSistema.UsuariosPlataforma,AccionPermiso.AsignarRol,ct);
        var nombre=ValidacionIdentidadUsuario.NormalizarNombreUsuario(dto.NombreUsuario);
        var completo=ValidacionIdentidadUsuario.NormalizarNombreCompleto(dto.NombreCompleto);
        var hash=ValidacionIdentidadUsuario.HashPassword(dto.Password);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var rol=await RolAdministradorEmpresaAsync(empresaId,actor,ct);await ExigirNombreUsuarioDisponible(nombre,null,ct);
        if(dto.RolId.HasValue && dto.RolId.Value!=rol.Id)
            throw new ForbiddenAccessException("El alta del administrador empresarial exige el rol institucional, no uno indicado arbitrariamente.");
        var u=new Usuario{NombreUsuario=nombre,NombreCompleto=completo,PasswordHash=hash,RolId=rol.Id,Activo=true,CreadoPorUsuarioId=actor};
        db.Usuarios.Add(u);await db.SaveChangesAsync(ct);
        db.UsuarioEmpresas.Add(new UsuarioEmpresa(u.Id,empresaId,rol.Id){CreadoPorUsuarioId=actor});
        Auditar(actor,ModuloSistema.UsuariosPlataforma,AccionPermiso.Crear,"Usuario",u.Id,"Creación de administrador empresarial exclusivo.",new{u.NombreUsuario,RolId=rol.Id},empresaId);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return Resumen(u,rol.Id,rol.Nombre);
    }

    private static bool EsPermisoRespaldo(Permiso p)=>p.Modulo==ModuloSistema.Configuracion &&
        p.Accion is AccionPermiso.VerRespaldos or AccionPermiso.GestionarRespaldos or AccionPermiso.DescargarRespaldo;
    private static bool TieneLimitesRespaldo(Plan p)=>p.Limites.Any(x=>x.Clave is TenantBackupEntitlement.Semanal or TenantBackupEntitlement.Retencion or TenantBackupEntitlement.MaxMegabytes);
    private static RespaldoPlanPlataformaDto RespaldoPlan(Plan p)
    {
        var l=TenantBackupEntitlement.Interpretar(p.Limites.ToDictionary(x=>x.Clave,x=>x.ValorMaximo,StringComparer.Ordinal));
        return l is null?new(false):new(true,l.RetencionSemanas,checked((int)(l.MaxBytes/1048576)));
    }
    private async Task ConfigurarRespaldoPlanAsync(Plan plan,RespaldoPlanPlataformaDto? solicitud,ISet<string> modulos,CancellationToken ct)
    {
        if(solicitud is null)
        {
            if(TieneLimitesRespaldo(plan)&&!modulos.Contains("CONFIGURACION"))throw new BusinessRuleException("Deshabilite explícitamente el respaldo antes de retirar Configuración.");
            return;
        }
        if(!solicitud.Habilitado&&!TieneLimitesRespaldo(plan))return;
        var existente=RespaldoPlan(plan);
        if(solicitud==existente&&(!solicitud.Habilitado||modulos.Contains("CONFIGURACION")))return;
        await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.GestionarRespaldos,ct);
        if(solicitud.Habilitado)
        {
            if(!modulos.Contains("CONFIGURACION")||solicitud.RetencionSemanas is not (>=1 and <=12)||solicitud.MaxMiB is not (>=1 and <=8192))
                throw new BusinessRuleException("El respaldo semanal requiere Configuración, retención de 1 a 12 semanas y cuota de 1 a 8192 MiB.");
            plan.DefinirLimite(TenantBackupEntitlement.Semanal,1);plan.DefinirLimite(TenantBackupEntitlement.Retencion,solicitud.RetencionSemanas);
            plan.DefinirLimite(TenantBackupEntitlement.MaxMegabytes,solicitud.MaxMiB);
        }
        else
        {
            plan.QuitarLimite(TenantBackupEntitlement.Semanal);plan.QuitarLimite(TenantBackupEntitlement.Retencion);plan.QuitarLimite(TenantBackupEntitlement.MaxMegabytes);
        }
    }
    private async Task<Dictionary<string,List<Permiso>>> CatalogoModulosAsync(CancellationToken ct)
    {
        var definiciones=await db.Permisos.AsNoTracking().Where(p=>p.Ambito==AmbitoAutorizacion.Empresa && p.Activo && !p.Eliminado).ToListAsync(ct);
        return definiciones.Where(p=>!EsPermisoRespaldo(p)).GroupBy(p=>p.Codigo.Split('.')[0],StringComparer.Ordinal).ToDictionary(g=>g.Key,g=>g.ToList(),StringComparer.Ordinal);
    }
    private async Task<HashSet<string>> ValidarModulosAsync(int actor,IEnumerable<string> solicitud,CancellationToken ct)
    {
        var modulos=(solicitud??Array.Empty<string>()).Select(m=>m?.Trim().ToUpperInvariant()??"").ToList();
        var claves=modulos.ToHashSet(StringComparer.Ordinal);
        var catalogo=await CatalogoModulosAsync(ct);
        if(claves.Count!=modulos.Count || claves.Any(m=>!catalogo.ContainsKey(m)))
            throw new BusinessRuleException("La selección contiene módulos duplicados o ajenos al catálogo.");
        // Núcleo administrativo expresamente seleccionado; no se añade por detrás.
        if(!claves.Contains("USUARIOS") || !claves.Contains("ROLES") || !claves.Contains("PERMISOS"))
            throw new BusinessRuleException("Seleccione expresamente Usuarios, Roles y Permisos para que la empresa pueda gestionar su propia autoridad.");
        var (_,revision)=await AutoridadAsync(actor,ct);
        if(claves.SelectMany(m=>catalogo[m]).Any(p=>!revision.Contains(Clave(p))))
            throw new ForbiddenAccessException("Los módulos seleccionados exceden la autoridad de revisión del actor.");
        return claves;
    }
    public async Task<IReadOnlyList<string>> CatalogoModulosPlataformaAsync(CancellationToken ct=default)
    {
        await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,ct);
        return (await CatalogoModulosAsync(ct)).Keys.Order().ToArray();
    }
    private async Task<PlanModulosPlataformaDto> MapPlanAsync(Plan plan,CancellationToken ct)=>new()
    {
        Id=plan.Id,Codigo=plan.Codigo,Nombre=plan.Nombre,Activo=plan.Activo,Respaldos=RespaldoPlan(plan),
        Asignado=await db.Set<Suscripcion>().AnyAsync(s=>s.PlanId==plan.Id &&
            (s.Estado==EstadoSuscripcion.Activa || s.Estado==EstadoSuscripcion.Suspendida) &&
            (!s.FinUtc.HasValue || s.FinUtc.Value>DateTime.UtcNow),ct),
        Modulos=await db.Set<PlanModulo>().AsNoTracking().Where(r=>r.PlanId==plan.Id && r.PlanCodigo==plan.Codigo && r.Activo).Select(r=>r.ModuloClave).OrderBy(x=>x).ToListAsync(ct)
    };
    public async Task<List<PlanModulosPlataformaDto>> ListarPlanesAsync(CancellationToken ct=default)
    {
        await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Ver,ct);
        var planes=await db.Set<Plan>().AsNoTracking().Where(p=>!p.Eliminado).OrderBy(p=>p.Nombre).ToListAsync(ct);
        var respuesta=new List<PlanModulosPlataformaDto>();foreach(var plan in planes)respuesta.Add(await MapPlanAsync(plan,ct));return respuesta;
    }
    public async Task<PlanModulosPlataformaDto> CrearPlanAsync(PlanModulosPlataformaDto dto,CancellationToken ct=default)
    {
        var actor=await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Crear,ct);
        var codigo=dto.Codigo?.Trim().ToUpperInvariant()??"";var nombre=dto.Nombre?.Trim()??"";
        if(!System.Text.RegularExpressions.Regex.IsMatch(codigo,"^[A-Z0-9._-]{3,80}$") || nombre.Length<3 || nombre.Length>200)
            throw new BusinessRuleException("Código de plan de 3 a 80 caracteres y nombre de 3 a 200.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var modulos=await ValidarModulosAsync(actor,dto.Modulos,ct);
        if(await db.Set<Plan>().AnyAsync(p=>p.Codigo==codigo,ct))throw new BusinessRuleException("El código de plan ya existe.");
        var plan=new Plan(codigo,nombre){CreadoPorUsuarioId=actor};
        await ConfigurarRespaldoPlanAsync(plan,dto.Respaldos,modulos,ct);
        db.Set<Plan>().Add(plan);await db.SaveChangesAsync(ct);
        db.Set<PlanModulo>().AddRange(modulos.Select(m=>new PlanModulo(plan.Id,plan.Codigo,m){CreadoPorUsuarioId=actor}));
        Auditar(actor,ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Crear,"Plan",plan.Id,"Plan interno creado con módulos explícitos.",new{plan.Codigo,Modulos=modulos,Respaldos=RespaldoPlan(plan)});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return await MapPlanAsync(plan,ct);
    }
    public async Task<PlanModulosPlataformaDto> EditarPlanAsync(int id,PlanModulosPlataformaDto dto,CancellationToken ct=default)
    {
        var actor=await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,ct);
        var nombre=dto.Nombre?.Trim()??"";if(nombre.Length<3 || nombre.Length>200)throw new BusinessRuleException("Nombre de plan inválido.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var plan=await db.Set<Plan>().SingleOrDefaultAsync(p=>p.Id==id && !p.Eliminado,ct)??throw new BusinessRuleException("Plan no disponible.");
        if(await db.Set<Suscripcion>().AnyAsync(s=>s.PlanId==id,ct))
            throw new BusinessRuleException("Un plan con historial es inmutable; cree una versión y reasígnela expresamente.");
        if(!string.IsNullOrWhiteSpace(dto.Codigo) && dto.Codigo.Trim().ToUpperInvariant()!=plan.Codigo)
            throw new BusinessRuleException("No se cambia el código canónico del plan.");
        var modulos=await ValidarModulosAsync(actor,dto.Modulos,ct);
        var actuales=await db.Set<PlanModulo>().Where(r=>r.PlanId==id && r.PlanCodigo==plan.Codigo).ToListAsync(ct);
        // Incluso el conjunto anterior debe ser delegable por el actor.
        var (_,revision)=await AutoridadAsync(actor,ct);var catalogo=await CatalogoModulosAsync(ct);
        if(actuales.Where(r=>r.Activo).Any(r=>!catalogo.TryGetValue(r.ModuloClave,out var permisos)||permisos.Any(p=>!revision.Contains(Clave(p)))))
            throw new ForbiddenAccessException("El plan existente supera la autoridad del actor.");
        await ConfigurarRespaldoPlanAsync(plan,dto.Respaldos,modulos,ct);
        plan.CambiarNombre(nombre);plan.ActualizadoPorUsuarioId=actor;
        foreach(var regla in actuales){if(modulos.Contains(regla.ModuloClave))regla.Activar();else regla.Desactivar();regla.ActualizadoPorUsuarioId=actor;}
        db.Set<PlanModulo>().AddRange(modulos.Except(actuales.Select(r=>r.ModuloClave)).Select(m=>new PlanModulo(id,plan.Codigo,m){CreadoPorUsuarioId=actor}));
        Auditar(actor,ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,"Plan",id,"Edición de plan sin historial de suscripción.",new{plan.Codigo,Modulos=modulos,Respaldos=RespaldoPlan(plan)});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return await MapPlanAsync(plan,ct);
    }
    public async Task EliminarPlanAsync(int id,CancellationToken ct=default)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var actor=await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.EliminarLogico,ct);
        var plan=await db.Set<Plan>().SingleOrDefaultAsync(p=>p.Id==id && !p.Eliminado,ct)
            ?? throw new BusinessRuleException("Plan no disponible.");
        var ahora=DateTime.UtcNow;
        if(await db.Set<Suscripcion>().AnyAsync(s=>s.PlanId==id &&
            (s.Estado==EstadoSuscripcion.Activa || s.Estado==EstadoSuscripcion.Suspendida) &&
            (!s.FinUtc.HasValue || s.FinUtc.Value>ahora),ct))
            throw new BusinessRuleException("No se puede eliminar un plan con asignaciones vigentes, suspendidas o futuras.");
        var reglas=await db.Set<PlanModulo>().AsNoTracking().Where(r=>r.PlanId==id && r.PlanCodigo==plan.Codigo && r.Activo).Select(r=>r.ModuloClave).ToListAsync(ct);
        var catalogo=await CatalogoModulosAsync(ct);var (_,revision)=await AutoridadAsync(actor,ct);
        if(reglas.Any(m=>!catalogo.TryGetValue(m,out var permisos)||permisos.Any(p=>!revision.Contains(Clave(p)))))
            throw new ForbiddenAccessException("El plan excede la autoridad del actor.");
        if(TieneLimitesRespaldo(plan))await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.GestionarRespaldos,ct);
        plan.EliminarLogicamente();plan.ActualizadoPorUsuarioId=actor;plan.FechaActualizacion=ahora;
        Auditar(actor,ModuloSistema.ConfiguracionPlataforma,AccionPermiso.EliminarLogico,"Plan",id,
            "Archivado lógico de plan sin asignaciones vigentes; relaciones históricas conservadas.",new{plan.Codigo,plan.Activo,plan.Eliminado});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }

    public async Task<int> CerrarAccesosEmpresaAsync(int id,CancellationToken ct=default)
    {
        var actor=await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Desactivar,ct);
        await ExigirAsync(ModuloSistema.UsuariosPlataforma,AccionPermiso.AsignarRol,ct);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        if(!await db.Set<Empresa>().AnyAsync(e=>e.Id==id&&!e.Activa&&!e.Eliminado,ct))throw new BusinessRuleException("Primero desactive la empresa que desea archivar.");
        var ahora=DateTime.UtcNow;
        if(await db.Set<SesionRevisionPlataforma>().AnyAsync(r=>r.EmpresaObjetivoId==id&&r.RevocadaUtc==null&&r.ExpiraUtc>ahora,ct))
            throw new BusinessRuleException("Cierre las sesiones de revisión de esa empresa antes de retirar accesos.");
        var membresias=await db.UsuarioEmpresas.Where(m=>m.EmpresaId==id&&m.Activa).ToListAsync(ct);
        foreach(var m in membresias)
        {
            m.Desactivar();m.ActualizadoPorUsuarioId=actor;m.FechaActualizacion=ahora;
            // No tocar Usuario, su rol global, contraseña, sesiones de otras
            // empresas ni su versión global. La autoridad tenant se revalida en cada petición.
            Auditar(actor,ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Desactivar,"UsuarioEmpresa",m.Id,
                "Membresía empresarial desactivada por cierre de accesos previo al archivado.",new{m.EmpresaId,m.UsuarioId,m.Activa},id);
        }
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return membresias.Count;
    }

    public async Task<int> CerrarSuscripcionEmpresaAsync(int id,CancellationToken ct=default)
    {
        var actor=await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,ct);
        await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.EliminarLogico,ct);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        if(!await db.Set<Empresa>().AnyAsync(e=>e.Id==id&&!e.Activa&&!e.Eliminado,ct))throw new BusinessRuleException("Primero desactive la empresa que desea archivar.");
        var ahora=DateTime.UtcNow;
        var pendientes=await db.Set<Suscripcion>().Where(s=>s.EmpresaId==id&&(s.Estado==EstadoSuscripcion.Activa||s.Estado==EstadoSuscripcion.Suspendida)&&(!s.FinUtc.HasValue||s.FinUtc.Value>ahora)).Take(2).ToListAsync(ct);
        if(pendientes.Count>1||pendientes.Any(p=>p.InicioUtc>ahora))
            throw new BusinessRuleException("La empresa tiene suscripciones superpuestas o futuras. Requiere conciliación antes del cierre.");
        if(pendientes.Count==0){await tx.CommitAsync(ct);return 0;}
        var suscripcion=pendientes[0];var plan=await db.Set<Plan>().AsNoTracking().SingleAsync(p=>p.Id==suscripcion.PlanId,ct);
        if(TieneLimitesRespaldo(plan))await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.GestionarRespaldos,ct);
        var reglas=await db.Set<PlanModulo>().AsNoTracking().Where(p=>p.PlanId==plan.Id&&p.PlanCodigo==plan.Codigo&&p.Activo).Select(p=>p.ModuloClave).ToListAsync(ct);
        var catalogo=await CatalogoModulosAsync(ct);var (_,revision)=await AutoridadAsync(actor,ct);
        if(reglas.Any(m=>!catalogo.TryGetValue(m,out var permisos)||permisos.Any(p=>!revision.Contains(Clave(p)))))
            throw new ForbiddenAccessException("La suscripción excede la autoridad del actor.");
        suscripcion.Cancelar(ahora);suscripcion.ActualizadoPorUsuarioId=actor;suscripcion.FechaActualizacion=ahora;
        Auditar(actor,ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,"Suscripcion",suscripcion.Id,
            "Cierre interno de suscripción de empresa inactiva; no implica cobro ni borrado de historial.",new{suscripcion.EmpresaId,suscripcion.Estado,suscripcion.FinUtc},id);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return 1;
    }

    public async Task EliminarEmpresaAsync(int id,CancellationToken ct=default)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var actor=await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.EliminarLogico,ct);
        var empresa=await db.Set<Empresa>().SingleOrDefaultAsync(e=>e.Id==id && !e.Eliminado,ct)
            ?? throw new BusinessRuleException("Empresa no disponible.");
        if(empresa.Activa)throw new BusinessRuleException("Desactive la empresa antes de eliminarla.");
        if(await db.UsuarioEmpresas.AnyAsync(m=>m.EmpresaId==id&&m.Activa,ct))throw new BusinessRuleException("La empresa conserva membresías activas. Cierre sus accesos empresariales antes de archivarla.");
        var ahora=DateTime.UtcNow;
        if(await db.Set<Suscripcion>().AnyAsync(s=>s.EmpresaId==id &&
            (s.Estado==EstadoSuscripcion.Activa || s.Estado==EstadoSuscripcion.Suspendida) &&
            (!s.FinUtc.HasValue || s.FinUtc.Value>ahora),ct))
            throw new BusinessRuleException("La empresa conserva una suscripción vigente, suspendida o futura. Concíliela antes de eliminar.");
        if(await db.Set<TiendaPublicacion>().AnyAsync(p=>p.EmpresaId==id && p.Publicada,ct))
            throw new BusinessRuleException("Despublique la dirección comercial antes de eliminar la empresa.");
        if(await db.Set<SesionRevisionPlataforma>().AnyAsync(s=>s.EmpresaObjetivoId==id && s.RevocadaUtc==null && s.ExpiraUtc>ahora,ct))
            throw new BusinessRuleException("Cierre las sesiones de revisión de esta empresa antes de eliminarla.");
        empresa.EliminarLogicamente();empresa.ActualizadoPorUsuarioId=actor;empresa.FechaActualizacion=ahora;
        Auditar(actor,ModuloSistema.ConfiguracionPlataforma,AccionPermiso.EliminarLogico,"Empresa",id,
            "Archivado lógico de empresa inactiva; identidades, documentos e historial conservados.",new{empresa.Activa,empresa.Eliminado},id);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }

    public async Task<PlanActualEmpresaPlataformaDto> ObtenerPlanActualEmpresaAsync(int empresaId,CancellationToken ct=default)
    {
        await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,ct);
        if(empresaId<=0 || !await db.Set<Empresa>().AsNoTracking().AnyAsync(e=>e.Id==empresaId && e.Activa && !e.Eliminado,ct))
            throw new ForbiddenAccessException("Empresa no activa o no disponible.");
        var ahora=DateTime.UtcNow;
        var actuales=await db.Set<Suscripcion>().AsNoTracking().Where(s=>s.EmpresaId==empresaId && (s.Estado==EstadoSuscripcion.Activa||s.Estado==EstadoSuscripcion.Suspendida) &&
            (!s.FinUtc.HasValue || s.FinUtc.Value>ahora)).ToListAsync(ct);
        if(actuales.Count>1 || actuales.Any(s=>s.InicioUtc>ahora))
            throw new BusinessRuleException("Hay suscripciones superpuestas o futuras; conciliación explícita requerida.");
        var actual=actuales.SingleOrDefault();
        if(actual is null)return new PlanActualEmpresaPlataformaDto(empresaId,null,null,null,null);
        if(actual.Estado==EstadoSuscripcion.Suspendida)throw new BusinessRuleException("La asignación actual está suspendida; concíliela antes de cambiar el plan.");
        var plan=await db.Set<Plan>().AsNoTracking().SingleOrDefaultAsync(p=>p.Id==actual.PlanId && !p.Eliminado,ct)
            ??throw new BusinessRuleException("No se pudo confirmar el plan actual de la empresa.");
        return new PlanActualEmpresaPlataformaDto(empresaId,plan.Id,plan.Nombre,plan.Activo,actual.Id);
    }

    public async Task<SuscripcionSaaSDto> AsignarPlanAsync(int empresaId,int planId,CancellationToken ct=default,int? suscripcionEsperadaId=null,bool verificarAsignacion=false)
    {
        var actor=await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,ct);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        if(empresaId<=0 || !await db.Set<Empresa>().AnyAsync(e=>e.Id==empresaId && e.Activa && !e.Eliminado,ct))
            throw new ForbiddenAccessException("Empresa no activa o no disponible.");
        var plan=await db.Set<Plan>().SingleOrDefaultAsync(p=>p.Id==planId && p.Activo && !p.Eliminado,ct)??throw new BusinessRuleException("Seleccione un plan activo.");
        var modulos=await db.Set<PlanModulo>().Where(r=>r.PlanId==plan.Id && r.PlanCodigo==plan.Codigo && r.Activo).Select(r=>r.ModuloClave).ToListAsync(ct);
        await ValidarModulosAsync(actor,modulos,ct);
        if(TieneLimitesRespaldo(plan))await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.GestionarRespaldos,ct);
        var ahora=DateTime.UtcNow;
        var actuales=await db.Set<Suscripcion>().Where(s=>s.EmpresaId==empresaId && (s.Estado==EstadoSuscripcion.Activa||s.Estado==EstadoSuscripcion.Suspendida) &&
            (!s.FinUtc.HasValue || s.FinUtc.Value>ahora)).ToListAsync(ct);
        if(actuales.Count>1 || actuales.Any(s=>s.InicioUtc>ahora))
            throw new BusinessRuleException("Hay suscripciones superpuestas o futuras; conciliación explícita requerida.");
        var anterior=actuales.SingleOrDefault();
        if(anterior?.Estado==EstadoSuscripcion.Suspendida)throw new BusinessRuleException("La asignación actual está suspendida; concíliela antes de cambiar el plan.");
        if(verificarAsignacion&&anterior?.Id!=suscripcionEsperadaId)
            throw new BusinessRuleException("La asignación de la empresa cambió. Vuelve a consultar el plan actual.");
        if(anterior?.PlanId==planId)return new SuscripcionSaaSDto(anterior.Id,plan.Codigo,plan.Nombre,anterior.Estado,anterior.InicioUtc,anterior.FinUtc);
        if(anterior is not null)
        {
            var previo=await db.Set<Plan>().AsNoTracking().SingleAsync(p=>p.Id==anterior.PlanId,ct);
            if(TieneLimitesRespaldo(previo))await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.GestionarRespaldos,ct);
            var reglasPrevias=await db.Set<PlanModulo>().Where(r=>r.PlanId==previo.Id && r.PlanCodigo==previo.Codigo && r.Activo).Select(r=>r.ModuloClave).ToListAsync(ct);
            var catalogo=await CatalogoModulosAsync(ct);var (_,revision)=await AutoridadAsync(actor,ct);
            if(reglasPrevias.Any(m=>!catalogo.TryGetValue(m,out var permisos)||permisos.Any(p=>!revision.Contains(Clave(p)))))
                throw new ForbiddenAccessException("El plan actual excede la autoridad del actor.");
            anterior.Cancelar(ahora);anterior.ActualizadoPorUsuarioId=actor;
        }
        var suscripcion=new Suscripcion(empresaId,plan.Id,ahora){CreadoPorUsuarioId=actor};
        db.Set<Suscripcion>().Add(suscripcion);await db.SaveChangesAsync(ct);
        Auditar(actor,ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,"Suscripcion",suscripcion.Id,"Asignación explícita de plan sin cobro externo.",new{PlanAnterior=anterior?.PlanId,PlanNuevo=planId,Modulos=modulos},empresaId);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        return new SuscripcionSaaSDto(suscripcion.Id,plan.Codigo,plan.Nombre,suscripcion.Estado,suscripcion.InicioUtc,suscripcion.FinUtc);
    }

    public async Task<UsuarioDto> ConvertirAdministradorEmpresaAsync(int id,int empresaId,string motivo,CancellationToken ct=default)
    {
        var actor=await ExigirAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,ct);
        await ExigirAsync(ModuloSistema.UsuariosPlataforma,AccionPermiso.AsignarRol,ct);
        if(id==actor)throw new ForbiddenAccessException("No se convierte la propia identidad global.");
        if(string.IsNullOrWhiteSpace(motivo)||motivo.Trim().Length>250)throw new BusinessRuleException("Motivo explícito de conversión obligatorio.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var u=await UsuarioGlobalExclusivoAsync(id,actor,ct);
        if(!u.Activo || u.Bloqueado)throw new ForbiddenAccessException("La identidad no está disponible para conversión.");
        var rol=await RolAdministradorEmpresaAsync(empresaId,actor,ct);
        var grants=await db.UsuarioRolesPlataforma.Where(g=>g.UsuarioId==id && g.Activa).ToListAsync(ct);
        foreach(var g in grants)g.Desactivar();
        await RevocarRevisionesAsync(id,ct);
        u.RolId=rol.Id;u.RevocarSesiones();u.ActualizadoPorUsuarioId=actor;u.FechaActualizacion=DateTime.UtcNow;
        var membresia=new UsuarioEmpresa(id,empresaId,rol.Id){CreadoPorUsuarioId=actor};
        db.UsuarioEmpresas.Add(membresia);await db.SaveChangesAsync(ct);
        db.ConversionesIdentidadEmpresa.Add(new ConversionIdentidadEmpresa(membresia.Id,actor,DateTime.UtcNow,motivo));
        Auditar(actor,ModuloSistema.UsuariosPlataforma,AccionPermiso.AsignarRol,"Usuario",id,"Conversión expresa de identidad a empresa; autoridad global y sesiones revocadas.",new{RolId=rol.Id,GlobalesRevocados=grants.Count,MembresiaId=membresia.Id},empresaId);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return Resumen(u,rol.Id,rol.Nombre);
    }

    public async Task<List<AuditoriaPlataformaResumenDto>> AuditoriaPlataformaAsync(CancellationToken ct=default)
    {
        await ExigirAsync(ModuloSistema.AuditoriaPlataforma,AccionPermiso.Ver,ct);
        // Sólo bitácora de autoridad de plataforma; no devolver payloads privados ni hashes.
        var registros=await db.RegistrosAuditoria.AsNoTracking().Where(r=>r.AmbitoAutoridad==AmbitoAutorizacion.Plataforma && r.OrigenAutorizacion==OrigenAutorizacion.RolPlataforma)
            .OrderByDescending(r=>r.Fecha).ThenByDescending(r=>r.Id).Take(100).ToListAsync(ct);
        return registros.Select(r=>new AuditoriaPlataformaResumenDto(r.Id,r.Fecha,r.NombreUsuario,r.EmpresaId,r.Modulo.ToString(),r.Accion.ToString(),r.Resultado)).ToList();
    }

    public async Task<string> ExportarAuditoriaPlataformaAsync(CancellationToken ct=default)
    {
        await ExigirAsync(ModuloSistema.AuditoriaPlataforma,AccionPermiso.Exportar,ct);
        var filas=await AuditoriaPlataformaAsync(ct);
        static string Campo(string v)
        {
            if(v.Length>0 && ("=+-@\t\r".Contains(v[0])))v="'"+v;
            return "\""+v.Replace("\"","\"\"")+"\"";
        }
        var lineas=new List<string>{"Id,Fecha,Usuario,EmpresaId,Modulo,Accion,Resultado"};
        lineas.AddRange(filas.Select(r=>string.Join(",",new[]{r.Id.ToString(),r.Fecha.ToString("O"),Campo(r.NombreUsuario),r.EmpresaId?.ToString()??"",Campo(r.Modulo),Campo(r.Accion),Campo(r.Resultado)})));
        return string.Join("\r\n",lineas);
    }
}
