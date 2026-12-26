namespace Solqaryn.Application.DTOs;

/// <summary>Datos globales mínimos de una regla. No contiene documentos privados.</summary>
public sealed record TipoDocumentoPublicoDto(int Id,int PaisId,string Pais,string IsoAlfa2,string Codigo,string Nombre,bool Fiscal,bool Personal);
public sealed record ReglaDocumentoPublicaDto(TipoDocumentoPublicoDto Tipo,int ReglaId,int Version,long Revision,
    string MascaraCanonica,string Separadores,int LongitudMin,int LongitudMax,string? AlgoritmoChecksum,bool ObligatorioEnTramiteFiscal);
public sealed record ReglaDocumentoPlataformaDto(ReglaDocumentoPublicaDto Regla,int FuenteId,DateTime FechaRegistroUtc,bool Activa);
public sealed record TipoDocumentoGuardarDto(int PaisId,string Codigo,string Nombre,bool Fiscal,bool Personal,int FuenteId);
public sealed record ReglaDocumentoGuardarDto(int TipoDocumentoId,int FuenteId,string MascaraCanonica,string Separadores,
    int LongitudMin,int LongitudMax,string? AlgoritmoChecksum,bool ObligatorioEnTramiteFiscal);

/// <summary>Ausencia conserva; Eliminar=true retira expresamente; valor nuevo requiere regla vigente.</summary>
public sealed record DocumentoEntradaDto(int? ReglaId,long? Revision,string? Valor,bool Eliminar=false);

/// <summary>La consulta ordinaria nunca devuelve valor claro, huella, ciphertext, llave ni token.</summary>
public sealed record DocumentoIdentidadResumenDto(int TipoId,int PaisId,string Pais,string Tipo,string ValorEnmascarado,
    bool Legado,bool VerificacionTitularidad);
