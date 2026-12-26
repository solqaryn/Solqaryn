// AUTH-03: candidato local, pendiente de validación causal en QA.
// claves ni passwords durante la resolución inicial. Devuelve sólo IDs.
using System.Net.Mail;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;
internal sealed record PropietarioRecuperacion(int? UsuarioId,int? EmpresaId,int? CuentaClienteId);
internal sealed class ResolverPropietarioRecuperacion(AppDbContext db,
    ResolverRutaRecuperacion rutas)
{
    public static string? NormalizarIdentificador(string? valor)
    {
        var s=valor?.Trim().ToLowerInvariant();
        return string.IsNullOrWhiteSpace(s)||s.Length>150||s.Any(char.IsControl)?null:s;
    }
    private static string? Correo(string s)
    {
        try{return string.Equals(new MailAddress(s).Address,s,StringComparison.OrdinalIgnoreCase)?s:null;}
        catch(FormatException){return null;}
    }
    public async Task<PropietarioRecuperacion?> BuscarAsync(ContextoRutaRecuperacion ruta,string identificador,CancellationToken ct)
    {
        if(identificador!=NormalizarIdentificador(identificador))return null;
        if(ruta.Origen==OrigenRecuperacion.Plataforma)
        {
            var ids=await db.Usuarios.AsNoTracking().Where(u=>!u.Eliminado&&u.NombreUsuario.ToLower()==identificador)
                .Select(u=>u.Id).Take(2).ToListAsync(ct);
            return ids.Count==1?new(ids[0],null,null):null;
        }
        // Conserva la misma regla de colisión de AccesoEmpresaPublicaService,
        // incluyendo membresía inactiva. No preferir una identidad por descarte.
        var idsPersonal=await (from m in db.UsuarioEmpresas.AsNoTracking()
            join u in db.Usuarios.AsNoTracking() on m.UsuarioId equals u.Id
            where m.EmpresaId==ruta.EmpresaEntrada&&!u.Eliminado&&u.NombreUsuario.ToLower()==identificador
            select u.Id).Take(2).ToListAsync(ct);
        var correo=Correo(identificador);
        var idsClientes=correo is null?new List<int>():await db.TiendaCuentasCliente.AsNoTracking()
            .Where(c=>c.EmpresaId==ruta.EmpresaEntrada&&c.CorreoNormalizado==correo).Select(c=>c.Id).Take(2).ToListAsync(ct);
        if(idsPersonal.Count+idsClientes.Count!=1)return null;
        if(idsPersonal.Count==1)return new(idsPersonal[0],null,null);
        return ruta.Origen==OrigenRecuperacion.Publica?new(null,ruta.EmpresaEntrada,idsClientes[0]):null;
    }

    // Invocar después del lock SELECT ... FOR UPDATE del propietario. Para
    // confirmar, repetir también la detección de colisiones con el identificador
    // leído de la identidad actual (no el recibido en request).
    public Task<bool> AutoridadPersonalAsync(ContextoRutaRecuperacion ruta,Usuario u,CancellationToken ct)
        =>AutoridadPersonalDatosAsync(ruta,u.Id,u.NombreUsuario,u.Activo,u.Bloqueado,u.Eliminado,ct);
    // El proceso de correo proyecta sólo estos atributos, nunca PasswordHash.
    internal async Task<bool> AutoridadPersonalDatosAsync(ContextoRutaRecuperacion ruta,int id,string nombre,
        bool activo,bool bloqueado,bool eliminado,CancellationToken ct)
    {
        if(!activo||bloqueado||eliminado||!await rutas.SigueVigenteAsync(ruta,true,ct))return false;
        if((await BuscarAsync(ruta,nombre.Trim().ToLowerInvariant(),ct))?.UsuarioId!=id)return false;
        if(ruta.EmpresaEntrada>0)
            return await UsuarioScopeService.ContextosTenantValidos(db,id,ruta.EmpresaEntrada).AnyAsync(ct);
        return await UsuarioScopeService.GrantsPlataformaVigentes(db,id).AnyAsync(ct);
    }
    public async Task<bool> AutoridadClienteAsync(ContextoRutaRecuperacion ruta,TiendaCuentaCliente c,CancellationToken ct)
    {
        return c.Activa&&c.EmpresaId==ruta.EmpresaEntrada&&await rutas.SigueVigenteAsync(ruta,false,ct)&&
            await db.Clientes.AnyAsync(x=>x.Id==c.ClienteId&&x.Activo,ct)&&
            (await BuscarAsync(ruta,c.CorreoNormalizado,ct)) is { } p&&p.EmpresaId==c.EmpresaId&&p.CuentaClienteId==c.Id;
    }
}
