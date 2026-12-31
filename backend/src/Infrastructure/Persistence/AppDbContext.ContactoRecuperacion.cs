using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Infrastructure.Persistence;

// exclusivamente tras validar identidad/sesión y titularidad; nunca un ID cliente.
public partial class AppDbContext
{
    private int? _recuperacionUsuarioId;
    private int? _recuperacionEmpresaId;
    private int? _recuperacionCuentaId;
    private int? _recuperacionSesionId;

    internal void AutorizarContactoPersonal(int usuarioId)
    {
        if(_motorEntregaCanal || _motorProposito.HasValue || usuarioId<=0 || _http?.HttpContext?.User.Identity?.IsAuthenticated!=true ||
           _http.HttpContext.User.FindFirst("id")?.Value!=usuarioId.ToString(System.Globalization.CultureInfo.InvariantCulture) ||
           _recuperacionCuentaId.HasValue ||
           (_recuperacionUsuarioId.HasValue && _recuperacionUsuarioId!=usuarioId))
            throw new ForbiddenAccessException("Identidad de recuperación no autorizada.");
        _recuperacionUsuarioId=usuarioId;
    }
    internal void AutorizarContactoCliente(int empresaId,int cuentaId,int sesionId)
    {
        if(_motorEntregaCanal || _motorProposito.HasValue || empresaId<=0 || cuentaId<=0 || sesionId<=0 || _recuperacionUsuarioId.HasValue ||
           PublicStoreEmpresaId!=empresaId || LeerEmpresaVerificada(PublicStoreRegistryTenantItemKey)!=empresaId ||
           (_recuperacionCuentaId.HasValue &&
            (_recuperacionEmpresaId!=empresaId || _recuperacionCuentaId!=cuentaId || _recuperacionSesionId!=sesionId)))
            throw new ForbiddenAccessException("Identidad de recuperación no autorizada.");
        _recuperacionEmpresaId=empresaId;
        _recuperacionCuentaId=cuentaId;
        _recuperacionSesionId=sesionId;
    }

    private void ConfigurarFiltrosRecuperacion(ModelBuilder modelBuilder)
    {
        // Auto-gestión únicamente: todavía no existe autoridad de lectura del trabajador.
        modelBuilder.Entity<VerificacionContactoCorreoOutbox>().HasQueryFilter("VerificacionContactoCorreoPropia",x=>
            _recuperacionUsuarioId.HasValue&&x.UsuarioId==_recuperacionUsuarioId&&x.EmpresaId==null&&x.CuentaClienteId==null||
            _recuperacionEmpresaId.HasValue&&_recuperacionCuentaId.HasValue&&x.UsuarioId==null&&
                x.EmpresaId==_recuperacionEmpresaId&&x.CuentaClienteId==_recuperacionCuentaId);
        modelBuilder.Entity<TiendaCuentaCliente>().HasAlternateKey(x=>new{x.EmpresaId,x.Id}).HasName("AK_TiendaCuenta_Recuperacion");
        modelBuilder.Entity<TiendaSesionCliente>().HasAlternateKey(x=>new{x.CuentaClienteId,x.Id}).HasName("AK_TiendaSesion_Recuperacion");
        modelBuilder.Entity<UsuarioContactoRecuperacion>().HasAlternateKey(x=>new{x.UsuarioId,x.Id}).HasName("AK_UContacto_Usuario");
        modelBuilder.Entity<CuentaClienteContactoRecuperacion>().HasAlternateKey(x=>new{x.EmpresaId,x.CuentaClienteId,x.Id}).HasName("AK_CContacto_Cuenta");
        modelBuilder.Entity<UsuarioContactoRecuperacion>().HasQueryFilter("ContactoPropio",
            x=>!CommercialRequestRequiresTenant||_recuperacionUsuarioId.HasValue&&x.UsuarioId==_recuperacionUsuarioId||
                _motorUsuario.HasValue&&x.UsuarioId==_motorUsuario&&x.Canal==_motorCanal&&x.Proposito==PropositoContactoRecuperacion.RecuperarContrasena);
        modelBuilder.Entity<UsuarioDesafioContacto>().HasQueryFilter("DesafioPropio",
            x=>!CommercialRequestRequiresTenant||_recuperacionUsuarioId.HasValue&&x.UsuarioId==_recuperacionUsuarioId);
        modelBuilder.Entity<CuentaClienteContactoRecuperacion>().HasQueryFilter("ContactoClientePropio",
            x=>!CommercialRequestRequiresTenant||_recuperacionEmpresaId.HasValue&&_recuperacionCuentaId.HasValue&&
                x.EmpresaId==_recuperacionEmpresaId&&x.CuentaClienteId==_recuperacionCuentaId||
                _motorEmpresa.HasValue&&_motorCuenta.HasValue&&x.EmpresaId==_motorEmpresa&&x.CuentaClienteId==_motorCuenta&&x.Canal==_motorCanal&&x.Proposito==PropositoContactoRecuperacion.RecuperarContrasena);
        modelBuilder.Entity<CuentaClienteDesafioContacto>().HasQueryFilter("DesafioClientePropio",
            x=>!CommercialRequestRequiresTenant||_recuperacionEmpresaId.HasValue&&_recuperacionCuentaId.HasValue&&
                x.EmpresaId==_recuperacionEmpresaId&&x.CuentaClienteId==_recuperacionCuentaId);
    }
    private void ValidarEscriturasContactoRecuperacion()
    {
        ValidarEscriturasEntregaVerificacionContacto();
        if(!CommercialRequestRequiresTenant)return;
        foreach(var e in ChangeTracker.Entries().Where(x=>x.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            if(e.Entity is RegistroAuditoria r && r.OrigenAutorizacion is OrigenAutorizacion.AutogestionPersonal or OrigenAutorizacion.CuentaCliente)
            {
                bool personal=r.OrigenAutorizacion==OrigenAutorizacion.AutogestionPersonal;
                bool propio=personal?_recuperacionUsuarioId.HasValue&&r.UsuarioId==_recuperacionUsuarioId&&r.EmpresaId is null&&r.ReferenciaId==_recuperacionUsuarioId&&r.AmbitoAutoridad==AmbitoAutorizacion.Plataforma
                    :_recuperacionEmpresaId.HasValue&&_recuperacionCuentaId.HasValue&&r.UsuarioId is null&&r.EmpresaId==_recuperacionEmpresaId&&r.ReferenciaId==_recuperacionCuentaId&&r.AmbitoAutoridad==AmbitoAutorizacion.Empresa;
                if(!propio||e.State!=EntityState.Added||r.Entidad!="ContactoRecuperacion"||
                    r.ValoresAnteriores is not null||r.ValoresNuevos is not null||r.Motivo is not null||r.Error is not null||r.Ip is not null||r.UserAgent is not null||
                    Database.IsRelational()&&Database.CurrentTransaction is null)
                    throw new ForbiddenAccessException("Evento de recuperación no autorizado.");
            }
            bool protegido=e.Entity is UsuarioContactoRecuperacion or UsuarioDesafioContacto or
                CuentaClienteContactoRecuperacion or CuentaClienteDesafioContacto;
            if(!protegido)continue;
            if(_motorEntregaCanal||_motorProposito.HasValue)throw new ForbiddenAccessException("Motor no autoriza editar contacto.");
            if(Database.CurrentTransaction is null && Database.IsRelational())
                throw new InvalidOperationException("La edición de recuperación requiere transacción.");
            bool Inmutable(string p)=>e.State==EntityState.Added||Equals(e.Property(p).OriginalValue,e.Property(p).CurrentValue);
            switch(e.Entity)
            {
                case UsuarioContactoRecuperacion u when _recuperacionUsuarioId!=u.UsuarioId || !Inmutable("UsuarioId") || !Inmutable("Canal") || !Inmutable("Proposito"):
                case UsuarioDesafioContacto d when _recuperacionUsuarioId!=d.UsuarioId || !Inmutable("UsuarioId") || !Inmutable("VersionSesion") || !Inmutable("Canal") || !Inmutable("Proposito"):
                case CuentaClienteContactoRecuperacion c when _recuperacionEmpresaId!=c.EmpresaId || _recuperacionCuentaId!=c.CuentaClienteId || !Inmutable("EmpresaId") || !Inmutable("CuentaClienteId") || !Inmutable("Canal") || !Inmutable("Proposito"):
                case CuentaClienteDesafioContacto t when _recuperacionEmpresaId!=t.EmpresaId || _recuperacionCuentaId!=t.CuentaClienteId ||
                    (e.State==EntityState.Added&&_recuperacionSesionId!=t.SesionClienteId) || !Inmutable("EmpresaId") || !Inmutable("CuentaClienteId") || !Inmutable("SesionClienteId") || !Inmutable("Canal") || !Inmutable("Proposito"):
                    throw new ForbiddenAccessException("Propietario de recuperación no autorizado.");
            }
        }
    }

    private void ValidarEscriturasEntregaVerificacionContacto()
    {
        foreach(var e in ChangeTracker.Entries<VerificacionContactoCorreoOutbox>().Where(x=>x.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            var o=e.Entity;
            var personal=_recuperacionUsuarioId.HasValue&&o.UsuarioId==_recuperacionUsuarioId&&o.EmpresaId is null&&o.CuentaClienteId is null;
            var cliente=_recuperacionEmpresaId.HasValue&&_recuperacionCuentaId.HasValue&&o.UsuarioId is null&&o.EmpresaId==_recuperacionEmpresaId&&o.CuentaClienteId==_recuperacionCuentaId;
            if(!(personal||cliente)||_motorEntregaCanal||_motorProposito.HasValue||_http?.HttpContext is null||
                Database.CurrentTransaction is null||e.State==EntityState.Deleted)
                throw new ForbiddenAccessException("Entrega de verificación fuera de autoridad.");
            var desafio=ChangeTracker.Entries().SingleOrDefault(x=>x.Entity is IDesafioContactoRecuperacion d&&d.Id==o.DesafioId&&
              (personal&&d is UsuarioDesafioContacto u&&u.UsuarioId==o.UsuarioId||
               cliente&&d is CuentaClienteDesafioContacto c&&c.EmpresaId==o.EmpresaId&&c.CuentaClienteId==o.CuentaClienteId));
            if(desafio?.Entity is not IDesafioContactoRecuperacion d||d.Canal!=CanalContactoRecuperacion.Correo)
                throw new ForbiddenAccessException("Desafío de verificación no acreditado.");
            if(e.State==EntityState.Added)
            {
                if(desafio.State!=EntityState.Added||o.Estado!=EstadoEntregaRecuperacion.Pendiente||o.Intentos!=0||
                    o.Revision!=1||o.LeaseId.HasValue||o.LeaseHastaUtc.HasValue||!o.CoincideActivo(d,o.NoAntesUtc))
                    throw new ForbiddenAccessException("Alta de entrega de verificación inválida.");
                continue;
            }
            bool Inmutable(string p)=>Equals(e.Property(p).OriginalValue,e.Property(p).CurrentValue);
            var anterior=(EstadoEntregaRecuperacion)e.Property(nameof(o.Estado)).OriginalValue!;
            if(!Inmutable(nameof(o.DesafioId))||!Inmutable(nameof(o.UsuarioId))||
               !Inmutable(nameof(o.EmpresaId))||!Inmutable(nameof(o.CuentaClienteId))||
               !Inmutable(nameof(o.ExpiraUtc))||!Inmutable(nameof(o.NoAntesUtc))||!Inmutable(nameof(o.Intentos))||
               e.Properties.Any(p=>p.IsModified&&p.Metadata.Name is not ("Estado" or "Revision" or "CerradoUtc" or "LeaseId" or "LeaseHastaUtc" or "ClaveVersion" or "Nonce" or "Cifrado" or "Tag"))||
               anterior is not (EstadoEntregaRecuperacion.Pendiente or EstadoEntregaRecuperacion.Adjudicada)||
               o.Revision!=checked((long)e.Property(nameof(o.Revision)).OriginalValue!+1)||
               d.Estado==EstadoDesafioContacto.Pendiente||o.Estado!=EstadoEntregaRecuperacion.Cancelada||
               o.CerradoUtc is null||o.LeaseId.HasValue||o.LeaseHastaUtc.HasValue||o.ClaveVersion.HasValue||
               o.Nonce is not null||o.Cifrado is not null||o.Tag is not null)
                throw new ForbiddenAccessException("Cancelación de entrega de verificación inválida.");
        }
    }

}
