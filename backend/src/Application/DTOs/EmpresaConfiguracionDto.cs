using Solqaryn.Domain.ValueObjects;
using System.Text.Json.Serialization;
namespace Solqaryn.Application.DTOs;

public class EmpresaConfiguracionDto
{
    [System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public LocalizacionRegionalResumen? Localizacion {get;set;}
    public bool DocumentoRegistrado { get; set; }
    public DocumentoIdentidadResumenDto? DocumentoResumen { get; set; }
    public string? Revision { get; set; }
    public int Id { get; set; }
    public string NombreComercial { get; set; } = string.Empty;
    public string? RazonSocial { get; set; }
    public string Eslogan { get; set; } = string.Empty;
    public string? RTN { get; set; }
    public string? Telefono { get; set; }
    public string? TelefonoE164 { get; set; }
    public int? TelefonoReglaId { get; set; }
    public string? Correo { get; set; }
    public string? Direccion { get; set; }
    [JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)]
    public DireccionGeograficaEntrada? DireccionGeografica { get; set; }
    public string? SitioWeb { get; set; }
    public string? Facebook { get; set; }
    public string? Instagram { get; set; }
    public string? WhatsApp { get; set; }
    public string? WhatsAppE164 { get; set; }
    public int? WhatsAppReglaId { get; set; }
    public string? TikTok { get; set; }
    public string? LogoUrl { get; set; }
    public string NombreVisibleSistema { get; set; } = string.Empty;
    public string DescripcionSistema { get; set; } = string.Empty;
    public string MensajeLogin { get; set; } = string.Empty;
    public string Copyright { get; set; } = string.Empty;
    public bool MostrarCopyright { get; set; }
    public bool UsarAnioAutomaticoCopyright { get; set; }
    public bool EncabezadoActivo { get; set; }
    public string? EncabezadoTexto { get; set; }
    public bool PiePaginaActivo { get; set; }
    public string? PiePaginaTexto { get; set; }
    public string Moneda { get; set; } = "HNL";
    public MonedaBaseResumenDto? MonedaBase { get; set; }
    public string ZonaHoraria { get; set; } = "America/Tegucigalpa";
    public string FormatoFecha { get; set; } = "dd/MM/yyyy";
    public string? InformacionFiscal { get; set; }
    public string? TextoLegal { get; set; }
    public string? TextoFactura { get; set; }
    public string? TextoReportes { get; set; }
}

public class UpdateEmpresaConfiguracionDto
{
    [System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public LocalizacionRegionalEntrada? LocalizacionEntrada {get;set;}
    public DocumentoEntradaDto? DocumentoEntrada { get; set; }
    public string? Seccion { get; set; }
    public string? Revision { get; set; }
    public string NombreComercial { get; set; } = string.Empty;
    public string? RazonSocial { get; set; }
    public string Eslogan { get; set; } = string.Empty;
    public string? RTN { get; set; }
    public string? Telefono { get; set; }
    public TelefonoEntradaDto? TelefonoEntrada { get; set; }
    public string? Correo { get; set; }
    public string? Direccion { get; set; }
    [JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)]
    public DireccionGeograficaEntrada? DireccionEntrada { get; set; }
    public string? SitioWeb { get; set; }
    public string? Facebook { get; set; }
    public string? Instagram { get; set; }
    public string? WhatsApp { get; set; }
    public TelefonoEntradaDto? WhatsAppEntrada { get; set; }
    public string? TikTok { get; set; }
    public string NombreVisibleSistema { get; set; } = string.Empty;
    public string DescripcionSistema { get; set; } = string.Empty;
    public string MensajeLogin { get; set; } = string.Empty;
    public string Copyright { get; set; } = string.Empty;
    public bool MostrarCopyright { get; set; }
    public bool UsarAnioAutomaticoCopyright { get; set; }
    public bool EncabezadoActivo { get; set; }
    public string? EncabezadoTexto { get; set; }
    public bool PiePaginaActivo { get; set; }
    public string? PiePaginaTexto { get; set; }
    public string Moneda { get; set; } = "HNL";
    public MonedaBaseEntradaDto? MonedaBaseEntrada { get; set; }
    public string ZonaHoraria { get; set; } = "America/Tegucigalpa";
    public string FormatoFecha { get; set; } = "dd/MM/yyyy";
    public string? InformacionFiscal { get; set; }
    public string? TextoLegal { get; set; }
    public string? TextoFactura { get; set; }
    public string? TextoReportes { get; set; }
}

/// <summary>
/// Contrato tenant-first para la configuración independiente de una empresa.
/// Nunca expone CorreoSecretoReferencia ni ninguna credencial en claro.
/// </summary>
public sealed class ConfigEmpresaTenantDto
{
    [System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public LocalizacionRegionalResumen? Localizacion {get;set;}
    public bool DocumentoRegistrado { get; set; }
    public DocumentoIdentidadResumenDto? DocumentoResumen { get; set; }
    public string? TelefonoE164 { get; set; }
    public int? TelefonoReglaId { get; set; }
    public bool TelefonoPublico { get; set; }
    public string? WhatsAppE164 { get; set; }
    public int? WhatsAppReglaId { get; set; }
    public IdentidadVisualEmpresaDto? IdentidadVisual { get; set; }
    public int EmpresaId { get; set; }
    public string Nombre { get; set; } = string.Empty;
    public string? RazonSocial { get; set; }
    public string? CorreoContacto { get; set; }
    public string? Rtn { get; set; }
    public string? Direccion { get; set; }
    [JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)]
    public DireccionGeograficaEntrada? DireccionGeografica { get; set; }
    public string? LogoUrl { get; set; }
    public string Moneda { get; set; } = "HNL";
    public MonedaBaseResumenDto? MonedaBase { get; set; }
    public string ZonaHoraria { get; set; } = "America/Tegucigalpa";
    public string ImpuestosJson { get; set; } = "{}";
    public string EmisionJson { get; set; } = "{}";
    public string? CorreoRemitente { get; set; }
    public string? CorreoNombreRemitente { get; set; }
    public bool CorreoConfigurado { get; set; }
    public long Version { get; set; }
    public IReadOnlyList<PlantillaCorreoEmpresaDto> PlantillasCorreo { get; set; } = Array.Empty<PlantillaCorreoEmpresaDto>();
}

public sealed class UpdateConfigEmpresaTenantDto
{
    [System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public LocalizacionRegionalEntrada? LocalizacionEntrada {get;set;}
    public DocumentoEntradaDto? DocumentoEntrada { get; set; }
    public TelefonoEntradaDto? TelefonoEntrada { get; set; }
    public bool? TelefonoPublico { get; set; }
    public TelefonoEntradaDto? WhatsAppEntrada { get; set; }
    public string? Seccion { get; set; }
    public IdentidadVisualEmpresaDto? IdentidadVisual { get; set; }
    public string Nombre { get; set; } = string.Empty;
    public string? RazonSocial { get; set; }
    public string? CorreoContacto { get; set; }
    public string? Rtn { get; set; }
    public string? Direccion { get; set; }
    [JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)]
    public DireccionGeograficaEntrada? DireccionEntrada { get; set; }
    public string Moneda { get; set; } = "HNL";
    public MonedaBaseEntradaDto? MonedaBaseEntrada { get; set; }
    public string ZonaHoraria { get; set; } = "America/Tegucigalpa";
    public string ImpuestosJson { get; set; } = "{}";
    public string EmisionJson { get; set; } = "{}";
    public string? CorreoRemitente { get; set; }
    public string? CorreoNombreRemitente { get; set; }
    public long Version { get; set; }
}

public sealed class PlantillaCorreoEmpresaDto
{
    public string TipoPlantilla { get; set; } = string.Empty;
    public string Asunto { get; set; } = string.Empty;
    public string Cuerpo { get; set; } = string.Empty;
    public bool Activa { get; set; }
}

public sealed class UpdatePlantillaCorreoEmpresaDto
{
    public string Asunto { get; set; } = string.Empty;
    public string Cuerpo { get; set; } = string.Empty;
    public bool Activa { get; set; } = true;
    public long Version { get; set; }
}

public sealed class IdentidadVisualEmpresaDto
{
    public bool? PiePaginaActivo { get; set; }
    public string? PiePaginaTexto { get; set; }
    public bool? MostrarCopyright { get; set; }
    public string? Copyright { get; set; }
    public bool? UsarAnioAutomaticoCopyright { get; set; }
    public string? SitioWeb { get; set; }
    public string? Facebook { get; set; }
    public string? Instagram { get; set; }
    public string? WhatsApp { get; set; }
    public string? TikTok { get; set; }
    public TemaVisualDto? Tema { get; set; }
}
