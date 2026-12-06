using System;
using System.Linq;

namespace Solqaryn.Application.Services;

/// <summary>
/// Presenta la moneda persistida sin convertir ni recalcular importes.
/// </summary>
public static class FacturaMonedaFormato
{
    public static string Importe(string? moneda, decimal monto)
    {
        var codigo = moneda?.Trim().ToUpperInvariant();
        if (codigo is null || codigo.Length != 3 || codigo.Any(c => c < 'A' || c > 'Z'))
            throw new InvalidOperationException("La factura no tiene una moneda válida.");

        var prefijo = codigo == "HNL" ? "L." : codigo;
        return $"{prefijo} {monto:N2}";
    }
}
