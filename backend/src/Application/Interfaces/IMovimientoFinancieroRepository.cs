using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public interface IMovimientoFinancieroRepository
{
    Task AddAsync(MovimientoFinanciero movimiento);
    Task<MovimientoFinanciero?> GetByIdAsync(int id);
    Task<MovimientoFinanciero?> GetByCompraIdAsync(int compraId);
    Task<MovimientoFinanciero?> GetByVentaIdAsync(int ventaId);
    Task VerificarIngresoVentaSinConciliacionAsync(int ingresoId);
    Task<bool> EsIngresoVentaConciliableAsync(int ingresoId);
    Task<List<MovimientoFinanciero>> GetByBancosIdempotencyKeyAsync(string key, int usuarioId);
    Task<List<MovimientoFinanciero>> GetFilteredAsync(DateTime? desde, DateTime? hasta);
    Task<Solqaryn.Domain.Entities.Catalogos.MetodoPago?> GetMetodoPagoPorCodigoONombreAsync(string valor);
    void Update(MovimientoFinanciero movimiento);
    Task<bool> SaveChangesAsync();
}
