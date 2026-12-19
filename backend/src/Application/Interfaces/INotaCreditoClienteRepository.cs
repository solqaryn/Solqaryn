using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public interface INotaCreditoClienteRepository
{
    Task<NotaCreditoCliente?> GetByIdAsync(int id, bool tracking = false);
    Task AddAsync(NotaCreditoCliente notaCredito);
    Task SaveChangesAsync();
    int EmpresaAutorizada();
    Task<EmisionNotaCreditoCliente?> BuscarEmisionAsync(int notaId, bool tracking = false);
    Task<decimal> TotalEmitidoFacturaAsync(int facturaId);
    Task<decimal> TotalEmitidoDevolucionAsync(int devolucionId);
    Task<DevolucionCliente?> BuscarDevolucionAsync(int id, int facturaId, int ventaId);
    Task<decimal> TotalAplicadoEmisionAsync(int emisionId);
    Task<decimal> TotalAplicadoFacturaAsync(int facturaId);
    Task<AplicacionNotaCreditoCliente?> BuscarAplicacionAsync(int emisionId, int id, bool tracking = false);
    Task<AplicacionNotaCreditoCliente?> BuscarAplicacionPorClaveAsync(int emisionId, string clave);
    Task<List<AplicacionNotaCreditoCliente>> ListarAplicacionesAsync(int emisionId);
    Task AgregarEmisionAsync(EmisionNotaCreditoCliente emision);
    Task AgregarAplicacionAsync(AplicacionNotaCreditoCliente aplicacion);
}

public interface INotaCreditoClienteService
{
    Task<NotaCreditoClienteDto?> GetByIdAsync(int id);
    Task<NotaCreditoClienteDto> CreateAsync(CreateNotaCreditoClienteDto dto);
    Task<NotaCreditoClienteDto> EmitirAsync(int id, EmitirNotaCreditoClienteDto dto);
    Task<NotaCreditoClienteDto> AplicarAsync(int id, AplicarNotaCreditoClienteDto dto);
    Task<NotaCreditoClienteDto> RevertirAplicacionAsync(int id,int aplicacionId, MotivoNotaCreditoClienteDto dto);
    Task<NotaCreditoClienteDto> AnularAsync(int id,MotivoNotaCreditoClienteDto dto);
}
