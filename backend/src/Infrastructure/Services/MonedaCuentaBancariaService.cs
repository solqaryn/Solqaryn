using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Unidad nativa de un instrumento bancario, no reemplaza la moneda base.</summary>
public sealed class MonedaCuentaBancariaService(AppDbContext db, ICurrentUserService current,
    IUsuarioScopeService scope, IPermisoService permisos, IMonedaOperacionService moneda) : IMonedaCuentaBancariaService
{
    private async Task<int> ExigirAsync(AccionPermiso accion,CancellationToken ct)
    {
        if(db.AuthorizedEmpresaId is not int empresa||empresa<=0||!current.EstaAutenticado||current.EsSesionPlataforma||
           current.RevisionPlataformaId is not null||await scope.ObtenerActualAsync(empresa,ct) is null)
            throw new ForbiddenAccessException("Se requiere empresa autorizada en Tesorería.");
        await permisos.VerificarPermisoAsync(empresa,ModuloSistema.Finanzas,accion);
        return empresa;
    }

    private sealed class UnidadFila
    {
        public int EspecificacionId {get;init;}
        public int MonedaId {get;init;}
        public string Codigo {get;init;}="";
        public string Nombre {get;init;}="";
        public int Decimales {get;init;}
        public long Revision {get;init;}
        public bool EsBase {get;init;}
        public UnidadCuentaOperativaDto Dto()=>new(EspecificacionId,MonedaId,Codigo,Nombre,Decimales,Revision,EsBase);
    }
    private IQueryable<UnidadFila> Vigentes(int unidadBase) =>
        from e in db.MonedaEspecificaciones.AsNoTracking()
        join m in db.Monedas.AsNoTracking() on e.MonedaId equals m.Id
        where e.Activa&&m.Activa&&e.Decimales>=0&&e.Decimales<=2
        select new UnidadFila{EspecificacionId=e.Id,MonedaId=m.Id,Codigo=m.Codigo,Nombre=m.Nombre,Decimales=e.Decimales,Revision=e.Revision,EsBase=e.Id==unidadBase};

    public async Task<IReadOnlyList<UnidadCuentaOperativaDto>> ListarAsync(CancellationToken ct=default)
    {
        await ExigirAsync(AccionPermiso.Ver,ct);
        var unidad=await moneda.ResolverOperacionAsync(ct);
        if(unidad.Legado||unidad.EspecificacionId is not >0)return Array.Empty<UnidadCuentaOperativaDto>();
        var filas=await Vigentes(unidad.EspecificacionId.Value).OrderByDescending(x=>x.EsBase).ThenBy(x=>x.Codigo).ThenBy(x=>x.EspecificacionId).ToListAsync(ct);
        return filas.Select(x=>x.Dto()).ToList();
    }

    public async Task VincularSecundariaAsync(CuentaBancaria cuenta,int especificacionId,long revision,CancellationToken ct=default)
    {
        int empresa=await ExigirAsync(AccionPermiso.Crear,ct);
        var unidad=await moneda.ResolverOperacionAsync(ct);
        if(unidad.Legado||unidad.EspecificacionId is not >0||unidad.MonedaId is not >0||especificacionId<=0||revision<=0)
            throw new BusinessRuleException("La moneda base y la moneda secundaria deben estar normalizadas.");
        if(cuenta.Id!=0||cuenta.SaldoInicial!=0m)
            throw new BusinessRuleException("La cuenta secundaria abre en cero; su abono se documenta mediante una liquidación acreditada.");
        var fila=await Vigentes(unidad.EspecificacionId.Value).SingleOrDefaultAsync(x=>x.EspecificacionId==especificacionId,ct);
        if(fila is null||fila.EsBase||fila.MonedaId==unidad.MonedaId||fila.Codigo!=cuenta.Moneda||fila.Revision!=revision)
            throw new ConflictException("La especificación secundaria no corresponde a una selección única y vigente.");
        cuenta.VincularMonedaSecundaria(fila.MonedaId,fila.EspecificacionId,unidad.EspecificacionId.Value);
        db.AutorizarMonedaCuentaSecundaria(cuenta,empresa,fila.Dto());
    }
}
