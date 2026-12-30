using Solqaryn.Domain.Entities;
using Solqaryn.Application.DTOs.Bancos;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Interfaces;

public interface IMovimientoFinancieroRepository
{
    Task AddAsync(MovimientoFinanciero movimiento);
    Task BloquearIdentidadBancariaAsync(int actor,AccionPermiso accion)
        => throw new NotSupportedException("Autoridad bancaria no disponible.");
    Task<DateTime> ValidarOperacionBaseAsync(int actor,int cuenta,int? destino,decimal monto,bool egreso)
        => throw new NotSupportedException("Operación bancaria no disponible.");
    Task<IReadOnlyList<LiquidacionDocumentoVistaDto>> ConsultarLiquidacionesDocumentoAsync(IReadOnlyCollection<int> pagos,bool cobro)
        => Task.FromResult<IReadOnlyList<LiquidacionDocumentoVistaDto>>(Array.Empty<LiquidacionDocumentoVistaDto>());
    Task<(int Id,bool Creado)> RegistrarTransferenciaFxAsync(TransferenciaBancariaDto dto,int actor)
        => throw new NotSupportedException("Liquidación monetaria no disponible.");
    Task<VistaTransferenciaFxDto> CotizarTransferenciaFxAsync(CotizarTransferenciaFxDto dto,int actor)
        => throw new NotSupportedException("Cotización bancaria no disponible.");
    Task<DateTime> FechaOperacionDocumentoFxAsync(int actor)
        => throw new NotSupportedException("Liquidación documental no disponible.");
    Task<VistaTransferenciaFxDto> CotizarDocumentoFxAsync(CotizarDocumentoFxDto dto,int actor)
        => throw new NotSupportedException("Cotización documental no disponible.");
    Task VincularCobroBancoFxAsync(FacturaPago pago,int cuenta,string moneda,int actor,ConfirmacionFxTesoreriaDto confirmacion)
        => throw new NotSupportedException("Cobro multimoneda no disponible.");
    Task VincularPagoProveedorBancoFxAsync(AplicacionCuentaPorPagar pago,int cuenta,string moneda,int actor,ConfirmacionFxTesoreriaDto confirmacion)
        => throw new NotSupportedException("Pago multimoneda no disponible.");
    Task VerificarReplayDocumentoFxAsync(int documentoPago,bool cobro,int actor,ConfirmacionFxTesoreriaDto? confirmacion)
        => confirmacion is null?Task.CompletedTask:throw new NotSupportedException("Liquidación documental no disponible.");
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
