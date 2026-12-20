using Solqaryn.Application.DTOs.Contabilidad;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities.Contabilidad;

namespace Solqaryn.Application.Services;

public static class AsientoContableApplicationService
{
    public static AsientoContable CrearAggregate(CrearAsientoContableDto dto)
    {
        ArgumentNullException.ThrowIfNull(dto);
        var concepto = dto.Concepto?.Trim();
        if (string.IsNullOrWhiteSpace(concepto))
            throw new BusinessRuleException("El concepto del asiento es obligatorio.");
        if (dto.Detalles is null || dto.Detalles.Count < 2)
            throw new BusinessRuleException("El asiento debe contener al menos dos detalles.");
        if (concepto.Length > 500 || (dto.Numero?.Trim().Length ?? 0) > 50 ||
            (dto.TipoDocumentoOrigen?.Trim().Length ?? 0) > 100)
            throw new BusinessRuleException("Los datos del encabezado exceden la longitud permitida.");
        if (dto.DocumentoOrigenId.HasValue != !string.IsNullOrWhiteSpace(dto.TipoDocumentoOrigen) ||
            dto.DocumentoOrigenId is <= 0)
            throw new BusinessRuleException("El tipo y el identificador del documento de origen deben ser coherentes.");

        var asiento = new AsientoContable
        {
            Fecha = dto.Fecha ?? DateTime.UtcNow,
            Concepto = concepto,
            Numero = NormalizeOptional(dto.Numero),
            DocumentoOrigenId = dto.DocumentoOrigenId,
            TipoDocumentoOrigen = NormalizeOptional(dto.TipoDocumentoOrigen)
        };

        foreach (var detalle in dto.Detalles)
        {
            if (detalle is null || (detalle.Referencia?.Trim().Length ?? 0) > 250)
                throw new BusinessRuleException("El detalle o su referencia no es válido.");
            if (!ImporteRepresentable(detalle.Debe) || !ImporteRepresentable(detalle.Haber))
                throw new BusinessRuleException("El importe del asiento excede la precisión monetaria de dos decimales.");
            asiento.AgregarDetalle(new AsientoDetalle(
                detalle.CuentaContableId,
                detalle.Debe,
                detalle.Haber,
                NormalizeOptional(detalle.Referencia)));
        }

        try
        {
            asiento.ValidarCuadre();
        }
        catch (InvalidOperationException ex)
        {
            throw new BusinessRuleException(ex.Message);
        }
        return asiento;
    }

    private static bool ImporteRepresentable(decimal value) =>
        value <= 9999999999999999.99m && decimal.Round(value, 2) == value;

    public static bool EsReintentoIdentico(AsientoContable persistido, AsientoContable solicitado, bool fechaExplicita)
    {
        if (!string.Equals(persistido.Numero, solicitado.Numero, StringComparison.Ordinal) ||
            !string.Equals(persistido.Concepto, solicitado.Concepto, StringComparison.Ordinal) ||
            persistido.DocumentoOrigenId != solicitado.DocumentoOrigenId ||
            !string.Equals(persistido.TipoDocumentoOrigen, solicitado.TipoDocumentoOrigen, StringComparison.Ordinal) ||
            (fechaExplicita && persistido.Fecha.Ticks / 10 != solicitado.Fecha.Ticks / 10) ||
            persistido.Detalles.Count != solicitado.Detalles.Count)
            return false;

        // Detail order is not material; multiplicity, amounts and references are.
        var left = persistido.Detalles.GroupBy(d => (d.CuentaContableId, d.Debe, d.Haber, d.Referencia))
            .ToDictionary(g => g.Key, g => g.Count());
        var right = solicitado.Detalles.GroupBy(d => (d.CuentaContableId, d.Debe, d.Haber, d.Referencia))
            .ToDictionary(g => g.Key, g => g.Count());
        return left.Count == right.Count &&
            left.All(x => right.TryGetValue(x.Key, out var cantidad) && cantidad == x.Value);
    }

    public static AsientoContableDto Mapear(AsientoContable entity)
    {
        var detalles = entity.Detalles.Select(d => new AsientoDetalleDto
        {
            Id = d.Id,
            CuentaContableId = d.CuentaContableId,
            CuentaCodigo = d.CuentaContable?.Codigo,
            CuentaNombre = d.CuentaContable?.Nombre,
            Debe = d.Debe,
            Haber = d.Haber,
            Referencia = d.Referencia
        }).ToList();

        return new AsientoContableDto
        {
            Id = entity.Id,
            Fecha = entity.Fecha,
            Concepto = entity.Concepto,
            Numero = entity.Numero,
            DocumentoOrigenId = entity.DocumentoOrigenId,
            TipoDocumentoOrigen = entity.TipoDocumentoOrigen,
            TotalDebe = detalles.Sum(d => d.Debe),
            TotalHaber = detalles.Sum(d => d.Haber),
            Detalles = detalles
        };
    }

    private static string? NormalizeOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
