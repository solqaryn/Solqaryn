using System.Globalization;

namespace Solqaryn.API.Configuration;

/// <summary>La activación no surge de un header ni de la construcción del controlador.
/// Exige el entorno comprobado, el SHA desplegado y dos empresas sintéticas explícitas.</summary>
public sealed record QaTrazabilidadComercialActivation(int EmpresaA, int EmpresaB)
{
    public static QaTrazabilidadComercialActivation? Resolver(bool esRender, string? entornoVerificado, string entorno,
        IConfiguration config, string? shaRender)
    {
        if (!esRender || entornoVerificado != "Staging" || entorno != "Staging" ||
            config["AllowedHosts"] != "solqaryn.onrender.com" ||
            config["AppSettings:BackendPublicUrl"] != "https://solqaryn.onrender.com" ||
            !string.Equals(config["Database:ApplyMigrationsOnStartup"], "false", StringComparison.OrdinalIgnoreCase) ||
            shaRender is null || shaRender.Length != 40 || !shaRender.All(Uri.IsHexDigit))
            return null;

        var segmentos = config["TrazabilidadComercialQa:Certificacion"]?.Split(':');
        if (segmentos is not { Length: 4 } ||
            segmentos[0] != "qa-fn03-p3" || segmentos[1] != shaRender ||
            !int.TryParse(segmentos[2], NumberStyles.None, CultureInfo.InvariantCulture, out var empresaA) ||
            !int.TryParse(segmentos[3], NumberStyles.None, CultureInfo.InvariantCulture, out var empresaB) ||
            empresaA <= 1 || empresaB <= 1 || empresaA == empresaB)
            return null;
        return new(empresaA, empresaB);
    }

    public bool IncluyeEmpresa(int? empresaAutorizada) =>
        empresaAutorizada == EmpresaA || empresaAutorizada == EmpresaB;

    public Func<T?> Diferir<T>(Func<int?> empresaAutorizada, Func<T> resolver) where T : class =>
        () => IncluyeEmpresa(empresaAutorizada()) ? resolver() : null;
}
