using System.Data;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Solqaryn.Application.Common;
using Solqaryn.Application.Security;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

// Sólo proceso privado sin HTTP. Reutiliza transporte, alcance y política de
// lease/outbox existentes; una entrega no es verificación del contacto.
internal sealed class EntregaVerificacionContactoCorreo(IServiceScopeFactory scopes,TimeProvider reloj,
    IConfiguration cfg,ITransporteCorreoRecuperacion transporte,ILogger<EntregaVerificacionContactoCorreo>? log=null)
{
    private sealed record Elementos(IDesafioContactoRecuperacion Desafio,VerificacionContactoCorreoOutbox Outbox);
    private sealed record Paquete(PistaEntregaVerificacionCorreo Pista,Guid Lease,long Revision,DateTime Hasta,
        string Destino,string Codigo,string Id);
    private const int MaxIntentos=3;
    private DateTime Ahora()
    {
        var utc=reloj.GetUtcNow().UtcDateTime;
        // datetime(6) en MySQL, evita distinguir ticks sub-microsegundo del mismo lease.
        return new DateTime(utc.Ticks-utc.Ticks%10,DateTimeKind.Utc);
    }
    private static DateTime Utc(DateTime d)=>DateTime.SpecifyKind(d,DateTimeKind.Utc);
    private static DateTime? Utc(DateTime? d)=>d.HasValue?Utc(d.Value):null;

    private ColaCorreoVerificacionContacto Alcance(IServiceProvider sp,AppDbContext db)=>
        new(db,sp.GetRequiredService<ContactoRecuperacionClaves>(),cfg,reloj);
    private static bool Permite(ColaCorreoVerificacionContacto alcance,PistaEntregaVerificacionCorreo p)
        =>alcance.HabilitadaTitular(CanalContactoRecuperacion.Correo,p.Empresa??0,p.Usuario??p.Cuenta!.Value);
    private static bool Activa(VerificacionContactoCorreoOutbox o)=>o.Estado is EstadoEntregaRecuperacion.Pendiente or EstadoEntregaRecuperacion.Adjudicada;
    private static EstadoOutboxRecuperacion Leer(VerificacionContactoCorreoOutbox o)=>new(o.Estado,o.Intentos,o.Revision,
        o.LeaseId,Utc(o.LeaseHastaUtc),Utc(o.NoAntesUtc),Utc(o.ExpiraUtc),Utc(o.CerradoUtc));

    private static void Aplicar(VerificacionContactoCorreoOutbox o,TransicionOutboxRecuperacion r)
    {
        if(!r.Mutado)return;
        if(r.Estado.Revision!=checked(o.Revision+1))throw new InvalidOperationException("Revisión de verificación inválida.");
        if(r.Estado.Estado is EstadoEntregaRecuperacion.Entregada or EstadoEntregaRecuperacion.Cancelada or EstadoEntregaRecuperacion.FalloTerminal)
        {
            EstadoRecuperacionPersistencia.CerrarEntrega(o,r.Estado.Estado,r.Estado.CerradoUtc!.Value);return;
        }
        o.Estado=r.Estado.Estado;o.Intentos=r.Estado.Intentos;o.Revision=r.Estado.Revision;
        o.LeaseId=r.Estado.LeaseId;o.LeaseHastaUtc=r.Estado.LeaseHastaUtc;o.NoAntesUtc=r.Estado.NoAntesUtc;
    }

    private static async Task<Elementos?> CargarAsync(AppDbContext db,RecuperacionBloqueos locks,
        PistaEntregaVerificacionCorreo p,CancellationToken ct)
    {
        if(!await locks.BloquearVerificacionCorreoAsync(p,ct))return null;
        db.AutorizarEntregaVerificacionCorreo(p.Usuario,p.Empresa,p.Cuenta,p.Desafio);
        var o=await db.Set<VerificacionContactoCorreoOutbox>().SingleOrDefaultAsync(x=>x.DesafioId==p.Desafio,ct);
        IDesafioContactoRecuperacion? d=p.Usuario.HasValue?
            await db.Set<UsuarioDesafioContacto>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==p.Desafio,ct):
            await db.Set<CuentaClienteDesafioContacto>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==p.Desafio,ct);
        return o is null||d is null?null:new(d,o);
    }
    private async Task<bool> Vigente(Elementos e,PistaEntregaVerificacionCorreo p,ColaCorreoVerificacionContacto alcance,
        RecuperacionBloqueos locks,DateTime ahora,CancellationToken ct)=>
        Permite(alcance,p)&&e.Outbox.CoincideActivo(e.Desafio,ahora)&&
            await locks.VigenteVerificacionCorreoAsync(p,ahora,ct);

    private static (string Destino,string Codigo)? Material(Elementos e,PistaEntregaVerificacionCorreo p,
        ContactoRecuperacionClaves claves,ColaCorreoVerificacionContacto alcance)
    {
        try
        {
            var d=e.Desafio;var o=e.Outbox;
            if(d.ClaveVersion is not >0||d.ClaveVersion!=o.ClaveVersion)return null;
            int version=d.ClaveVersion.Value;
            var ctx=ContactoRecuperacionCiclo.Contexto(p.Empresa??0,p.Usuario??p.Cuenta!.Value,d.Canal,d.Id);
            using var keys=claves.Obtener(version);
            string destino=ContactoRecuperacionCrypto.Descifrar(new(version,d.DestinoNonce!,d.DestinoCifrado!,d.DestinoTag!),ctx,keys.Cifrado);
            string codigo=ContactoRecuperacionCrypto.DescifrarComprobanteEntrega(new(version,o.Nonce!,o.Cifrado!,o.Tag!),ctx,keys.Cifrado);
            if(!string.Equals(ContactoRecuperacionValidacion.CanonizarCorreo(destino),destino,StringComparison.Ordinal)||
                !alcance.DestinoPermitido(destino)||!ContactoRecuperacionCrypto.VerificarComprobante(codigo,d.ComprobanteHmac??[],ctx,version,keys.Comprobante))
                return null;
            return (destino,codigo);
        }
        catch(Exception ex) when(ex is CryptographicException or ArgumentException or InvalidOperationException)
        {return null;}
    }

    private async Task<Paquete?> AdjudicarAsync(PistaEntregaVerificacionCorreo p,CancellationToken ct)
    {
        await using var scope=scopes.CreateAsyncScope();var sp=scope.ServiceProvider;
        var db=sp.GetRequiredService<AppDbContext>();var alcance=Alcance(sp,db);
        if(!Permite(alcance,p))return null; // ensayo: no abrir ni mutar material de otros titulares
        var locks=sp.GetRequiredService<RecuperacionBloqueos>();
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        var e=await CargarAsync(db,locks,p,ct);if(e is null||!Activa(e.Outbox))return null;
        var ahora=Ahora();
        if(!await Vigente(e,p,alcance,locks,ahora,ct))
        {
            EstadoRecuperacionPersistencia.CerrarEntrega(e.Outbox,EstadoEntregaRecuperacion.Cancelada,ahora);
            await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return null;
        }
        var lease=Guid.NewGuid();
        var r=EvaluadorOutboxRecuperacion.Adjudicar(Leer(e.Outbox),ahora,lease,true,false,MaxIntentos,TimeSpan.FromSeconds(60));
        if(!r.PuedeEntregar)
        {
            Aplicar(e.Outbox,r);if(r.Mutado)await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);return null;
        }
        var material=Material(e,p,sp.GetRequiredService<ContactoRecuperacionClaves>(),alcance);
        if(!material.HasValue)
        {
            EstadoRecuperacionPersistencia.CerrarEntrega(e.Outbox,EstadoEntregaRecuperacion.FalloTerminal,ahora);
            await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return null;
        }
        Aplicar(e.Outbox,r);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        string id=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(
            "solqaryn-verificacion-contacto-v1:"+p.Desafio.ToString("D")))).ToLowerInvariant();
        return new(p,lease,r.Estado.Revision,r.Estado.LeaseHastaUtc!.Value,material.Value.Destino,material.Value.Codigo,id);
    }

    private static bool LeaseCoincide(Elementos e,Paquete p,DateTime ahora)=>
        e.Outbox.Estado==EstadoEntregaRecuperacion.Adjudicada&&e.Outbox.LeaseId==p.Lease&&e.Outbox.Revision==p.Revision&&
        e.Outbox.LeaseHastaUtc.HasValue&&Utc(e.Outbox.LeaseHastaUtc.Value)==p.Hasta&&p.Hasta>ahora;

    private async Task<bool> RevalidarAsync(Paquete p,CancellationToken ct)
    {
        await using var scope=scopes.CreateAsyncScope();var sp=scope.ServiceProvider;
        var db=sp.GetRequiredService<AppDbContext>();var alcance=Alcance(sp,db);
        if(!Permite(alcance,p.Pista))return false;
        var locks=sp.GetRequiredService<RecuperacionBloqueos>();
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        var e=await CargarAsync(db,locks,p.Pista,ct);var ahora=Ahora();
        if(e is null||!LeaseCoincide(e,p,ahora)||!await Vigente(e,p.Pista,alcance,locks,ahora,ct))return false;
        var actual=Material(e,p.Pista,sp.GetRequiredService<ContactoRecuperacionClaves>(),alcance);
        bool coincide=actual.HasValue&&string.Equals(actual.Value.Destino,p.Destino,StringComparison.Ordinal)&&
            string.Equals(actual.Value.Codigo,p.Codigo,StringComparison.Ordinal);
        await tx.CommitAsync(ct);return coincide;
    }

    private async Task ResultadoAsync(Paquete p,TransicionCorreoSeguridad resultado,CancellationToken ct)
    {
        await using var scope=scopes.CreateAsyncScope();var sp=scope.ServiceProvider;
        var db=sp.GetRequiredService<AppDbContext>();var alcance=Alcance(sp,db);
        if(!Permite(alcance,p.Pista))return;
        var locks=sp.GetRequiredService<RecuperacionBloqueos>();
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        var e=await CargarAsync(db,locks,p.Pista,ct);var ahora=Ahora();
        if(e is null||!LeaseCoincide(e,p,ahora))return;
        if(!await Vigente(e,p.Pista,alcance,locks,ahora,ct))
        {
            EstadoRecuperacionPersistencia.CerrarEntrega(e.Outbox,EstadoEntregaRecuperacion.Cancelada,ahora);
        }
        else
        {
            bool aceptado=resultado.AceptadoPorServidor&&resultado.Resultado==ResultadoEnvioSeguridad.AceptacionGraph;
            bool reintento=resultado.FalloCierto&&resultado.PuedeReintentar&&resultado.Resultado==ResultadoEnvioSeguridad.FalloCiertoReintentable;
            var r=EvaluadorOutboxRecuperacion.Resultado(Leer(e.Outbox),ahora,p.Lease,true,aceptado,reintento,false,MaxIntentos,TimeSpan.FromSeconds(10));
            Aplicar(e.Outbox,r);
        }
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }

    internal async Task<int> ProcesarLoteAsync(CancellationToken ct)
    {
        if(!cfg.GetValue<bool>("RecuperacionCorreo:VerificacionContactoHabilitada")||
            !cfg.GetValue<bool>("RecuperacionCorreo:TrabajadorHabilitado")||
            !cfg.GetValue<bool>("RecuperacionCorreo:CanalHabilitado")||
            cfg["RecuperacionCorreo:Proveedor"]!="MicrosoftGraph")return 0;
        IReadOnlyList<PistaEntregaVerificacionCorreo> pistas;
        await using(var scope=scopes.CreateAsyncScope())
        {
            var db=scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var locks=scope.ServiceProvider.GetRequiredService<RecuperacionBloqueos>();
            await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
            pistas=await locks.DescubrirVerificacionCorreoAsync(Ahora(),ct);await tx.CommitAsync(ct);
        }
        int procesadas=0;
        foreach(var pista in pistas)
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                var p=await AdjudicarAsync(pista,ct);if(p is null)continue;
                TransicionCorreoSeguridad resultado;
                try
                {
                    string texto="Código para verificar tu correo de recuperación SOLQARYN: "+p.Codigo+". Si no solicitaste esta verificación, ignora el mensaje. No compartas el código.";
                    resultado=await transporte.EntregarAsync(p.Destino,texto,p.Id,t=>RevalidarAsync(p,t),p.Hasta,ct);
                }
                catch(OperationCanceledException) when(ct.IsCancellationRequested){throw;}
                catch(Exception){resultado=new(ResultadoEnvioSeguridad.EntregaIncierta,false,false,false);}
                await ResultadoAsync(p,resultado,ct);procesadas++;
            }
            catch(OperationCanceledException) when(ct.IsCancellationRequested){throw;}
            catch(Exception){log?.LogWarning("Entrega de verificación privada no completada.");}
        }
        return procesadas;
    }
}
