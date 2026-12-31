using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Security;

namespace Solqaryn.Infrastructure.Persistence;

public partial class AppDbContext
{
    // Direct tests may instantiate a context without an application DI scope.
    // Every real HTTP request has one and must never bypass the policy.
    public bool RequierePoliticaIntentos=>_http?.HttpContext?.RequestServices is not null;
    private int? _intentoUsuario, _intentoEmpresa, _intentoCuenta, _politicaEmpresa;
    private bool _politicaGlobal, _editarPolitica;
    private bool _desbloqueoTemporal;
    private int? _desbloqueoEmpresa;
    internal void AutorizarDesbloqueoTemporal(int? empresa,int usuario)
    {
        if(usuario<=0||empresa is <=0||AutoridadIntentosOcupada||_recuperacionUsuarioId.HasValue||
            _recuperacionCuentaId.HasValue||!Database.IsRelational()||Database.CurrentTransaction is null)throw IntentoDenegado();
        if(CommercialRequestRequiresTenant)
        {
            var h=_http?.HttpContext;
            var ruta=empresa.HasValue?$"/seguridad/desbloqueo/empresa/{usuario}":$"/seguridad/desbloqueo/plataforma/{usuario}";
            if(h is null||!HttpMethods.IsPost(h.Request.Method)||h.Request.Path.Value!=ruta||
                h.User.Identity?.IsAuthenticated!=true||h.User.HasClaim(c=>c.Type=="revisionPlataforma")||
                (empresa.HasValue?AuthorizedEmpresaId!=empresa||h.User.HasClaim(c=>c.Type=="sesionPlataforma"): AuthorizedEmpresaId.HasValue||h.User.FindFirst("sesionPlataforma")?.Value!="true"))
                throw IntentoDenegado();
        }
        _desbloqueoTemporal=true;_desbloqueoEmpresa=empresa;_intentoUsuario=usuario;
    }
    internal void AutorizarDesbloqueoTemporalCliente(int empresa,int cliente,int cuenta)
    {
        if(empresa<=0||cliente<=0||cuenta<=0||AutoridadIntentosOcupada||_recuperacionUsuarioId.HasValue||
            _recuperacionCuentaId.HasValue||!Database.IsRelational()||Database.CurrentTransaction is null)throw IntentoDenegado();
        if(CommercialRequestRequiresTenant)
        {
            var h=_http?.HttpContext;
            if(h is null||!HttpMethods.IsPost(h.Request.Method)||h.Request.Path.Value!=$"/seguridad/desbloqueo/cliente/{cliente}"||
                h.User.Identity?.IsAuthenticated!=true||h.User.HasClaim(c=>c.Type=="revisionPlataforma")||
                h.User.HasClaim(c=>c.Type=="sesionPlataforma")||AuthorizedEmpresaId!=empresa)throw IntentoDenegado();
        }
        _desbloqueoTemporal=true;_desbloqueoEmpresa=empresa;_intentoEmpresa=empresa;_intentoCuenta=cuenta;
    }
    private bool AutoridadIntentosOcupada=>_verificacionEntregaDesafio.HasValue||_motorEntregaCanal||_motorProposito.HasValue||_intentoUsuario.HasValue||_intentoCuenta.HasValue||_politicaGlobal||_politicaEmpresa.HasValue;
    private static ForbiddenAccessException IntentoDenegado()=>new("Autoridad de seguridad no acreditada.");
    private bool RutaAnonimaIntentos(bool cliente)
    {
        var r=_http?.HttpContext?.Request;
        if(r is null || !HttpMethods.IsPost(r.Method) || _http?.HttpContext?.User.Identity?.IsAuthenticated==true)return false;
        var p=r.Path.Value?.TrimEnd('/');
        return cliente ? p is "/tienda/cuenta/acceso" or "/tienda/cuenta/login"
            : p is "/auth/login" or "/auth/entrada-privada/iniciar" or "/tienda/cuenta/acceso";
    }
    internal void AutorizarIntentoPersonal(int usuario)
    {
        if(usuario<=0||AutoridadIntentosOcupada||(CommercialRequestRequiresTenant&&!RutaAnonimaIntentos(false)))throw IntentoDenegado();
        _intentoUsuario=usuario;
    }
    internal void AutorizarIntentoCliente(int empresa,int cuenta)
    {
        if(empresa<=0||cuenta<=0||AutoridadIntentosOcupada||
            CommercialRequestRequiresTenant&&(!RutaAnonimaIntentos(true)||PublicStoreEmpresaId!=empresa))throw IntentoDenegado();
        _intentoEmpresa=empresa;_intentoCuenta=cuenta;
    }
    internal void AutorizarPoliticaIntentos(int? empresa,bool editar)
    {
        if(AutoridadIntentosOcupada||empresa is <=0)throw IntentoDenegado();
        if(CommercialRequestRequiresTenant)
        {
            var u=_http?.HttpContext?.User;
            if(u?.Identity?.IsAuthenticated!=true||
                (empresa.HasValue?AuthorizedEmpresaId!=empresa:AuthorizedEmpresaId.HasValue||u.FindFirst("sesionPlataforma")?.Value!="true"))throw IntentoDenegado();
        }
        _politicaGlobal=!empresa.HasValue;_politicaEmpresa=empresa;_editarPolitica=editar;
    }
    private void ConfigurarFiltrosIntentos(ModelBuilder m)
    {
        m.Entity<PoliticaIntentosGlobal>().HasQueryFilter("PoliticaIntentosPrivada",x=>!CommercialRequestRequiresTenant||_politicaGlobal||_politicaEmpresa.HasValue||_intentoUsuario.HasValue||_intentoCuenta.HasValue||_motorProposito.HasValue&&x.Proposito==_motorProposito);
        m.Entity<PoliticaIntentosEmpresa>().HasQueryFilter("PoliticaIntentosTenant",x=>!CommercialRequestRequiresTenant||
            _politicaEmpresa.HasValue&&x.EmpresaId==(int?)_politicaEmpresa||
            _intentoEmpresa.HasValue&&x.EmpresaId==(int?)_intentoEmpresa||_motorEmpresa.HasValue&&x.EmpresaId==_motorEmpresa&&x.Proposito==_motorProposito);
        m.Entity<UsuarioEstadoIntentos>().HasQueryFilter("EstadoPersonalIntentos",x=>!CommercialRequestRequiresTenant||_intentoUsuario.HasValue&&x.UsuarioId==(int?)_intentoUsuario&&x.Proposito==PropositoIntento.Login||_motorUsuario.HasValue&&x.UsuarioId==_motorUsuario&&x.Proposito==_motorProposito);
        m.Entity<CuentaClienteEstadoIntentos>().HasQueryFilter("EstadoClienteIntentos",x=>!CommercialRequestRequiresTenant||_intentoEmpresa.HasValue&&_intentoCuenta.HasValue&&x.EmpresaId==(int?)_intentoEmpresa&&x.CuentaClienteId==(int?)_intentoCuenta&&x.Proposito==PropositoIntento.Login||_motorEmpresa.HasValue&&_motorCuenta.HasValue&&x.EmpresaId==_motorEmpresa&&x.CuentaClienteId==_motorCuenta&&x.Proposito==_motorProposito);
    }
    private void ValidarEscriturasIntentos()
    {
        if(!CommercialRequestRequiresTenant)return;
        var cambios=ChangeTracker.Entries().Where(e=>e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToList();
        if(_desbloqueoTemporal&&cambios.Count!=0&&
            (cambios.Count!=2||cambios.Count(e=>e.Entity is Solqaryn.Domain.Entities.RegistroAuditoria&&e.State==EntityState.Added)!=1||
             cambios.Count(e=>e.Entity is UsuarioEstadoIntentos or CuentaClienteEstadoIntentos)!=1))
            throw IntentoDenegado();
        foreach(var e in cambios)
        {
            if(_desbloqueoTemporal)
            {
                if(e.Entity is Solqaryn.Domain.Entities.RegistroAuditoria a && e.State==EntityState.Added &&
                    ((a.ReferenciaId==_intentoUsuario&&a.Entidad==nameof(UsuarioEstadoIntentos))||
                     (a.ReferenciaId==_intentoCuenta&&a.EmpresaId==_intentoEmpresa&&a.Entidad==nameof(CuentaClienteEstadoIntentos)))&&
                    a.EmpresaId==_desbloqueoEmpresa&&a.UsuarioId is >0&&
                    a.Modulo==(_desbloqueoEmpresa.HasValue?Solqaryn.Domain.Enums.ModuloSistema.Usuarios:Solqaryn.Domain.Enums.ModuloSistema.UsuariosPlataforma)&&
                    a.Accion==Solqaryn.Domain.Enums.AccionPermiso.RestablecerContrasena)continue;
                bool titular=e.Entity switch
                {
                    UsuarioEstadoIntentos u0=>u0.UsuarioId==_intentoUsuario&&u0.Proposito==PropositoIntento.Login,
                    CuentaClienteEstadoIntentos c0=>c0.EmpresaId==_intentoEmpresa&&c0.CuentaClienteId==_intentoCuenta&&c0.Proposito==PropositoIntento.Login,
                    _=>false
                };
                if(!titular||e.State!=EntityState.Modified||
                    (int)e.Property("Fallos").CurrentValue! !=0||(int)e.Property("Ciclos").CurrentValue! !=0||
                    e.Property("InicioVentanaUtc").CurrentValue is not null||e.Property("BloqueadoHastaUtc").CurrentValue is not null||
                    e.Property("BloqueadoHastaUtc").OriginalValue is not DateTime||
                    (long)e.Property("Revision").CurrentValue! !=checked((long)e.Property("Revision").OriginalValue!+1)||
                    e.Properties.Any(p=>p.IsModified&&p.Metadata.Name is not ("Fallos" or "InicioVentanaUtc" or "BloqueadoHastaUtc" or "Ciclos" or "RevisionGlobal" or "RevisionEmpresa" or "Revision")))
                    throw IntentoDenegado();
            }
            if(e.Entity is not (PoliticaIntentosGlobal or PoliticaIntentosEmpresa or UsuarioEstadoIntentos or CuentaClienteEstadoIntentos))continue;
            if(Database.IsRelational()&&Database.CurrentTransaction is null)throw IntentoDenegado();
            bool Inmutable(string p)=>e.State==EntityState.Added||Equals(e.Property(p).OriginalValue,e.Property(p).CurrentValue);
            if(!Inmutable("Proposito"))throw IntentoDenegado();
            switch(e.Entity)
            {
                case PoliticaIntentosGlobal when !_politicaGlobal||!_editarPolitica||e.State is not EntityState.Modified:
                case PoliticaIntentosEmpresa p when !_editarPolitica||p.EmpresaId!=_politicaEmpresa||!Inmutable("EmpresaId"):
                case UsuarioEstadoIntentos u when !(u.UsuarioId==_intentoUsuario&&u.Proposito==PropositoIntento.Login||u.UsuarioId==_motorUsuario&&u.Proposito==_motorProposito)||!Inmutable("UsuarioId")||e.State==EntityState.Deleted:
                case CuentaClienteEstadoIntentos c when !(c.EmpresaId==_intentoEmpresa&&c.CuentaClienteId==_intentoCuenta&&c.Proposito==PropositoIntento.Login||c.EmpresaId==_motorEmpresa&&c.CuentaClienteId==_motorCuenta&&c.Proposito==_motorProposito)||!Inmutable("EmpresaId")||!Inmutable("CuentaClienteId")||e.State==EntityState.Deleted:
                    throw IntentoDenegado();
            }
        }
    }
}
