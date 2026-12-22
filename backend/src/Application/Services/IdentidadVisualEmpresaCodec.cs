using System.Text.Json;
using System.Text.RegularExpressions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;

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
            Facebook = Red(dto.Facebook, "facebook.com"),
            Instagram = Red(dto.Instagram, "instagram.com"),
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

    private static string Color(string? input)
    {
        var value = input?.Trim() ?? string.Empty;
        if (value.Length > 0 && !Regex.IsMatch(value, @"\A#(?:[a-fA-F0-9]{3}|[a-fA-F0-9]{6})\z"))
            throw new BusinessRuleException("Los colores deben ser hexadecimales, por ejemplo #0369a1.");
        return value;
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
