using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
namespace Solqaryn.Infrastructure.Services;

// GEO-05: catálogo de especificaciones monetarias.
public sealed partial class CatalogoGeograficoService : ICatalogoMonedaService
{
    private sealed class FilaMoneda { public MonedaEspecificacion Especificacion {get;init;}=null!; public Moneda Moneda {get;init;}=null!; }
    private IQueryable<FilaMoneda> Especificaciones()=>
        from e in DbTerritorial.Set<MonedaEspecificacion>().AsNoTracking()
        join m in DbTerritorial.Monedas.AsNoTracking() on e.MonedaId equals m.Id
        select new FilaMoneda{Especificacion=e,Moneda=m};
    private static MonedaEspecificacionDto ProyectarMoneda(FilaMoneda f)=>
        new(f.Especificacion.Id,f.Moneda.Id,f.Moneda.Codigo,f.Moneda.Nombre,f.Especificacion.Simbolo,
            f.Especificacion.Decimales,f.Especificacion.Version,f.Especificacion.Revision);
    private static MonedaEspecificacionPlataformaDto ProyectarMonedaGlobal(FilaMoneda f)=>
        new(ProyectarMoneda(f),f.Especificacion.Activa,f.Especificacion.FuenteId,f.Especificacion.FechaRegistroUtc);
    public async Task<GeoPaginaDto<MonedaEspecificacionDto>> ListarMonedasVigentesAsync(int paisId,string? buscar,int pagina,int tamano,CancellationToken ct=default)
    {
        if(DbTerritorial.AuthorizedEmpresaId is int empresaId)await ExigirEmpresaAsync(empresaId,ct);
        else await ExigirGlobalAsync(AccionPermiso.Ver,ct);
        Pagina(pagina,tamano);
        if(paisId<=0)throw new BusinessRuleException("Selecciona un país vigente.");
        var q=Especificaciones().Where(x=>x.Especificacion.Activa&&x.Moneda.Activa&&
            DbTerritorial.PaisMonedas.Any(pm=>pm.MonedaId==x.Moneda.Id&&pm.PaisId==paisId&&DbTerritorial.Paises.Any(p=>p.Id==pm.PaisId&&p.Activo)));
        if(!string.IsNullOrWhiteSpace(buscar)){var term=Texto(buscar,100,"búsqueda");q=q.Where(x=>x.Moneda.Codigo.Contains(term)||x.Moneda.Nombre.Contains(term));}
        var total=await q.CountAsync(ct);
        var filas=await q.OrderBy(x=>x.Moneda.Codigo).ThenBy(x=>x.Especificacion.Id).Skip(checked((pagina-1)*tamano)).Take(tamano).ToListAsync(ct);
        return new(filas.Select(ProyectarMoneda).ToList(),total,pagina,tamano);
    }
    public async Task<GeoPaginaDto<MonedaEspecificacionPlataformaDto>> ListarEspecificacionesAsync(int? monedaId,bool? activa,string? buscar,int pagina,int tamano,CancellationToken ct=default)
    {
        await ExigirGlobalAsync(AccionPermiso.Ver,ct);Pagina(pagina,tamano);
        var q=Especificaciones();
        if(monedaId is <=0)throw new BusinessRuleException("Selecciona una moneda válida.");
        if(monedaId.HasValue)q=q.Where(x=>x.Moneda.Id==monedaId.Value);
        if(activa.HasValue)q=q.Where(x=>x.Especificacion.Activa==activa.Value);
        if(!string.IsNullOrWhiteSpace(buscar)){var term=Texto(buscar,100,"búsqueda");q=q.Where(x=>x.Moneda.Codigo.Contains(term)||x.Moneda.Nombre.Contains(term));}
        var total=await q.CountAsync(ct);
        var filas=await q.OrderBy(x=>x.Moneda.Codigo).ThenByDescending(x=>x.Especificacion.Version).Skip(checked((pagina-1)*tamano)).Take(tamano).ToListAsync(ct);
        return new(filas.Select(ProyectarMonedaGlobal).ToList(),total,pagina,tamano);
    }
    public Task<MonedaEspecificacionPlataformaDto> RegistrarEspecificacionAsync(MonedaEspecificacionGuardarDto dto,CancellationToken ct=default)=>
        EscrituraAsync(AccionPermiso.Crear,async()=>{
            await ValidarFuenteAsync(dto.FuenteId,ct);
            PrecisionMonetaria.ValidarRegla(dto.Simbolo,dto.Decimales);
            var moneda=await DbTerritorial.Monedas.SingleOrDefaultAsync(x=>x.Id==dto.MonedaId&&x.Activa,ct)??throw new BusinessRuleException("Selecciona una moneda vigente.");
            var max=await DbTerritorial.Set<MonedaEspecificacion>().Where(x=>x.MonedaId==moneda.Id).Select(x=>(int?)x.Version).MaxAsync(ct);
            var e=new MonedaEspecificacion{MonedaId=moneda.Id,FuenteId=dto.FuenteId,Simbolo=dto.Simbolo.Trim(),Decimales=dto.Decimales,Version=checked((max??0)+1),FechaRegistroUtc=DateTime.UtcNow};
            DbTerritorial.Add(e);await ExigirGlobalAsync(AccionPermiso.Crear,ct);await DbTerritorial.SaveChangesAsync(ct);
            var resultado=ProyectarMonedaGlobal(new FilaMoneda{Especificacion=e,Moneda=moneda});
            await AuditoriaTerritorial.RegistrarEstrictoAsync(Global,AccionPermiso.Crear,"Especificación monetaria versionada.",e.Id,nameof(MonedaEspecificacion),valoresNuevos:resultado);
            return resultado;
        },ct);
    public Task<MonedaEspecificacionPlataformaDto> CambiarEstadoEspecificacionAsync(int id,bool activo,long revision,CancellationToken ct=default)=>
        EscrituraAsync(activo?AccionPermiso.Activar:AccionPermiso.Desactivar,async()=>{
            var e=await DbTerritorial.Set<MonedaEspecificacion>().FirstOrDefaultAsync(x=>x.Id==id,ct)??throw new ResourceNotFoundException("Especificación no encontrada.");
            var moneda=await DbTerritorial.Monedas.SingleAsync(x=>x.Id==e.MonedaId,ct);
            Revision(e.Revision,revision);
            if(e.Activa==activo)return ProyectarMonedaGlobal(new FilaMoneda{Especificacion=e,Moneda=moneda});
            if(activo&&(!moneda.Activa||await DbTerritorial.Set<MonedaEspecificacion>().AnyAsync(x=>x.MonedaId==e.MonedaId&&x.Activa&&x.Id!=id,ct)))
                throw new ConflictException("La moneda debe estar vigente y no tener otra versión activa.");
            // Comprobación booleana global de dependencias, sin leer ni devolver
            // datos privados o identidades de tenants al administrador.
            if(!activo&&(await DbTerritorial.Set<ConfigEmpresa>().IgnoreQueryFilters().AnyAsync(x=>x.MonedaEspecificacionId==e.Id,ct)||
                await DbTerritorial.EmpresaConfiguraciones.AnyAsync(x=>x.Activa&&x.MonedaEspecificacionId==e.Id,ct)||
                await DbTerritorial.CuentasBancarias.IgnoreQueryFilters().AnyAsync(x=>x.MonedaEspecificacionId==e.Id,ct)))
                throw new ConflictException("La especificación tiene dependencias monetarias vigentes.");
            var anterior=ProyectarMonedaGlobal(new FilaMoneda{Especificacion=e,Moneda=moneda});e.CambiarEstado(activo);
            var accion=activo?AccionPermiso.Activar:AccionPermiso.Desactivar;await ExigirGlobalAsync(accion,ct);await DbTerritorial.SaveChangesAsync(ct);
            var nuevo=ProyectarMonedaGlobal(new FilaMoneda{Especificacion=e,Moneda=moneda});
            await AuditoriaTerritorial.RegistrarEstrictoAsync(Global,accion,"Estado de especificación monetaria actualizado.",e.Id,nameof(MonedaEspecificacion),anterior,nuevo);
            return nuevo;
        },ct);
}
