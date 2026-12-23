using System.Text.RegularExpressions;
using Solqaryn.Application.Services;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.API.Middleware;

/// <summary>Resolución explícita de tenant público para P3. Nunca concede autoridad ERP.</summary>
public static partial class PublicStoreAddressBinding
{
    public const string ModeHeader = "X-Solqaryn-Public-Mode";
    public const string AddressHeader = "X-Solqaryn-Public-Address";

    public static bool Requested(HttpRequest request) =>
        request.Headers.ContainsKey(ModeHeader) || request.Headers.ContainsKey(AddressHeader);

    public static async Task<DireccionTiendaResuelta?> ResolveAsync(
        HttpContext context, TiendaDireccionResolver resolver, CancellationToken ct)
    {
        var request = context.Request;
        if (!Requested(request) ||
            request.Headers.ContainsKey("Authorization") ||
            request.Headers.ContainsKey("X-Empresa-Id") ||
            context.User.Identity?.IsAuthenticated == true ||
            !Allowed(request.Method, request.Path.Value))
            return null;
        var modes = request.Headers[ModeHeader];
        var addresses = request.Headers[AddressHeader];
        if (modes.Count != 1 || addresses.Count != 1) return null;
        var mode = modes[0] switch
        {
            "slug" => ModalidadDireccionTienda.Slug,
            "subdominio" => ModalidadDireccionTienda.Subdominio,
            "dominio" => ModalidadDireccionTienda.Dominio,
            _ => (ModalidadDireccionTienda?)null
        };
        return mode.HasValue ? await resolver.ResolverAsync(mode.Value, addresses[0], ct) : null;
    }

    // The checkout/account controllers remain responsible for account ownership,
    // session validation, allowed entity writes, and transactions.
    public static bool Allowed(string method, string? path)
    {
        if (string.IsNullOrEmpty(path) || path.Length > 256) return false;
        return method switch
        {
            "GET" => ReadPaths().IsMatch(path),
            "POST" => PostPaths().IsMatch(path),
            "PUT" => FavoritePath().IsMatch(path),
            "DELETE" => FavoritePath().IsMatch(path) || AddressPath().IsMatch(path),
            _ => false
        };
    }
    [GeneratedRegex(@"\A/tienda/(?:bootstrap|productos(?:/destacados|/[A-Za-z0-9-]{1,180})?|categorias(?:/[A-Za-z0-9-]{1,180})?|cuenta(?:/(?:direcciones|favoritos|notificaciones|pedidos(?:/(?:checkout/)?[1-9][0-9]{0,9})?))?)\z",RegexOptions.CultureInvariant)]
    private static partial Regex ReadPaths();
    [GeneratedRegex(@"\A/tienda/(?:productos/contexto|checkout/validar|cuenta/(?:registrar|login|logout|direcciones|pedidos/checkout))\z",RegexOptions.CultureInvariant)]
    private static partial Regex PostPaths();
    [GeneratedRegex(@"\A/tienda/cuenta/favoritos/[1-9][0-9]{0,9}\z",RegexOptions.CultureInvariant)]
    private static partial Regex FavoritePath();
    [GeneratedRegex(@"\A/tienda/cuenta/direcciones/[1-9][0-9]{0,9}\z",RegexOptions.CultureInvariant)]
    private static partial Regex AddressPath();
}
