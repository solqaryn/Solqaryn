using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Application.Interfaces;
public interface IPerfilFiscalRegionalService
{
    Task<GeoPaginaDto<PerfilFiscalRegionalDto>> ListarAsync(bool plataforma,int? paisId,int pagina,int tamano,CancellationToken ct=default);
    Task<PerfilFiscalRegionalDto> RegistrarAsync(PerfilFiscalRegistrarDto dto,CancellationToken ct=default);
    Task<PerfilFiscalRegionalDto> CambiarEstadoAsync(int id,bool publicar,long revision,CancellationToken ct=default);
    Task<IReadOnlyList<ReglaImpuestoFiscalDto>> ReglasImpuestoAsync(CancellationToken ct=default);
    Task<PerfilFiscalEmpresaDto> EmpresaAsync(CancellationToken ct=default);
    Task<PerfilFiscalEmpresaDto> SeleccionarAsync(PerfilFiscalSeleccionDto dto,CancellationToken ct=default);
}
/// <summary>Autoridad interna para la factura, no llama proveedor ni reserva por HTTP.</summary>
public interface IFiscalInternoService
{
    Task<int?> PerfilOperacionAsync(CancellationToken ct=default);
    Task<ReservaFiscalInternaDto?> ReservarAsync(Venta venta,CancellationToken ct=default);
    Task ValidarImpuestosAsync(IReadOnlyCollection<Impuesto> impuestos,CancellationToken ct=default);
    Task ValidarImpuestoAsync(Impuesto impuesto,CancellationToken ct=default);
}
