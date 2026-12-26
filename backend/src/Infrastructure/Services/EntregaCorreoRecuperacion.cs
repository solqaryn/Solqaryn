// AUTH04: procesador de outbox de seguridad, sin superficie HTTP.
using System.Data;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

internal interface ITransporteCorreoRecuperacion
{
    Task<TransicionCorreoSeguridad> EntregarAsync(string destino,string texto,string messageId,
        Func<CancellationToken,Task<bool>> revalidar,DateTime leaseHastaUtc,CancellationToken ct);
}
internal sealed class TransporteCorreoRecuperacion(SmtpEmailService smtp):ITransporteCorreoRecuperacion
{
    public Task<TransicionCorreoSeguridad> EntregarAsync(string destino,string texto,string messageId,
        Func<CancellationToken,Task<bool>> revalidar,DateTime leaseHastaUtc,CancellationToken ct)=>
        smtp.EnviarSeguridadUnaVezAsync(destino,texto,messageId,revalidar,leaseHastaUtc,ct);
}

internal sealed class EntregaCorreoRecuperacion(IServiceScopeFactory scopes,TimeProvider reloj,
    IConfiguration cfg,ITransporteCorreoRecuperacion transporte,ILogger<EntregaCorreoRecuperacion>? log=null)
{
    private sealed record Paquete(Guid Lease,long Revision,DateTime Hasta,string Destino,string Texto,string Id);
    private sealed record Elementos(IRecuperacionDesafio Desafio,IRecuperacionOutbox Outbox);
    private DateTime Ahora()=>reloj.GetUtcNow().UtcDateTime;
    private const int MaximoIntentos=3;
    private const string VersionPlantilla="v1";
    private static DateTime Utc(DateTime d)=>DateTime.SpecifyKind(d,DateTimeKind.Utc);
    private static DateTime? UtcNullable(DateTime? d)=>d.HasValue?Utc(d.Value):null;
    private static EstadoOutboxRecuperacion Estado(IRecuperacionOutbox o)=>new(o.Estado,o.Intentos,o.Revision,
        o.LeaseId,UtcNullable(o.LeaseHastaUtc),Utc(o.NoAntesUtc),Utc(o.ExpiraUtc),UtcNullable(o.CerradoUtc));
    private static void Aplicar(IRecuperacionOutbox o,TransicionOutboxRecuperacion r)
    {
        if(!r.Mutado)return;
        if(r.Estado.Revision!=checked(o.Revision+1))throw new InvalidOperationException("Revisión de entrega inválida.");
        if(r.Estado.Estado is EstadoEntregaRecuperacion.Entregada or EstadoEntregaRecuperacion.Cancelada or EstadoEntregaRecuperacion.FalloTerminal)
        {EstadoRecuperacionPersistencia.CerrarEntrega(o,r.Estado.Estado,r.Estado.CerradoUtc!.Value);return;}
        o.Estado=r.Estado.Estado;o.Intentos=r.Estado.Intentos;o.Revision=r.Estado.Revision;
        o.LeaseId=r.Estado.LeaseId;o.LeaseHastaUtc=r.Estado.LeaseHastaUtc;o.NoAntesUtc=r.Estado.NoAntesUtc;
    }
    // La configuración de despliegue es opt-in, nunca sólo por disponer del
    // SMTP comercial. El canal del motor también debe estar habilitado.
    internal bool Activado=>cfg.GetValue<bool>("RecuperacionCorreo:TrabajadorHabilitado");
    private static async Task<Elementos?> CargarAsync(AppDbContext db,RecuperacionBloqueos bloqueos,PistaEntregaCorreo p,CancellationToken ct)
    {
        if(!await bloqueos.BloquearEntregaCorreoAsync(p,ct))return null;
        var owner=p.Propietario;
        db.AutorizarEntregaCorreo(owner.UsuarioId,owner.EmpresaId,owner.CuentaClienteId,p.Entrada,p.Desafio);
        IRecuperacionDesafio? d;IRecuperacionOutbox? o;
        if(owner.UsuarioId is int u)
        {
            d=await db.Set<UsuarioRecuperacionDesafio>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==p.Desafio&&x.UsuarioId==u,ct);
            o=await db.Set<UsuarioRecuperacionOutbox>().SingleOrDefaultAsync(x=>x.DesafioId==p.Desafio&&x.UsuarioId==u,ct);
        }
        else
        {
            d=await db.Set<CuentaClienteRecuperacionDesafio>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==p.Desafio&&x.EmpresaId==owner.EmpresaId&&x.CuentaClienteId==owner.CuentaClienteId,ct);
            o=await db.Set<CuentaClienteRecuperacionOutbox>().SingleOrDefaultAsync(x=>x.DesafioId==p.Desafio&&x.EmpresaId==owner.EmpresaId&&x.CuentaClienteId==owner.CuentaClienteId,ct);
        }
        return d is not null&&o is not null?new(d,o):null;
    }
    private static async Task<ContextoRutaRecuperacion?> RutaActual(AppDbContext db,ResolverRutaRecuperacion rutas,
        PistaEntregaCorreo p,IRecuperacionDesafio d,CancellationToken ct)
    {
        bool personal=p.Propietario.UsuarioId.HasValue;
        if(p.Entrada==0)return personal&&CryptographicOperations.FixedTimeEquals(d.OrigenCanonicoHash,ResolverRutaRecuperacion.Plataforma().Huella())
            ?ResolverRutaRecuperacion.Plataforma():null;
        // Proyección por el único titular de la pista, no directorio general ni
        // principal; únicamente dos identificadores públicos de registro.
        var r=await db.Set<TiendaPublicacion>().AsNoTracking().Where(x=>x.EmpresaId==p.Entrada)
            .Select(x=>new{x.Slug,x.DominioPropio}).SingleOrDefaultAsync(ct);
        if(r is null)return null;
        List<ContextoRutaRecuperacion> candidatos=[];
        foreach(var origen in personal?new[]{OrigenRecuperacion.Publica,OrigenRecuperacion.PrivadaPersonal}:new[]{OrigenRecuperacion.Publica})
            foreach(var m in Enum.GetValues<ModalidadDireccionTienda>())
            {
                var dir=m==ModalidadDireccionTienda.Dominio?r.DominioPropio:r.Slug;
                if(string.IsNullOrEmpty(dir))continue;
                var c=new ContextoRutaRecuperacion(origen,p.Entrada,m,dir);
                if(await rutas.SigueVigenteAsync(c,personal,ct))candidatos.Add(c);
            }
        return RecuperacionEnlaceSeguro.CoincidenciaExacta(d.OrigenCanonicoHash,candidatos);
    }
    private static bool ContactoVigente(IContactoRecuperacion c,IRecuperacionDesafio d,DateTime now)=>
        c.Canal==CanalContactoRecuperacion.Correo&&c.Proposito==PropositoContactoRecuperacion.RecuperarContrasena&&
        c.Version==d.RevisionContacto&&c.RevocadoUtc is null&&c.ConsentimientoUtc<=c.VerificadoUtc&&c.VerificadoUtc<=now&&
        !string.IsNullOrWhiteSpace(c.ConsentimientoVersion)&&c.ClaveVersion is >0&&
        c.DestinoNonce?.Length==12&&c.DestinoTag?.Length==16&&c.DestinoCifrado is {Length:>=1 and <=320};
    private async Task<(ContextoRutaRecuperacion Ruta,IContactoRecuperacion Contacto)?> Validar(IServiceProvider sp,AppDbContext db,
        RecuperacionBloqueos locks,PistaEntregaCorreo p,Elementos e,CancellationToken ct)
    {
        var d=e.Desafio;var now=Ahora();
        if(!Activado||!sp.GetRequiredService<ICanalMotorRecuperacion>().Habilitado(CanalContactoRecuperacion.Correo,p.Entrada,p.Propietario.UsuarioId.HasValue)||
            d.Estado!=EstadoRecuperacion.Pendiente||d.Canal!=CanalContactoRecuperacion.Correo||
            d.TipoPrueba!=TipoPruebaRecuperacion.Enlace||d.ExpiraUtc<=now||d.EmpresaEntradaId!=p.Entrada||d.ContactoId<=0||
            d.ClaveVersion is not >0||d.ComprobanteHmac is not {Length:32})return null;
        var ruta=await RutaActual(db,sp.GetRequiredService<ResolverRutaRecuperacion>(),p,d,ct);
        if(ruta is null)return null;
        var resolver=sp.GetRequiredService<ResolverPropietarioRecuperacion>();
        IContactoRecuperacion? contacto;
        if(p.Propietario.UsuarioId is int usuario)
        {
            var u=await db.Usuarios.AsNoTracking().Where(x=>x.Id==usuario)
                .Select(x=>new{x.Id,x.NombreUsuario,x.Activo,x.Bloqueado,x.Eliminado,x.VersionSesion}).SingleOrDefaultAsync(ct);
            if(u is null||u.VersionSesion!=d.RevisionCredencial||
                !await resolver.AutoridadPersonalDatosAsync(ruta,u.Id,u.NombreUsuario,u.Activo,u.Bloqueado,u.Eliminado,ct))return null;
            contacto=await db.Set<UsuarioContactoRecuperacion>().AsNoTracking().SingleOrDefaultAsync(x=>x.UsuarioId==usuario&&x.Id==d.ContactoId,ct);
        }
        else
        {
            var c=await db.TiendaCuentasCliente.AsNoTracking().Where(x=>x.EmpresaId==p.Propietario.EmpresaId&&x.Id==p.Propietario.CuentaClienteId)
                .Select(x=>new{x.Id,x.EmpresaId,x.ClienteId,x.CorreoNormalizado,x.VersionCredencial,x.Activa}).SingleOrDefaultAsync(ct);
            if(c is null||!c.Activa||c.VersionCredencial!=d.RevisionCredencial||
                !await locks.ClienteDeCuentaActivoAsync(c.EmpresaId,c.ClienteId,ct)||
                await resolver.BuscarAsync(ruta,c.CorreoNormalizado,ct)!=p.Propietario)return null;
            contacto=await db.Set<CuentaClienteContactoRecuperacion>().AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==c.EmpresaId&&x.CuentaClienteId==c.Id&&x.Id==d.ContactoId,ct);
        }
        return contacto is not null&&ContactoVigente(contacto,d,now)?(ruta,contacto):null;
    }
    private async Task<Paquete?> Adjudicar(PistaEntregaCorreo p,CancellationToken ct)
    {
        await using var scope=scopes.CreateAsyncScope();var sp=scope.ServiceProvider;
        var db=sp.GetRequiredService<AppDbContext>();var locks=sp.GetRequiredService<RecuperacionBloqueos>();
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        var e=await CargarAsync(db,locks,p,ct);if(e is null)return null;
        var o=e.Outbox;var d=e.Desafio;var now=Ahora();
        if(o.Estado is EstadoEntregaRecuperacion.Entregada or EstadoEntregaRecuperacion.Cancelada or EstadoEntregaRecuperacion.FalloTerminal)return null;
        var validado=await Validar(sp,db,locks,p,e,ct);
        if(validado is null)
        {
            EstadoRecuperacionPersistencia.CerrarEntrega(o,EstadoEntregaRecuperacion.Cancelada,now);
            await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return null;
        }
        var lease=Guid.NewGuid();var r=EvaluadorOutboxRecuperacion.Adjudicar(Estado(o),now,lease,true,false,MaximoIntentos,TimeSpan.FromMinutes(1));
        if(!r.Mutado)return null;
        if(!r.PuedeEntregar){Aplicar(o,r);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return null;}
        var (ruta,contacto)=validado.Value;
        Paquete paquete;
        try
        {
            var claves=sp.GetRequiredService<ContactoRecuperacionClaves>();
            int owner=p.Propietario.UsuarioId??p.Propietario.CuentaClienteId!.Value;
            int empresa=p.Propietario.EmpresaId??0;
            using var ck=claves.Obtener(contacto.ClaveVersion!.Value);
            using var pk=claves.Obtener(o.ClaveVersion!.Value);
            var ctx=new ContextoPruebaRecuperacion(empresa,owner,d.ContactoId,p.Entrada,d.RevisionContacto,d.RevisionCredencial,d.Canal,d.Id,d.TipoPrueba,d.OrigenCanonicoHash);
            var destino=ContactoRecuperacionCrypto.Descifrar(new(contacto.ClaveVersion.Value,contacto.DestinoNonce!,contacto.DestinoCifrado!,contacto.DestinoTag!),
                new(empresa,owner,d.Canal,contacto.Proposito),ck.Cifrado);
            var prueba=RecuperacionPruebaCrypto.AbrirEntrega(new(o.ClaveVersion.Value,o.Nonce!,o.Cifrado!,o.Tag!),ctx,pk.Cifrado);
            using var vk=claves.Obtener(d.ClaveVersion!.Value);
            if(!RecuperacionPruebaCrypto.Verificar(prueba,d.ComprobanteHmac!,ctx,d.ClaveVersion.Value,vk.Comprobante))
                throw new CryptographicException("Comprobante no acreditado.");
            var origen=cfg["RecuperacionCorreo:OrigenAdministrativo"]??"";
            var raiz=cfg["RecuperacionCorreo:RaizPublica"]??"";
            if(!Uri.TryCreate(origen,UriKind.Absolute,out var admin))throw new InvalidOperationException("Origen no configurado.");
            var enlace=RecuperacionEnlaceSeguro.Crear(ruta,raiz,admin,d.Id,prueba);
            // HMAC con etiqueta propia, no el ID de prueba ni identidad.
            var mid=Convert.ToHexString(HMACSHA256.HashData(pk.Comprobante,Encoding.UTF8.GetBytes("SOLQARYN/correo/"+VersionPlantilla+"/"+empresa+"/"+owner+"/"+d.Id.ToString("N")))).ToLowerInvariant();
            paquete=new Paquete(lease,r.Estado.Revision,r.Estado.LeaseHastaUtc!.Value,destino,
                "Solicitaste recuperar el acceso a SOLQARYN. Si fuiste tú, abre este enlace de un solo uso antes de que venza:\n"+enlace.AbsoluteUri+
                "\nSi no lo solicitaste, ignora este mensaje. No compartas este enlace.",mid);
        }
        catch(Exception ex) when(ex is CryptographicException or InvalidOperationException or ArgumentException)
        {
            // No registrar ex/destino/prueba. Datos inválidos: terminal sin envío.
            EstadoRecuperacionPersistencia.CerrarEntrega(o,EstadoEntregaRecuperacion.FalloTerminal,now);
            await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return null;
        }
        Aplicar(o,r);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return paquete;
    }
    private async Task<bool> Revalidar(PistaEntregaCorreo p,Paquete paquete,CancellationToken ct)
    {
        await using var scope=scopes.CreateAsyncScope();var sp=scope.ServiceProvider;var db=sp.GetRequiredService<AppDbContext>();
        var locks=sp.GetRequiredService<RecuperacionBloqueos>();
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        var e=await CargarAsync(db,locks,p,ct);
        if(e is null||e.Outbox.Estado!=EstadoEntregaRecuperacion.Adjudicada||e.Outbox.Revision!=paquete.Revision||
            e.Outbox.LeaseId!=paquete.Lease||e.Outbox.LeaseHastaUtc<=Ahora())return false;
        var vigente=await Validar(sp,db,locks,p,e,ct);
        if(vigente is null)
        {
            EstadoRecuperacionPersistencia.CerrarEntrega(e.Outbox,EstadoEntregaRecuperacion.Cancelada,Ahora());
            await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return false;
        }
        await tx.CommitAsync(ct);return true;
    }
    private async Task Resultado(PistaEntregaCorreo p,Paquete paquete,TransicionCorreoSeguridad respuesta,CancellationToken ct)
    {
        await using var scope=scopes.CreateAsyncScope();var sp=scope.ServiceProvider;var db=sp.GetRequiredService<AppDbContext>();
        var locks=sp.GetRequiredService<RecuperacionBloqueos>();
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        var e=await CargarAsync(db,locks,p,ct);
        if(e is null||e.Outbox.Estado!=EstadoEntregaRecuperacion.Adjudicada||e.Outbox.Revision!=paquete.Revision||e.Outbox.LeaseId!=paquete.Lease)return;
        var now=Ahora();
        if(await Validar(sp,db,locks,p,e,ct) is null)
            EstadoRecuperacionPersistencia.CerrarEntrega(e.Outbox,EstadoEntregaRecuperacion.Cancelada,now);
        else if(!respuesta.PuedeReintentar&&!respuesta.AceptadoPorServidor)
            EstadoRecuperacionPersistencia.CerrarEntrega(e.Outbox,EstadoEntregaRecuperacion.FalloTerminal,now);
        else
        {
            var r=EvaluadorOutboxRecuperacion.Resultado(Estado(e.Outbox),now,paquete.Lease,true,
                respuesta.AceptadoPorServidor,respuesta.FalloCierto,false,MaximoIntentos,TimeSpan.FromSeconds(15));
            Aplicar(e.Outbox,r);
        }
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
    internal async Task<int> ProcesarLoteAsync(CancellationToken ct)
    {
        if(!Activado)return 0;
        IReadOnlyList<PistaEntregaCorreo> pistas;
        await using(var scope=scopes.CreateAsyncScope())
        {
            var db=scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
            pistas=await scope.ServiceProvider.GetRequiredService<RecuperacionBloqueos>().DescubrirCorreoAsync(Ahora(),ct);
            await tx.CommitAsync(ct);
        }
        int procesados=0;
        foreach(var p in pistas)
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                var paquete=await Adjudicar(p,ct);if(paquete is null)continue;
                var resultado=await transporte.EntregarAsync(paquete.Destino,paquete.Texto,paquete.Id,
                    c=>Revalidar(p,paquete,c),paquete.Hasta,ct);
                await Resultado(p,paquete,resultado,ct);procesados++;
            }
            catch(OperationCanceledException) when(ct.IsCancellationRequested){throw;}
            catch(Exception){log?.LogWarning("Trabajo de correo no conciliado; se aplica el lease sin reenvío incierto.");}
        }
        return procesados;
    }
}
