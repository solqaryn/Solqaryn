namespace Solqaryn.Domain.Entities;

/// <summary>Proveniencia de normativa fiscal, distinta de datos geográficos y autorización de emisión.</summary>
public sealed class FuenteNormativaFiscal
{
    public int Id { get; set; }
    public string Autoridad { get; set; } = "";
    public string Documento { get; set; } = "";
    public string Version { get; set; } = "";
    public string UrlOficial { get; set; } = "";
    public string HuellaSha256 { get; set; } = "";
    public DateTime RevisadoUtc { get; set; }
}

/// <summary>Versión de un régimen fiscal. No autoriza por sí misma la emisión ante autoridad externa.</summary>
public sealed class PerfilFiscalRegional
{
    public int Id { get; set; }
    public int PaisId { get; set; }
    public int FuenteId { get; set; }
    public string CodigoRegimen { get; set; } = "";
    public string Version { get; set; } = "";
    public string Nombre { get; set; } = "";
    public DateTime VigenteDesdeUtc { get; set; }
    public DateTime? VigenteHastaUtc { get; set; }
    // Sólo una versión publicada por país/régimen; clave física nullable por estado.
    public bool Publicado { get; set; }
    public bool Retirado { get; set; }
    public string? ClavePublicada {get;set;}
    public long Revision {get;set;}=1;
    // Los parámetros que gobiernan operaciones internas son administrables.
    // Una versión publicada es inmutable; retirar y publicar nueva.
    public ICollection<ReglaImpuestoPerfilFiscal> Impuestos { get; set; } = new List<ReglaImpuestoPerfilFiscal>();
    public ICollection<ReglaDocumentoPerfilFiscal> Documentos { get; set; } = new List<ReglaDocumentoPerfilFiscal>();
}

/// <summary>Referencia regional para el motor de impuestos existente; no calcula por separado.</summary>
public sealed class ReglaImpuestoPerfilFiscal
{
    public int Id { get; set; }
    public int PerfilFiscalId { get; set; }
    public string Codigo { get; set; } = "";
    public string Nombre { get; set; } = "";
    public decimal Tasa { get; set; }
    public bool IncluidoEnPrecio { get; set; }
    public bool PermiteExencion { get; set; }
    public int Decimales { get; set; }
    public string MetodoRedondeo { get; set; } = "";
    public string CategoriaFiscal { get; set; } = "";
    // No inferir que todo artículo/cliente está gravado: configuración tenant explícita.
}

/// <summary>Requisito de numeración interna/documental y validación, no un número fiscal asignado.</summary>
public sealed class ReglaDocumentoPerfilFiscal
{
    public int Id { get; set; }
    public int PerfilFiscalId { get; set; }
    public string TipoDocumento { get; set; } = "";
    public bool RequiereIdentificacionFiscal { get; set; }
    public bool RequiereSucursal { get; set; }
    public bool RequiereSerie { get; set; }
    public bool RequiereAutorizacionExterna { get; set; }
    public string ModalidadReferenciaExterna { get; set; } = "";
    public int? DocumentoTipoPaisId { get; set; }
    public string PrefijoInterno {get;set;}="";
    public int LongitudCorrelativo {get;set;}=6;
}
