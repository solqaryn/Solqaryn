using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public static class FinanzasSolicitud
{
    public static string? ClaveHash(string? clave)
    {
        if (clave is null) return null;
        if (clave.Length is < 16 or > 100 ||
            clave.Any(c => !char.IsAsciiLetterOrDigit(c) && c != '-' && c != '_'))
            throw new BusinessRuleException("La clave de solicitud debe contener entre 16 y 100 caracteres ASCII válidos.");
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(clave)));
    }

    public static string Movimiento(CreateMovimientoManualDto dto, TipoMovimientoFinanciero tipo,
        CategoriaMovimientoFinanciero categoria) => Huella("finanzas.movimiento",
        tipo.ToString(), categoria.ToString(), dto.Concepto.Trim(), Texto(dto.Descripcion),
        dto.Monto.ToString("F2", CultureInfo.InvariantCulture), Texto(dto.MetodoPago)?.ToUpperInvariant());

    public static string Revision(CreateRevisionFinancieraDto dto, EstadoRevisionFinanciera estado) =>
        Huella("finanzas.revision", dto.FechaDesde.ToString("O", CultureInfo.InvariantCulture),
            dto.FechaHasta.ToString("O", CultureInfo.InvariantCulture), estado.ToString(), Texto(dto.Observaciones));

    private static string? Texto(string? valor) => string.IsNullOrWhiteSpace(valor) ? null : valor.Trim();
    private static string Huella(params string?[] partes) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(partes)));
}
