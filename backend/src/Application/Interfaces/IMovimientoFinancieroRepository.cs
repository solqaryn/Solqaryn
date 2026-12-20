using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Interfaces;

public interface IMovimientoFinancieroRepository
{
    Task AddAsync(MovimientoFinanciero movimiento);
    Task VincularCobroBancoAsync(FacturaPago pago, int cuenta, string moneda, int actor);
    Task RevertirCobroBancoAsync(int pago, string motivo, int actor);
    Task VincularPagoProveedorBancoAsync(AplicacionCuentaPorPagar pago, int cuenta, string moneda, int actor);
    Task<int?> ObtenerCuentaPagoProveedorAsync(int aplicacionId);
    Task RevertirPagoProveedorBancoAsync(int aplicacionId, string motivo, int actor);
    Task VincularPagoCajaAsync(int sesion, int? cobro, int? pago, decimal monto, string moneda, DateTime fecha, int actor);
    Task<int?> ObtenerSesionPagoProveedorAsync(int aplicacion);
    Task RevertirPagoCajaAsync(int? cobro, int? pago, string motivo, int actor);
    Task<(int Id,bool Creado)> TrasladarCajaBancoAsync(int sesion, int cuenta, bool haciaBanco, decimal monto, string referencia, string clave, int actor);
    Task<bool> RevertirTrasladoCajaBancoAsync(int movimientoBanco, string motivo, int actor);
    Task<MovimientoFinanciero?> GetByIdAsync(int id);
    Task<MovimientoFinanciero?> GetByCompraIdAsync(int compraId);
    Task<MovimientoFinanciero?> GetByVentaIdAsync(int ventaId);
    Task VerificarIngresoVentaSinConciliacionAsync(int ingresoId);
    Task VerificarReversionCobroSinConciliacionAsync(int ventaId);
    Task<bool> EsIngresoVentaConciliableAsync(int ingresoId);
    Task<bool> AnularOperacionBancariaAsync(int movimientoId, string motivo, int actor);
    Task<bool> EsMovimientoBancarioConciliableAsync(int movimientoId, int cuentaBancariaId, TipoMovimientoFinanciero tipo);
    Task<List<MovimientoFinanciero>> GetByBancosIdempotencyKeyAsync(string key, int usuarioId);
    Task<List<MovimientoFinanciero>> GetFilteredAsync(DateTime? desde, DateTime? hasta);
    Task<Solqaryn.Domain.Entities.Catalogos.MetodoPago?> GetMetodoPagoPorCodigoONombreAsync(string valor);
    void Update(MovimientoFinanciero movimiento);
    Task<bool> SaveChangesAsync();
}
