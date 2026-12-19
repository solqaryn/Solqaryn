using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

public interface IDevolucionClienteService
{
    Task<PagedResult<DevolucionClienteDto>> GetPagedAsync(DevolucionClienteFiltroDto filtro);
    Task<DevolucionClienteDto> GetByIdAsync(int id);
    Task<DevolucionClienteDto> CrearAsync(CreateDevolucionClienteDto dto, string idempotencyKey);
    Task<OpcionesDevolucionClienteFisicaDto> OpcionesFisicasAsync(int id) =>
        Task.FromResult(new OpcionesDevolucionClienteFisicaDto(false, [], []));
    Task<DevolucionClienteDto> ConfirmarAsync(int id);
    Task<DevolucionClienteDto> ConfirmarFisicaAsync(int id, ConfirmarDevolucionClienteFisicaDto solicitud);
    Task<DevolucionClienteDto> AnularAsync(int id, string motivo);
}
