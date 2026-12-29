using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public sealed class LoteExpedienteService(ILoteExpedienteRepository repository,ILoteExpedienteStorage storage,IPermisoService permisos)
{
    public async Task<LoteExpedienteDto?> ConsultarAsync(StorageTenantContext tenant,int variante,int lote,int desdeEvento,int? evento,CancellationToken ct)
    {
        await VerificarLectura(tenant);
        if(!await repository.ExisteLoteAsync(tenant,variante,lote,ct))return null;
        var pagina=await repository.EventosAsync(tenant,variante,lote,desdeEvento,ct);
        bool ventas=await permisos.TienePermisoAsync(tenant.EmpresaId,ModuloSistema.Ventas,AccionPermiso.Ver);
        var propios=pagina.Where(x=>!RequiereVentas(x.Etapa)||ventas).Select(x=>x with {FechaEventoUtc=DateTime.SpecifyKind(x.FechaEventoUtc,DateTimeKind.Utc)}).ToArray();
        var anexar=await permisos.TienePermisoAsync(tenant.EmpresaId,ModuloSistema.MovimientosInventario,AccionPermiso.Crear);
        var retirar=await permisos.TienePermisoAsync(tenant.EmpresaId,ModuloSistema.MovimientosInventario,AccionPermiso.Anular);
        IReadOnlyList<EvidenciaLote> documentos=[];
        if(evento.HasValue)
        {
            if(await ResolverEvento(tenant,variante,lote,evento.Value,ct) is null)return null;
            documentos=await repository.EvidenciasAsync(tenant,variante,lote,evento.Value,ct);
        }
        return new(propios,documentos.Where(e=>e.Estado!=0||e.ResponsableUsuarioId==tenant.UsuarioId)
            .Select(EvidenciaLoteDto.Desde).ToArray(),anexar,retirar,pagina.Count==100?pagina[^1].EventoId:null);
    }
    public async Task<EvidenciaLoteDto?> AnexarAsync(StorageTenantContext tenant,int variante,int lote,int evento,EvidenciaLoteUpload upload,CancellationToken ct)
    {
        await VerificarLectura(tenant);
        await permisos.VerificarPermisoAsync(tenant.EmpresaId,ModuloSistema.MovimientosInventario,AccionPermiso.Crear);
        if(!EsId(upload.Id)||upload.EventoId!=evento||!Enum.IsDefined(upload.Tipo)||upload.RetencionDias is <0 or >3650||
           upload.Archivo is null||upload.Archivo.Length is <=0 or >EvidenciaLoteUpload.MaxBytes)
            throw new BusinessRuleException("Indique tipo, retención, identificador y archivo válidos.");
        var origen=await ResolverEvento(tenant,variante,lote,evento,ct);
        if(origen is null)return null;
        // Authority and exact event validated BEFORE touching the uploaded data or provider.
        using var archivo=await storage.PrepararAsync(upload.Archivo,ct);
        var pendiente=await repository.ReservarAsync(tenant,origen,upload,archivo,ct);
        var evidencia=await repository.ConfirmarAsync(tenant,pendiente,(row,token)=>storage.SubirAsync(tenant,row,archivo,token),ct);
        return EvidenciaLoteDto.Desde(evidencia);
    }
    public async Task<(Stream Contenido,string Mime,string Id)?> DescargarAsync(StorageTenantContext tenant,int variante,int lote,int evento,string id,CancellationToken ct)
    {
        await VerificarLectura(tenant);
        if(!EsId(id)||await ResolverEvento(tenant,variante,lote,evento,ct) is null)return null;
        var e=await repository.ObtenerAsync(tenant,variante,lote,evento,id,ct);
        if(e is null||e.Estado!=1)return null;
        var contenido=await storage.DescargarAsync(tenant,e,ct);
        if(contenido is null)throw new BusinessRuleException("El anexo privado no está disponible; se requiere revisión de integridad.");
        return(contenido,e.Mime,e.Id);
    }
    public async Task<EvidenciaLoteDto?> RetirarAsync(StorageTenantContext tenant,int variante,int lote,int evento,string id,CancellationToken ct)
    {
        await VerificarLectura(tenant);
        await permisos.VerificarPermisoAsync(tenant.EmpresaId,ModuloSistema.MovimientosInventario,AccionPermiso.Anular);
        if(!EsId(id)||await ResolverEvento(tenant,variante,lote,evento,ct) is null)return null;
        var e=await repository.ObtenerAsync(tenant,variante,lote,evento,id,ct);
        if(e is null)return null;
        if(e.Estado==3)return EvidenciaLoteDto.Desde(e);
        var pendiente=await repository.IniciarRetiroAsync(tenant,e,ct);
        await storage.RetirarAsync(tenant,pendiente,ct);
        return EvidenciaLoteDto.Desde(await repository.TerminarRetiroAsync(tenant,pendiente,ct));
    }
    private async Task<EventoExpedienteLote?> ResolverEvento(StorageTenantContext tenant,int variante,int lote,int evento,CancellationToken ct)
    {
        var e=await repository.EventoAsync(tenant,variante,lote,evento,ct);
        if(e is null)return null;
        if(RequiereVentas(e.Etapa))await permisos.VerificarPermisoAsync(tenant.EmpresaId,ModuloSistema.Ventas,AccionPermiso.Ver);
        return e;
    }
    private async Task VerificarLectura(StorageTenantContext t)
    {
        // El origen documental que se expone es la recepción; el permiso de
        // inventario por sí solo no otorga lectura de su documento de compra.
        await permisos.VerificarPermisoAsync(t.EmpresaId,ModuloSistema.MovimientosInventario,AccionPermiso.Ver);
        await permisos.VerificarPermisoAsync(t.EmpresaId,ModuloSistema.Compras,AccionPermiso.Ver);
    }
    internal static bool RequiereVentas(int etapa)=> (EtapaCustodiaComercial)etapa is
        EtapaCustodiaComercial.Salida or EtapaCustodiaComercial.Reversion or
        EtapaCustodiaComercial.DevolucionClienteApta or EtapaCustodiaComercial.AnulacionDevolucionClienteApta or
        EtapaCustodiaComercial.DevolucionClienteCuarentena or EtapaCustodiaComercial.AnulacionDevolucionClienteCuarentena;
    internal static bool EsId(string? id)=>Guid.TryParseExact(id,"N",out var valor)&&valor.ToString("N")==id;
}
