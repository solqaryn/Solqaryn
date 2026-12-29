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
[Route("activos-fijos/{activoId:int:min(1)}/documentos/empresas/{empresaId:int:min(1)}")]
public sealed class ActivoDocumentosController(IConfiguration config,IUsuarioScopeService usuarios,IServiceProvider provider):ControllerBase
{
    private bool Habilitada=>config["MediaStorage:Provider"]=="r2"&&R2QaRuntimeBinding.IsAuthorized(config)&&config.GetValue<bool>("RegistroGaleria:Enabled");
    private ActivoDocumentoService Servicio=>provider.GetRequiredService<ActivoDocumentoService>();
    private async Task<StorageTenantContext> Tenant(int empresaId,CancellationToken ct)
    {
        Response.Headers["Cache-Control"]="private, no-store, no-cache";
        Response.Headers["Pragma"]="no-cache";
        var e=TenantPermissionContext.GetAuthorizedEmpresaId(HttpContext,empresaId);
        var scope=await usuarios.ObtenerActualAsync(e,ct);
        if(scope is null||scope.EmpresaId!=e)throw new ForbiddenAccessException("Documento patrimonial no autorizado.");
        return StorageTenantContext.Desde(scope);
    }
    private IActionResult NoDisponible()=>StatusCode(StatusCodes.Status503ServiceUnavailable,ApiResponse<object>.Fail("Documentación privada no habilitada."));
    private IActionResult NoEncontrado()=>NotFound(ApiResponse<object>.Fail("Activo o documento no disponible."));
    [HttpGet]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Listar(int activoId,int empresaId,CancellationToken ct)
    {
        var t=await Tenant(empresaId,ct);if(!Habilitada)return NoDisponible();
        var docs=await Servicio.ListarAsync(t,activoId,ct);return docs is null?NoEncontrado():Ok(ApiResponse<IReadOnlyList<ActivoDocumentoDto>>.Ok(docs));
    }
    [HttpPost,Consumes("multipart/form-data")]
    [RequestSizeLimit(ActivoDocumentoUpload.MaxBytes+65536)]
    [RequestFormLimits(MultipartBodyLengthLimit=ActivoDocumentoUpload.MaxBytes+65536,ValueCountLimit=5)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Editar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Anexar(int activoId,int empresaId,[FromForm]ActivoDocumentoUpload upload,CancellationToken ct)
    {
        var t=await Tenant(empresaId,ct);if(!Habilitada)return NoDisponible();
        var doc=await Servicio.AnexarAsync(t,activoId,upload,ct);return doc is null?NoEncontrado():Ok(ApiResponse<ActivoDocumentoDto>.Ok(doc));
    }
    [HttpGet("{id}/archivo")]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Ver,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Descargar(int activoId,int empresaId,string id,CancellationToken ct)
    {
        var t=await Tenant(empresaId,ct);if(!Habilitada)return NoDisponible();
        var resultado=await Servicio.DescargarAsync(t,activoId,id,ct);if(resultado is null)return NoEncontrado();
        var (contenido,mime,docId)=resultado.Value;
        var ext=mime switch{"application/pdf"=>"pdf","image/png"=>"png","image/jpeg"=>"jpg","image/webp"=>"webp",_=>null};
        if(ext is null){await contenido.DisposeAsync();throw new BusinessRuleException("Formato documental no admitido.");}
        Response.Headers["X-Content-Type-Options"]="nosniff";
        return File(contenido,mime,$"documento-patrimonial-{docId}.{ext}",enableRangeProcessing:false);
    }
    [HttpPost("{id}/retirar"),RequestSizeLimit(4096)]
    [RequierePermiso(ModuloSistema.ActivosFijos,AccionPermiso.Editar,VincularEmpresaRuta=true)]
    public async Task<IActionResult> Retirar(int activoId,int empresaId,string id,CancellationToken ct)
    {
        var t=await Tenant(empresaId,ct);if(!Habilitada)return NoDisponible();
        var doc=await Servicio.RetirarAsync(t,activoId,id,ct);return doc is null?NoEncontrado():Ok(ApiResponse<ActivoDocumentoDto>.Ok(doc));
    }
}
