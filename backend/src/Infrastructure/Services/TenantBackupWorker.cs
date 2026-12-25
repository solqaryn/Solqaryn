using System.IO.Pipelines;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using MySql.Data.MySqlClient;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using System.Text.Json;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Un único trabajador en VPS, nunca habilitado por defecto en Render.
/// Usa contexto offline para agenda/lease, y una segunda cuenta SELECT para exportar.</summary>
public sealed class TenantBackupWorker(IServiceScopeFactory scopes,IConfiguration cfg,TimeProvider clock,ILogger<TenantBackupWorker> log):BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if(cfg["TiendaPublicacion:ProveedorHosting"]!="hostinger-vps"||!cfg.GetValue<bool>("RespaldoEmpresa:TrabajadorActivo")||!cfg.GetValue<bool>("RespaldoEmpresa:Operativo"))
            throw new InvalidOperationException("Trabajador sólo autorizado en VPS configurado.");
        using var timer=new PeriodicTimer(TimeSpan.FromMinutes(2));
        do{
            try{await CicloAsync(stoppingToken);}
            catch(OperationCanceledException) when(stoppingToken.IsCancellationRequested){break;}
            catch(Exception ex){log.LogWarning("Ciclo de respaldo no completado ({Tipo}).",ex.GetType().Name);}
        }while(await timer.WaitForNextTickAsync(stoppingToken));
    }
    private async Task CicloAsync(CancellationToken ct)
    {
        using var scope=scopes.CreateScope();
        var sp=scope.ServiceProvider;
        // No recurrir a un HttpContext ficticio ni conceder autoridad a una sesión web.
        await using var db=new AppDbContext(sp.GetRequiredService<DbContextOptions<AppDbContext>>());
        var entitlement=new TenantBackupEntitlement(db,clock);
        var now=clock.GetUtcNow().UtcDateTime;var periodo=AgendaRespaldoEmpresa.Periodo(now);
        var files=sp.GetRequiredService<TenantBackupFileStore>();var keys=sp.GetRequiredService<TenantBackupKeyRing>();
        await RetirarVencidosAsync(db,files,now,ct);
        var agendas=await db.Set<AgendaRespaldoEmpresa>().AsNoTracking().Where(a=>a.Activa&&
            !db.Set<TrabajoRespaldoEmpresa>().Any(t=>t.EmpresaId==a.EmpresaId&&t.PeriodoUtc==periodo)).OrderBy(a=>a.EmpresaId).Take(100).ToListAsync(ct);
        foreach(var a in agendas)
        {
            if(a.Vencimiento(now)>now||await entitlement.LeerAsync(a.EmpresaId,ct) is null)continue;
            var job=new TrabajoRespaldoEmpresa(a.EmpresaId,now);db.Add(job);
            RegistrarEvento(db,job,now,"Respaldo semanal programado.","Exito");
            try{await db.SaveChangesAsync(ct);}
            catch(DbUpdateException ex) when(ex.GetBaseException() is MySqlException {Number:1062}){}
            finally{db.ChangeTracker.Clear();}
        }
        var trabajo=await db.Set<TrabajoRespaldoEmpresa>().Where(x=>(x.Intentos<3&&x.Estado==EstadoRespaldoEmpresa.Pendiente)||
            (x.Estado==EstadoRespaldoEmpresa.Procesando&&x.LeaseHastaUtc<=now)).OrderBy(x=>x.CreadoUtc).FirstOrDefaultAsync(ct);
        if(trabajo is null)return;
        var jobId=Guid.ParseExact(trabajo.Id,"N");
        var leaseAnterior=trabajo.Lease;var soloConciliar=trabajo.Intentos>=3;
        var hayFinal=files.ExisteFinal(trabajo.EmpresaId,jobId);
        if(soloConciliar&&(!hayFinal||trabajo.ClaveVersion is null))
        {
            trabajo.AgotarLease(now);
            RegistrarEvento(db,trabajo,now,"Se agotaron los intentos de respaldo.","Error","INTENTOS-AGOTADOS");
            try{await db.SaveChangesAsync(ct);}catch(DbUpdateConcurrencyException){return;}
            if(leaseAnterior is not null)try{files.EliminarTemporal(trabajo.EmpresaId,jobId,leaseAnterior);}catch(IOException){}
            return;
        }
        var lease=soloConciliar?trabajo.TomarParaConciliar(now,TimeSpan.FromHours(2)):trabajo.Tomar(now,TimeSpan.FromHours(2));
        RegistrarEvento(db,trabajo,now,soloConciliar?"Conciliación de respaldo iniciada.":"Proceso de respaldo iniciado.","Exito");
        try{await db.SaveChangesAsync(ct);}catch(DbUpdateConcurrencyException){return;}
        if(leaseAnterior is not null)try{files.EliminarTemporal(trabajo.EmpresaId,jobId,leaseAnterior);}catch(IOException){log.LogWarning("Temporal previo requiere conciliación.");}
        byte[]? key=null;
        bool temporal=false,publicado=false;
        try
        {
            var limite=await entitlement.LeerAsync(trabajo.EmpresaId,ct)??throw new InvalidOperationException("Contrato inactivo.");
            var version=trabajo.ClaveVersion??keys.VersionActual;key=keys.Obtener(version);
            trabajo.PrepararCifrado(lease,clock.GetUtcNow().UtcDateTime,version);
            await db.SaveChangesAsync(ct); // Persistir versión antes de producir el archivo.
            var max=checked(limite.MaxBytes+limite.MaxBytes/10+1024*1024);
            (long Bytes,string Sha256) evidencia;
            if(files.ExisteFinal(trabajo.EmpresaId,jobId))
            {
                // Recuperación de commit incierto: nunca sobrescribir ni exportar
                // de nuevo un archivo final autenticado para el mismo trabajo.
                publicado=true;
                evidencia=await files.VerificarFinalAsync(trabajo.EmpresaId,jobId,key,max,ct);
            }
            else
            {
            if(soloConciliar)throw new InvalidOperationException("Archivo final ausente en conciliación.");
            var connectionString=cfg["RespaldoEmpresa:ConexionSoloLectura"]??"";
            await using var connection=TenantBackupReadOnlyConnection.Crear(connectionString,cfg["RespaldoEmpresa:HostLectura"]??"");
            await TenantBackupReadOnlyConnection.AcreditarAsync(connection,cfg["RespaldoEmpresa:HostCuentaLectura"]??"",ct);
            using var budget=CancellationTokenSource.CreateLinkedTokenSource(ct);budget.CancelAfter(TimeSpan.FromMinutes(70));
            var cancel=budget.Token;
            var writer=sp.GetRequiredService<TenantBackupSnapshotWriter>();
            await using(var encrypted=files.CrearTemporal(trabajo.EmpresaId,jobId,lease,checked(limite.MaxBytes+limite.MaxBytes/10+1024*1024)))
            {
                temporal=true;
                var pipe=new Pipe(new PipeOptions(pauseWriterThreshold:256*1024,resumeWriterThreshold:128*1024));
                async Task Producir()
                {
                    Exception? error=null;
                    try{await using var dst=pipe.Writer.AsStream(leaveOpen:true);await writer.EscribirZipAsync(connection,trabajo,lease,now,dst,limite.MaxBytes,cancel);}
                    catch(Exception e){error=e;budget.Cancel();throw;}
                    finally{await pipe.Writer.CompleteAsync(error);}
                }
                async Task Cifrar()
                {
                    Exception? error=null;
                    try{await using var src=pipe.Reader.AsStream(leaveOpen:true);await TenantBackupArchiveCrypto.EncryptAsync(src,encrypted,key!,trabajo.EmpresaId,jobId,checked(limite.MaxBytes+limite.MaxBytes/10+1024*1024),cancel);}
                    catch(Exception e){error=e;budget.Cancel();throw;}
                    finally{await pipe.Reader.CompleteAsync(error);}
                }
                await Task.WhenAll(Producir(),Cifrar());
            }
            evidencia=await files.VerificarTemporalAsync(trabajo.EmpresaId,jobId,lease,key,max,ct);
            }
            // Volver a verificar contrato y lease después del trabajo costoso.
            if(await entitlement.LeerAsync(trabajo.EmpresaId,ct) is not { } vigente||vigente.MaxBytes<limite.MaxBytes)
                throw new InvalidOperationException("Contrato cambió durante respaldo.");
            await using var finalizar=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.ReadCommitted,ct);
            // Serializar publicación con cualquier otro actor que intente adquirir o concluir el lease.
            var bloqueado=await db.Database.SqlQuery<string>($"SELECT Id AS Value FROM TrabajosRespaldoEmpresa WHERE Id={trabajo.Id} FOR UPDATE").ToListAsync(ct);
            if(bloqueado.Count!=1)throw new InvalidOperationException("Trabajo no localizable.");
            await db.Entry(trabajo).ReloadAsync(ct);
            var fin=clock.GetUtcNow().UtcDateTime;
            if(trabajo.Estado!=EstadoRespaldoEmpresa.Procesando||trabajo.Lease!=lease||trabajo.LeaseHastaUtc<=fin)
                throw new InvalidOperationException("Lease vencido.");
            if(!publicado){files.Publicar(trabajo.EmpresaId,jobId,lease);temporal=false;publicado=true;}
            trabajo.Completar(lease,fin,evidencia.Bytes,evidencia.Sha256,version,fin.AddDays(vigente.RetencionSemanas*7));
            RegistrarEvento(db,trabajo,fin,"Respaldo cifrado verificado y disponible.","Exito");
            await db.SaveChangesAsync(ct);await finalizar.CommitAsync(ct);
        }
        catch(Exception ex)
        {
            // No exponer rutas, SQL, contenido, locators ni excepciones externas.
            log.LogWarning("Trabajo de respaldo falló ({Tipo}).",ex.GetType().Name);
            if(!ct.IsCancellationRequested)
            {
                // Descartar cualquier entidad/auditoría no confirmada de la transacción fallida.
                db.ChangeTracker.Clear();
                var actual=await db.Set<TrabajoRespaldoEmpresa>().SingleOrDefaultAsync(x=>x.Id==trabajo.Id,ct);
                var fin=clock.GetUtcNow().UtcDateTime;
                if(actual is not null&&actual.Estado==EstadoRespaldoEmpresa.Procesando&&actual.Lease==lease&&actual.LeaseHastaUtc>fin)
                {
                    // Si el final existe y no se pudo confirmar, no se marca
                    // disponible ni se borra. Otro ciclo lo conciliará. Si el
                    // cifrado/huella falló, detener en estado terminal.
                    if(!publicado||ex is CryptographicException or System.IO.InvalidDataException)
                    {
                        actual.Fallar(lease,fin,"RESPALDO-NO-VALIDADO",!publicado);
                        RegistrarEvento(db,actual,fin,"El respaldo no pudo validarse.","Error","RESPALDO-NO-VALIDADO");
                        try{await db.SaveChangesAsync(ct);}catch(DbUpdateConcurrencyException){}
                    }
                }
            }
        }
        finally
        {
            if(key is not null)CryptographicOperations.ZeroMemory(key);
            if(temporal)try{files.EliminarTemporal(trabajo.EmpresaId,jobId,lease);}catch(Exception ex){log.LogWarning("Temporal requiere conciliación ({Tipo}).",ex.GetType().Name);}
        }
    }
    private async Task RetirarVencidosAsync(AppDbContext db,TenantBackupFileStore files,DateTime now,CancellationToken ct)
    {
        var vencidos=await db.Set<TrabajoRespaldoEmpresa>().Where(t=>
            t.ExpiraUtc<=now&&(t.Estado==EstadoRespaldoEmpresa.Disponible||t.Estado==EstadoRespaldoEmpresa.Vencido&&t.ArchivoEliminadoUtc==null))
            .OrderBy(t=>t.ExpiraUtc).Take(100).ToListAsync(ct);
        foreach(var job in vencidos)
        {
            try
            {
                if(job.Estado==EstadoRespaldoEmpresa.Disponible)
                {job.Vencer(now);RegistrarEvento(db,job,now,"Venció la retención del respaldo.","Exito");await db.SaveChangesAsync(ct);}
                // Se retira sólo después de confirmar que las nuevas lecturas
                // están bloqueadas por el estado Vencido.
                files.EliminarVencido(job.EmpresaId,Guid.ParseExact(job.Id,"N"));
                job.ConfirmarRetiro(now);RegistrarEvento(db,job,now,"Archivo vencido retirado.","Exito");await db.SaveChangesAsync(ct);
            }
            catch(Exception ex) when(ex is DbUpdateConcurrencyException or IOException or UnauthorizedAccessException)
            {log.LogWarning("Retención pendiente de conciliación ({Tipo}).",ex.GetType().Name);}
            finally{db.ChangeTracker.Clear();}
        }
    }
    // Autoridad del trabajador: agenda y lease persistidos, no una cuenta de usuario.
    // El registro queda exclusivamente en la empresa propietaria; nunca en auditoría global.
    private static void RegistrarEvento(AppDbContext db,TrabajoRespaldoEmpresa trabajo,DateTime utc,string descripcion,string resultado,string? error=null)
    {
        db.Set<RegistroAuditoria>().Add(new RegistroAuditoria {
            Fecha=utc,UsuarioId=null,NombreUsuario="Sistema (respaldo semanal)",EmpresaId=trabajo.EmpresaId,
            AmbitoAutoridad=AmbitoAutorizacion.Empresa,OrigenAutorizacion=null,
            Modulo=ModuloSistema.Configuracion,Accion=AccionPermiso.GestionarRespaldos,
            Entidad="TrabajoRespaldoEmpresa",Descripcion=descripcion,Resultado=resultado,Error=error,
            CorrelationId=trabajo.Id,ValoresNuevos=JsonSerializer.Serialize(new {trabajo.Id,trabajo.Estado,trabajo.PeriodoUtc,trabajo.Intentos})
        });
    }

}
