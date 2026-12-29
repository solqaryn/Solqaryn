using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public sealed class SerieExpedienteService(ISerieExpedienteRepository repository, ISerieExpedienteStorage storage, IPermisoService permisos)
{
    public async Task<SerieExpedienteDto?> ConsultarAsync(StorageTenantContext tenant,int variante,int serie,int desdeEvento,int? evento,CancellationToken ct)
    {
        var identidad=await IdentidadAutorizadaAsync(tenant,variante,serie,ct);
        if(identidad is null)return null;
        var ventas=await permisos.TienePermisoAsync(tenant.EmpresaId,ModuloSistema.Ventas,AccionPermiso.Ver);
        var pagina=await repository.EventosAsync(tenant,variante,serie,desdeEvento,ct);
        var propios=pagina.Where(e=>Coincide(identidad,e)&&(!LoteExpedienteService.RequiereVentas(e.Etapa)||ventas))
            .Select(e=>e with {FechaEventoUtc=DateTime.SpecifyKind(e.FechaEventoUtc,DateTimeKind.Utc)}).ToArray();
        var anexar=PermiteNuevosAnexos(identidad.Estado)&&await permisos.TienePermisoAsync(tenant.EmpresaId,ModuloSistema.MovimientosInventario,AccionPermiso.Crear);
        var retirar=await permisos.TienePermisoAsync(tenant.EmpresaId,ModuloSistema.MovimientosInventario,AccionPermiso.Anular);
        IReadOnlyList<EvidenciaSerie> documentos=[];
        if(evento.HasValue)
        {
            if(await ResolverEventoAsync(tenant,identidad,evento.Value,ct) is null)return null;
            documentos=await repository.EvidenciasAsync(tenant,variante,serie,evento.Value,ct);
        }
        return new(identidad.SerieId,identidad.LoteId,Enmascarar(identidad.NumeroSerie),identidad.Estado,propios,
            documentos.Where(e=>e.Estado!=0||e.ResponsableUsuarioId==tenant.UsuarioId).Select(EvidenciaSerieDto.Desde).ToArray(),
            anexar,retirar,pagina.Count==100?pagina[^1].EventoId:null);
    }

    public async Task<EvidenciaSerieDto?> AnexarAsync(StorageTenantContext tenant,int variante,int serie,int evento,EvidenciaSerieUpload upload,CancellationToken ct)
    {
        var identidad=await IdentidadAutorizadaAsync(tenant,variante,serie,ct);
        if(identidad is null)return null;
        await permisos.VerificarPermisoAsync(tenant.EmpresaId,ModuloSistema.MovimientosInventario,AccionPermiso.Crear);
        if(!PermiteNuevosAnexos(identidad.Estado))throw new ForbiddenAccessException("La unidad sólo admite consulta y retiro sujeto a retención.");
        if(!LoteExpedienteService.EsId(upload.Id)||upload.EventoId!=evento||!Enum.IsDefined(upload.Tipo)||
            upload.RetencionDias is <0 or >3650||upload.Archivo is null||upload.Archivo.Length is <=0 or >EvidenciaSerieUpload.MaxBytes)
            throw new BusinessRuleException("Indique tipo, retención, identificador y archivo válidos.");
        var origen=await ResolverEventoAsync(tenant,identidad,evento,ct);
        if(origen is null)return null;
        if(!TipoCompatible(upload.Tipo,origen.Etapa))
            throw new BusinessRuleException("El tipo de evidencia exige un evento de origen compatible de la unidad.");
        using var archivo=await storage.PrepararAsync(upload.Archivo,ct);
        var pendiente=await repository.ReservarAsync(tenant,origen,upload,archivo,ct);
        var registrada=await repository.ConfirmarAsync(tenant,pendiente,(row,token)=>storage.SubirAsync(tenant,row,archivo,token),ct);
        return EvidenciaSerieDto.Desde(registrada);
    }

    public async Task<(Stream Contenido,string Mime,string Id)?> DescargarAsync(StorageTenantContext tenant,int variante,int serie,int evento,string id,CancellationToken ct)
    {
        var identidad=await IdentidadAutorizadaAsync(tenant,variante,serie,ct);
        if(identidad is null||!LoteExpedienteService.EsId(id)||await ResolverEventoAsync(tenant,identidad,evento,ct) is null)return null;
        var e=await repository.ObtenerAsync(tenant,variante,serie,evento,id,ct);
        if(e is null||e.Estado!=1)return null;
        var contenido=await storage.DescargarAsync(tenant,e,ct);
        if(contenido is null)throw new BusinessRuleException("El anexo privado no está disponible; se requiere revisión de integridad.");
        return(contenido,e.Mime,e.Id);
    }

    public async Task<EvidenciaSerieDto?> RetirarAsync(StorageTenantContext tenant,int variante,int serie,int evento,string id,CancellationToken ct)
    {
        var identidad=await IdentidadAutorizadaAsync(tenant,variante,serie,ct);
        if(identidad is null)return null;
        await permisos.VerificarPermisoAsync(tenant.EmpresaId,ModuloSistema.MovimientosInventario,AccionPermiso.Anular);
        if(!LoteExpedienteService.EsId(id)||await ResolverEventoAsync(tenant,identidad,evento,ct) is null)return null;
        var e=await repository.ObtenerAsync(tenant,variante,serie,evento,id,ct);
        if(e is null)return null;
        if(e.Estado==3)return EvidenciaSerieDto.Desde(e);
        var pendiente=await repository.IniciarRetiroAsync(tenant,e,ct);
        await storage.RetirarAsync(tenant,pendiente,ct);
        return EvidenciaSerieDto.Desde(await repository.TerminarRetiroAsync(tenant,pendiente,ct));
    }

    private async Task<IdentidadExpedienteSerie?> IdentidadAutorizadaAsync(StorageTenantContext tenant,int variante,int serie,CancellationToken ct)
    {
        await permisos.VerificarPermisoAsync(tenant.EmpresaId,ModuloSistema.MovimientosInventario,AccionPermiso.Ver);
        await permisos.VerificarPermisoAsync(tenant.EmpresaId,ModuloSistema.Compras,AccionPermiso.Ver);
        var i=await repository.IdentidadAsync(tenant,variante,serie,ct);
        if(i is null||i.EmpresaId!=tenant.EmpresaId||i.VarianteId!=variante||i.SerieId!=serie)return null;
        if(i.Estado is EstadoSerieInventario.Vendida or EstadoSerieInventario.Baja or EstadoSerieInventario.EnCuarentena)
            await permisos.VerificarPermisoAsync(tenant.EmpresaId,ModuloSistema.Ventas,AccionPermiso.Ver);
        return i;
    }

    private async Task<EventoExpedienteSerie?> ResolverEventoAsync(StorageTenantContext tenant,IdentidadExpedienteSerie identidad,int evento,CancellationToken ct)
    {
        var e=await repository.EventoAsync(tenant,identidad.VarianteId,identidad.SerieId,evento,ct);
        if(e is null||!Coincide(identidad,e)||e.EventoId!=evento)return null;
        if(LoteExpedienteService.RequiereVentas(e.Etapa))
            await permisos.VerificarPermisoAsync(tenant.EmpresaId,ModuloSistema.Ventas,AccionPermiso.Ver);
        return e;
    }

    // The historical lot comes from the immutable custody batch; the present lot
    // of the same serialized unit must not erase older documentary evidence.
    internal static bool Coincide(IdentidadExpedienteSerie i,EventoExpedienteSerie e)=>
        e.EmpresaId==i.EmpresaId&&e.VarianteId==i.VarianteId&&e.SerieId==i.SerieId;

    internal static bool PermiteNuevosAnexos(EstadoSerieInventario estado)=>
        estado is not (EstadoSerieInventario.Baja or EstadoSerieInventario.DevueltaProveedor);

    internal static string Enmascarar(string serie)=>
        string.IsNullOrEmpty(serie)||serie.Length<=4?"••••":"•••• "+serie[^4..];

    internal static bool TipoCompatible(TipoEvidenciaSerie tipo,int etapa)=>tipo switch
    {
        TipoEvidenciaSerie.Condicion or TipoEvidenciaSerie.Mantenimiento => Enum.IsDefined((EtapaCustodiaComercial)etapa),
        TipoEvidenciaSerie.Garantia => (EtapaCustodiaComercial)etapa is EtapaCustodiaComercial.Entrada or EtapaCustodiaComercial.Salida or EtapaCustodiaComercial.DevolucionClienteApta or EtapaCustodiaComercial.DevolucionClienteCuarentena,
        TipoEvidenciaSerie.Despacho => (EtapaCustodiaComercial)etapa is EtapaCustodiaComercial.Salida or EtapaCustodiaComercial.DespachoTransferencia,
        TipoEvidenciaSerie.Entrega => (EtapaCustodiaComercial)etapa is EtapaCustodiaComercial.Salida or EtapaCustodiaComercial.RecepcionTransferencia,
        TipoEvidenciaSerie.Devolucion => (EtapaCustodiaComercial)etapa is EtapaCustodiaComercial.DevolucionProveedor or EtapaCustodiaComercial.DevolucionClienteApta or EtapaCustodiaComercial.DevolucionClienteCuarentena,
        _=>false
    };
}
