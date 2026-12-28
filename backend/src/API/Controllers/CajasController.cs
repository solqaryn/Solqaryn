using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[Route("cajas")]
public sealed class CajasController(ICajaService cajas) : ControllerBase
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver)]
    public async Task<IActionResult> Listar() =>
        Ok(ApiResponse<IReadOnlyList<CajaDto>>.Ok(await cajas.ListarAsync()));

    [HttpGet("{id:int}")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver)]
    public async Task<IActionResult> Obtener(int id) =>
        Ok(ApiResponse<CajaDto>.Ok(await cajas.GetCajaByIdAsync(id)));

    [HttpGet("{id:int}/historial")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver)]
    public async Task<IActionResult> Historial(int id,[FromQuery] int? anterior) =>
        Ok(ApiResponse<IReadOnlyList<CajaSesionDto>>.Ok(await cajas.HistorialAsync(id,anterior)));

    [HttpGet("{id:int}/sesiones/activa")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver)]
    public async Task<IActionResult> SesionActiva(int id) =>
        Ok(ApiResponse<CajaSesionDto?>.Ok(await cajas.GetSesionActivaAsync(id)));

    [HttpGet("sesiones/{id:int}")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver)]
    public async Task<IActionResult> LeerSesion(int id) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.GetSesionByIdAsync(id)));

    [HttpPost]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Crear)]
    public async Task<IActionResult> Crear(CrearCajaDto dto) =>
        Ok(ApiResponse<CajaDto>.Ok(await cajas.CrearCajaAsync(dto)));

    [HttpGet("opciones-fisicas")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver)]
    public async Task<IActionResult> OpcionesFisicas() =>
        Ok(ApiResponse<CajaOpcionesFisicasDto>.Ok(await cajas.ListarOpcionesFisicasAsync()));

    [HttpPut("{id:int}/identidad-fisica")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Actualizar)]
    public async Task<IActionResult> ActualizarIdentidadFisica(int id, CajaIdentidadFisicaDto dto) =>
        Ok(ApiResponse<CajaDto>.Ok(await cajas.ActualizarIdentidadFisicaAsync(id,dto)));

    [HttpPost("{id:int}/activar")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Actualizar)]
    public async Task<IActionResult> Activar(int id) =>
        Ok(ApiResponse<CajaDto>.Ok(await cajas.ActivarCajaAsync(id)));

    [HttpPost("{id:int}/desactivar")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Actualizar)]
    public async Task<IActionResult> Desactivar(int id) =>
        Ok(ApiResponse<CajaDto>.Ok(await cajas.DesactivarCajaAsync(id)));

    [HttpPost("{id:int}/sesiones")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Crear)]
    public async Task<IActionResult> Abrir(int id, AbrirCajaSesionDto dto) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.AbrirSesionAsync(id,dto)));

    [HttpPost("sesiones/{id:int}/operaciones")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Actualizar)]
    public async Task<IActionResult> Operaciones(int id) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.IniciarOperacionesAsync(id)));

    [HttpPost("sesiones/{id:int}/movimientos")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Crear)]
    public async Task<IActionResult> Registrar(int id, RegistrarMovimientoCajaDto dto) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.RegistrarMovimientoAsync(id,dto)));

    [HttpPost("sesiones/{id:int}/arqueo")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Actualizar)]
    public async Task<IActionResult> Arqueo(int id) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.IniciarArqueoAsync(id)));

    [HttpPost("sesiones/{id:int}/cierre")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Cerrar)]
    public async Task<IActionResult> Cerrar(int id, CerrarCajaSesionDto dto) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.CerrarSesionAsync(id,dto)));
}
