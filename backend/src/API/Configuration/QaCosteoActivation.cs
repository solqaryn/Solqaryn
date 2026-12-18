using System.Globalization;

namespace Solqaryn.API.Configuration;

/// <summary>Activación explícita, puntual y vinculada a un único candidato y una empresa QA ya conciliada.</summary>
public sealed record QaCosteoActivation(int EmpresaId)
{
    public static QaCosteoActivation? Resolver(bool esRender, string? entornoVerificado, string entorno,
        IConfiguration config, string? shaRender)
    {
        if (!esRender || entornoVerificado != "Staging" || entorno != "Staging" ||
            config["AllowedHosts"] != "solqaryn.onrender.com" ||
            config["AppSettings:BackendPublicUrl"] != "https://solqaryn.onrender.com" ||
            !string.Equals(config["Database:ApplyMigrationsOnStartup"], "false", StringComparison.OrdinalIgnoreCase) ||
            shaRender is null || shaRender.Length != 40 || !shaRender.All(Uri.IsHexDigit))
            return null;
        var valor = config["CosteoQa:Certificacion"];
        if (string.IsNullOrWhiteSpace(valor)) return null;
        var partes = valor.Split(':');
        if (partes.Length != 3 || partes[0] != "qa-fn03-p1" || partes[1] != shaRender ||
            !int.TryParse(partes[2], NumberStyles.None, CultureInfo.InvariantCulture, out var empresa) || empresa <= 0)
            return null;
        return new QaCosteoActivation(empresa);
    }

    public bool IncluyeEmpresa(int? empresaAutorizada) => empresaAutorizada == EmpresaId;

    // El filtro de autorización marca la empresa después de crear el controlador.
    // No se evalúa ni se guarda el permiso al resolver el constructor.
    public Func<T?> Diferir<T>(Func<int?> empresaAutorizada, Func<T> resolver) where T : class =>
        () => IncluyeEmpresa(empresaAutorizada()) ? resolver() : null;
}
