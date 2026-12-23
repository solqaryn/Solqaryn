namespace Solqaryn.Domain.Entities;

/// <summary>Registro empresarial; no autoriza peticiones de las rutas públicas por sí mismo.</summary>
public sealed class TiendaPublicacion
{
    public int EmpresaId { get; init; }
    public string Slug { get; set; } = "";
    public bool Publicada { get; set; }
    public bool SubdominioHabilitado { get; set; }
    public string? DominioPropio { get; set; }
    public string? DesafioDns { get; set; }
    public DateTime? DominioVerificadoUtc { get; set; }
    public DateTime? DominioValidoHastaUtc { get; set; }
    public string Principal { get; set; } = "slug";
    public string Version { get; set; } = "";
}
