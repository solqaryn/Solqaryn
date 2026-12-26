using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using System.Data;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>GEO-05. Resolución estricta de referencia; no concede acceso a datos ni modifica importes.</summary>
public sealed class MonedaBaseService(AppDbContext db, ICurrentUserService current, IUsuarioScopeService scope,
    IPermisoService permisos) : IMonedaBaseService, IMonedaOperacionService
{
    private async Task ExigirGlobalAsync(AccionPermiso accion, CancellationToken ct)
    {
        if (!current.EstaAutenticado || !current.EsSesionPlataforma || current.EmpresaEntradaId.HasValue ||
            current.RevisionPlataformaId is not null || db.AuthorizedEmpresaId.HasValue ||
            !await scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma, accion, ct))
            throw new ForbiddenAccessException("Se requiere autorización de configuración de plataforma.");
    }

    private async Task ExigirEmpresaAsync(int empresaId, AccionPermiso accion, CancellationToken ct)
    {
        if (empresaId <= 0 || !current.EstaAutenticado || db.AuthorizedEmpresaId != empresaId ||
            current.RevisionPlataformaId is not null || await scope.ObtenerActualAsync(empresaId, ct) is null)
            throw new ForbiddenAccessException("Se requiere una empresa autorizada.");
        await permisos.VerificarPermisoAsync(empresaId, ModuloSistema.Configuracion, accion);
    }

    private sealed class Seleccion { public int PaisId {get;init;} public int Id {get;init;} public int MonedaId {get;init;} public string Codigo {get;init;}=""; public string Simbolo {get;init;}=""; public int Decimales {get;init;} public long Revision {get;init;} }
    private IQueryable<Seleccion> Selecciones(bool vigente) =>
        from e in db.Set<MonedaEspecificacion>().AsNoTracking()
        join m in db.Monedas.AsNoTracking() on e.MonedaId equals m.Id
        join pm in db.PaisMonedas.AsNoTracking() on m.Id equals pm.MonedaId
        join p in db.Paises.AsNoTracking() on pm.PaisId equals p.Id
        where !vigente || (e.Activa && m.Activa && p.Activo)
        select new Seleccion{PaisId=p.Id,Id=e.Id,MonedaId=m.Id,Codigo=m.Codigo,Simbolo=e.Simbolo,Decimales=e.Decimales,Revision=e.Revision};

    private async Task<MonedaBaseResumenDto> SeleccionarAsync(MonedaBaseEntradaDto entrada,CancellationToken ct)
    {
        if (entrada.PaisId<=0 || entrada.EspecificacionId<=0 || entrada.Revision<=0)
            throw new BusinessRuleException("Selecciona país, moneda y especificación vigentes.");
        var fila=await Selecciones(true).SingleOrDefaultAsync(x=>x.PaisId==entrada.PaisId&&x.Id==entrada.EspecificacionId,ct)
            ?? throw new BusinessRuleException("La moneda no está vigente para el país seleccionado.");
        if(fila.Revision!=entrada.Revision)throw new ConflictException("El catálogo cambió. Recarga antes de guardar.");
        PrecisionMonetaria.ExigirRepresentable(fila.Decimales);
        return new(fila.PaisId,fila.Id,fila.Codigo,fila.Simbolo,fila.Decimales,false,fila.MonedaId);
    }

    private async Task<MonedaBaseResumenDto> ResolverAsync(int? paisId,int? especificacionId,string codigo,CancellationToken ct)
    {
        if(paisId is null && especificacionId is null)
            return new(null,null,PrecisionMonetaria.CodigoCanonico(codigo),codigo,2,true);
        if(paisId is null || especificacionId is null)
            throw new ConflictException("La referencia monetaria se encuentra incompleta.");
        // Históricos conservan código/versión aun si una regla llega a retirarse.
        var fila=await Selecciones(false).SingleOrDefaultAsync(x=>x.PaisId==paisId&&x.Id==especificacionId,ct);
        if(fila is null||fila.Codigo!=codigo)throw new ConflictException("La referencia monetaria no coincide con el código registrado.");
        PrecisionMonetaria.ExigirRepresentable(fila.Decimales);
        return new(fila.PaisId,fila.Id,fila.Codigo,fila.Simbolo,fila.Decimales,false,fila.MonedaId);
    }

    // Referencias del catálogo global exclusivamente; el consumidor obtiene el
    // propietario y el registro previamente mediante su autorización.
    public Task<MonedaBaseResumenDto> ResumenReferenciaAsync(int? paisId,int? especificacionId,string codigo,CancellationToken ct=default)
        => ResolverAsync(paisId,especificacionId,codigo,ct);

    private void ExigirTransaccionSerializable()
    {
        if(db.Database.CurrentTransaction?.GetDbTransaction().IsolationLevel!=IsolationLevel.Serializable)
            throw new InvalidOperationException("El cambio de moneda base requiere una transacción serializable.");
    }

    public async Task AplicarEmpresaAsync(ConfigEmpresa config,MonedaBaseEntradaDto entrada,CancellationToken ct=default)
    {
        await ExigirEmpresaAsync(config.EmpresaId,AccionPermiso.Editar,ct);
        ExigirTransaccionSerializable();
        // El bloqueo del índice único EmpresaId se comparte con las escrituras
        // monetarias. Se lee sin seguimiento para evitar una instantánea antigua.
        var filas=await db.Set<ConfigEmpresa>().FromSqlInterpolated($"SELECT * FROM ConfigEmpresas WHERE EmpresaId={config.EmpresaId} FOR UPDATE").AsNoTracking().ToListAsync(ct);
        var persistida=filas.SingleOrDefault()??throw new ConflictException("La configuración monetaria no existe.");
        if(persistida.Version!=config.Version||persistida.Moneda!=config.Moneda||persistida.MonedaEspecificacionId!=config.MonedaEspecificacionId)
            throw new ConflictException("La configuración cambió. Recarga antes de guardar.");
        var anterior=await ResolverAsync(config.PaisMonedaBaseId,config.MonedaEspecificacionId,config.Moneda,ct);
        var nueva=await SeleccionarAsync(entrada,ct);
        CambioMonedaBase.ExigirCambioPermitido(anterior,nueva,CambioMonedaBase.RequiereCambioDeUnidad(anterior,nueva)&&await DependenciasMonedaBase.EmpresaAsync(db,config.EmpresaId,ct));
        db.AutorizarSeleccionMoneda(config,nueva);
        config.Moneda=nueva.Codigo;config.PaisMonedaBaseId=nueva.PaisId;config.MonedaCatalogoId=nueva.MonedaId;config.MonedaEspecificacionId=nueva.EspecificacionId;
    }

    public async Task AplicarPlataformaAsync(EmpresaConfiguracion config,MonedaBaseEntradaDto entrada,CancellationToken ct=default)
    {
        await ExigirGlobalAsync(AccionPermiso.Editar,ct);
        ExigirTransaccionSerializable();
        var filas=await db.EmpresaConfiguraciones.FromSqlInterpolated($"SELECT * FROM EmpresaConfiguraciones WHERE Id={config.Id} AND Activa=1 FOR UPDATE").AsNoTracking().ToListAsync(ct);
        var persistida=filas.SingleOrDefault()??throw new ConflictException("La configuración de plataforma no existe.");
        if(persistida.FechaActualizacion!=config.FechaActualizacion||persistida.Moneda!=config.Moneda||persistida.MonedaEspecificacionId!=config.MonedaEspecificacionId)
            throw new ConflictException("La configuración global cambió. Recarga antes de guardar.");
        var anterior=await ResolverAsync(config.PaisMonedaBaseId,config.MonedaEspecificacionId,config.Moneda,ct);
        var nueva=await SeleccionarAsync(entrada,ct);
        CambioMonedaBase.ExigirCambioPermitido(anterior,nueva,CambioMonedaBase.RequiereCambioDeUnidad(anterior,nueva)&&await DependenciasMonedaBase.PlataformaAsync(db,ct));
        db.AutorizarSeleccionMoneda(config,nueva);
        config.Moneda=nueva.Codigo;config.PaisMonedaBaseId=nueva.PaisId;config.MonedaCatalogoId=nueva.MonedaId;config.MonedaEspecificacionId=nueva.EspecificacionId;
    }

    private (int EmpresaId,MonedaBaseResumenDto Unidad)? _unidadOperacion;
    public async Task<MonedaBaseResumenDto> ResolverOperacionAsync(CancellationToken ct=default)
    {
        // La autoridad de lectura comercial sólo se establece por permiso efectivo,
        // resolución pública de dominio/slug o un documento público verificado.
        if(db.CommercialReadEmpresaId is not int empresaId||empresaId<=0)
        {
            if(!db.CommercialRequestRequiresTenant)return new(null,null,"HNL","HNL",2,true);
            throw new ForbiddenAccessException("Se requiere el contexto comercial verificado de una empresa.");
        }
        if(_unidadOperacion is { } previa)
        {
            if(previa.EmpresaId!=empresaId)throw new ForbiddenAccessException("La unidad monetaria pertenece a otro contexto.");
            return previa.Unidad;
        }
        var f=await db.Set<ConfigEmpresa>().AsNoTracking().Where(x=>x.EmpresaId==empresaId)
            .Select(x=>new{x.PaisMonedaBaseId,x.MonedaEspecificacionId,x.Moneda})
            .SingleOrDefaultAsync(ct);
        // Ausencia histórica de configuración: se conserva el contrato anterior
        // de ConfigEmpresa, sin crear ni inferir referencias de catálogo.
        var resumen=f is null?new MonedaBaseResumenDto(null,null,"HNL","HNL",2,true):
            await ResolverAsync(f.PaisMonedaBaseId,f.MonedaEspecificacionId,f.Moneda,ct);
        db.CapturarMonedaOperacion(empresaId,resumen);
        _unidadOperacion=(empresaId,resumen);
        return resumen;
    }

    public async Task<MonedaBaseResumenDto> ResolverEmpresaAsync(int empresaId,CancellationToken ct=default)
    {
        await ExigirEmpresaAsync(empresaId,AccionPermiso.Ver,ct);
        var f=await db.Set<ConfigEmpresa>().AsNoTracking().Where(x=>x.EmpresaId==empresaId)
          .Select(x=>new{Pais=x.PaisMonedaBaseId,Especificacion=x.MonedaEspecificacionId,x.Moneda})
          .SingleOrDefaultAsync(ct)??throw new ResourceNotFoundException("La empresa no tiene configuración monetaria.");
        return await ResolverAsync(f.Pais,f.Especificacion,f.Moneda,ct);
    }
    public async Task<MonedaBaseResumenDto> ResolverPlataformaAsync(CancellationToken ct=default)
    {
        await ExigirGlobalAsync(AccionPermiso.Ver,ct);
        var f=await db.EmpresaConfiguraciones.AsNoTracking().Where(x=>x.Activa)
          .Select(x=>new{Pais=x.PaisMonedaBaseId,Especificacion=x.MonedaEspecificacionId,x.Moneda})
          .SingleOrDefaultAsync(ct)??throw new ResourceNotFoundException("La plataforma no tiene configuración monetaria.");
        return await ResolverAsync(f.Pais,f.Especificacion,f.Moneda,ct);
    }
    public async Task<MonedaBaseResumenDto> ValidarSeleccionEmpresaAsync(int empresaId,MonedaBaseEntradaDto entrada,CancellationToken ct=default)
    {
        await ExigirEmpresaAsync(empresaId,AccionPermiso.Editar,ct);
        return await SeleccionarAsync(entrada,ct);
    }
    public async Task<MonedaBaseResumenDto> ValidarSeleccionPlataformaAsync(MonedaBaseEntradaDto entrada,CancellationToken ct=default)
    {
        await ExigirGlobalAsync(AccionPermiso.Editar,ct);
        return await SeleccionarAsync(entrada,ct);
    }
}
