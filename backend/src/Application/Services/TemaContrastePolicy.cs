using System.Globalization;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Services;

/// <summary>Regla de escritura para los seis pares explícitos de texto y superficies.
/// No modifica ni reescribe valores. Las lecturas antiguas conservan su contrato.
/// Los colores de iconos sobre botones y estados se derivan al renderizar.</summary>
public static class TemaContrastePolicy
{
    public const double TextoNormalMinimo = 4.5;

    public static void Validar(TemaVisualDto tema)
    {
        var textos = new[] { (nameof(tema.TextoPrincipal), tema.TextoPrincipal),
            (nameof(tema.TextoSecundario), tema.TextoSecundario), (nameof(tema.Encabezados), tema.Encabezados) };
        var fondos = new[] { (nameof(tema.FondoPrincipal), tema.FondoPrincipal), (nameof(tema.FondoTarjetas), tema.FondoTarjetas) };
        foreach (var (nombre, color) in textos)
        foreach (var (fondo, fondoColor) in fondos)
        {
            var ratio = Ratio(color, fondoColor);
            if (ratio is null || ratio.Value < TextoNormalMinimo)
                throw new BusinessRuleException($"Contraste insuficiente entre {nombre} y {fondo}. Ajusta los colores para alcanzar 4.5:1.");
        }
    }

    public static double? Ratio(string? foreground, string? background)
    {
        var a = Luminancia(foreground);
        var b = Luminancia(background);
        return a.HasValue && b.HasValue ? (Math.Max(a.Value, b.Value) + 0.05) / (Math.Min(a.Value, b.Value) + 0.05) : null;
    }

    private static double? Luminancia(string? color)
    {
        var hex = color?.Trim();
        if (string.IsNullOrEmpty(hex) || hex[0] != '#' || hex.Length is not (4 or 7)) return null;
        if (hex.Length == 4) hex = "#" + string.Concat(hex.Skip(1).Select(c => new string(c, 2)));
        if (!int.TryParse(hex.AsSpan(1), NumberStyles.AllowHexSpecifier, CultureInfo.InvariantCulture, out var value)) return null;
        static double Canal(int n)
        {
            var s = n / 255.0;
            return s <= 0.04045 ? s / 12.92 : Math.Pow((s + 0.055) / 1.055, 2.4);
        }
        return 0.2126 * Canal((value >> 16) & 255) + 0.7152 * Canal((value >> 8) & 255) + 0.0722 * Canal(value & 255);
    }
}
