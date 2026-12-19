using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[Route("notas-credito-cliente")]
public sealed class NotasCreditoClienteController : ControllerBase
{
    private readonly INotaCreditoClienteService _service;

    public NotasCreditoClienteController(INotaCreditoClienteService service)
    {
        _service = service ?? throw new ArgumentNullException(nameof(service));
    }

    [HttpGet("{id:int}")]
    [RequierePermiso(ModuloSistema.Ventas, AccionPermiso.Ver)]
    public async Task<IActionResult> GetById(int id)
    {
        var nota = await _service.GetByIdAsync(id);
        return nota is null
            ? Problem(
                statusCode: StatusCodes.Status404NotFound,
                title: "Nota de crédito de cliente no encontrada",
                detail: "No existe una nota de crédito de cliente con el identificador indicado.")
            : Ok(ApiResponse<NotaCreditoClienteDto>.Ok(nota));
    }

    [HttpPost]
    [RequierePermiso(ModuloSistema.Ventas, AccionPermiso.Crear)]
    public async Task<IActionResult> Create([FromBody] CreateNotaCreditoClienteDto dto)
    {
        var creada = await _service.CreateAsync(dto);
        return CreatedAtAction(
            nameof(GetById),
            new { id = creada.Id },
            ApiResponse<NotaCreditoClienteDto>.Ok(creada, "Nota de crédito de cliente creada correctamente."));
    }

    [HttpPost("{id:int}/emitir")]
    [RequierePermiso(ModuloSistema.Ventas, AccionPermiso.Confirmar)]
    public async Task<IActionResult> Emitir(int id, [FromBody] EmitirNotaCreditoClienteDto dto) =>
        Ok(ApiResponse<NotaCreditoClienteDto>.Ok(await _service.EmitirAsync(id, dto)));

    [HttpPost("{id:int}/aplicaciones")]
    [RequierePermiso(ModuloSistema.Facturacion, AccionPermiso.Aplicar)]
    public async Task<IActionResult> Aplicar(int id, [FromBody] AplicarNotaCreditoClienteDto dto) =>
        Ok(ApiResponse<NotaCreditoClienteDto>.Ok(await _service.AplicarAsync(id, dto)));

    [HttpPost("{id:int}/aplicaciones/{aplicacionId:int}/revertir")]
    [RequierePermiso(ModuloSistema.Facturacion, AccionPermiso.Anular)]
    public async Task<IActionResult> RevertirAplicacion(int id, int aplicacionId, [FromBody] MotivoNotaCreditoClienteDto dto) =>
        Ok(ApiResponse<NotaCreditoClienteDto>.Ok(await _service.RevertirAplicacionAsync(id, aplicacionId, dto)));

    [HttpPost("{id:int}/anular")]
    [RequierePermiso(ModuloSistema.Ventas, AccionPermiso.Anular)]
    public async Task<IActionResult> Anular(int id, [FromBody] MotivoNotaCreditoClienteDto dto) =>
        Ok(ApiResponse<NotaCreditoClienteDto>.Ok(await _service.AnularAsync(id, dto)));
}
