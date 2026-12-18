using System.Globalization;

namespace Solqaryn.API.Configuration;

public sealed record QaDevolucionProveedorActivation(int EmpresaA, int EmpresaB)
{
    public bool IncluyeEmpresa(int empresa) => empresa == EmpresaA || empresa == EmpresaB;

    public static QaDevolucionProveedorActivation? Resolver(bool esRender, string? entornoVerificado,
        string entorno, IConfiguration config, string? shaRender)
    {
        if (!esRender || entorno != "Staging" || entornoVerificado != "Staging" ||
            config["AllowedHosts"] != "solqaryn.onrender.com" ||
            config["AppSettings:BackendPublicUrl"] != "https://solqaryn.onrender.com" ||
            !string.Equals(config["Database:ApplyMigrationsOnStartup"], "false", StringComparison.OrdinalIgnoreCase) ||
            shaRender is null || shaRender.Length != 40 || !shaRender.All(Uri.IsHexDigit))
            return null;
        var piezas = config["DevolucionProveedorQa:Certificacion"]?.Split(':');
        if (piezas is not { Length: 4 } || piezas[0] != "qa-fn01-p1" || piezas[1] != shaRender ||
            !int.TryParse(piezas[2], NumberStyles.None, CultureInfo.InvariantCulture, out int a) ||
            !int.TryParse(piezas[3], NumberStyles.None, CultureInfo.InvariantCulture, out int b) ||
            a <= 1 || b <= 1 || a == b)
            return null;
        return new(a, b);
    }
}
