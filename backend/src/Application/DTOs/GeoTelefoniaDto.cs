namespace Solqaryn.Application.DTOs;

public sealed record RangoTelefonicoDto(string PrefijoNacional, int LongitudMin, int LongitudMax, string? Troncal);
public sealed record ReglaTelefonicaGuardarDto(int PaisId, int PrefijoId, int FuenteId, IReadOnlyList<RangoTelefonicoDto> Rangos);
public sealed record ReglaTelefonicaPublicaDto(int Id, int PaisId, string Pais, string IsoAlfa2, int PrefijoId,
    string Prefijo, int Version, long Revision, IReadOnlyList<RangoTelefonicoDto> Rangos);
public sealed record ReglaTelefonicaPlataformaDto(ReglaTelefonicaPublicaDto Regla, int FuenteId, DateTime FechaRegistroUtc, bool Activa);
/// <summary>La selección y el consentimiento son explícitos. Nunca inferir de datos históricos.</summary>
public sealed record TelefonoEntradaDto(int ReglaId, long Revision, string? Valor);
public sealed record TelefonoNormalizadoDto(int ReglaId, string E164);
