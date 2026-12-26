namespace Solqaryn.Domain.Entities;

// Global reference data. No EmpresaId, user identity or business transaction.
public sealed class FuenteCatalogoGeografico
{
    public int Id { get; set; }
    public string Proveedor { get; set; } = "";
    public string Version { get; set; } = "";
    public string Documento { get; set; } = "";
    public string Licencia { get; set; } = "";
    public string Sha256 { get; set; } = "";
    public DateTime FechaRegistroUtc { get; set; }
}
public sealed class RegionGeografica
{
    public int Id { get; set; }
    public string Codigo { get; set; } = "";
    public string Nombre { get; set; } = "";
    public int FuenteId { get; set; }
    public bool Activa { get; set; } = true;
    public long Revision { get; set; } = 1;
}
public sealed class Pais
{
    public int Id { get; set; }
    public string IsoAlfa2 { get; set; } = "";
    public string IsoAlfa3 { get; set; } = "";
    public string Nombre { get; set; } = "";
    public int RegionId { get; set; }
    public int FuenteId { get; set; }
    public bool Activo { get; set; } = true;
    public long Revision { get; set; } = 1;
    public ICollection<PaisPrefijo> Prefijos { get; set; } = new List<PaisPrefijo>();
    public ICollection<PaisIdioma> Idiomas { get; set; } = new List<PaisIdioma>();
    public ICollection<PaisMoneda> Monedas { get; set; } = new List<PaisMoneda>();
    public ICollection<PaisZonaHoraria> ZonasHorarias { get; set; } = new List<PaisZonaHoraria>();
}
public sealed class PrefijoInternacional
{
    public int Id { get; set; }
    public string Codigo { get; set; } = "";
    public int FuenteId { get; set; }
    public bool Activo { get; set; } = true;
    public long Revision { get; set; } = 1;
}
public sealed class Idioma
{
    public int Id { get; set; }
    public string Codigo { get; set; } = "";
    public string Nombre { get; set; } = "";
    public int FuenteId { get; set; }
    public bool Activo { get; set; } = true;
    public long Revision { get; set; } = 1;
}
public sealed class Moneda
{
    public int Id { get; set; }
    public string Codigo { get; set; } = "";
    public string Nombre { get; set; } = "";
    public int FuenteId { get; set; }
    public bool Activa { get; set; } = true;
    public long Revision { get; set; } = 1;
}
public sealed class ZonaHoraria
{
    public int Id { get; set; }
    public string Codigo { get; set; } = "";
    public int FuenteId { get; set; }
    public bool Activa { get; set; } = true;
    public long Revision { get; set; } = 1;
}
public sealed class PaisPrefijo
{
    public int PaisId { get; set; }
    public int PrefijoId { get; set; }
    public int FuenteId { get; set; }
}
public sealed class PaisIdioma
{
    public int PaisId { get; set; }
    public int IdiomaId { get; set; }
    public int FuenteId { get; set; }
}
public sealed class PaisMoneda
{
    public int PaisId { get; set; }
    public int MonedaId { get; set; }
    public int FuenteId { get; set; }
}
public sealed class PaisZonaHoraria
{
    public int PaisId { get; set; }
    public int ZonaHorariaId { get; set; }
    public int FuenteId { get; set; }
}
