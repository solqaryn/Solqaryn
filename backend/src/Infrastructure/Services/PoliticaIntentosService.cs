using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

public sealed class PoliticaIntentosService(AppDbContext db,ICurrentUserService actual,IUsuarioScopeService scope,
    IPermisoService permisos,IAuditoriaService auditoria,TimeProvider reloj):IPoliticaIntentosService
{
    private async Task ExigirGlobal(AccionPermiso accion,CancellationToken ct)
    {
        if(!actual.EstaAutenticado||!actual.EsSesionPlataforma||actual.EmpresaEntradaId.HasValue||actual.RevisionPlataformaId is not null||
            db.AuthorizedEmpresaId.HasValue||!await scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,accion,ct))
            throw new ForbiddenAccessException("Configuración de seguridad no autorizada.");
        db.AutorizarPoliticaIntentos(null,accion==AccionPermiso.Editar);
    }
    private async Task<int> ExigirEmpresa(AccionPermiso accion,CancellationToken ct)
    {
        if(!actual.EstaAutenticado||actual.RevisionPlataformaId is not null||actual.EsSesionPlataforma||
            db.AuthorizedEmpresaId is not int empresa||await scope.ObtenerActualAsync(empresa,ct) is null)
            throw new ForbiddenAccessException("Configuración empresarial no autorizada.");
        await permisos.VerificarPermisoAsync(empresa,ModuloSistema.Configuracion,accion);
        db.AutorizarPoliticaIntentos(empresa,accion==AccionPermiso.Editar);
        return empresa;
    }
    private static PoliticaIntentosValoresDto Valores(PoliticaIntentos p)=>new(p.Umbral,(int)p.Ventana.TotalSeconds,(int)p.BloqueoBase.TotalSeconds,(int)p.BloqueoMaximo.TotalSeconds);
    private static PoliticaIntentosVistaDto Vista(PoliticaIntentosGlobal g,PoliticaIntentosEmpresa? e,bool global)
    {
        var p=PoliticaIntentosEfectiva.Resolver(g.Obtener(),e?.Obtener());
        return new(g.Proposito.ToString(),Valores(p.Valores),Valores(g.Obtener()),g.Revision,e?.Revision,!global&&e is null,p.AjustadaPorLimites,e?.ActualizadaUtc??g.ActualizadaUtc);
    }
    private static PoliticaIntentos Parsear(GuardarPoliticaIntentosDto dto,long revision)
    {
        ArgumentNullException.ThrowIfNull(dto);
        if(dto.Valores is null||revision<=0)throw new BusinessRuleException("Política inválida.");
        var v=dto.Valores;
        var p=new PoliticaIntentos(v.Umbral,TimeSpan.FromSeconds(v.VentanaSegundos),TimeSpan.FromSeconds(v.BloqueoBaseSegundos),TimeSpan.FromSeconds(v.BloqueoMaximoSegundos),revision);
        try{p.Validar();}catch(ArgumentException){throw new BusinessRuleException("Política fuera de límites seguros.");}
        return p;
    }
    private async Task<PoliticaIntentosGlobal> GlobalBloqueada(PropositoIntento proposito,CancellationToken ct)
    {
        if(!Enum.IsDefined(proposito))throw new BusinessRuleException("Propósito inválido.");
        if(db.Database.ProviderName?.Contains("MySQL",StringComparison.OrdinalIgnoreCase)==true)
        {
            await using var cmd=db.Database.GetDbConnection().CreateCommand();
            cmd.Transaction=db.Database.CurrentTransaction?.GetDbTransaction()??throw new InvalidOperationException("Transacción requerida.");
            cmd.CommandText="SELECT Proposito FROM PoliticasIntentosGlobales WHERE Proposito=@proposito FOR UPDATE";
            var p=cmd.CreateParameter();p.ParameterName="@proposito";p.Value=(int)proposito;cmd.Parameters.Add(p);
            if(await cmd.ExecuteScalarAsync(ct) is null)throw new ConflictException("Política no disponible.");
        }
        return await db.Set<PoliticaIntentosGlobal>().SingleAsync(g=>g.Proposito==proposito,ct);
    }
    private static void Revision(long esperada,long actual){if(esperada!=actual)throw new ConflictException("La política cambió. Actualiza antes de guardar.");}
    public async Task<IReadOnlyList<PoliticaIntentosVistaDto>> ConsultarGlobalAsync(CancellationToken ct=default)
    {
        await ExigirGlobal(AccionPermiso.Ver,ct);
        var rows=await db.Set<PoliticaIntentosGlobal>().AsNoTracking().OrderBy(x=>x.Proposito).ToListAsync(ct);
        return rows.Select(g=>Vista(g,null,true)).ToList();
    }
    public async Task<IReadOnlyList<PoliticaIntentosVistaDto>> ConsultarEmpresaAsync(CancellationToken ct=default)
    {
        var id=await ExigirEmpresa(AccionPermiso.Ver,ct);
        var gs=await db.Set<PoliticaIntentosGlobal>().AsNoTracking().OrderBy(x=>x.Proposito).ToListAsync(ct);
        var es=await db.Set<PoliticaIntentosEmpresa>().AsNoTracking().Where(x=>x.EmpresaId==id).ToListAsync(ct);
        return gs.Select(g=>Vista(g,es.SingleOrDefault(e=>e.Proposito==g.Proposito),false)).ToList();
    }
    public async Task<PoliticaIntentosVistaDto> GuardarGlobalAsync(PropositoIntento proposito,GuardarPoliticaIntentosDto dto,CancellationToken ct=default)
    {
        await ExigirGlobal(AccionPermiso.Editar,ct);
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        var g=await GlobalBloqueada(proposito,ct);Revision(dto.RevisionGlobal,g.Revision);
        if(dto.RevisionEmpresa.HasValue)throw new BusinessRuleException("Ámbito de política inválido.");
        var anterior=Vista(g,null,true);
        var p=Parsear(dto,g.Revision);
        if(Valores(p)==anterior.Valores){await tx.CommitAsync(ct);return anterior;}
        g.Actualizar(p,g.Revision,reloj.GetUtcNow().UtcDateTime);
        var nueva=Vista(g,null,true);
        await db.SaveChangesAsync(ct);
        await auditoria.RegistrarEstrictoAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,"Actualización política de seguridad.",entidad:"PoliticaIntentosGlobal",valoresAnteriores:anterior,valoresNuevos:nueva);
        await tx.CommitAsync(ct);return nueva;
    }
    public async Task<PoliticaIntentosVistaDto> GuardarEmpresaAsync(PropositoIntento proposito,GuardarPoliticaIntentosDto dto,CancellationToken ct=default)
    {
        var id=await ExigirEmpresa(AccionPermiso.Editar,ct);
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        var g=await GlobalBloqueada(proposito,ct);Revision(dto.RevisionGlobal,g.Revision);
        var e=await db.Set<PoliticaIntentosEmpresa>().SingleOrDefaultAsync(x=>x.EmpresaId==id&&x.Proposito==proposito,ct);
        if(e?.Revision!=dto.RevisionEmpresa)throw new ConflictException("La política cambió. Actualiza antes de guardar.");
        var anterior=Vista(g,e,false);var p=Parsear(dto,e?.Revision??1);
        try
        {
            if(e is null){e=new(id,proposito,p,g.Obtener(),reloj.GetUtcNow().UtcDateTime);db.Add(e);}
            else {if(Valores(e.Obtener())==Valores(p)&&e.RevisionGlobal==g.Revision){await tx.CommitAsync(ct);return anterior;}e.Actualizar(p,g.Obtener(),e.Revision,reloj.GetUtcNow().UtcDateTime);}
        }
        catch(ArgumentException){throw new BusinessRuleException("La política no cumple los límites de plataforma.");}
        var nueva=Vista(g,e,false);
        await db.SaveChangesAsync(ct);
        await auditoria.RegistrarEstrictoAsync(ModuloSistema.Configuracion,AccionPermiso.Editar,"Actualización política de seguridad empresarial.",entidad:"PoliticaIntentosEmpresa",valoresAnteriores:anterior,valoresNuevos:nueva);
        await tx.CommitAsync(ct);return nueva;
    }
    public async Task<PoliticaIntentosVistaDto> RestaurarEmpresaAsync(PropositoIntento proposito,RestaurarPoliticaIntentosDto dto,CancellationToken ct=default)
    {
        var id=await ExigirEmpresa(AccionPermiso.Editar,ct);
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        var g=await GlobalBloqueada(proposito,ct);Revision(dto.RevisionGlobal,g.Revision);
        var e=await db.Set<PoliticaIntentosEmpresa>().SingleOrDefaultAsync(x=>x.EmpresaId==id&&x.Proposito==proposito,ct)
            ??throw new ConflictException("La política cambió. Actualiza antes de guardar.");
        Revision(dto.RevisionEmpresa,e.Revision);
        var anterior=Vista(g,e,false);db.Remove(e);await db.SaveChangesAsync(ct);
        var nueva=Vista(g,null,false);
        await auditoria.RegistrarEstrictoAsync(ModuloSistema.Configuracion,AccionPermiso.Editar,"Restauración política global de seguridad.",entidad:"PoliticaIntentosEmpresa",valoresAnteriores:anterior,valoresNuevos:nueva);
        await tx.CommitAsync(ct);return nueva;
    }
}
