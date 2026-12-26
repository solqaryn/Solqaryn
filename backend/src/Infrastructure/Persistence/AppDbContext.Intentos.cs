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
    private bool AutoridadIntentosOcupada=>_motorEntregaCorreo||_motorProposito.HasValue||_intentoUsuario.HasValue||_intentoCuenta.HasValue||_politicaGlobal||_politicaEmpresa.HasValue;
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
        foreach(var e in ChangeTracker.Entries().Where(e=>e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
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
