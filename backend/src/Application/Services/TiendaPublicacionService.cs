using System.Globalization;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Services;

public sealed record EditarPublicacionTienda(string Slug, bool Publicada, bool SubdominioHabilitado,
    string? DominioPropio, string Principal, string? Version);

public sealed record TiendaPublicacionVista(string Slug, bool Publicada, bool SubdominioHabilitado,
    string? DominioPropio, string EstadoDominio, string Principal, string? DesafioNombre,
    string? DesafioValor, DateTime? DominioVerificadoUtc, DateTime? DominioValidoHastaUtc, string? Version);

public sealed class TiendaPublicacionService(
    ITiendaPublicacionStore store, ITiendaDominioVerifier verifier, TimeProvider timeProvider)
{
    private static readonly HashSet<string> Reservados = new(StringComparer.Ordinal)
    {
        "api", "servicio-publico", "servicio-publicacion-direccion", "admin", "www", "app", "erp", "solqaryn", "tienda", "login", "logout", "salir",
        "cuenta", "carrito", "checkout", "producto", "productos", "categoria", "categorias",
        "pedido", "pedidos", "ofertas", "dashboard", "configuracion", "usuarios", "roles",
        "permisos", "clientes", "proveedores", "compras", "ventas", "inventario", "contabilidad",
        "tesoreria", "caja", "bancos", "reportes", "ayuda", "contacto", "assets", "static", "health",
        "robots", "sitemap", "favicon", "status", "qa", "dev", "prod", "staging", "mail", "smtp",
        "platform", "plataforma", "facturas", "notificaciones", "perfil", "sucursales", "cotizaciones",
        "acceso", "store", "stores", "soporte", "legal", "privacidad", "terminos", "public",
        "administrativos", "asientos-contables", "auditoria", "cargas-masivas", "centro-reportes", "colores",
        "costos-envio", "cuentas-bancarias", "descuentos", "estados-financieros", "financieros", "finanzas",
        "impuestos", "marcas", "metodos-pago", "modelos", "periodos-contables", "plan-cuentas", "rentabilidad",
        "tallas", "tipo-clientes", "empresas", "cuentas-por-cobrar", "cuentas-por-pagar", "centros-costo", "pagos",
        "recepciones-compra", "ordenes-compra", "solicitudes-compra", "pedidos-venta", "kardex",
        "transferencias", "ajustes", "conteos", "reservas-inventario", "planes", "suscripciones"
    };
    private static readonly Regex Etiqueta = new("^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$",
        RegexOptions.CultureInvariant | RegexOptions.NonBacktracking);

    public static string NormalizarSlug(string? input)
    {
        var s = input?.Trim().ToLowerInvariant() ?? "";
        if (s.Length is < 3 or > 63 || !Etiqueta.IsMatch(s) || Reservados.Contains(s) || s.StartsWith("xn--", StringComparison.Ordinal))
            throw new BusinessRuleException("Usa un identificador de 3 a 63 letras ASCII, números o guiones, sin nombres reservados.");
        return s;
    }

    public static string? NormalizarDominio(string? input)
    {
        var s = input?.Trim();
        if (string.IsNullOrEmpty(s)) return null;
        if (s.Length > 254 || s.Any(c => char.IsControl(c) || char.IsWhiteSpace(c)) ||
            s.Contains('/') || s.Contains(':') || s.Contains('@') || s.Contains('*') ||
            s.Contains('\\') || s.Contains('?') || s.Contains('#') || s.Contains('%'))
            throw new BusinessRuleException("Escribe solo el nombre de dominio, sin protocolo, puerto ni ruta.");
        if (s.EndsWith('.')) s = s[..^1];
        try { s = new IdnMapping { UseStd3AsciiRules = true }.GetAscii(s).ToLowerInvariant(); }
        catch (ArgumentException) { throw new BusinessRuleException("Dominio inválido."); }
        var etiquetas = s.Split('.');
        if (s.Length > 253 || etiquetas.Length < 2 || etiquetas.Any(x => !Etiqueta.IsMatch(x)) ||
            etiquetas[^1].All(char.IsAsciiDigit) || System.Net.IPAddress.TryParse(s, out _) ||
            new[] { "localhost", "local", "internal", "test", "example", "invalid", "onion", "home", "lan",
                "solqaryn.com", "solqaryn.hn", "vercel.app", "onrender.com" }
                .Any(z => s == z || s.EndsWith("." + z, StringComparison.Ordinal)))
            throw new BusinessRuleException("El dominio no es público o está reservado para la plataforma.");
        return s;
    }

    public async Task<TiendaPublicacionVista> LeerAsync(int empresa, CancellationToken ct)
    {
        await AsegurarEmpresaAsync(empresa, ct);
        var r = await store.LeerAsync(empresa, ct);
        return r is null ? new($"empresa-{empresa}", false, false, null, "sin-dominio", "slug", null, null, null, null, null) : Vista(r);
    }

    public async Task<TiendaPublicacionVista> GuardarAsync(int empresa, EditarPublicacionTienda edit, CancellationToken ct)
    {
        await AsegurarEmpresaAsync(empresa, ct);
        var r = await store.LeerAsync(empresa, ct) ?? new TiendaPublicacion { EmpresaId = empresa };
        var version = string.IsNullOrEmpty(r.Version) ? null : r.Version;
        if (edit.Version != version)
            throw new ConflictException("La publicación cambió. Recarga antes de guardar.");
        var slug = NormalizarSlug(edit.Slug);
        if (slug.StartsWith("empresa-", StringComparison.Ordinal) && slug != $"empresa-{empresa}")
            throw new BusinessRuleException("Ese identificador está reservado.");
        var dominio = NormalizarDominio(edit.DominioPropio);
        if (r.DominioPropio != dominio)
        {
            r.DominioPropio = dominio;
            r.DesafioDns = dominio is null ? null : "solqaryn=" + Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
            r.DominioVerificadoUtc = null;
            r.DominioValidoHastaUtc = null;
        }
        if (edit.Principal is not ("slug" or "subdominio" or "dominio") ||
            (edit.Principal == "subdominio" && !edit.SubdominioHabilitado) ||
            (edit.Principal == "dominio" && !Valido(r)))
            throw new BusinessRuleException("La dirección principal debe estar habilitada; un dominio propio requiere verificación vigente.");
        r.Slug = slug;
        r.Publicada = edit.Publicada;
        r.SubdominioHabilitado = edit.SubdominioHabilitado;
        r.Principal = edit.Principal;
        await store.GuardarAsync(r, version, ct);
        return Vista(r);
    }

    public async Task<TiendaPublicacionVista> VerificarDominioAsync(int empresa, string? version, CancellationToken ct)
    {
        await AsegurarEmpresaAsync(empresa, ct);
        var r = await store.LeerAsync(empresa, ct);
        if (r?.DominioPropio is not string dominio || r.DesafioDns is not string desafio)
            throw new BusinessRuleException("Guarda primero un dominio propio.");
        if (r.Version != version)
            throw new ConflictException("La publicación cambió. Recarga antes de verificar.");
        var verificado = await verifier.VerificarAsync(dominio, desafio, ct);
        var utc = timeProvider.GetUtcNow().UtcDateTime;
        r.DominioVerificadoUtc = verificado ? utc : null;
        r.DominioValidoHastaUtc = verificado ? utc.AddHours(24) : null;
        if (!verificado && r.Principal == "dominio") r.Principal = "slug";
        await store.GuardarAsync(r, version, ct);
        return Vista(r);
    }

    private async Task AsegurarEmpresaAsync(int empresa, CancellationToken ct)
    {
        if (empresa <= 0 || !await store.EmpresaActivaAsync(empresa, ct))
            throw new ForbiddenAccessException("No hay una empresa activa autorizada.");
    }

    private bool Valido(TiendaPublicacion r) =>
        r.DominioPropio is not null && r.DominioValidoHastaUtc > timeProvider.GetUtcNow().UtcDateTime;

    private TiendaPublicacionVista Vista(TiendaPublicacion r)
    {
        var valido = Valido(r);
        return new(r.Slug, r.Publicada, r.SubdominioHabilitado, r.DominioPropio,
            r.DominioPropio is null ? "sin-dominio" : valido ? "verificado" : "pendiente",
            r.Principal == "dominio" && !valido ? "slug" : r.Principal,
            r.DominioPropio is null ? null : "_solqaryn-verificacion." + r.DominioPropio,
            r.DesafioDns, r.DominioVerificadoUtc, r.DominioValidoHastaUtc, r.Version);
    }
}
