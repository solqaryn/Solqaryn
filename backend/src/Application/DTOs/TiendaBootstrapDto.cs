namespace Solqaryn.Application.DTOs;

public sealed class TiendaBootstrapDto
{
    public TiendaIdentidadPublicaDto Identidad { get; init; } = new();
    public TemaVisualDto Tema { get; init; } = new();
    public List<CategoriaCatalogoPublicoDto> Categorias { get; init; } = new();
    public List<TiendaProductoResumenDto> Destacados { get; init; } = new();
    // Un fallo de lectura no es un resultado vacío. Sólo se informan banderas públicas.
    public bool ErrorCategorias { get; init; }
    public bool ErrorDestacados { get; init; }
    public List<SeccionCampanaPublicaDto> Campanas { get; init; } = new();
    public bool ErrorCampanas { get; init; }
}

public sealed class TiendaIdentidadPublicaDto
{
    public string NombreComercial { get; init; } = string.Empty;
    public string Eslogan { get; init; } = string.Empty;
    public string? Telefono { get; init; }
    public string? Correo { get; init; }
    public string? WhatsApp { get; init; }
    public string? Facebook { get; init; }
    public string? Instagram { get; init; }
    public string? TikTok { get; init; }
    public string? SitioWeb { get; init; }
    public string? LogoUrl { get; init; }
    public string Moneda { get; init; } = "";
    public string? Locale {get;init;}
    public string? ZonaHoraria {get;init;}
    public string? SimboloMoneda { get; init; }
    public int? DecimalesMoneda { get; init; }
    public bool EncabezadoActivo { get; init; }
    public string? EncabezadoTexto { get; init; }
    public bool PiePaginaActivo { get; init; }
    public string? PiePaginaTexto { get; init; }
    public string Copyright { get; init; } = string.Empty;
    public bool MostrarCopyright { get; init; }
    public bool UsarAnioAutomaticoCopyright { get; init; }
}

public sealed record WhatsAppPublicoDto(string? NumeroTelefonoE164, bool Disponible);
