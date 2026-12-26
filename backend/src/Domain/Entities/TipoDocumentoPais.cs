namespace Solqaryn.Domain.Entities;

/// <summary>Borrador GEO-04: identidad estable de documento emitido por un país.</summary>
public sealed class TipoDocumentoPais
{
    public int Id { get; set; }
    public int PaisId { get; set; }
    public string Codigo { get; set; } = string.Empty;
    public string Nombre { get; set; } = string.Empty;
    public bool Fiscal { get; set; }
    public bool Personal { get; set; }
    public int FuenteId { get; set; }
}

public sealed class ReglaDocumentoPais
{
    public int Id { get; set; }
    public int TipoDocumentoId { get; set; }
    public int Version { get; set; }
    public int FuenteId { get; set; }
    public string MascaraCanonica { get; set; } = string.Empty;
    public string Separadores { get; set; } = string.Empty;
    public int LongitudMin { get; set; }
    public int LongitudMax { get; set; }
    public string? AlgoritmoChecksum { get; set; }
    public bool ObligatorioEnTramiteFiscal { get; set; }
    public DateTime FechaRegistroUtc { get; set; }
    public bool Activa { get; private set; }
    public int? ClaveActiva { get; private set; }
    public long Revision { get; private set; } = 1;
    public void CambiarEstado(bool activa)
    {
        if (Activa == activa) return;
        Activa=activa;ClaveActiva=activa?1:null;Revision=checked(Revision+1);
    }
}
