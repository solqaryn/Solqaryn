namespace Solqaryn.Domain.Services;

/// <summary>Reglas monetarias de aplicación interna. Una nota no equivale a un cobro ni a un reembolso.</summary>
public static class LiquidacionNotaCreditoCliente
{
    public sealed record EstadoFactura(decimal Total, decimal Cobrado, decimal Aplicado, decimal Pendiente);
    public sealed record EstadoNota(decimal Emitido, decimal Aplicado, decimal Disponible);

    public static decimal NormalizarEmision(decimal monto)
    {
        if (monto <= 0m)
            throw new ArgumentOutOfRangeException(nameof(monto), "El importe de la nota debe ser positivo.");
        var moneda = decimal.Round(monto, 2, MidpointRounding.AwayFromZero);
        if (moneda <= 0m)
            throw new ArgumentOutOfRangeException(nameof(monto), "La nota debe acreditar al menos un centavo.");
        return moneda;
    }

    public static EstadoFactura ConciliarFactura(decimal total, decimal cobrado, decimal aplicado)
    {
        ExigirImporte(total, nameof(total));
        ExigirImporte(cobrado, nameof(cobrado));
        ExigirImporte(aplicado, nameof(aplicado));
        if (cobrado > total || aplicado > total - cobrado)
            throw new InvalidOperationException("El efectivo recibido y las aplicaciones activas superan la factura.");
        return new(total, cobrado, aplicado, total - cobrado - aplicado);
    }

    public static EstadoNota ConciliarNota(decimal emitido, decimal aplicado)
    {
        ExigirImporte(emitido, nameof(emitido));
        ExigirImporte(aplicado, nameof(aplicado));
        if (emitido <= 0m || aplicado > emitido)
            throw new InvalidOperationException("El crédito aplicado supera la nota emitida.");
        return new(emitido, aplicado, emitido - aplicado);
    }

    public static void ValidarEmision(decimal totalOriginal, decimal otrasNotasVigentes, decimal importe)
    {
        ExigirImporte(totalOriginal, nameof(totalOriginal));
        ExigirImporte(otrasNotasVigentes, nameof(otrasNotasVigentes));
        ExigirImporte(importe, nameof(importe));
        if (importe <= 0m || otrasNotasVigentes > totalOriginal || importe > totalOriginal - otrasNotasVigentes)
            throw new InvalidOperationException("La suma de notas vigentes no puede superar el importe de la factura original.");
    }

    public static void ValidarAplicacion(
        EstadoNota nota,
        EstadoFactura factura,
        decimal importe,
        string monedaNota,
        string monedaFactura)
    {
        ExigirImporte(importe, nameof(importe));
        if (string.IsNullOrWhiteSpace(monedaNota) || monedaNota.Trim().Length != 3 ||
            !string.Equals(monedaNota.Trim(), monedaFactura?.Trim(), StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("La nota y la factura deben estar en la misma moneda.");
        if (importe <= 0m || importe > nota.Disponible || importe > factura.Pendiente)
            throw new InvalidOperationException("La aplicación debe caber en el crédito disponible y en el saldo pendiente.");
    }

    private static void ExigirImporte(decimal importe, string nombre)
    {
        if (importe < 0m || importe != decimal.Round(importe, 2, MidpointRounding.AwayFromZero))
            throw new ArgumentOutOfRangeException(nombre, "El importe contabilizado debe expresarse en centavos completos.");
    }
}
