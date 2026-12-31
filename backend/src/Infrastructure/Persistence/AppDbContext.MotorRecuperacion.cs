// AUTH-03: candidato local, pendiente de validación causal en QA.
// Extender ganchos existentes ConfigurarFiltros/ValidarEscrituras sólo cuando
// la resolución real del dueño, la transacción y los endpoints estén implementados.
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Security;

namespace Solqaryn.Infrastructure.Persistence;
public partial class AppDbContext
{
    private int? _motorUsuario, _motorEmpresa, _motorCuenta, _motorEntrada;
    private Guid? _motorDesafio, _motorConsumoSesion;
    private bool _motorEntregaCanal;
    private CanalContactoRecuperacion? _motorCanal;
    private PropositoIntento? _motorProposito;

    private static ForbiddenAccessException MotorDenegado()=>new("Autoridad de recuperación no acreditada.");
    // No devuelve permisos ni altera CommercialRead/WriteEmpresaId. El dueño debe
    // haber sido resuelto por identificador/desafío, ruta real y lock parametrizado.
    internal void AutorizarMotorRecuperacion(int? usuario,int? empresa,int? cuenta,int entrada,
        CanalContactoRecuperacion canal,PropositoIntento proposito,Guid referencia,Guid? consumo=null)
    {
        bool cliente=cuenta.HasValue;
        if(_motorEntregaCanal||_motorProposito.HasValue||AutoridadIntentosOcupada||
            _recuperacionUsuarioId.HasValue||_recuperacionCuentaId.HasValue||
            !Enum.IsDefined(canal)||referencia==Guid.Empty||entrada<0||consumo==Guid.Empty||consumo.HasValue&&proposito!=PropositoIntento.ComprobanteRecuperacion||
            (proposito is not (PropositoIntento.SolicitudRecuperacion or PropositoIntento.ComprobanteRecuperacion))||
            (cliente?(usuario.HasValue||empresa is not >0||cuenta is not >0||entrada!=empresa): (usuario is not >0||empresa.HasValue))||
            (Database.IsRelational()&&Database.CurrentTransaction is null))
            throw MotorDenegado();
        if(CommercialRequestRequiresTenant)
        {
            var h=_http?.HttpContext;
            if(h is null||!HttpMethods.IsPost(h.Request.Method)||h.User.Identity?.IsAuthenticated==true||AuthorizedEmpresaId.HasValue)
                throw MotorDenegado();
            string? ruta=h.Request.Path.Value;
            bool solicitud=proposito==PropositoIntento.SolicitudRecuperacion;
            string operacion=consumo.HasValue?"restablecer":solicitud?"solicitar":"confirmar";
            string publica="/tienda/cuenta/recuperacion/"+operacion;
            string principal="/auth/recuperacion/"+operacion;
            string privada="/auth/entrada-privada/recuperacion/"+operacion;
            if(ruta==publica)
            {
                if(entrada<=0||PublicStoreEmpresaId!=entrada||LeerEmpresaVerificada(PublicStoreRegistryTenantItemKey)!=entrada)
                    throw MotorDenegado();
            }
            else if(cliente||!(entrada==0&&ruta==principal||entrada>0&&ruta==privada))
                throw MotorDenegado();
            // Para entrada privada el service debe acreditar registro, modalidad
            // y membresía bajo lock. No leer empresa del body ni inferir la ruta.
        }
        _motorUsuario=usuario;_motorEmpresa=empresa;_motorCuenta=cuenta;_motorEntrada=entrada;
        _motorCanal=canal;_motorProposito=proposito;
        _motorDesafio=referencia;_motorConsumoSesion=consumo;
    }

    internal void AutorizarConsumoRecuperacion(int? usuario,int? empresa,int? cuenta,int entrada,
        CanalContactoRecuperacion canal,Guid desafio,Guid sesion)
        =>AutorizarMotorRecuperacion(usuario,empresa,cuenta,entrada,canal,PropositoIntento.ComprobanteRecuperacion,desafio,sesion);

    // Autoridad de proceso sin HTTP: el servicio obtiene la pista estrecha por
    // consulta parametrizada y adquiere el lock real del titular antes de llamar.
    // Exigir contexto DI con guardas activas y transacción relacional; nunca
    // fabricar un HttpContext ni asignar autorización comercial.
    internal bool ProcesoEntregaRecuperacionAcreditable => CommercialRequestRequiresTenant && _http?.HttpContext is null && Database.IsRelational() && Database.CurrentTransaction is not null && !AutoridadIntentosOcupada && !_recuperacionUsuarioId.HasValue && !_recuperacionCuentaId.HasValue;

    internal bool EntregaRecuperacionEmpresaAutorizada(int empresa,CanalContactoRecuperacion canal)=>_motorEntregaCanal&&_motorCanal==canal&&_motorEmpresa==empresa&&_motorCuenta.HasValue&&_http?.HttpContext is null&&Database.CurrentTransaction is not null;

    internal void AutorizarEntregaCorreo(int? usuario,int? empresa,int? cuenta,int entrada,Guid referencia)
        =>AutorizarEntregaCanal(usuario,empresa,cuenta,entrada,referencia,CanalContactoRecuperacion.Correo);
    internal void AutorizarEntregaWhatsApp(int? usuario,int? empresa,int? cuenta,int entrada,Guid referencia)
        =>AutorizarEntregaCanal(usuario,empresa,cuenta,entrada,referencia,CanalContactoRecuperacion.WhatsApp);

    internal void AutorizarEntregaSms(int? usuario,int? empresa,int? cuenta,int entrada,Guid referencia)
        =>AutorizarEntregaCanal(usuario,empresa,cuenta,entrada,referencia,CanalContactoRecuperacion.Sms);

    private void AutorizarEntregaCanal(int? usuario,int? empresa,int? cuenta,int entrada,Guid referencia,CanalContactoRecuperacion canal)
    {
        bool cliente=cuenta.HasValue;
        if(!CommercialRequestRequiresTenant||_http?.HttpContext is not null||
            !Database.IsRelational()||Database.CurrentTransaction is null||
            _motorEntregaCanal||AutoridadIntentosOcupada||
            _recuperacionUsuarioId.HasValue||_recuperacionCuentaId.HasValue||
            entrada<0||referencia==Guid.Empty||canal is not (CanalContactoRecuperacion.Correo or CanalContactoRecuperacion.WhatsApp or CanalContactoRecuperacion.Sms)||
            (cliente?(usuario.HasValue||empresa is not >0||cuenta is not >0||entrada!=empresa):
                (usuario is not >0||empresa.HasValue)))
            throw MotorDenegado();
        _motorEntregaCanal=true;_motorUsuario=usuario;_motorEmpresa=empresa;
        _motorCuenta=cuenta;_motorEntrada=entrada;
        _motorCanal=canal;_motorDesafio=referencia;
    }

    private void ValidarEscrituraEntregaCanal()
    {
        if(!_motorEntregaCanal)return;
        if(_http?.HttpContext is not null||Database.CurrentTransaction is null)throw MotorDenegado();
        foreach(var e in ChangeTracker.Entries().Where(x=>x.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            if(e.State!=EntityState.Modified||e.Entity is not IRecuperacionOutbox o||o.DesafioId!=_motorDesafio)
                throw MotorDenegado();
            bool Inmutable(string p)=>Equals(e.Property(p).OriginalValue,e.Property(p).CurrentValue);
            bool propio=e.Entity switch
            {
                UsuarioRecuperacionOutbox u=>u.UsuarioId==_motorUsuario&&Inmutable("UsuarioId"),
                CuentaClienteRecuperacionOutbox c=>c.EmpresaId==_motorEmpresa&&c.CuentaClienteId==_motorCuenta&&Inmutable("EmpresaId")&&Inmutable("CuentaClienteId"),
                _=>false
            };
            if(!propio||!Inmutable("DesafioId")||!Inmutable("ExpiraUtc")||
                o.Revision!=checked((long)e.Property("Revision").OriginalValue!+1)||
                e.Properties.Where(p=>p.IsModified).Any(p=>p.Metadata.Name is not
                    ("Estado" or "Revision" or "Intentos" or "LeaseId" or "LeaseHastaUtc" or "NoAntesUtc" or "CerradoUtc" or "ClaveVersion" or "Nonce" or "Cifrado" or "Tag")))
                throw MotorDenegado();
            var anterior=(EstadoEntregaRecuperacion)e.Property("Estado").OriginalValue!;
            var intentos=(int)e.Property("Intentos").OriginalValue!;
            bool antesActivo=anterior is EstadoEntregaRecuperacion.Pendiente or EstadoEntregaRecuperacion.Adjudicada;
            bool terminal=o.Estado is EstadoEntregaRecuperacion.Entregada or EstadoEntregaRecuperacion.Cancelada or EstadoEntregaRecuperacion.FalloTerminal;
            bool cifradoIgual=Inmutable("ClaveVersion")&&new[]{"Nonce","Cifrado","Tag"}.All(n=>
                e.Property(n).OriginalValue is byte[] a&&e.Property(n).CurrentValue is byte[] b&&a.AsSpan().SequenceEqual(b));
            bool legal=antesActivo&&(terminal
                ? o.Intentos==intentos&&o.CerradoUtc.HasValue&&o.LeaseId is null&&o.LeaseHastaUtc is null&&
                    o.ClaveVersion is null&&o.Nonce is null&&o.Cifrado is null&&o.Tag is null&&
                    (o.Estado!=EstadoEntregaRecuperacion.Entregada||anterior==EstadoEntregaRecuperacion.Adjudicada)
                : cifradoIgual&&o.CerradoUtc is null&&(o.Estado==EstadoEntregaRecuperacion.Adjudicada&&
                    o.Intentos==intentos+1&&o.LeaseId.HasValue&&o.LeaseId!=Guid.Empty&&o.LeaseHastaUtc.HasValue&&o.LeaseHastaUtc<=o.ExpiraUtc||
                    o.Estado==EstadoEntregaRecuperacion.Pendiente&&anterior==EstadoEntregaRecuperacion.Adjudicada&&
                    o.Intentos==intentos&&o.LeaseId is null&&o.LeaseHastaUtc is null&&o.NoAntesUtc<o.ExpiraUtc));
            if(!legal)throw MotorDenegado();
        }
    }

    private void ConfigurarFiltrosMotorRecuperacion(ModelBuilder m)
    {
        // En solicitud se necesita el desafío activo del dueño para cerrar una
        // emisión previa, incluso de otra ruta legítima del mismo dueño.
        // En comprobación sólo se permite la referencia seleccionada.
        m.Entity<UsuarioRecuperacionDesafio>().HasQueryFilter("MotorDesafioPropio",x=>
          !CommercialRequestRequiresTenant||_motorUsuario.HasValue&&x.UsuarioId==_motorUsuario&&
          (_motorProposito==PropositoIntento.SolicitudRecuperacion||x.Id==_motorDesafio&&x.EmpresaEntradaId==_motorEntrada&&x.Canal==_motorCanal));
        m.Entity<CuentaClienteRecuperacionDesafio>().HasQueryFilter("MotorDesafioCuenta",x=>
          !CommercialRequestRequiresTenant||_motorEmpresa.HasValue&&_motorCuenta.HasValue&&x.EmpresaId==_motorEmpresa&&x.CuentaClienteId==_motorCuenta&&
          (_motorProposito==PropositoIntento.SolicitudRecuperacion||x.Id==_motorDesafio&&x.EmpresaEntradaId==_motorEntrada&&x.Canal==_motorCanal));
        m.Entity<UsuarioRecuperacionOutbox>().HasQueryFilter("MotorEntregaPropia",x=>
          !CommercialRequestRequiresTenant||_motorUsuario.HasValue&&x.UsuarioId==_motorUsuario&&
          (_motorProposito==PropositoIntento.SolicitudRecuperacion||x.DesafioId==_motorDesafio));
        m.Entity<CuentaClienteRecuperacionOutbox>().HasQueryFilter("MotorEntregaCuenta",x=>
          !CommercialRequestRequiresTenant||_motorEmpresa.HasValue&&_motorCuenta.HasValue&&x.EmpresaId==_motorEmpresa&&x.CuentaClienteId==_motorCuenta&&
          (_motorProposito==PropositoIntento.SolicitudRecuperacion||x.DesafioId==_motorDesafio));
        m.Entity<UsuarioRecuperacionSesion>().HasQueryFilter("MotorSesionPropia",x=>
          !CommercialRequestRequiresTenant||_motorProposito==PropositoIntento.ComprobanteRecuperacion&&_motorUsuario.HasValue&&x.UsuarioId==_motorUsuario&&x.DesafioId==_motorDesafio&&(!_motorConsumoSesion.HasValue||x.Id==_motorConsumoSesion));
        m.Entity<CuentaClienteRecuperacionSesion>().HasQueryFilter("MotorSesionCuenta",x=>
          !CommercialRequestRequiresTenant||_motorProposito==PropositoIntento.ComprobanteRecuperacion&&_motorEmpresa.HasValue&&_motorCuenta.HasValue&&x.EmpresaId==_motorEmpresa&&x.CuentaClienteId==_motorCuenta&&x.DesafioId==_motorDesafio&&(!_motorConsumoSesion.HasValue||x.Id==_motorConsumoSesion));
    }

    // La autoridad de consumo sólo permite el par sesión/credencial exacto,
    // revocaciones de sesiones de la misma cuenta y un evento neutro de auditoría.
    // No permite crear desafíos, borrar datos, cambiar perfiles o modificar permisos.
    private void ValidarEscrituraConsumoRecuperacion()
    {
        if(!_motorConsumoSesion.HasValue||Database.CurrentTransaction is null)throw MotorDenegado();
        int credenciales=0,sesiones=0,auditorias=0;
        long anteriorCredencial=0,revisionSesion=0;
        foreach(var e in ChangeTracker.Entries().Where(x=>x.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            bool Solo(params string[] campos)=>e.Properties.Where(p=>p.IsModified).All(p=>campos.Contains(p.Metadata.Name));
            bool Iguales(string campo)=>Equals(e.Property(campo).OriginalValue,e.Property(campo).CurrentValue);
            if(e.Entity is RegistroAuditoria a)
            {
                bool propio=_motorUsuario.HasValue?a.UsuarioId==_motorUsuario&&a.EmpresaId is null&&a.ReferenciaId==_motorUsuario&&a.AmbitoAutoridad==AmbitoAutorizacion.Plataforma:
                    a.UsuarioId is null&&a.EmpresaId==_motorEmpresa&&a.ReferenciaId==_motorCuenta&&a.AmbitoAutoridad==AmbitoAutorizacion.Empresa;
                if(!propio||e.State!=EntityState.Added||a.OrigenAutorizacion!=OrigenAutorizacion.MotorRecuperacion||a.Entidad!="MotorRecuperacion"||a.NombreUsuario!=""||
                    a.Descripcion!="Contraseña restablecida mediante recuperación."||a.Resultado!="Exito"||a.ValoresAnteriores is not null||a.ValoresNuevos is not null||
                    a.Ip is not null||a.UserAgent is not null||a.Motivo is not null||a.Error is not null||a.CorrelationId is not null)throw MotorDenegado();
                auditorias++;continue;
            }
            if(e.State!=EntityState.Modified)throw MotorDenegado();
            switch(e.Entity)
            {
                case Usuario u when _motorUsuario.HasValue&&u.Id==_motorUsuario:
                    anteriorCredencial=(int)e.Property("VersionSesion").OriginalValue!;
                    if(!Solo("PasswordHash","VersionSesion")||!Iguales("Id")||!e.Property("PasswordHash").IsModified||
                        u.VersionSesion!=checked(anteriorCredencial+1)||string.IsNullOrEmpty(u.PasswordHash))throw MotorDenegado();
                    credenciales++;break;
                case TiendaCuentaCliente c when _motorCuenta.HasValue&&c.Id==_motorCuenta&&c.EmpresaId==_motorEmpresa:
                    anteriorCredencial=(long)e.Property("VersionCredencial").OriginalValue!;
                    if(!Solo("PasswordHash","VersionCredencial")||!Iguales("Id")||!Iguales("EmpresaId")||!e.Property("PasswordHash").IsModified||
                        c.VersionCredencial!=checked(anteriorCredencial+1)||string.IsNullOrEmpty(c.PasswordHash))throw MotorDenegado();
                    credenciales++;break;
                case IRecuperacionSesion s:
                    bool propia=e.Entity switch
                    {
                        UsuarioRecuperacionSesion u=>u.UsuarioId==_motorUsuario&&Iguales("UsuarioId"),
                        CuentaClienteRecuperacionSesion c=>c.EmpresaId==_motorEmpresa&&c.CuentaClienteId==_motorCuenta&&Iguales("EmpresaId")&&Iguales("CuentaClienteId"),
                        _=>false
                    };
                    if(!propia||!Solo("Estado","Revision","CerradaUtc","ClaveVersion","TokenHmac")||s.Id!=_motorConsumoSesion||s.DesafioId!=_motorDesafio||
                        e.Property("Estado").OriginalValue is not EstadoSesionRecuperacion.Pendiente||s.Estado!=EstadoSesionRecuperacion.Consumida||
                        s.Revision!=checked((long)e.Property("Revision").OriginalValue!+1)||s.CerradaUtc is null||s.CerradaUtc<s.EmitidaUtc||s.CerradaUtc>=s.ExpiraUtc||
                        s.ClaveVersion is not null||s.TokenHmac is not null)throw MotorDenegado();
                    revisionSesion=s.RevisionCredencial;sesiones++;break;
                case TiendaSesionCliente sesion when _motorCuenta.HasValue&&sesion.CuentaClienteId==_motorCuenta:
                    if(!Solo("RevocadaUtc")||!Iguales("Id")||!Iguales("CuentaClienteId")||e.Property("RevocadaUtc").OriginalValue is not null||sesion.RevocadaUtc is null)throw MotorDenegado();
                    break;
                default:throw MotorDenegado();
            }
        }
        if(credenciales!=1||sesiones!=1||auditorias!=1||anteriorCredencial!=revisionSesion)throw MotorDenegado();
    }

    private void ValidarEscriturasMotorRecuperacion()
    {
        if(!CommercialRequestRequiresTenant)return;
        if(_motorEntregaCanal){ValidarEscrituraEntregaCanal();return;}
        if(_motorConsumoSesion.HasValue){ValidarEscrituraConsumoRecuperacion();return;}
        bool solicitud=_motorProposito==PropositoIntento.SolicitudRecuperacion;
        bool comprobacion=_motorProposito==PropositoIntento.ComprobanteRecuperacion;
        foreach(var e in ChangeTracker.Entries().Where(x=>x.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            if(e.Entity is TiendaCuentaCliente&&e.State==EntityState.Modified)
            {
                bool cambiaClave=e.Property("PasswordHash").IsModified;
                long antes=(long)e.Property("VersionCredencial").OriginalValue!;
                long despues=(long)e.Property("VersionCredencial").CurrentValue!;
                if(cambiaClave?despues!=checked(antes+1):despues!=antes)
                    throw MotorDenegado();
            }
            if(e.Entity is RegistroAuditoria audit&&(audit.OrigenAutorizacion==OrigenAutorizacion.MotorRecuperacion||e.State!=EntityState.Added&&e.Property("OrigenAutorizacion").OriginalValue is OrigenAutorizacion.MotorRecuperacion))
            {
                bool propio=_motorUsuario.HasValue?audit.UsuarioId==_motorUsuario&&audit.EmpresaId is null&&audit.ReferenciaId==_motorUsuario&&audit.AmbitoAutoridad==AmbitoAutorizacion.Plataforma
                    :_motorEmpresa.HasValue&&_motorCuenta.HasValue&&audit.UsuarioId is null&&audit.EmpresaId==_motorEmpresa&&audit.ReferenciaId==_motorCuenta&&audit.AmbitoAutoridad==AmbitoAutorizacion.Empresa;
                if(!propio||!(solicitud||comprobacion)||e.State!=EntityState.Added||audit.Entidad!="MotorRecuperacion"||
                    audit.NombreUsuario!=""||audit.Descripcion is not ("Solicitud de recuperación registrada." or "Comprobante de recuperación rechazado." or "Sesión restringida de recuperación emitida.")||
                    audit.Resultado is not ("Exito" or "Rechazado")||audit.ValoresAnteriores is not null||audit.ValoresNuevos is not null||audit.Ip is not null||audit.UserAgent is not null||
                    audit.Motivo is not null||audit.Error is not null||audit.CorrelationId is not null||
                    Database.IsRelational()&&Database.CurrentTransaction is null)throw MotorDenegado();
            }
            // El outbox de verificación se rige por la guarda de contacto ya ejecutada,
            // nunca por la autoridad del motor de restablecimiento.
            if(e.Entity is VerificacionContactoCorreoOutbox)
            {
                if(_motorProposito.HasValue||!(_recuperacionUsuarioId.HasValue||_recuperacionCuentaId.HasValue||_verificacionEntregaDesafio.HasValue))
                    throw MotorDenegado();
                continue;
            }
            if(e.Entity is not (IRecuperacionDesafio or IRecuperacionOutbox or IRecuperacionSesion))continue;
            if(!(solicitud||comprobacion)||Database.IsRelational()&&Database.CurrentTransaction is null||e.State==EntityState.Deleted)
                throw MotorDenegado();
            bool alta=e.State==EntityState.Added;
            bool Inmutable(string p)=>alta||Equals(e.Property(p).OriginalValue,e.Property(p).CurrentValue);
            bool propietario=e.Entity switch
            {
                UsuarioRecuperacionDesafio u=>_motorUsuario==u.UsuarioId&&Inmutable("UsuarioId"),
                UsuarioRecuperacionOutbox u=>_motorUsuario==u.UsuarioId&&Inmutable("UsuarioId"),
                UsuarioRecuperacionSesion u=>_motorUsuario==u.UsuarioId&&Inmutable("UsuarioId"),
                CuentaClienteRecuperacionDesafio c=>_motorEmpresa==c.EmpresaId&&_motorCuenta==c.CuentaClienteId&&Inmutable("EmpresaId")&&Inmutable("CuentaClienteId"),
                CuentaClienteRecuperacionOutbox c=>_motorEmpresa==c.EmpresaId&&_motorCuenta==c.CuentaClienteId&&Inmutable("EmpresaId")&&Inmutable("CuentaClienteId"),
                CuentaClienteRecuperacionSesion c=>_motorEmpresa==c.EmpresaId&&_motorCuenta==c.CuentaClienteId&&Inmutable("EmpresaId")&&Inmutable("CuentaClienteId"),
                _=>false
            };
            if(!propietario)throw MotorDenegado();
            // Restrict changed members rather than assuming a blob revision implies
            // that unchanged fields stayed unchanged. Compare hashes by content.
            bool Solo(params string[] nombres)=>alta||e.Properties.Where(p=>p.IsModified).All(p=>nombres.Contains(p.Metadata.Name));
            bool revision=alta?(long)e.Property("Revision").CurrentValue! ==1:
                (long)e.Property("Revision").CurrentValue! ==checked((long)e.Property("Revision").OriginalValue!+1);
            if(!revision)throw MotorDenegado();
            switch(e.Entity)
            {
                case IRecuperacionDesafio d:
                    if(alta)
                    {
                        if(!solicitud||d.Id!=_motorDesafio||d.EmpresaEntradaId!=_motorEntrada||d.Canal!=_motorCanal||
                            d.Estado!=EstadoRecuperacion.Pendiente||d.SlotActivo!=1||d.Fallos!=0)throw MotorDenegado();
                    }
                    else if(!Solo("Estado","SlotActivo","Fallos","Revision","CerradoUtc","ClaveVersion","ComprobanteHmac")||
                      (EstadoRecuperacion)e.Property("Estado").OriginalValue! !=EstadoRecuperacion.Pendiente||
                      (solicitud?d.Estado!=EstadoRecuperacion.Invalidado: d.Id!=_motorDesafio||d.EmpresaEntradaId!=_motorEntrada||d.Canal!=_motorCanal))
                        throw MotorDenegado();
                    break;
                case IRecuperacionOutbox o:
                    if(alta)
                    {
                        if(!solicitud||o.DesafioId!=_motorDesafio||o.Estado!=EstadoEntregaRecuperacion.Pendiente||o.Intentos!=0)throw MotorDenegado();
                    }
                    else if(!Solo("Estado","Revision","LeaseId","LeaseHastaUtc","CerradoUtc","ClaveVersion","Nonce","Cifrado","Tag")||
                        o.Estado!=EstadoEntregaRecuperacion.Cancelada||comprobacion&&o.DesafioId!=_motorDesafio||
                        ((EstadoEntregaRecuperacion)e.Property("Estado").OriginalValue! is not (EstadoEntregaRecuperacion.Pendiente or EstadoEntregaRecuperacion.Adjudicada)))
                        throw MotorDenegado();
                    break;
                case IRecuperacionSesion s:
                    // AUTH03 sólo emite capacidad después de prueba válida; AUTH07/08
                    // introducirán su consumo y revocación con otra autoridad.
                    if(!alta||!comprobacion||s.DesafioId!=_motorDesafio||s.Estado!=EstadoSesionRecuperacion.Pendiente||!ChangeTracker.Entries().Any(d=>d.State==EntityState.Modified&&d.Entity is IRecuperacionDesafio dr&&dr.Id==s.DesafioId&&dr.Estado==EstadoRecuperacion.Consumido&&dr.RevisionContacto==s.RevisionContacto&&dr.RevisionCredencial==s.RevisionCredencial&&d.Property("Estado").OriginalValue is EstadoRecuperacion.Pendiente&&((d.Entity is UsuarioRecuperacionDesafio up&&up.UsuarioId==_motorUsuario)||(d.Entity is CuentaClienteRecuperacionDesafio cp&&cp.EmpresaId==_motorEmpresa&&cp.CuentaClienteId==_motorCuenta))))
                        throw MotorDenegado();
                    break;
            }
        }
    }
}
