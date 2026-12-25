using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Configuration;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using System.Security.Cryptography;

namespace Solqaryn.Infrastructure.Services;

public sealed class TenantBackupManagementService(AppDbContext db,ICurrentUserService current,IPermisoService permisos,
    IAuditoriaService auditoria,TenantBackupEntitlement entitlement,IServiceProvider services,TenantBackupKeyRing keys,IConfiguration cfg,TimeProvider clock)
{
    public sealed record Agenda(bool Activa,int DiaUtc,int HoraUtc,string? Version);
    public sealed record Trabajo(string Id,DateTime PeriodoUtc,string Estado,DateTime CreadoUtc,DateTime? FinalUtc,DateTime? ExpiraUtc,long? Bytes,string? CodigoError);
    public sealed record Vista(int EmpresaId,bool Contratado,bool Operativo,TenantBackupEntitlement.Limite? Limite,Agenda Agenda,IReadOnlyList<Trabajo> Trabajos);
    public sealed class Descarga(Stream archivo,byte[] key,int empresa,Guid trabajo,long limite):IAsyncDisposable
    {
        public string Nombre=>"solqaryn-respaldo-"+trabajo.ToString("N")+".zip";
        public Task CopiarAsync(Stream destino,CancellationToken ct)=>TenantBackupArchiveCrypto.ReadVerifiedAsync(archivo,destino,key,empresa,trabajo,limite,ct);
        public async ValueTask DisposeAsync(){CryptographicOperations.ZeroMemory(key);await archivo.DisposeAsync();}
    }
    private static DateTime Utc(DateTime d)=>DateTime.SpecifyKind(d,DateTimeKind.Utc);
    private static Trabajo Proyectar(TrabajoRespaldoEmpresa t)=>new(t.Id,Utc(t.PeriodoUtc),t.Estado.ToString(),Utc(t.CreadoUtc),t.FinalUtc is DateTime fin?Utc(fin):null,t.ExpiraUtc is DateTime expira?Utc(expira):null,t.Bytes,t.CodigoError);
    private async Task<int> AutorizarAsync(AccionPermiso accion)
    {
        if(!current.EstaAutenticado||current.EsSesionPlataforma||current.RevisionPlataformaId is not null||db.AuthorizedEmpresaId is not int empresa||empresa<=0)
            throw new ForbiddenAccessException("Respaldo exclusivo de una sesión empresarial autorizada.");
        await permisos.VerificarPermisoAsync(empresa,ModuloSistema.Configuracion,accion);return empresa;
    }
    private async Task<TenantBackupEntitlement.Limite> ExigirContrato(int empresa,CancellationToken ct)=>
        await entitlement.LeerAsync(empresa,ct)??throw new ForbiddenAccessException("Tu plan no tiene respaldo semanal habilitado.");
    public async Task<Vista> ConsultarAsync(CancellationToken ct)
    {
        var empresa=await AutorizarAsync(AccionPermiso.VerRespaldos);var limite=await entitlement.LeerAsync(empresa,ct);
        if(limite is null)return new(empresa,false,false,null,new(false,0,0,null),[]);
        var a=await db.Set<AgendaRespaldoEmpresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==empresa,ct);
        var trabajos=await db.Set<TrabajoRespaldoEmpresa>().AsNoTracking().Where(x=>x.EmpresaId==empresa).OrderByDescending(x=>x.CreadoUtc).Take(30)
            .ToListAsync(ct);
        return new(empresa,true,cfg.GetValue<bool>("RespaldoEmpresa:Operativo"),limite,a is null?new(false,0,0,null):new(a.Activa,a.DiaUtc,a.HoraUtc,a.Version),
            trabajos.Select(Proyectar).ToArray());
    }
    public async Task<Agenda> GuardarAgendaAsync(Agenda dto,CancellationToken ct)
    {
        var empresa=await AutorizarAsync(AccionPermiso.GestionarRespaldos);await ExigirContrato(empresa,ct);
        if(dto.DiaUtc is <0 or >6||dto.HoraUtc is <0 or >23)throw new BusinessRuleException("Horario semanal UTC inválido.");
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        var actual=await db.Set<AgendaRespaldoEmpresa>().SingleOrDefaultAsync(x=>x.EmpresaId==empresa,ct);
        if(actual?.Version!=dto.Version)throw new ConflictException("La agenda cambió. Recarga antes de guardar.");
        if(actual is not null&&actual.Activa==dto.Activa&&actual.DiaUtc==dto.DiaUtc&&actual.HoraUtc==dto.HoraUtc)
            return new(actual.Activa,actual.DiaUtc,actual.HoraUtc,actual.Version);
        if(actual is null){actual=new AgendaRespaldoEmpresa(empresa,dto.DiaUtc,dto.HoraUtc,dto.Activa);db.Add(actual);}
        else actual.Configurar(dto.DiaUtc,dto.HoraUtc,dto.Activa);
        try
        {
            await db.SaveChangesAsync(ct);
            await auditoria.RegistrarEstrictoAsync(ModuloSistema.Configuracion,AccionPermiso.GestionarRespaldos,"Agenda semanal de respaldo actualizada.",empresa,entidad:"AgendaRespaldoEmpresa",valoresNuevos:new {actual.Activa,actual.DiaUtc,actual.HoraUtc});
            await tx.CommitAsync(ct);return new(actual.Activa,actual.DiaUtc,actual.HoraUtc,actual.Version);
        }
        catch(DbUpdateConcurrencyException){throw new ConflictException("La agenda cambió. Recarga antes de guardar.");}
        catch(DbUpdateException ex) when(ex.GetBaseException() is MySqlException {Number:1062}){throw new ConflictException("La agenda cambió. Recarga antes de guardar.");}
    }
    public async Task<Trabajo> SolicitarAsync(CancellationToken ct)
    {
        var empresa=await AutorizarAsync(AccionPermiso.GestionarRespaldos);await ExigirContrato(empresa,ct);
        if(!cfg.GetValue<bool>("RespaldoEmpresa:Operativo"))throw new BusinessRuleException("El servicio de respaldos todavía no está operativo.");
        var ahora=clock.GetUtcNow().UtcDateTime;var periodo=AgendaRespaldoEmpresa.Periodo(ahora);
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        var existente=await db.Set<TrabajoRespaldoEmpresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==empresa&&x.PeriodoUtc==periodo,ct);
        if(existente is not null)return Proyectar(existente);
        var job=new TrabajoRespaldoEmpresa(empresa,ahora);db.Add(job);
        try
        {
            await db.SaveChangesAsync(ct);
            await auditoria.RegistrarEstrictoAsync(ModuloSistema.Configuracion,AccionPermiso.GestionarRespaldos,"Respaldo semanal solicitado.",empresa,entidad:"TrabajoRespaldoEmpresa",valoresNuevos:new {job.Id,job.PeriodoUtc});
            await tx.CommitAsync(ct);return Proyectar(job);
        }
        catch(DbUpdateException ex) when(ex.GetBaseException() is MySqlException {Number:1062}){throw new ConflictException("El respaldo de esta semana ya se solicitó. Actualiza la lista.");}
    }
    public async Task<Descarga> PrepararDescargaAsync(string id,CancellationToken ct)
    {
        var empresa=await AutorizarAsync(AccionPermiso.DescargarRespaldo);
        var limite=await ExigirContrato(empresa,ct);var now=clock.GetUtcNow().UtcDateTime;
        if(!Guid.TryParseExact(id,"N",out var guid)||guid.ToString("N")!=id)throw new ResourceNotFoundException("Respaldo no disponible.");
        var job=await db.Set<TrabajoRespaldoEmpresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==id&&x.EmpresaId==empresa&&x.Estado==EstadoRespaldoEmpresa.Disponible&&x.ExpiraUtc>now,ct);
        if(job?.Sha256 is null||job.ClaveVersion is null)throw new ResourceNotFoundException("Respaldo no disponible.");
        var key=keys.Obtener(job.ClaveVersion);Stream? stream=null;
        try
        {
            var max=checked(limite.MaxBytes+limite.MaxBytes/10+1024*1024);
            stream=await services.GetRequiredService<TenantBackupFileStore>().AbrirVerificadoAsync(empresa,guid,job.Sha256,key,max,ct);
            // Revalidar membresía y permiso antes de emitir los bytes.
            if(await AutorizarAsync(AccionPermiso.DescargarRespaldo)!=empresa)throw new ForbiddenAccessException("Autorización cambió.");
            await auditoria.RegistrarEstrictoAsync(ModuloSistema.Configuracion,AccionPermiso.DescargarRespaldo,"Descarga de respaldo autorizada.",empresa,entidad:"TrabajoRespaldoEmpresa",valoresNuevos:new {job.Id});
            return new(stream,key,empresa,guid,max);
        }
        catch{CryptographicOperations.ZeroMemory(key);if(stream is not null)await stream.DisposeAsync();throw;}
    }
}
