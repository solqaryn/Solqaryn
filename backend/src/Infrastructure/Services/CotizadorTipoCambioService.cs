using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Cotización de vista previa desde unidad verificada. Sin persistencia ni asiento.</summary>
public sealed class CotizadorTipoCambioService(AppDbContext db,IMonedaBaseService moneda) : ICotizadorTipoCambioService
{
    private sealed class DestinoFila { public int EspecificacionId {get;init;} public string Codigo {get;init;}=""; public string Nombre {get;init;}=""; public int Decimales {get;init;} }
    public async Task<GeoPaginaDto<TipoCambioDestinoDto>> ListarDestinosAsync(string? buscar,int pagina,int tamano,CancellationToken ct=default)
    {
        var origen=await OrigenAsync(ct);
        if(pagina<1||pagina>10000||tamano<1||tamano>100||buscar?.Length>100)
            throw new BusinessRuleException("Paginación o búsqueda inválida.");
        var ahora=DateTime.UtcNow;
        var q=from par in db.ParesTipoCambio.AsNoTracking()
              join tasa in db.TiposCambioReferencia.AsNoTracking() on par.Id equals tasa.ParTipoCambioId
              join e in db.MonedaEspecificaciones.AsNoTracking() on par.DestinoEspecificacionId equals e.Id
              join m in db.Monedas.AsNoTracking() on e.MonedaId equals m.Id
              where par.OrigenEspecificacionId==origen.EspecificacionId&&m.Activa&&e.Activa&&e.Decimales<=2&&
                tasa.PublicadaUtc.HasValue&&tasa.PublicadaUtc<=ahora&&!tasa.RetiradaUtc.HasValue&&tasa.DesdeUtc<=ahora&&ahora<tasa.HastaUtc
              select new DestinoFila{EspecificacionId=e.Id,Codigo=m.Codigo,Nombre=m.Nombre,Decimales=e.Decimales};
        if(!string.IsNullOrWhiteSpace(buscar)){var b=buscar.Trim();q=q.Where(x=>x.Codigo.Contains(b)||x.Nombre.Contains(b));}
        var total=await q.CountAsync(ct);
        var elementos=await q.OrderBy(x=>x.Codigo).ThenBy(x=>x.EspecificacionId).Skip(checked((pagina-1)*tamano)).Take(tamano).ToListAsync(ct);
        return new(elementos.Select(x=>new TipoCambioDestinoDto(x.EspecificacionId,x.Codigo,x.Nombre,x.Decimales)).ToList(),total,pagina,tamano);
    }
    private async Task<MonedaBaseResumenDto> OrigenAsync(CancellationToken ct)
    {
        if(db.AuthorizedEmpresaId is not int empresa||empresa<=0)throw new ForbiddenAccessException("Se requiere contexto empresarial autorizado.");
        var origen=await moneda.ResolverEmpresaAsync(empresa,ct);
        if(origen.Legado||origen.EspecificacionId is not >0||origen.MonedaId is not >0)
            throw new BusinessRuleException("La empresa debe seleccionar una moneda base normalizada antes de cotizar.");
        if(!await db.MonedaEspecificaciones.AsNoTracking().AnyAsync(x=>x.Id==origen.EspecificacionId&&x.Activa,ct))
            throw new ConflictException("La unidad de origen no se encuentra vigente.");
        return origen;
    }
    public async Task<TipoCambioCotizacionDto> CotizarAsync(TipoCambioCotizarDto dto,CancellationToken ct=default)
    {
        var origen=await OrigenAsync(ct);
        if(dto.DestinoEspecificacionId<=0||!DecimalIntercambioFx.TryParse(dto.ImporteOrigen,16,origen.Decimales,out var importe))
            throw new BusinessRuleException("Se requiere destino e importe válido.");
        var destino=await (from e in db.Set<MonedaEspecificacion>().AsNoTracking()
                           join m in db.Monedas.AsNoTracking() on e.MonedaId equals m.Id
                           where e.Id==dto.DestinoEspecificacionId&&e.Activa&&m.Activa&&e.Decimales<=2
                           select new {e.Id,e.MonedaId,e.Decimales,m.Codigo}).SingleOrDefaultAsync(ct);
        if(destino is null||destino.MonedaId==origen.MonedaId)
            throw new BusinessRuleException("El destino debe ser otra moneda operativa y vigente.");
        var ahora=DateTime.UtcNow;
        var filas=await (from tasa in db.Set<TipoCambioReferencia>().AsNoTracking()
                         join p in db.Set<ParTipoCambio>().AsNoTracking() on tasa.ParTipoCambioId equals p.Id
                         where p.OrigenEspecificacionId==origen.EspecificacionId&&p.DestinoEspecificacionId==destino.Id
                           &&tasa.PublicadaUtc.HasValue&&tasa.PublicadaUtc<=ahora&&!tasa.RetiradaUtc.HasValue
                           &&tasa.DesdeUtc<=ahora&&ahora<tasa.HastaUtc
                         select tasa).Take(2).ToListAsync(ct);
        if(filas.Count!=1)throw new ConflictException("No se encontró una cotización dirigida única y vigente.");
        var t=filas[0];
        var fuente=await db.FuentesCatalogoGeografico.AsNoTracking().Where(x=>x.Id==t.FuenteId)
            .Select(x=>new{x.Proveedor,x.Version}).SingleAsync(ct);
        try
        {
            var vista=ConversionMonetariaSnapshot.Crear(new CotizacionFxVersion(t.Id,origen.EspecificacionId.GetValueOrDefault(),
                destino.Id,t.FuenteId,t.DestinoPorOrigen,DateTime.SpecifyKind(t.DesdeUtc,DateTimeKind.Utc),
                DateTime.SpecifyKind(t.HastaUtc,DateTimeKind.Utc)),origen.EspecificacionId.GetValueOrDefault(),destino.Id,
                importe,origen.Decimales,destino.Decimales,ahora);
            var confirmada=await OrigenAsync(ct);
            if(confirmada!=origen)throw new ConflictException("La moneda base cambió durante la consulta.");
            var instanteConfirmacion=DateTime.UtcNow;
            if(!await db.TiposCambioReferencia.AsNoTracking().AnyAsync(x=>x.Id==t.Id&&x.Revision==t.Revision&&
                x.PublicadaUtc.HasValue&&!x.RetiradaUtc.HasValue&&x.DesdeUtc<=ahora&&instanteConfirmacion<x.HastaUtc,ct))
                throw new ConflictException("La cotización cambió o dejó de estar vigente.");
            return new(vista.TasaId,vista.OrigenEspecificacionId,origen.Codigo,vista.DestinoEspecificacionId,
                destino.Codigo,vista.FuenteId,fuente.Proveedor,fuente.Version,DecimalIntercambioFx.Formatear(vista.Tasa),vista.FechaOperacionUtc,DateTime.SpecifyKind(t.HastaUtc,DateTimeKind.Utc),DecimalIntercambioFx.Formatear(vista.ImporteOrigen),
                vista.DecimalesOrigen,DecimalIntercambioFx.Formatear(vista.ImporteDestino),vista.DecimalesDestino);
        }
        catch(InvalidOperationException ex){throw new BusinessRuleException(ex.Message);}
        catch(OverflowException){throw new BusinessRuleException("El importe excede la capacidad monetaria de la cotización.");}
    }
}
