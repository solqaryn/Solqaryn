using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Infrastructure.Services;

public sealed partial class CatalogoGeograficoService
{
    private async Task<string> PrefijoTelefonicoVigente(int pais,int prefijo,CancellationToken ct)
    {
        var codigo=await (from v in DbTerritorial.PaisPrefijos
          join p in DbTerritorial.Paises on v.PaisId equals p.Id
          join pref in DbTerritorial.PrefijosInternacionales on v.PrefijoId equals pref.Id
          where v.PaisId==pais&&v.PrefijoId==prefijo&&p.Activo&&pref.Activo
          select pref.Codigo).SingleOrDefaultAsync(ct);
        return codigo??throw new BusinessRuleException("El prefijo no está autorizado para ese país o no está vigente.");
    }
    private async Task<ReglaTelefonicaPlataformaDto> VistaTelefonica(int id,CancellationToken ct)
    {
        var fila=await ContactoTelefonicoService.Consultar(DbTerritorial,false).SingleAsync(x=>x.Regla.Id==id,ct);
        return (await ContactoTelefonicoService.Proyectar(DbTerritorial,[fila],ct)).Single();
    }
    public async Task<GeoPaginaDto<ReglaTelefonicaPlataformaDto>> ListarTelefoniaPlataformaAsync(int? paisId,bool? activa,string? buscar,int pagina,int tamano,CancellationToken ct)
    {
        await ExigirGlobalAsync(AccionPermiso.Ver,ct);
        var q=ContactoTelefonicoService.Filtrar(ContactoTelefonicoService.Consultar(DbTerritorial,false),paisId,buscar,pagina,tamano);
        if(activa.HasValue)q=q.Where(x=>x.Regla.Activa==activa.Value);
        return await ContactoTelefonicoService.Paginar(DbTerritorial,q,pagina,tamano,ct);
    }

    public Task<ReglaTelefonicaPlataformaDto> RegistrarReglaTelefonicaAsync(ReglaTelefonicaGuardarDto dto,CancellationToken ct)
        => EscrituraAsync(AccionPermiso.Crear,async () =>
        {
            var codigo=await PrefijoTelefonicoVigente(dto.PaisId,dto.PrefijoId,ct);
            await ValidarFuenteAsync(dto.FuenteId,ct);
            NormalizacionTelefonica.ValidarRegla(codigo,dto.Rangos);
            var maxima=await DbTerritorial.ReglasTelefonicasPais.Where(x=>x.PaisId==dto.PaisId&&x.PrefijoId==dto.PrefijoId)
                .Select(x=>(int?)x.Version).MaxAsync(ct);
            var r=new ReglaTelefonicaPais{PaisId=dto.PaisId,PrefijoId=dto.PrefijoId,FuenteId=dto.FuenteId,Version=checked((maxima??0)+1),FechaRegistroUtc=DateTime.UtcNow};
            DbTerritorial.Add(r);
            await ExigirGlobalAsync(AccionPermiso.Crear,ct);
            await DbTerritorial.SaveChangesAsync(ct);
            DbTerritorial.RangosTelefonicosNacionales.AddRange(dto.Rangos.Select(x=>new RangoTelefonicoNacional{
                ReglaId=r.Id,PrefijoNacional=x.PrefijoNacional,LongitudMin=x.LongitudMin,LongitudMax=x.LongitudMax,Troncal=x.Troncal??""}));
            await DbTerritorial.SaveChangesAsync(ct);
            r.Sellar();
            await DbTerritorial.SaveChangesAsync(ct);
            var vista=await VistaTelefonica(r.Id,ct);
            await AuditoriaTerritorial.RegistrarEstrictoAsync(Global,AccionPermiso.Crear,"Regla de telefonía registrada.",r.Id,nameof(ReglaTelefonicaPais),null,vista);
            return vista;
        },ct);

    public Task<ReglaTelefonicaPlataformaDto> CambiarEstadoReglaTelefonicaAsync(int id,bool activa,long revision,CancellationToken ct)
    {
        var accion=activa?AccionPermiso.Activar:AccionPermiso.Desactivar;
        return EscrituraAsync(accion,async () =>
        {
            var r=await DbTerritorial.ReglasTelefonicasPais.SingleOrDefaultAsync(x=>x.Id==id,ct)
                ??throw new ResourceNotFoundException("Regla telefónica no encontrada.");
            Revision(r.Revision,revision);
            var anterior=await VistaTelefonica(id,ct);
            if(r.Activa==activa)return anterior;
            if(activa)
            {
                var codigo=await PrefijoTelefonicoVigente(r.PaisId,r.PrefijoId,ct);
                NormalizacionTelefonica.ValidarRegla(codigo,anterior.Regla.Rangos);
                if(await DbTerritorial.ReglasTelefonicasPais.AnyAsync(x=>x.Id!=id&&x.PaisId==r.PaisId&&x.PrefijoId==r.PrefijoId&&x.Activa,ct))
                    throw new ConflictException("Desactiva la regla vigente anterior antes de activar esta versión.");
            }
            r.CambiarEstado(activa);
            await ExigirGlobalAsync(accion,ct);
            await DbTerritorial.SaveChangesAsync(ct);
            var vista=await VistaTelefonica(id,ct);
            await AuditoriaTerritorial.RegistrarEstrictoAsync(Global,accion,"Estado de regla de telefonía actualizado.",id,nameof(ReglaTelefonicaPais),anterior,vista);
            return vista;
        },ct);
    }
}
