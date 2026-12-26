using Solqaryn.API.Filters;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[RequierePermiso(ModuloSistema.Facturacion, AccionPermiso.Crear)]
[Route("facturacion-fiscal")]
public sealed class FacturacionFiscalController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IUsuarioScopeService _usuarioScope;
    private readonly IAuditoriaService _auditoria;

    public FacturacionFiscalController(AppDbContext db,IUsuarioScopeService usuarioScope,IAuditoriaService auditoria)
    { _db=db;_usuarioScope=usuarioScope;_auditoria=auditoria; }

    [HttpPost("emisiones")]
    public async Task<IActionResult> Emitir([FromBody] EmitirDocumentoFiscalRequest request,CancellationToken cancellationToken)
    {
        if(request.EmpresaId<=0||request.FacturaId<=0)return BadRequest(new {error="SOLICITUD_FISCAL_INVALIDA"});
        var tenant=await _usuarioScope.ObtenerActualAsync(request.EmpresaId,cancellationToken);
        if(tenant is null||tenant.EsRevisionPlataforma||_db.AuthorizedEmpresaId!=request.EmpresaId)return Forbid();
        if(!await _db.Facturas.AsNoTracking().AnyAsync(x=>x.Id==request.FacturaId&&EF.Property<int?>(x,"EmpresaId")==request.EmpresaId,cancellationToken))
            return NotFound(new {error="FACTURA_NO_DISPONIBLE_EN_TENANT"});
        // El servicio proveedor-neutral conserva su contrato y pruebas de idempotencia, pero la
        // frontera HTTP no admite una emisión externa sin adaptador y autorización legal certificados.
        // Ni proveedor, jurisdicción, hash o identificador fiscal enviados por el cliente son autoridad.
        await _auditoria.RegistrarAsync(ModuloSistema.Facturacion,AccionPermiso.Crear,
            "Solicitud de emisión externa rechazada: integración no habilitada.",request.FacturaId,"DocumentoFiscalEmision",
            resultado:"Rechazado",error:"EMISION_EXTERNA_NO_HABILITADA");
        return Conflict(new {error="EMISION_EXTERNA_NO_HABILITADA",mensaje="La factura interna no constituye autorización tributaria externa."});
    }
}

public sealed record EmitirDocumentoFiscalRequest(
    int EmpresaId,
    int? SucursalId,
    int FacturaId,
    string Jurisdiccion,
    string Proveedor,
    string TipoDocumento,
    string ClaveIdempotencia,
    string HashSnapshot);

public sealed record DocumentoFiscalEmisionResponse(
    int RegistroId,
    string Estado,
    string? ReferenciaExterna,
    string? CodigoProveedor,
    string? Mensaje,
    bool EsTransitorio,
    bool Idempotente,
    bool ReintentoAceptado);
