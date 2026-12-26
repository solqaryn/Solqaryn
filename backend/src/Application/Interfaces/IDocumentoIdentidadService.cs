using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Interfaces;

/// <summary>Autoridad debe verificarse en operación propietaria, nunca aceptar empresaId del cuerpo.</summary>
public interface IDocumentoIdentidadService
{
    // Métodos de consumidor explícito para impedir consultar identidad de otro tipo/ámbito.
    // La transacción del servicio propietario incluye validación, unicidad y persistencia.
    Task AplicarClienteAsync(Cliente cliente,DocumentoEntradaDto? entrada,AccionPermiso accion,CancellationToken ct=default);
    Task AplicarProveedorAsync(Proveedor proveedor,DocumentoEntradaDto? entrada,AccionPermiso accion,CancellationToken ct=default);
    Task AplicarEmpresaAsync(Empresa empresa,DocumentoEntradaDto? entrada,AccionPermiso accion,CancellationToken ct=default);
    Task AplicarUsuarioPropioAsync(Usuario usuario,DocumentoEntradaDto? entrada,CancellationToken ct=default);
    Task AplicarConfiguracionPlataformaAsync(EmpresaConfiguracion configuracion,DocumentoEntradaDto? entrada,CancellationToken ct=default);
    // No exponer métodos genéricos de descifrado con identificador de propietario elegido remotamente.
    Task<DocumentoIdentidadResumenDto?> ResumenClienteAsync(Cliente cliente,CancellationToken ct=default);
    Task<DocumentoIdentidadResumenDto?> ResumenProveedorAsync(Proveedor proveedor,CancellationToken ct=default);
    Task<DocumentoIdentidadResumenDto?> ResumenEmpresaAsync(Empresa empresa,CancellationToken ct=default);
    Task<DocumentoIdentidadResumenDto?> ResumenUsuarioPropioAsync(Usuario usuario,CancellationToken ct=default);
    Task<DocumentoIdentidadResumenDto?> ResumenConfiguracionPlataformaAsync(EmpresaConfiguracion configuracion,CancellationToken ct=default);
    // Interno, autorizado y auditado para emisión fiscal concreta; no DTO de lista ni endpoint público.
    Task<string?> FiscalClienteParaEmisionAsync(Cliente cliente,CancellationToken ct=default);
    Task<string?> FiscalProveedorParaEmisionAsync(Proveedor proveedor,CancellationToken ct=default);
    Task<string?> FiscalEmpresaParaEmisionAsync(Empresa empresa,CancellationToken ct=default);
}
