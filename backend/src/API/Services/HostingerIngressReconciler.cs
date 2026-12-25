using Microsoft.EntityFrameworkCore;
using Solqaryn.Domain.Enums;
using System.Text.Json;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.API.Services;

/// <summary>Se ejecuta solamente en el contenedor auxiliar QA autorizado.
/// No escribe DNS ni usa socket Docker. Traefik tiene acceso sólo lectura
/// a los archivos dinámicos y gestiona ACME individual.</summary>
public sealed class HostingerIngressReconciler(IServiceScopeFactory scopes,IConfiguration cfg,TimeProvider clock,
    ILogger<HostingerIngressReconciler> log):BackgroundService
{
    private readonly Dictionary<string,DateTime> ultimos=new(StringComparer.Ordinal);
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        if(cfg["TiendaPublicacion:ProveedorHosting"]!="hostinger-vps"||!cfg.GetValue<bool>("TiendaPublicacion:VpsReconciliadorActivo")||
            Environment.GetEnvironmentVariable("SOLQARYN_ENV")!="QA")throw new InvalidOperationException("Reconciliador VPS QA no autorizado.");
        var root=cfg["TiendaPublicacion:VpsPublicHost"]??"";var admin=cfg["TiendaPublicacion:VpsAdminHost"]??"";
        if(!HostingerIngressPolicy.QaHostValido(root)||!HostingerIngressPolicy.QaHostValido(admin)||root==admin)throw new InvalidOperationException("Raíces no autorizadas.");
        using var timer=new PeriodicTimer(TimeSpan.FromMinutes(2));
        do{
            try{await CicloAsync(root,admin,ct);}
            catch(OperationCanceledException)when(ct.IsCancellationRequested){break;}
            catch(Exception ex){log.LogWarning("Política VPS pendiente ({Tipo}).",ex.GetType().Name);}
        }while(await timer.WaitForNextTickAsync(ct));
    }
    private static IQueryable<TiendaPublicacion> Activas(AppDbContext db)=>db.Set<TiendaPublicacion>().AsNoTracking().Where(r=>
        db.Set<Empresa>().Any(e=>e.Id==r.EmpresaId&&e.Activa&&!e.Eliminado));
    private async Task CicloAsync(string root,string admin,CancellationToken ct)
    {
        using var scope=scopes.CreateScope();var sp=scope.ServiceProvider;
        await using var db=new AppDbContext(sp.GetRequiredService<DbContextOptions<AppDbContext>>());
        var verifier=sp.GetRequiredService<ITiendaDominioVerifier>();
        if(verifier.Proveedor!="hostinger-vps")throw new InvalidOperationException("Proveedor incorrecto.");
        var now=clock.GetUtcNow().UtcDateTime;
        var rows=await Activas(db).ToListAsync(ct);
        var hosts=HostingerIngressPolicy.Hosts(root,admin,rows,now);
        await PublicarAsync(hosts,now,ct); // Primero habilitar enrutamiento ACME de nombres acreditados.
        var candidatos=rows.Where(r=>r.DominioPropioAutorizado&&r.DominioProveedorPreparado=="hostinger-vps"&&r.DominioPropio is not null&&r.DesafioDns is not null&&
            (!ultimos.TryGetValue(r.DominioPropio,out var t)||t<now.AddMinutes(-4))&&
            (r.DominioDnsAcreditadoHastaUtc<=now.AddHours(12)||r.DominioValidoHastaUtc is null||r.DominioValidoHastaUtc<=now.AddHours(12)))
            .OrderBy(r=>ultimos.GetValueOrDefault(r.DominioPropio!,DateTime.MinValue)).Take(12).ToArray();
        foreach(var r in candidatos)
        {
            ct.ThrowIfCancellationRequested();var d=r.DominioPropio!;var desafio=r.DesafioDns!;ultimos[d]=now;
            var estado=await verifier.VincularAsync(d,desafio,ct);
            // Una caída de resolvedor no renueva nada; la prueba previa caduca.
            if(estado.Estado=="proveedor-no-disponible")continue;
            var utc=clock.GetUtcNow().UtcDateTime;
            bool tls=estado.DnsAcreditado&&await verifier.VerificarAsync(d,desafio,ct);
            DateTime? dnsHasta=estado.DnsAcreditado?utc.AddHours(24):null;
            DateTime? tlsHasta=tls?utc.AddHours(24):null;
            // Evitar cambiar versión por una comprobación de TLS aún pendiente
            // si la prueba DNS tiene vigencia suficiente.
            if(estado.DnsAcreditado&&!tls&&r.DominioProveedorVerificado is null&&r.DominioDnsAcreditadoHastaUtc>utc.AddHours(12))continue;
            var version=Guid.NewGuid().ToString("N");
            await using var tx=await db.Database.BeginTransactionAsync(ct);
            var cuenta=await db.Set<TiendaPublicacion>().Where(x=>x.EmpresaId==r.EmpresaId&&x.Version==r.Version&&x.DominioPropio==d&&x.DominioPropioAutorizado)
                .ExecuteUpdateAsync(set=>set.SetProperty(x=>x.DominioDnsAcreditadoHastaUtc,dnsHasta)
                    .SetProperty(x=>x.DominioProveedorVerificado,tls?"hostinger-vps":null)
                    .SetProperty(x=>x.DominioVerificadoUtc,tls?(DateTime?)utc:null)
                    .SetProperty(x=>x.DominioValidoHastaUtc,tlsHasta).SetProperty(x=>x.Version,version),ct);
            if(cuenta!=1)continue; // La plataforma modificó el registro mientras se comprobaba.
            db.RegistrosAuditoria.Add(new RegistroAuditoria{NombreUsuario="SYSTEM:VPS-DOMINIO",EmpresaId=r.EmpresaId,AmbitoAutoridad=AmbitoAutorizacion.Plataforma,Modulo=ModuloSistema.ConfiguracionPlataforma,Accion=AccionPermiso.Editar,Entidad=nameof(TiendaPublicacion),ReferenciaId=r.EmpresaId,Descripcion="Conciliación automática de DNS y HTTPS del VPS QA.",ValoresNuevos=JsonSerializer.Serialize(new{DnsAcreditado=estado.DnsAcreditado,HttpsAcreditado=tls})});
            await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);db.ChangeTracker.Clear();
        }
        now=clock.GetUtcNow().UtcDateTime;
        var actuales=await Activas(db).ToListAsync(ct);
        await PublicarAsync(HostingerIngressPolicy.Hosts(root,admin,actuales,now),now,ct);
        foreach(var d in ultimos.Keys.Where(x=>!actuales.Any(r=>r.DominioPropio==x&&r.DominioPropioAutorizado)).ToArray())ultimos.Remove(d);
    }
    private Task PublicarAsync(IReadOnlyList<string> hosts,DateTime now,CancellationToken ct)
        =>PublicarArchivosAsync(hosts,now,ct);
    private async Task PublicarArchivosAsync(IReadOnlyList<string> hosts,DateTime now,CancellationToken ct)
    {
        await HostingerIngressPolicy.AtomicAsync(cfg["TiendaPublicacion:VpsPolicyDirectory"]??"","hosts.json",HostingerIngressPolicy.GatewayJson(hosts,now),ct);
        await HostingerIngressPolicy.AtomicAsync(cfg["TiendaPublicacion:VpsProxyDirectory"]??"","solqaryn.yaml",HostingerIngressPolicy.TraefikJson(hosts),ct);
    }
}
