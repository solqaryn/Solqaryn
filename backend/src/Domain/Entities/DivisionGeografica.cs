namespace Solqaryn.Domain.Entities;

/// <summary>Nivel administrativo configurable e independiente de empresas.</summary>
public sealed class NivelDivisionAdministrativa
{
    public int Id { get; set; }
    public int PaisId { get; set; }
    public int Orden { get; set; }
    public string Codigo { get; set; } = "";
    public string NombreSingular { get; set; } = "";
    public string NombrePlural { get; set; } = "";
    public int FuenteId { get; set; }
    public bool Activo { get; set; } = true;
    public long Revision { get; set; } = 1;
}

/// <summary>División territorial con identidad nacional estable. El padre y nivel se validan en el mismo país mediante FK compuestas.</summary>
public sealed class DivisionAdministrativa
{
    public int Id { get; set; }
    public int PaisId { get; set; }
    public int NivelId { get; set; }
    public int? PadreId { get; set; }
    // Raíz: 0, otro caso: PadreId. El CHECK y servicio preservan la unicidad de los hermanos raíz
    // frente al comportamiento SQL de las claves únicas con NULL.
    public int PadreClave { get; set; }
    public string? CodigoOficial { get; set; }
    public string? CodigoNormalizado { get; set; }
    public string Nombre { get; set; } = "";
    public string NombreNormalizado { get; set; } = "";
    public int FuenteId { get; set; }
    public bool Activa { get; set; } = true;
    public long Revision { get; set; } = 1;
}

/// <summary>Asentamiento/localidad en una división, no es necesariamente otra división administrativa.</summary>
public sealed class LocalidadGeografica
{
    public int Id { get; set; }
    public int PaisId { get; set; }
    public int DivisionId { get; set; }
    public string? CodigoOficial { get; set; }
    public string? CodigoNormalizado { get; set; }
    public string Nombre { get; set; } = "";
    public string NombreNormalizado { get; set; } = "";
    public int FuenteId { get; set; }
    public bool Activa { get; set; } = true;
    public long Revision { get; set; } = 1;
}
