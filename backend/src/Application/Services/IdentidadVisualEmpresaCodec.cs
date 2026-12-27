using System.Text.Json;
using System.Text.RegularExpressions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Services;

// Datos públicos de identidad exclusivamente; no almacena configuración de proveedores.
public static class IdentidadVisualEmpresaCodec
{
    public static IdentidadVisualEmpresaDto? Leer(string? json) =>
        string.IsNullOrWhiteSpace(json) ? null : JsonSerializer.Deserialize<IdentidadVisualEmpresaDto>(json);

    public static string Guardar(IdentidadVisualEmpresaDto dto)
    {
        var whatsapp = Regex.Replace(dto.WhatsApp?.Trim() ?? string.Empty, @"[\s()-]", "");
        if (whatsapp.Length > 0 && !Regex.IsMatch(whatsapp, @"\A\+[1-9][0-9]{7,14}\z"))
            throw new BusinessRuleException("WhatsApp debe ser un número internacional válido, con código de país.");
        return JsonSerializer.Serialize(new IdentidadVisualEmpresaDto
        {
            PiePaginaActivo = dto.PiePaginaActivo,
            PiePaginaTexto = TextoPublico(dto.PiePaginaTexto),
            MostrarCopyright = dto.MostrarCopyright,
            Copyright = TextoPublico(dto.Copyright),
            UsarAnioAutomaticoCopyright = dto.UsarAnioAutomaticoCopyright,
            Facebook = Red(dto.Facebook, "facebook.com"),
            Instagram = Red(dto.Instagram, "instagram.com"),
            TikTok = TikTokSeguro(dto.TikTok),
            SitioWeb = SitioWebSeguro(dto.SitioWeb),
            WhatsApp = whatsapp.Length == 0 ? null : whatsapp,
            Tema = dto.Tema is { } tema ? new TemaVisualDto
            {
                ColorPrimario = Color(tema.ColorPrimario),
                ColorSecundario = Color(tema.ColorSecundario),
                ColorAcento = Color(tema.ColorAcento),
                FondoPrincipal = Color(tema.FondoPrincipal),
                FondoTarjetas = Color(tema.FondoTarjetas),
                MenuLateral = Color(tema.MenuLateral),
                BarraSuperior = Color(tema.BarraSuperior),
                Encabezados = Color(tema.Encabezados),
                BotonesPrincipales = Color(tema.BotonesPrincipales),
                TextoPrincipal = Color(tema.TextoPrincipal),
                TextoSecundario = Color(tema.TextoSecundario),
                ColorExito = Color(tema.ColorExito),
                ColorAdvertencia = Color(tema.ColorAdvertencia),
                ColorError = Color(tema.ColorError),
                ColorInformacion = Color(tema.ColorInformacion),
            } : null
        });
    }

    public static TemaVisualDto CombinarTema(TemaVisualDto? tenant, TemaVisualDto plataforma) => new()
    {
        ColorPrimario = string.IsNullOrWhiteSpace(tenant?.ColorPrimario) ? plataforma.ColorPrimario : tenant!.ColorPrimario,
        ColorSecundario = string.IsNullOrWhiteSpace(tenant?.ColorSecundario) ? plataforma.ColorSecundario : tenant!.ColorSecundario,
        ColorAcento = string.IsNullOrWhiteSpace(tenant?.ColorAcento) ? plataforma.ColorAcento : tenant!.ColorAcento,
        FondoPrincipal = string.IsNullOrWhiteSpace(tenant?.FondoPrincipal) ? plataforma.FondoPrincipal : tenant!.FondoPrincipal,
        FondoTarjetas = string.IsNullOrWhiteSpace(tenant?.FondoTarjetas) ? plataforma.FondoTarjetas : tenant!.FondoTarjetas,
        MenuLateral = string.IsNullOrWhiteSpace(tenant?.MenuLateral) ? plataforma.MenuLateral : tenant!.MenuLateral,
        BarraSuperior = string.IsNullOrWhiteSpace(tenant?.BarraSuperior) ? plataforma.BarraSuperior : tenant!.BarraSuperior,
        Encabezados = string.IsNullOrWhiteSpace(tenant?.Encabezados) ? plataforma.Encabezados : tenant!.Encabezados,
        BotonesPrincipales = string.IsNullOrWhiteSpace(tenant?.BotonesPrincipales) ? plataforma.BotonesPrincipales : tenant!.BotonesPrincipales,
        TextoPrincipal = string.IsNullOrWhiteSpace(tenant?.TextoPrincipal) ? plataforma.TextoPrincipal : tenant!.TextoPrincipal,
        TextoSecundario = string.IsNullOrWhiteSpace(tenant?.TextoSecundario) ? plataforma.TextoSecundario : tenant!.TextoSecundario,
        ColorExito = string.IsNullOrWhiteSpace(tenant?.ColorExito) ? plataforma.ColorExito : tenant!.ColorExito,
        ColorAdvertencia = string.IsNullOrWhiteSpace(tenant?.ColorAdvertencia) ? plataforma.ColorAdvertencia : tenant!.ColorAdvertencia,
        ColorError = string.IsNullOrWhiteSpace(tenant?.ColorError) ? plataforma.ColorError : tenant!.ColorError,
        ColorInformacion = string.IsNullOrWhiteSpace(tenant?.ColorInformacion) ? plataforma.ColorInformacion : tenant!.ColorInformacion,
        FechaActualizacion = plataforma.FechaActualizacion
    };

    private static string? TextoPublico(string? input)
    {
        if (input is null) return null;
        var value = input.Trim();
        if (value.Length > 500 || value.Any(c => char.IsControl(c) && c != '\n' && c != '\r' && c != '\t'))
            throw new BusinessRuleException("El texto público debe tener hasta 500 caracteres válidos.");
        return value;
    }

    private static string Color(string? input)
    {
        var value = input?.Trim() ?? string.Empty;
        if (value.Length > 0 && !Regex.IsMatch(value, @"\A#(?:[a-fA-F0-9]{3}|[a-fA-F0-9]{6})\z"))
            throw new BusinessRuleException("Los colores deben ser hexadecimales, por ejemplo #0369a1.");
        return value;
    }

    public static string? TikTokSeguro(string? input) => Red(input, "tiktok.com");

    // Las redes se leen de columnas tenant-owned, nunca de configuración global.
    public static IdentidadVisualEmpresaDto? LeerConfig(ConfigEmpresa? config)
    {
        if (config is null) return null;
        var visual = Leer(config.IdentidadVisualJson);
        return new IdentidadVisualEmpresaDto {
            PiePaginaActivo = visual?.PiePaginaActivo, PiePaginaTexto = visual?.PiePaginaTexto,
            MostrarCopyright = visual?.MostrarCopyright, Copyright = visual?.Copyright,
            UsarAnioAutomaticoCopyright = visual?.UsarAnioAutomaticoCopyright,
            Facebook = config.Facebook, Instagram = config.Instagram,
            WhatsApp = config.WhatsApp, TikTok = config.TikTok, SitioWeb = config.SitioWeb,
            Tema = visual?.Tema
        };
    }

    public static void AplicarConfig(ConfigEmpresa config, string identidadValidada)
    {
        var dto = Leer(identidadValidada) ?? throw new BusinessRuleException("Identidad visual inválida.");
        config.Facebook = dto.Facebook; config.Instagram = dto.Instagram;
        config.WhatsApp = dto.WhatsApp; config.TikTok = dto.TikTok; config.SitioWeb = dto.SitioWeb;
        config.IdentidadVisualJson = dto.Tema is null && dto.PiePaginaActivo is null && dto.PiePaginaTexto is null && dto.MostrarCopyright is null && dto.Copyright is null && dto.UsarAnioAutomaticoCopyright is null ? null :
            JsonSerializer.Serialize(new IdentidadVisualEmpresaDto { Tema = dto.Tema, PiePaginaActivo = dto.PiePaginaActivo, PiePaginaTexto = dto.PiePaginaTexto, MostrarCopyright = dto.MostrarCopyright, Copyright = dto.Copyright, UsarAnioAutomaticoCopyright = dto.UsarAnioAutomaticoCopyright },
                new JsonSerializerOptions { DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull });
    }

    public static string? SitioWebSeguro(string? input)
    {
        var value = input?.Trim();
        if (string.IsNullOrEmpty(value)) return null;
        if (value.Length > 500 || !Uri.TryCreate(value, UriKind.Absolute, out var uri) ||
            uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort || uri.UserInfo.Length != 0 ||
            uri.HostNameType != UriHostNameType.Dns || !uri.IdnHost.Contains('.'))
            throw new BusinessRuleException("Introduce una dirección web HTTPS válida.");
        return uri.AbsoluteUri;
    }

    private static string? Red(string? input, string dominio)
    {
        var value = input?.Trim();
        if (string.IsNullOrEmpty(value)) return null;
        if (value.Length > 500 || !Uri.TryCreate(value, UriKind.Absolute, out var uri) ||
            uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort || uri.UserInfo.Length != 0 ||
            !(uri.IdnHost.Equals(dominio, StringComparison.OrdinalIgnoreCase) ||
              uri.IdnHost.EndsWith("." + dominio, StringComparison.OrdinalIgnoreCase)))
            throw new BusinessRuleException($"Introduce un enlace HTTPS de {dominio}.");
        return uri.AbsoluteUri;
    }
}
