namespace Solqaryn.Application.DTOs;

public sealed record MonedaEspecificacionDto(int Id,int MonedaId,string Codigo,string Nombre,string Simbolo,int Decimales,int Version,long Revision);
public sealed record MonedaEspecificacionPlataformaDto(MonedaEspecificacionDto Regla,bool Activa,int FuenteId,DateTime FechaRegistroUtc);
public sealed record MonedaEspecificacionGuardarDto(int MonedaId,string Simbolo,int Decimales,int FuenteId);
/// <summary>Selección expresa: no inferir país ni moneda de texto histórico.</summary>
public sealed record MonedaBaseEntradaDto(int PaisId,int EspecificacionId,long Revision);
public sealed record MonedaBaseResumenDto(int? PaisId,int? EspecificacionId,string Codigo,string Simbolo,int Decimales,bool Legado,int? MonedaId=null);
