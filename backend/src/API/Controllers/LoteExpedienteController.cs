using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Services.Media;

namespace Solqaryn.API.Controllers;

[ApiController,Authorize]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
[Route("trazabilidad-inventario/variantes/{varianteId:int}/lotes/{loteId:int}/expediente/empresas/{empresaId:int}")]
public sealed class LoteExpedienteController(IConfiguration configuration,IUsuarioScopeService usuarios,IServiceProvider services):ControllerBase
{
    private bool Habilitado=>configuration.GetValue<bool>("LoteExpediente:Enabled")&&
        configuration["MediaStorage:Provider"]=="r2"&&R2QaRuntimeBinding.IsAuthorized(configuration)&&
        (configuration["RENDER"]=="true"?R2QaRuntimeBinding.IsSharedRenderQa(configuration):
         configuration["ASPNETCORE_ENVIRONMENT"]=="Staging"&&configuration["SOLQARYN_ENV"]=="QA");
    private LoteExpedienteService Service=>services.GetRequiredService<LoteExpedienteService>();
    private async Task<StorageTenantContext> Tenant(int empresa,CancellationToken ct)
    {
        Response.Headers["Cache-Control"]="no-store, no-cache, private";
        Response.Headers["Pragma"]="no-cache";
        var id=TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext,empresa);
        var scope=await usuarios.ObtenerActualAsync(id,ct);
        if(scope is null||scope.EmpresaId!=id)throw new ForbiddenAccessException("Empresa no autorizada.");
        return StorageTenantContext.Desde(scope);
    }
    [HttpGet]
    [RequierePermiso(ModuloSistema.MovimientosInventario,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Consultar(int varianteId,int loteId,int empresaId,int desdeEvento=0,int? eventoId=null,CancellationToken ct=default)
    {
        var tenant=await Tenant(empresaId,ct);
        if(!Habilitado)return NoDisponible();
        if(varianteId<=0||loteId<=0||desdeEvento<0||eventoId is <=0)return BadRequest(ApiResponse<object>.Fail("Identidad inválida."));
        var dto=await Service.ConsultarAsync(tenant,varianteId,loteId,desdeEvento,eventoId,ct);
        return dto is null?NoEncontrado():Ok(ApiResponse<LoteExpedienteDto>.Ok(dto));
    }
    [HttpPost("eventos/{eventoId:int}/evidencias")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(EvidenciaLoteUpload.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit=EvidenciaLoteUpload.MaxRequestBytes,ValueCountLimit=5)]
    [RequierePermiso(ModuloSistema.MovimientosInventario,AccionPermiso.Crear,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Anexar(int varianteId,int loteId,int empresaId,int eventoId,[FromForm] EvidenciaLoteUpload dto,CancellationToken ct)
    {
        var tenant=await Tenant(empresaId,ct);
        if(!Habilitado)return NoDisponible();
        var item=await Service.AnexarAsync(tenant,varianteId,loteId,eventoId,dto,ct);
        return item is null?NoEncontrado():Ok(ApiResponse<EvidenciaLoteDto>.Ok(item,"Evidencia privada registrada."));
    }
    [HttpGet("eventos/{eventoId:int}/evidencias/{id}/archivo")]
    [RequierePermiso(ModuloSistema.MovimientosInventario,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Descargar(int varianteId,int loteId,int empresaId,int eventoId,string id,CancellationToken ct)
    {
        var tenant=await Tenant(empresaId,ct);
        if(!Habilitado)return NoDisponible();
        var item=await Service.DescargarAsync(tenant,varianteId,loteId,eventoId,id,ct);
        if(item is null)return NoEncontrado();
        var ext=item.Value.Mime switch{"image/png"=>"png","image/jpeg"=>"jpg","image/webp"=>"webp","application/pdf"=>"pdf",_=>null};
        if(ext is null){await item.Value.Contenido.DisposeAsync();throw new BusinessRuleException("Formato no permitido.");}
        Response.Headers["X-Content-Type-Options"]="nosniff";
        Response.Headers["Content-Security-Policy"]="sandbox; default-src 'none'";
        return File(item.Value.Contenido,item.Value.Mime,$"evidencia-lote-{item.Value.Id}.{ext}",enableRangeProcessing:false);
    }
    [HttpPost("eventos/{eventoId:int}/evidencias/{id}/retirar")]
    [RequierePermiso(ModuloSistema.MovimientosInventario,AccionPermiso.Anular,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Retirar(int varianteId,int loteId,int empresaId,int eventoId,string id,CancellationToken ct)
    {
        var tenant=await Tenant(empresaId,ct);
        if(!Habilitado)return NoDisponible();
        var item=await Service.RetirarAsync(tenant,varianteId,loteId,eventoId,id,ct);
        return item is null?NoEncontrado():Ok(ApiResponse<EvidenciaLoteDto>.Ok(item,"Retiro registrado; historial conservado."));
    }
    private IActionResult NoEncontrado()=>NotFound(ApiResponse<object>.Fail("Lote, evento o evidencia no encontrados."));
    private IActionResult NoDisponible()=>StatusCode(StatusCodes.Status503ServiceUnavailable,ApiResponse<object>.Fail("Expediente privado de lote no habilitado."));
}
