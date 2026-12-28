using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

public interface ICajaService
{
    Task<IReadOnlyList<CajaDto>> ListarAsync();
    Task<IReadOnlyList<CajaSesionDto>> HistorialAsync(int cajaId,int? anterior);
    Task<CajaDto> GetCajaByIdAsync(int id);
    Task<CajaSesionDto> GetSesionByIdAsync(int id);
    Task<CajaSesionDto?> GetSesionActivaAsync(int cajaId);
    Task<CajaDto> CrearCajaAsync(CrearCajaDto dto);
    Task<CajaDto> ActualizarIdentidadFisicaAsync(int id, CajaIdentidadFisicaDto dto);
    Task<CajaOpcionesFisicasDto> ListarOpcionesFisicasAsync();
    Task<CajaDto> ActivarCajaAsync(int id);
    Task<CajaDto> DesactivarCajaAsync(int id);
    Task<CajaSesionDto> AbrirSesionAsync(int cajaId, AbrirCajaSesionDto dto);
    Task<CajaSesionDto> IniciarOperacionesAsync(int sesionId);
    Task<CajaSesionDto> RegistrarMovimientoAsync(int sesionId, RegistrarMovimientoCajaDto dto);
    Task<CajaSesionDto> IniciarArqueoAsync(int sesionId);
    Task<CajaSesionDto> CerrarSesionAsync(int sesionId, CerrarCajaSesionDto dto);
}
