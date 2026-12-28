using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.DTOs;

public sealed record GuardarCampanaVitrinaDto(
    long Version, TipoSeccionVitrina Tipo, EstadoCampanaVitrina Estado,
    ModoCampanaVitrina Modo, string Titulo, int Prioridad, int Limite,
    DateTimeOffset? Inicio, DateTimeOffset? Fin, IReadOnlyList<int> Productos,
    IReadOnlyList<int> Categorias, int? RankingDias = null, CanalRankingVitrina? RankingCanal = null,
    CriterioRankingVitrina? RankingCriterio = null);

public sealed record CampanaVitrinaDto(
    int Id, long Version, TipoSeccionVitrina Tipo, EstadoCampanaVitrina Estado,
    ModoCampanaVitrina Modo, string Titulo, int Prioridad, int Limite,
    DateTimeOffset? Inicio, DateTimeOffset? Fin, IReadOnlyList<int> Productos,
    IReadOnlyList<int> Categorias, bool Vigente, int? RankingDias = null,
    CanalRankingVitrina? RankingCanal = null, CriterioRankingVitrina? RankingCriterio = null);

public sealed record OpcionCampanaVitrinaDto(int Id,string Nombre,bool Activa,int? StockDisponible);
public sealed record OpcionesCampanaVitrinaDto(
    Solqaryn.Application.Common.PagedResult<OpcionCampanaVitrinaDto> Pagina,
    IReadOnlyList<OpcionCampanaVitrinaDto> Seleccionadas);
public sealed record ReferenciaCampanaVitrina(int Id,string Nombre,bool Activa,IReadOnlyList<int> Variantes);
