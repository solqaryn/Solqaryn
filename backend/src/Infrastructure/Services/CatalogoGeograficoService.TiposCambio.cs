using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.ValueObjects;

namespace Solqaryn.Infrastructure.Services;

public sealed partial class CatalogoGeograficoService : ICatalogoTipoCambioService
{
    private sealed class FilaCambio
    {
        public TipoCambioReferencia Tasa { get; init; }=null!;
        public ParTipoCambio Par { get; init; }=null!;
        public string CodigoOrigen { get; init; }="";
        public string CodigoDestino { get; init; }="";
    }
    private IQueryable<FilaCambio> TiposCambioConsulta()=>
        from tasa in DbTerritorial.Set<TipoCambioReferencia>().AsNoTracking()
        join par in DbTerritorial.Set<ParTipoCambio>().AsNoTracking() on tasa.ParTipoCambioId equals par.Id
        join origen in DbTerritorial.Set<MonedaEspecificacion>().AsNoTracking() on par.OrigenEspecificacionId equals origen.Id
        join destino in DbTerritorial.Set<MonedaEspecificacion>().AsNoTracking() on par.DestinoEspecificacionId equals destino.Id
        join mo in DbTerritorial.Monedas.AsNoTracking() on origen.MonedaId equals mo.Id
        join md in DbTerritorial.Monedas.AsNoTracking() on destino.MonedaId equals md.Id
        select new FilaCambio {Tasa=tasa,Par=par,CodigoOrigen=mo.Codigo,CodigoDestino=md.Codigo};

    private static DateTime CambioUtc(DateTime valor)=>DateTime.SpecifyKind(valor,DateTimeKind.Utc);
    private static DateTime? CambioUtcNullable(DateTime? valor)=>valor.HasValue?CambioUtc(valor.Value):null;
    private static TipoCambioReferenciaDto ProyectarCambio(FilaCambio f)=>new(
        f.Tasa.Id,f.Par.Id,f.Par.OrigenEspecificacionId,f.CodigoOrigen,f.Par.DestinoEspecificacionId,
        f.CodigoDestino,f.Tasa.FuenteId,f.Tasa.Version,DecimalIntercambioFx.Formatear(f.Tasa.DestinoPorOrigen),CambioUtc(f.Tasa.DesdeUtc),
        CambioUtc(f.Tasa.HastaUtc),CambioUtc(f.Tasa.FechaRegistroUtc),CambioUtcNullable(f.Tasa.PublicadaUtc),CambioUtcNullable(f.Tasa.RetiradaUtc),f.Tasa.Revision);

    public async Task<GeoPaginaDto<TipoCambioReferenciaDto>> ListarTiposCambioAsync(
        int? origen,int? destino,bool? publicada,int pagina,int tamano,CancellationToken ct=default)
    {
        await ExigirGlobalAsync(AccionPermiso.Ver,ct);Pagina(pagina,tamano);
        if(origen is <=0||destino is <=0)throw new BusinessRuleException("Se requiere una referencia monetaria válida.");
        var q=TiposCambioConsulta();
        if(origen.HasValue)q=q.Where(x=>x.Par.OrigenEspecificacionId==origen.Value);
        if(destino.HasValue)q=q.Where(x=>x.Par.DestinoEspecificacionId==destino.Value);
        if(publicada.HasValue)q=q.Where(x=>(x.Tasa.PublicadaUtc.HasValue&&!x.Tasa.RetiradaUtc.HasValue)==publicada.Value);
        var total=await q.CountAsync(ct);
        var filas=await q.OrderBy(x=>x.CodigoOrigen).ThenBy(x=>x.CodigoDestino)
            .ThenByDescending(x=>x.Tasa.DesdeUtc).ThenByDescending(x=>x.Tasa.Version)
            .Skip(checked((pagina-1)*tamano)).Take(tamano).ToListAsync(ct);
        return new(filas.Select(ProyectarCambio).ToList(),total,pagina,tamano);
    }

    // El servicio de catálogo ya establece transacción SERIALIZABLE y exige
    // permiso global al inicio, durante la mutación y antes del commit.
    // El par único permite serializar altas y publicaciones concurrentes.
    public Task<TipoCambioReferenciaDto> RegistrarTipoCambioAsync(TipoCambioRegistrarDto dto,CancellationToken ct=default)=>
        EscrituraAsync(AccionPermiso.Crear,async()=>{
            if(!DecimalIntercambioFx.TryParse(dto.DestinoPorOrigen,10,10,out var valor))
                throw new BusinessRuleException("La tasa debe ser un decimal positivo y exacto, sin separadores de millar.");
            if(dto.DesdeUtc.Kind!=DateTimeKind.Utc||dto.HastaUtc.Kind!=DateTimeKind.Utc||
               dto.DesdeUtc>=dto.HastaUtc||dto.DesdeUtc.Ticks%10!=0||dto.HastaUtc.Ticks%10!=0)
                throw new BusinessRuleException("La vigencia requiere fechas UTC exactas y ordenadas.");
            await ValidarFuenteAsync(dto.FuenteId,ct);
            await ValidarUnidadesDeCambioAsync(dto.OrigenEspecificacionId,dto.DestinoEspecificacionId,ct);
            var par=await DbTerritorial.Set<ParTipoCambio>().SingleOrDefaultAsync(x=>
                x.OrigenEspecificacionId==dto.OrigenEspecificacionId&&x.DestinoEspecificacionId==dto.DestinoEspecificacionId,ct);
            if(par is null)
            {
                par=new ParTipoCambio(dto.OrigenEspecificacionId,dto.DestinoEspecificacionId);
                DbTerritorial.Add(par);
                await DbTerritorial.SaveChangesAsync(ct);
            }
            // Un reintento exacto recupera la versión original sin revivirla ni
            // duplicar su auditoría. Cambiar un elemento crea otra intención.
            var existente=await DbTerritorial.Set<TipoCambioReferencia>().AsNoTracking().SingleOrDefaultAsync(x=>
                x.ParTipoCambioId==par.Id&&x.FuenteId==dto.FuenteId&&x.DestinoPorOrigen==valor&&
                x.DesdeUtc==dto.DesdeUtc&&x.HastaUtc==dto.HastaUtc,ct);
            if(existente is not null)
                return ProyectarCambio(await TiposCambioConsulta().SingleAsync(x=>x.Tasa.Id==existente.Id,ct));
            var max=await DbTerritorial.Set<TipoCambioReferencia>().Where(x=>x.ParTipoCambioId==par.Id)
                .Select(x=>(int?)x.Version).MaxAsync(ct);
            TipoCambioReferencia tasa;
            try{tasa=new TipoCambioReferencia(par.Id,dto.FuenteId,checked((max??0)+1),
                valor,dto.DesdeUtc,dto.HastaUtc,DateTime.UtcNow);}
            catch(InvalidOperationException ex){throw new BusinessRuleException(ex.Message);}
            par.RegistrarCambio();DbTerritorial.Add(tasa);
            await ExigirGlobalAsync(AccionPermiso.Crear,ct);await DbTerritorial.SaveChangesAsync(ct);
            var resultado=ProyectarCambio(await TiposCambioConsulta().SingleAsync(x=>x.Tasa.Id==tasa.Id,ct));
            await AuditoriaTerritorial.RegistrarEstrictoAsync(Global,AccionPermiso.Crear,
                "Cotización dirigida registrada sin publicar.",tasa.Id,nameof(TipoCambioReferencia),valoresNuevos:resultado);
            return resultado;
        },ct);

    public Task<TipoCambioReferenciaDto> CambiarEstadoTipoCambioAsync(int id,bool publicar,long revision,CancellationToken ct=default)=>
        EscrituraAsync(publicar?AccionPermiso.Activar:AccionPermiso.Desactivar,async()=>{
            var tasa=await DbTerritorial.Set<TipoCambioReferencia>().SingleOrDefaultAsync(x=>x.Id==id,ct)
                ??throw new ResourceNotFoundException("Cotización no encontrada.");
            var par=await DbTerritorial.Set<ParTipoCambio>().SingleAsync(x=>x.Id==tasa.ParTipoCambioId,ct);
            Revision(tasa.Revision,revision);
            var anterior=ProyectarCambio(await TiposCambioConsulta().SingleAsync(x=>x.Tasa.Id==id,ct));
            var ahora=DateTime.UtcNow;
            if(publicar)
            {
                await ValidarUnidadesDeCambioAsync(par.OrigenEspecificacionId,par.DestinoEspecificacionId,ct);
                if(await DbTerritorial.Set<TipoCambioReferencia>().AnyAsync(x=>x.ParTipoCambioId==par.Id&&x.Id!=id&&
                    x.PublicadaUtc.HasValue&&!x.RetiradaUtc.HasValue,ct))
                    throw new ConflictException("La dirección ya tiene una cotización publicada. Retira la versión previa antes de publicar otra.");
            }
            try{if(publicar)tasa.Publicar(ahora);else tasa.Retirar(ahora);}
            catch(InvalidOperationException ex){throw new BusinessRuleException(ex.Message);}
            par.RegistrarCambio();
            var accion=publicar?AccionPermiso.Activar:AccionPermiso.Desactivar;
            await ExigirGlobalAsync(accion,ct);await DbTerritorial.SaveChangesAsync(ct);
            var resultado=ProyectarCambio(await TiposCambioConsulta().SingleAsync(x=>x.Tasa.Id==id,ct));
            await AuditoriaTerritorial.RegistrarEstrictoAsync(Global,accion,
                "Estado de cotización dirigida actualizado.",id,nameof(TipoCambioReferencia),
                valoresAnteriores:anterior,valoresNuevos:resultado);
            return resultado;
        },ct);

    private async Task ValidarUnidadesDeCambioAsync(int origen,int destino,CancellationToken ct)
    {
        if(origen<=0||destino<=0||origen==destino)throw new BusinessRuleException("Selecciona dos unidades monetarias distintas.");
        var ids=new[]{origen,destino};
        var vigentes=await (from e in DbTerritorial.Set<MonedaEspecificacion>()
            join m in DbTerritorial.Monedas on e.MonedaId equals m.Id
            where ids.Contains(e.Id)&&e.Activa&&m.Activa&&e.Decimales<=2
            select m.Id).ToListAsync(ct);
        if(vigentes.Count!=2||vigentes.Distinct().Count()!=2)
            throw new BusinessRuleException("La conversión requiere monedas distintas y operativamente vigentes.");
    }
}
