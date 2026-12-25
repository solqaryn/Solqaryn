namespace Solqaryn.Domain.Entities;

/// <summary>Registro empresarial; no autoriza peticiones de las rutas públicas por sí mismo.</summary>
public sealed class TiendaPublicacion
{
    public int EmpresaId { get; init; }
    public string Slug { get; set; } = "";
    public bool Publicada { get; set; }
    public bool SlugAutorizado { get; set; }
    public bool SubdominioAutorizado { get; set; }
    public bool DominioPropioAutorizado { get; set; }
    public bool SlugHabilitado { get; set; }
    public bool SubdominioHabilitado { get; set; }
    public bool DominioPropioHabilitado { get; set; }
    public bool SlugPrivadoHabilitado { get; set; }
    public bool SubdominioPrivadoHabilitado { get; set; }
    public bool DominioPropioPrivadoHabilitado { get; set; }
    public string? DominioPropio { get; set; }
    public string? DesafioDns { get; set; }
    public string? DominioProveedorVerificado { get; set; }
    public string? DominioProveedorPreparado { get; set; }
    public DateTime? DominioDnsAcreditadoHastaUtc { get; set; }
    public DateTime? DominioVerificadoUtc { get; set; }
    public DateTime? DominioValidoHastaUtc { get; set; }
    public string Principal { get; set; } = "slug";
    public string Version { get; set; } = "";
}
