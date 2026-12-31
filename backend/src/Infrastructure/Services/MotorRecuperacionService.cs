using System.Data;
using System.Diagnostics;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Solqaryn.Application.Common;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

public static class MotorRecuperacionRegistro
{
    public static IServiceCollection AddMotorRecuperacion(this IServiceCollection services,IConfiguration? configuracion=null,bool autorizarEnsayoQa=false)
    {
        services.TryAddScoped<ICanalMotorRecuperacion>(_ =>
        {
            if (!autorizarEnsayoQa || configuracion is null) return new CanalRecuperacionDeshabilitado();
            // A malformed or expired trial never falls back to the general channel.
            if (CanalCorreoEnsayoQa.Configurado(configuracion))
                return new CanalCorreoEnsayoQa(configuracion,TimeProvider.System);
            return CorreoPredeterminadoQa.Acreditado(configuracion,autorizarEnsayoQa)
                ? new CanalCorreoTrabajador(configuracion) : new CanalRecuperacionDeshabilitado();
        });
        services.AddScoped(sp=>new ResolverRutaRecuperacion(sp.GetRequiredService<TiendaDireccionResolver>()));
        services.AddScoped(sp=>new ResolverPropietarioRecuperacion(sp.GetRequiredService<AppDbContext>(),sp.GetRequiredService<ResolverRutaRecuperacion>()));
        services.AddScoped(sp=>new RecuperacionBloqueos(sp.GetRequiredService<AppDbContext>()));
        services.AddScoped(sp=>new RecuperacionContadores(sp.GetRequiredService<AppDbContext>(),sp.GetRequiredService<RecuperacionBloqueos>()));
        services.AddScoped<IMotorRecuperacion>(sp=>new MotorRecuperacionService(sp.GetRequiredService<AppDbContext>(),sp.GetRequiredService<TimeProvider>(),
            sp.GetRequiredService<IHttpContextAccessor>(),sp.GetRequiredService<ResolverRutaRecuperacion>(),sp.GetRequiredService<ResolverPropietarioRecuperacion>(),
            sp.GetRequiredService<RecuperacionBloqueos>(),sp.GetRequiredService<RecuperacionContadores>(),sp.GetRequiredService<ContactoRecuperacionClaves>(),
            sp.GetRequiredService<ICanalMotorRecuperacion>(),sp.GetRequiredService<ILogger<MotorRecuperacionService>>()));
        return services;
    }
}
internal sealed class CanalRecuperacionDeshabilitado:ICanalMotorRecuperacion
{
    // AUTH03 no provisiona entrega real. No hay fallback ni SDK de proveedor.
    public bool Habilitado(CanalContactoRecuperacion canal,int empresaEntrada,bool personal)=>false;
}
internal sealed class MotorRecuperacionService(AppDbContext db,TimeProvider reloj,
    IHttpContextAccessor http,ResolverRutaRecuperacion rutas,ResolverPropietarioRecuperacion resolver,
    RecuperacionBloqueos bloqueos,RecuperacionContadores contadores,ContactoRecuperacionClaves claves,
    ICanalMotorRecuperacion canales,ILogger<MotorRecuperacionService>? log=null):IMotorRecuperacion
{
    private const string Mensaje="Si el acceso y el canal son válidos, recibirás instrucciones.";
    private sealed record ContactoActual(int Id,long Version);
    private sealed record TitularActual(PropietarioRecuperacion P,long VersionCredencial,ContactoActual Contacto);
    private static SolicitudRecuperacionRespuesta Neutral(Guid? id=null)=>new(id??Guid.NewGuid(),Mensaje);
    private static bool Disponible(IContactoRecuperacion c,DateTime now)=>
        c.Proposito==PropositoContactoRecuperacion.RecuperarContrasena&&c.RevocadoUtc is null&&
        c.VerificadoUtc<=now&&c.ConsentimientoUtc<=c.VerificadoUtc&&c.Version>0&&
        !string.IsNullOrWhiteSpace(c.ConsentimientoVersion)&&c.ClaveVersion is >0&&
        c.DestinoNonce?.Length==12&&c.DestinoTag?.Length==16&&c.DestinoCifrado is {Length:>=1 and <=320};
    private async Task<ContextoRutaRecuperacion?> Publica(ModalidadDireccionTienda m,string dir,CancellationToken ct)
    {
        int? publica=db.PublicStoreEmpresaId;
        var h=http.HttpContext;
        if(publica is not >0||h is null||!h.Items.TryGetValue(AppDbContext.PublicStoreRegistryTenantItemKey,out var item)||item is not int registro||
            h.Request.Headers["X-Storefront-Scope"].Count!=1||h.Request.Headers["X-Solqaryn-Public-Mode"].Count!=1||
            h.Request.Headers["X-Solqaryn-Public-Address"].Count!=1||h.Request.Headers["X-Solqaryn-Public-Address"][0]!=dir||
            h.Request.Headers["X-Solqaryn-Public-Mode"][0]!=m.ToString().ToLowerInvariant())return null;
        // La middleware ha verificado un ámbito opaco, además de la dirección actual.
        return await rutas.PublicaAsync(m,dir,registro,publica.Value,ct);
    }
    public Task<SolicitudRecuperacionRespuesta> SolicitarPlataformaAsync(SolicitarRecuperacionDto dto,CancellationToken ct)
        =>Solicitar(ResolverRutaRecuperacion.Plataforma(),dto,ct);
    public async Task<SolicitudRecuperacionRespuesta> SolicitarPublicaAsync(ModalidadDireccionTienda m,string dir,SolicitarRecuperacionDto dto,CancellationToken ct)
        =>await Solicitar(await Publica(m,dir,ct),dto,ct);
    public async Task<SolicitudRecuperacionRespuesta> SolicitarPrivadaAsync(ModalidadDireccionTienda m,string dir,SolicitarRecuperacionDto dto,CancellationToken ct)
        =>await Solicitar(await rutas.PrivadaAsync(m,dir,ct),dto,ct);
    public Task<ComprobanteRecuperacionRespuesta?> ConfirmarPlataformaAsync(ConfirmarRecuperacionDto dto,CancellationToken ct)
        =>Confirmar(ResolverRutaRecuperacion.Plataforma(),dto,ct);
    public async Task<ComprobanteRecuperacionRespuesta?> ConfirmarPublicaAsync(ModalidadDireccionTienda m,string dir,ConfirmarRecuperacionDto dto,CancellationToken ct)
        =>await Confirmar(await Publica(m,dir,ct),dto,ct);
    public async Task<ComprobanteRecuperacionRespuesta?> ConfirmarPrivadaAsync(ModalidadDireccionTienda m,string dir,ConfirmarRecuperacionDto dto,CancellationToken ct)
        =>await Confirmar(await rutas.PrivadaAsync(m,dir,ct),dto,ct);

    // Disponibilidad relativa exclusivamente a la ruta; no consulta una cuenta ni revela contactos.
    private int[] Canales(ContextoRutaRecuperacion? ruta)=>ruta is null?[]:
        Enum.GetValues<CanalContactoRecuperacion>().Where(c=>canales.Habilitado(c,ruta.EmpresaEntrada,true)||
            ruta.Origen==OrigenRecuperacion.Publica&&canales.Habilitado(c,ruta.EmpresaEntrada,false)).Select(c=>(int)c).ToArray();
    public int[] CanalesPlataforma()=>Canales(ResolverRutaRecuperacion.Plataforma());
    public async Task<int[]> CanalesPublicaAsync(ModalidadDireccionTienda m,string dir,CancellationToken ct)=>Canales(await Publica(m,dir,ct));
    public async Task<int[]> CanalesPrivadaAsync(ModalidadDireccionTienda m,string dir,CancellationToken ct)=>Canales(await rutas.PrivadaAsync(m,dir,ct));
    public Task<bool> RestablecerPlataformaAsync(RestablecerRecuperacionDto dto,CancellationToken ct)
        =>Restablecer(ResolverRutaRecuperacion.Plataforma(),dto,ct);
    public async Task<bool> RestablecerPublicaAsync(ModalidadDireccionTienda m,string dir,RestablecerRecuperacionDto dto,CancellationToken ct)
        =>await Restablecer(await Publica(m,dir,ct),dto,ct);
    public async Task<bool> RestablecerPrivadaAsync(ModalidadDireccionTienda m,string dir,RestablecerRecuperacionDto dto,CancellationToken ct)
        =>await Restablecer(await rutas.PrivadaAsync(m,dir,ct),dto,ct);

    private void Autorizar(PropietarioRecuperacion p,ContextoRutaRecuperacion ruta,CanalContactoRecuperacion canal,PropositoIntento proposito,Guid id)
        =>db.AutorizarMotorRecuperacion(p.UsuarioId,p.EmpresaId,p.CuentaClienteId,ruta.EmpresaEntrada,canal,proposito,id);

    private async Task<TitularActual?> TitularAsync(PropietarioRecuperacion p,ContextoRutaRecuperacion ruta,
        CanalContactoRecuperacion canal,DateTime now,CancellationToken ct)
    {
        if(!canales.Habilitado(canal,ruta.EmpresaEntrada,p.UsuarioId.HasValue)||
            canales is CanalCorreoEnsayoQa ensayo&&!ensayo.PermiteTitular(canal,ruta.EmpresaEntrada,p.UsuarioId,p.EmpresaId,p.CuentaClienteId))return null;
        if(p.UsuarioId is int usuario)
        {
            var u=await db.Usuarios.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==usuario,ct);
            if(u is null||!await resolver.AutoridadPersonalAsync(ruta,u,ct)||u.VersionSesion<=0)return null;
            var c=await db.Set<UsuarioContactoRecuperacion>().AsNoTracking().SingleOrDefaultAsync(x=>
                x.UsuarioId==usuario&&x.Canal==canal&&x.Proposito==PropositoContactoRecuperacion.RecuperarContrasena,ct);
            return c is not null&&Disponible(c,now)?new(p,u.VersionSesion,new(c.Id,c.Version)):null;
        }
        var cuenta=await db.TiendaCuentasCliente.AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==p.EmpresaId&&x.Id==p.CuentaClienteId,ct);
        if(cuenta is null||cuenta.VersionCredencial<=0||!await resolver.AutoridadClienteAsync(ruta,cuenta,ct))return null;
        var contacto=await db.Set<CuentaClienteContactoRecuperacion>().AsNoTracking().SingleOrDefaultAsync(x=>
            x.EmpresaId==cuenta.EmpresaId&&x.CuentaClienteId==cuenta.Id&&x.Canal==canal&&x.Proposito==PropositoContactoRecuperacion.RecuperarContrasena,ct);
        return contacto is not null&&Disponible(contacto,now)?new(p,cuenta.VersionCredencial,new(contacto.Id,contacto.Version)):null;
    }
    private async Task<IRecuperacionDesafio?> BuscarDesafio(PropietarioRecuperacion p,Guid id,CancellationToken ct)
    {
        if(p.UsuarioId is int u)
            return await db.Set<UsuarioRecuperacionDesafio>().SingleOrDefaultAsync(x=>x.UsuarioId==u&&x.Id==id,ct);
        return await db.Set<CuentaClienteRecuperacionDesafio>().SingleOrDefaultAsync(x=>x.EmpresaId==p.EmpresaId&&x.CuentaClienteId==p.CuentaClienteId&&x.Id==id,ct);
    }
    private async Task<IRecuperacionDesafio?> UltimoDesafio(PropietarioRecuperacion p,CancellationToken ct)
    {
        if(p.UsuarioId is int u)
            return await db.Set<UsuarioRecuperacionDesafio>().Where(x=>x.UsuarioId==u).OrderByDescending(x=>x.EmitidoUtc).ThenByDescending(x=>x.Id).FirstOrDefaultAsync(ct);
        return await db.Set<CuentaClienteRecuperacionDesafio>().Where(x=>x.EmpresaId==p.EmpresaId&&x.CuentaClienteId==p.CuentaClienteId).OrderByDescending(x=>x.EmitidoUtc).ThenByDescending(x=>x.Id).FirstOrDefaultAsync(ct);
    }
    private async Task CerrarOutbox(PropietarioRecuperacion p,Guid id,DateTime now,CancellationToken ct)
    {
        IRecuperacionOutbox? o;
        if(p.UsuarioId is int u)o=await db.Set<UsuarioRecuperacionOutbox>().SingleOrDefaultAsync(x=>x.UsuarioId==u&&x.DesafioId==id,ct);
        else o=await db.Set<CuentaClienteRecuperacionOutbox>().SingleOrDefaultAsync(x=>x.EmpresaId==p.EmpresaId&&x.CuentaClienteId==p.CuentaClienteId&&x.DesafioId==id,ct);
        if(o is not null&&o.Estado is EstadoEntregaRecuperacion.Pendiente or EstadoEntregaRecuperacion.Adjudicada)
            EstadoRecuperacionPersistencia.CerrarEntrega(o,EstadoEntregaRecuperacion.Cancelada,now);
    }
    private static ContextoPruebaRecuperacion Contexto(TitularActual t,ContextoRutaRecuperacion ruta,CanalContactoRecuperacion canal,Guid id,TipoPruebaRecuperacion tipo)
        =>new(t.P.EmpresaId??0,t.P.UsuarioId??t.P.CuentaClienteId!.Value,t.Contacto.Id,ruta.EmpresaEntrada,t.Contacto.Version,t.VersionCredencial,canal,id,tipo,ruta.Huella());
    private void Auditar(PropietarioRecuperacion p,DateTime now,string evento,string resultado)
        =>db.RegistrosAuditoria.Add(new RegistroAuditoria{Fecha=now,UsuarioId=p.UsuarioId,EmpresaId=p.EmpresaId,ReferenciaId=p.UsuarioId??p.CuentaClienteId,
            NombreUsuario="",AmbitoAutoridad=p.UsuarioId.HasValue?AmbitoAutorizacion.Plataforma:AmbitoAutorizacion.Empresa,
            OrigenAutorizacion=OrigenAutorizacion.MotorRecuperacion,Modulo=ModuloSistema.Usuarios,Accion=AccionPermiso.ConsultarHistorial,
            Entidad="MotorRecuperacion",Descripcion=evento,Resultado=resultado});

    private async Task<SolicitudRecuperacionRespuesta> Solicitar(ContextoRutaRecuperacion? ruta,SolicitarRecuperacionDto dto,CancellationToken ct)
    {
        long inicio=Stopwatch.GetTimestamp();Guid? referencia=null;
        try
        {
            var identificador=ResolverPropietarioRecuperacion.NormalizarIdentificador(dto.Identificador);
            if(ruta is null||identificador is null||dto.Nonce==Guid.Empty||!Enum.IsDefined(dto.Canal))return Neutral();
            int version;ContactoRecuperacionClaves.ClavesContacto key;
            try{version=claves.VersionActiva();key=claves.Obtener(version);}
            catch(InvalidOperationException){return Neutral();}
            using(key)
            {
                var id=RecuperacionPruebaCrypto.ReferenciaSolicitud(dto.Nonce,identificador,dto.Canal,ruta.Huella(),version,key.Comprobante);
                referencia=id;var respuesta=Neutral(id);
                await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
                var p=await resolver.BuscarAsync(ruta,identificador,ct);
                if(p is null||!await bloqueos.BloquearPropietarioAsync(p,ct))return respuesta;
                Autorizar(p,ruta,dto.Canal,PropositoIntento.SolicitudRecuperacion,id);
                var now=reloj.GetUtcNow().UtcDateTime;
                var titular=await TitularAsync(p,ruta,dto.Canal,now,ct);
                if(titular is null)return respuesta;
                if(await BuscarDesafio(p,id,ct) is not null)return respuesta; // retry idempotente
                var c=await contadores.CargarAsync(p,PropositoIntento.SolicitudRecuperacion,ct);
                var anterior=await UltimoDesafio(p,ct);
                if(!RecuperacionLimites.PuedeEmitir(c.Politica.Valores,c.Estado,now,anterior?.EmitidoUtc))return respuesta;
                if(anterior is {Estado:EstadoRecuperacion.Pendiente})
                {
                    var e=EvaluadorDesafioRecuperacion.Invalidar(EstadoRecuperacionPersistencia.Leer(anterior),now);
                    EstadoRecuperacionPersistencia.Aplicar(anterior,new(e,DecisionRecuperacion.RechazoNeutro,true));
                    await CerrarOutbox(p,anterior.Id,now,ct);
                    // liberar el índice único SlotActivo antes del INSERT, aún en la misma transacción.
                    await db.SaveChangesAsync(ct);
                }
                var tipo=dto.Canal==CanalContactoRecuperacion.Correo?TipoPruebaRecuperacion.Enlace:TipoPruebaRecuperacion.Otp;
                var contexto=Contexto(titular,ruta,dto.Canal,id,tipo);
                var prueba=RecuperacionPruebaCrypto.Generar(tipo);
                var huella=RecuperacionPruebaCrypto.Huella(prueba,contexto,version,key.Comprobante);
                var cifrado=RecuperacionPruebaCrypto.CifrarEntrega(prueba,contexto,version,key.Cifrado);
                IRecuperacionDesafio d=p.UsuarioId is int u?new UsuarioRecuperacionDesafio{UsuarioId=u}:
                    new CuentaClienteRecuperacionDesafio{EmpresaId=p.EmpresaId!.Value,CuentaClienteId=p.CuentaClienteId!.Value};
                d.Id=id;d.ContactoId=titular.Contacto.Id;d.Canal=dto.Canal;d.TipoPrueba=tipo;d.EmpresaEntradaId=ruta.EmpresaEntrada;d.OrigenCanonicoHash=ruta.Huella();
                d.RevisionContacto=titular.Contacto.Version;d.RevisionCredencial=titular.VersionCredencial;d.ClaveVersion=version;d.ComprobanteHmac=huella;
                d.EmitidoUtc=now;d.ExpiraUtc=now+RecuperacionLimites.VigenciaDesafioMaxima;
                IRecuperacionOutbox outbox=p.UsuarioId is int usr?new UsuarioRecuperacionOutbox{UsuarioId=usr}:
                    new CuentaClienteRecuperacionOutbox{EmpresaId=p.EmpresaId!.Value,CuentaClienteId=p.CuentaClienteId!.Value};
                outbox.DesafioId=id;outbox.NoAntesUtc=now;outbox.ExpiraUtc=d.ExpiraUtc;outbox.ClaveVersion=cifrado.Version;outbox.Nonce=cifrado.Nonce;outbox.Cifrado=cifrado.Cifrado;outbox.Tag=cifrado.Tag;
                c.RegistrarEmision(now);db.Add(d);db.Add(outbox);Auditar(p,now,"Solicitud de recuperación registrada.","Exito");
                await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return respuesta;
            }
        }
        catch(DbUpdateException){log?.LogWarning("No fue posible persistir una solicitud de recuperación.");return Neutral(referencia);}
        finally{await UniformarTiempo(inicio,ct);}
    }

    private async Task<ComprobanteRecuperacionRespuesta?> Confirmar(ContextoRutaRecuperacion? ruta,ConfirmarRecuperacionDto dto,CancellationToken ct)
    {
        long inicio=Stopwatch.GetTimestamp();
        try
        {
            if(ruta is null||dto.Referencia==Guid.Empty||dto.Comprobante is not {Length:>=1 and <=128})return null;
            await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
            var locator=await bloqueos.IdentificarAsync(ruta,dto.Referencia,ct);
            if(locator is null||!await bloqueos.BloquearPropietarioAsync(locator.Propietario,ct))return null;
            var p=locator.Propietario;var canal=locator.Canal;
            Autorizar(p,ruta,canal,PropositoIntento.ComprobanteRecuperacion,dto.Referencia);
            var now=reloj.GetUtcNow().UtcDateTime;
            var titular=await TitularAsync(p,ruta,canal,now,ct);
            if(titular is null)return null;
            var d=await BuscarDesafio(p,dto.Referencia,ct);
            if(d is null||d.Estado!=EstadoRecuperacion.Pendiente||d.EmpresaEntradaId!=ruta.EmpresaEntrada||d.Canal!=canal||
                !CryptographicOperations.FixedTimeEquals(d.OrigenCanonicoHash,ruta.Huella())||
                d.ContactoId!=titular.Contacto.Id||d.RevisionContacto!=titular.Contacto.Version||d.RevisionCredencial!=titular.VersionCredencial||
                d.ClaveVersion is not int version||d.ComprobanteHmac is not {Length:32})return null;
            var c=await contadores.CargarAsync(p,PropositoIntento.ComprobanteRecuperacion,ct);
            if(c.Bloqueado(now))return null;
            ContactoRecuperacionClaves.ClavesContacto key;
            try{key=claves.Obtener(version);}catch(InvalidOperationException){return null;}
            using(key)
            {
                var contexto=Contexto(titular,ruta,canal,d.Id,d.TipoPrueba);
                bool valida=RecuperacionPruebaCrypto.Verificar(dto.Comprobante,d.ComprobanteHmac,contexto,version,key.Comprobante);
                var e=EvaluadorDesafioRecuperacion.Confirmar(EstadoRecuperacionPersistencia.Leer(d),now,true,valida,c.Politica.Valores.Umbral);
                if(!e.Mutado)return null;
                EstadoRecuperacionPersistencia.Aplicar(d,e);
                if(d.Estado!=EstadoRecuperacion.Pendiente)await CerrarOutbox(p,d.Id,now,ct);
                if(e.Estado.Estado!=EstadoRecuperacion.Expirado)c.RegistrarComprobante(now,e.Decision==DecisionRecuperacion.EmitirSesionRestringida);
                if(e.Decision!=DecisionRecuperacion.EmitirSesionRestringida)
                {
                    Auditar(p,now,"Comprobante de recuperación rechazado.","Rechazado");
                    await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return null;
                }
                Guid id=Guid.NewGuid();
                string secreto=RecuperacionPruebaCrypto.Generar(TipoPruebaRecuperacion.SesionRestringida);
                var contextoSesion=Contexto(titular,ruta,canal,id,TipoPruebaRecuperacion.SesionRestringida);
                IRecuperacionSesion s=p.UsuarioId is int u?new UsuarioRecuperacionSesion{UsuarioId=u}:
                    new CuentaClienteRecuperacionSesion{EmpresaId=p.EmpresaId!.Value,CuentaClienteId=p.CuentaClienteId!.Value};
                s.Id=id;s.DesafioId=d.Id;s.RevisionCredencial=titular.VersionCredencial;s.RevisionContacto=titular.Contacto.Version;
                s.ClaveVersion=version;s.TokenHmac=RecuperacionPruebaCrypto.Huella(secreto,contextoSesion,version,key.Comprobante);
                s.EmitidaUtc=now;s.ExpiraUtc=now+RecuperacionLimites.VigenciaSesionRestringidaMaxima;
                db.Add(s);Auditar(p,now,"Sesión restringida de recuperación emitida.","Exito");
                await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
                return new(id.ToString("N")+"."+secreto,s.ExpiraUtc);
            }
        }
        catch(DbUpdateException){log?.LogWarning("No fue posible persistir la comprobación de recuperación.");return null;}
        finally{await UniformarTiempo(inicio,ct);}
    }
    private async Task<bool> Restablecer(ContextoRutaRecuperacion? ruta,RestablecerRecuperacionDto dto,CancellationToken ct)
    {
        long inicio=Stopwatch.GetTimestamp();
        try
        {
            var token=dto.TokenRecuperacion;
            var clave=dto.NuevaPassword;
            if(ruta is null||token is not {Length:97}||token[32]!='.'||
                !Guid.TryParseExact(token[..32],"N",out var id)||id==Guid.Empty||token[..32]!=id.ToString("N")||
                token[33..].Any(c=>c is not (>= '0' and <= '9' or >= 'a' and <= 'f'))||
                clave is not {Length:>=10 and <=128}||System.Text.Encoding.UTF8.GetByteCount(clave)>72||string.IsNullOrWhiteSpace(clave))return false;
            await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
            var pista=await bloqueos.IdentificarSesionAsync(ruta,id,ct);
            if(pista is null||!await bloqueos.BloquearPropietarioAsync(pista.Propietario,ct))return false;
            var p=pista.Propietario;var canal=pista.Canal;
            db.AutorizarConsumoRecuperacion(p.UsuarioId,p.EmpresaId,p.CuentaClienteId,ruta.EmpresaEntrada,canal,pista.Desafio,id);
            var now=reloj.GetUtcNow().UtcDateTime;
            var titular=await TitularAsync(p,ruta,canal,now,ct);
            if(titular is null)return false;
            var d=await BuscarDesafio(p,pista.Desafio,ct);
            if(d is null||d.Estado!=EstadoRecuperacion.Consumido||d.EmpresaEntradaId!=ruta.EmpresaEntrada||d.Canal!=canal||
                !CryptographicOperations.FixedTimeEquals(d.OrigenCanonicoHash,ruta.Huella())||d.ContactoId!=titular.Contacto.Id||
                d.RevisionContacto!=titular.Contacto.Version||d.RevisionCredencial!=titular.VersionCredencial)return false;
            IRecuperacionSesion? sesion;
            if(p.UsuarioId is int u)sesion=await db.Set<UsuarioRecuperacionSesion>().SingleOrDefaultAsync(x=>x.UsuarioId==u&&x.Id==id&&x.DesafioId==d.Id,ct);
            else sesion=await db.Set<CuentaClienteRecuperacionSesion>().SingleOrDefaultAsync(x=>x.EmpresaId==p.EmpresaId&&x.CuentaClienteId==p.CuentaClienteId&&x.Id==id&&x.DesafioId==d.Id,ct);
            if(sesion is null||sesion.Estado!=EstadoSesionRecuperacion.Pendiente||now<sesion.EmitidaUtc||now>=sesion.ExpiraUtc||
                sesion.RevisionCredencial!=titular.VersionCredencial||sesion.RevisionContacto!=titular.Contacto.Version||
                sesion.ClaveVersion is not int version||sesion.TokenHmac is not {Length:32})return false;
            ContactoRecuperacionClaves.ClavesContacto key;
            try{key=claves.Obtener(version);}catch(InvalidOperationException){return false;}
            using(key)
            {
                if(!RecuperacionPruebaCrypto.Verificar(token[33..],sesion.TokenHmac,Contexto(titular,ruta,canal,id,TipoPruebaRecuperacion.SesionRestringida),version,key.Comprobante))return false;
            }
            if(p.UsuarioId is int usuario)
            {
                var actual=await db.Usuarios.SingleOrDefaultAsync(x=>x.Id==usuario,ct);
                if(actual is null||actual.VersionSesion!=titular.VersionCredencial)return false;
                ValidacionIdentidadUsuario.ValidarPasswordSegura(clave);
                if(BCrypt.Net.BCrypt.Verify(clave,actual.PasswordHash))return false;
                actual.PasswordHash=ValidacionIdentidadUsuario.HashPassword(clave);actual.RevocarSesiones();
            }
            else
            {
                var actual=await db.TiendaCuentasCliente.SingleOrDefaultAsync(x=>x.EmpresaId==p.EmpresaId&&x.Id==p.CuentaClienteId,ct);
                if(actual is null||actual.VersionCredencial!=titular.VersionCredencial||BCrypt.Net.BCrypt.Verify(clave,actual.PasswordHash))return false;
                actual.PasswordHash=BCrypt.Net.BCrypt.HashPassword(clave,workFactor:12);actual.IncrementarVersionCredencial();
                var sesiones=await db.TiendaSesionesCliente.Where(x=>x.CuentaClienteId==actual.Id&&x.CuentaCliente.EmpresaId==actual.EmpresaId&&x.RevocadaUtc==null).ToListAsync(ct);
                foreach(var anterior in sesiones)anterior.RevocadaUtc=now;
            }
            EstadoRecuperacionPersistencia.CerrarSesion(sesion,EstadoSesionRecuperacion.Consumida,now);
            Auditar(p,now,"Contraseña restablecida mediante recuperación.","Exito");
            await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return true;
        }
        catch(BusinessRuleException){return false;}
        catch(DbUpdateException){log?.LogWarning("No fue posible persistir el restablecimiento de recuperación.");return false;}
        finally{await UniformarTiempo(inicio,ct);}
    }
    // Mitigación temporal de enumeración para ramas cortas; el rate limiter IP
    // permanece independiente de la identidad. No es promesa de tiempo constante DB.
    private static async Task UniformarTiempo(long inicio,CancellationToken ct)
    {
        var minimo=TimeSpan.FromMilliseconds(250+RandomNumberGenerator.GetInt32(0,51));
        var restante=minimo-Stopwatch.GetElapsedTime(inicio);
        if(restante>TimeSpan.Zero&&!ct.IsCancellationRequested)await Task.Delay(restante,ct);
    }
}
