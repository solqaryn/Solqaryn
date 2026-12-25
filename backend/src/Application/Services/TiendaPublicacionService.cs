using System.Globalization;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Services;

public sealed record EditarPublicacionTienda(string Slug, bool Publicada, bool SubdominioHabilitado,
    string? DominioPropio, string Principal, string? Version, bool? SlugHabilitado = null, bool? DominioPropioHabilitado = null,
    bool? SlugAutorizado = null, bool? SubdominioAutorizado = null, bool? DominioPropioAutorizado = null,
    bool? SlugPrivadoHabilitado = null, bool? SubdominioPrivadoHabilitado = null, bool? DominioPropioPrivadoHabilitado = null);

public sealed record TiendaPublicacionVista(string Slug, bool Publicada, bool SubdominioHabilitado,
    string? DominioPropio, string EstadoDominio, string Principal, string? DesafioNombre,
    string? DesafioValor, DateTime? DominioVerificadoUtc, DateTime? DominioValidoHastaUtc, string? Version,
    bool SlugHabilitado, bool DominioPropioHabilitado, string PrincipalConfigurada,
    bool SlugAutorizado, bool SubdominioAutorizado, bool DominioPropioAutorizado,
    bool SlugPrivadoHabilitado, bool SubdominioPrivadoHabilitado, bool DominioPropioPrivadoHabilitado);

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
                "solqaryn.com", "solqaryn.hn", "solqarynqa.cloud", "vercel.app", "onrender.com" }
                .Any(z => s == z || s.EndsWith("." + z, StringComparison.Ordinal)))
            throw new BusinessRuleException("El dominio no es público o está reservado para la plataforma.");
        return s;
    }

    public async Task<TiendaPublicacionVista> LeerAsync(int empresa, CancellationToken ct)
    {
        await AsegurarEmpresaAsync(empresa, ct);
        var r = await store.LeerAsync(empresa, ct);
        return r is null ? new($"empresa-{empresa}", false, false, null, "sin-dominio", "ninguna", null, null, null, null, null, false, false, "ninguna", false, false, false, false, false, false) : Vista(r);
    }

    public async Task<TiendaPublicacionVista> LeerTenantAsync(int empresa, CancellationToken ct)
    {
        var vista = await LeerAsync(empresa, ct);
        return vista with {
            Slug = vista.SlugAutorizado || vista.SubdominioAutorizado ? vista.Slug : "",
            DominioPropio = vista.DominioPropioAutorizado ? vista.DominioPropio : null,
            EstadoDominio = vista.DominioPropioAutorizado ? vista.EstadoDominio : "sin-dominio",
            DominioVerificadoUtc = vista.DominioPropioAutorizado ? vista.DominioVerificadoUtc : null,
            DominioValidoHastaUtc = vista.DominioPropioAutorizado ? vista.DominioValidoHastaUtc : null,
            DesafioNombre = null, DesafioValor = null, Version = null
        };
    }

    public async Task<TiendaPublicacionVista> GuardarAsync(int empresa, EditarPublicacionTienda edit, CancellationToken ct)
    {
        await store.AutorizarMutacionAsync(empresa,ct);
        await AsegurarEmpresaAsync(empresa, ct);
        var r = await store.LeerAsync(empresa, ct) ?? new TiendaPublicacion { EmpresaId = empresa };
        var version = string.IsNullOrEmpty(r.Version) ? null : r.Version;
        if (edit.Version != version)
            throw new ConflictException("La publicación cambió. Recarga antes de guardar.");
        var slug = NormalizarSlug(edit.Slug);
        if (slug.StartsWith("empresa-", StringComparison.Ordinal) && slug != $"empresa-{empresa}")
            throw new BusinessRuleException("Ese identificador está reservado.");
        if (!edit.SlugHabilitado.HasValue || !edit.DominioPropioHabilitado.HasValue ||
            !edit.SlugAutorizado.HasValue || !edit.SubdominioAutorizado.HasValue || !edit.DominioPropioAutorizado.HasValue || !edit.SlugPrivadoHabilitado.HasValue || !edit.SubdominioPrivadoHabilitado.HasValue || !edit.DominioPropioPrivadoHabilitado.HasValue)
            throw new BusinessRuleException("Indica las modalidades contratadas y las habilitadas por separado.");
        if (edit.SlugHabilitado.Value && !edit.SlugAutorizado.Value ||
            edit.SubdominioHabilitado && !edit.SubdominioAutorizado.Value ||
            edit.DominioPropioHabilitado.Value && !edit.DominioPropioAutorizado.Value ||
            edit.SlugPrivadoHabilitado.Value && !edit.SlugAutorizado.Value ||
            edit.SubdominioPrivadoHabilitado.Value && !edit.SubdominioAutorizado.Value ||
            edit.DominioPropioPrivadoHabilitado.Value && !edit.DominioPropioAutorizado.Value)
            throw new BusinessRuleException("No se puede habilitar una modalidad no contratada.");
        var dominio = NormalizarDominio(edit.DominioPropio);
        if(dominio is not null&&verifier.DominioReservado(dominio))throw new BusinessRuleException("Dominio reservado para la infraestructura de plataforma.");
        // Deshabilitar o revocar una modalidad no elimina sus datos configurados.
        r.SlugAutorizado = edit.SlugAutorizado.Value;
        r.SubdominioAutorizado = edit.SubdominioAutorizado.Value;
        r.DominioPropioAutorizado = edit.DominioPropioAutorizado.Value;
        r.SlugHabilitado = edit.SlugHabilitado.Value;
        r.SubdominioHabilitado = edit.SubdominioHabilitado;
        r.DominioPropioHabilitado = edit.DominioPropioHabilitado.Value;
        r.SlugPrivadoHabilitado=edit.SlugPrivadoHabilitado.Value;
        r.SubdominioPrivadoHabilitado=edit.SubdominioPrivadoHabilitado.Value;
        r.DominioPropioPrivadoHabilitado=edit.DominioPropioPrivadoHabilitado.Value;
        if (r.DominioPropio != dominio)
        {
            r.DominioPropio = dominio;
            r.DesafioDns = dominio is null ? null : "solqaryn=" + Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
            r.DominioProveedorVerificado=null;r.DominioProveedorPreparado=null;r.DominioDnsAcreditadoHastaUtc=null;
            r.DominioVerificadoUtc = null;
            r.DominioValidoHastaUtc = null;
        }
        var alguna = r.SlugHabilitado || r.SubdominioHabilitado || r.DominioPropioHabilitado;
        var principalPermitida = edit.Principal switch {
            "slug" => r.SlugHabilitado,
            "subdominio" => r.SubdominioHabilitado,
            "dominio" => r.DominioPropioHabilitado,
            "ninguna" => !alguna && !edit.Publicada,
            _ => false
        };
        if (!principalPermitida || (edit.Publicada && edit.Principal == "dominio" && !Valido(r)))
            throw new BusinessRuleException("La dirección principal debe estar autorizada y, para publicación de dominio propio, verificada.");
        r.Slug = slug;
        r.Publicada = edit.Publicada;
        r.SubdominioHabilitado = edit.SubdominioHabilitado;
        r.Principal = edit.Principal;
        await store.GuardarAsync(r, version, ct);
        return Vista(r);
    }

    public async Task<EstadoVinculacionDominio> VincularDominioAsync(int empresa,string? version,CancellationToken ct)
    {
        await store.AutorizarMutacionAsync(empresa,ct);
        await AsegurarEmpresaAsync(empresa,ct);
        var r=await store.LeerAsync(empresa,ct);
        if(r?.DominioPropioAutorizado!=true||r.DominioPropio is not string dominio||r.DesafioDns is not string desafio)
            throw new BusinessRuleException("Guarda el dominio contratado antes de vincularlo.");
        if(r.Version!=version)throw new ConflictException("La publicación cambió. Recarga antes de vincular.");
        await store.AuditarVinculacionAsync(empresa,"solicitada",ct);
        var estado=await verifier.VincularAsync(dominio,desafio,ct);
        await store.AuditarVinculacionAsync(empresa,estado.Estado,ct);
        await store.AutorizarMutacionAsync(empresa,ct);
        if((await store.LeerAsync(empresa,ct))?.Version!=version)throw new ConflictException("La publicación cambió durante la vinculación. Recarga y verifica el estado del proveedor.");
        if(estado.DnsAcreditado&&verifier.Proveedor=="hostinger-vps"){
            r.DominioProveedorPreparado=verifier.Proveedor;
            r.DominioDnsAcreditadoHastaUtc=timeProvider.GetUtcNow().UtcDateTime.AddHours(24);
            await store.GuardarAsync(r,version,ct);
        }
        return estado;
    }

    public async Task<TiendaPublicacionVista> VerificarDominioAsync(int empresa, string? version, CancellationToken ct)
    {
        await store.AutorizarMutacionAsync(empresa,ct);
        await AsegurarEmpresaAsync(empresa, ct);
        var r = await store.LeerAsync(empresa, ct);
        if (r?.DominioPropioAutorizado != true || r.DominioPropio is not string dominio || r.DesafioDns is not string desafio)
            throw new BusinessRuleException("Guarda primero un dominio propio.");
        if (r.Version != version)
            throw new ConflictException("La publicación cambió. Recarga antes de verificar.");
        var verificado = await verifier.VerificarAsync(dominio, desafio, ct);
        var utc = timeProvider.GetUtcNow().UtcDateTime;
        if(verificado&&verifier.Proveedor=="hostinger-vps"){r.DominioProveedorPreparado=verifier.Proveedor;r.DominioDnsAcreditadoHastaUtc=utc.AddHours(24);}
        r.DominioProveedorVerificado=verificado?verifier.Proveedor:null;
        r.DominioVerificadoUtc = verificado ? utc : null;
        r.DominioValidoHastaUtc = verificado ? utc.AddHours(24) : null;
        // La modalidad principal configurada no se sustituye por una no autorizada si vence la verificación.
        await store.GuardarAsync(r, version, ct);
        return Vista(r);
    }

    private async Task AsegurarEmpresaAsync(int empresa, CancellationToken ct)
    {
        if (empresa <= 0 || !await store.EmpresaActivaAsync(empresa, ct))
            throw new ForbiddenAccessException("No hay una empresa activa autorizada.");
    }

    private bool Valido(TiendaPublicacion r) =>
        r.DominioPropioAutorizado && r.DominioPropio is not null && r.DominioProveedorVerificado==verifier.Proveedor &&
        r.DominioVerificadoUtc.HasValue && r.DominioVerificadoUtc <= timeProvider.GetUtcNow().UtcDateTime &&
        r.DominioValidoHastaUtc > timeProvider.GetUtcNow().UtcDateTime;

    public static string PrincipalDisponible(string preferida, bool slug, bool subdominio, bool dominioVerificado) =>
        (preferida == "slug" && slug) || (preferida == "subdominio" && subdominio) ||
        (preferida == "dominio" && dominioVerificado) ? preferida :
        slug ? "slug" : subdominio ? "subdominio" : dominioVerificado ? "dominio" : "ninguna";

    private TiendaPublicacionVista Vista(TiendaPublicacion r)
    {
        var valido = Valido(r);
        var efectiva = PrincipalDisponible(r.Principal, r.SlugAutorizado && r.SlugHabilitado,
            r.SubdominioAutorizado && r.SubdominioHabilitado, r.DominioPropioHabilitado && valido);
        return new(r.Slug, r.Publicada, r.SubdominioHabilitado, r.DominioPropio,
            r.DominioPropio is null ? "sin-dominio" : valido ? "verificado" : "pendiente",
            efectiva,
            r.DominioPropio is null ? null : "_solqaryn-verificacion." + r.DominioPropio,
            r.DesafioDns, r.DominioVerificadoUtc, r.DominioValidoHastaUtc, r.Version,
            r.SlugHabilitado, r.DominioPropioHabilitado, r.Principal,
            r.SlugAutorizado, r.SubdominioAutorizado, r.DominioPropioAutorizado,
            r.SlugPrivadoHabilitado,r.SubdominioPrivadoHabilitado,r.DominioPropioPrivadoHabilitado);
    }
}
