namespace Solqaryn.Domain.Entities;

public class EmpresaConfiguracion : IDireccionGeograficaPropietario, ILocalizacionRegionalPropietario
{
    public int? PaisLocalizacionId {get;set;}
    public int? IdiomaLocalizacionId {get;set;}
    public int? ZonaHorariaLocalizacionId {get;set;}
    public int? PaisDireccionId {get;set;}
    public int? DivisionDireccionId {get;set;}
    public int? LocalidadDireccionId {get;set;}
    public string? ZonaDireccion {get;set;}
    public string? CodigoPostalDireccion {get;set;}

    // Metadatos de documento protegido; no serializar la entidad como contrato de documento.
    public int? DocumentoTipoId { get; private set; }
    public int? DocumentoReglaId { get; private set; }

    public int Id { get; set; }
    public string NombreComercial { get; set; } = "Empresa";
    public string? RazonSocial { get; set; }
    public string Eslogan { get; set; } = string.Empty;
    public string? RTN { get; set; }
    public string? Telefono { get; set; }
    public string? TelefonoE164 { get; set; }
    public int? TelefonoReglaId { get; set; }
    public string? Correo { get; set; }
    public string? Direccion { get; set; }
    public string? SitioWeb { get; set; }
    public string? Facebook { get; set; }
    public string? Instagram { get; set; }
    public string? WhatsApp { get; set; }
    public string? WhatsAppE164 { get; set; }
    public int? WhatsAppReglaId { get; set; }
    public string? TikTok { get; set; }
    public string? LogoUrl { get; set; }
    public string? LogoPublicId { get; set; }
    public string NombreVisibleSistema { get; set; } = "SOLQARYN";
    public string DescripcionSistema { get; set; } = "Plataforma empresarial";
    public string MensajeLogin { get; set; } = "Inicia sesión para administrar tu empresa";
    public string Copyright { get; set; } = "© 2026 SOLQARYN. Todos los derechos reservados.";
    public bool MostrarCopyright { get; set; } = true;
    public bool UsarAnioAutomaticoCopyright { get; set; } = true;
    public bool EncabezadoActivo { get; set; } = true;
    public string? EncabezadoTexto { get; set; }
    public bool PiePaginaActivo { get; set; } = true;
    public string? PiePaginaTexto { get; set; }
    public string Moneda { get; set; } = "HNL";
    public int? PaisMonedaBaseId { get; set; }
    public int? MonedaCatalogoId { get; set; }
    public int? MonedaEspecificacionId { get; set; }
    public string ZonaHoraria { get; set; } = "America/Tegucigalpa";
    public string FormatoFecha { get; set; } = "dd/MM/yyyy";
    public string? InformacionFiscal { get; set; }
    public string? TextoLegal { get; set; }
    public string? TextoFactura { get; set; }
    public string? TextoReportes { get; set; }
    public bool Activa { get; set; } = true;
    public string? ActivaUnica { get; private set; }
    public DateTime FechaActualizacion { get; set; } = DateTime.UtcNow;
}
