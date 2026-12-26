using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

/// <summary>Referencia pública global y normalización; no accede a contactos ni determina autoridad empresarial.</summary>
public interface IContactoTelefonicoService
{
    Task<GeoPaginaDto<ReglaTelefonicaPublicaDto>> ListarVigentesAsync(int? paisId, string? buscar, int pagina, int tamano, CancellationToken ct = default);
    Task<TelefonoNormalizadoDto?> NormalizarAsync(TelefonoEntradaDto? entrada, bool requerido, CancellationToken ct = default);
}
