using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.DTOs;

public sealed record GuardarCampanaVitrinaDto(
    long Version, TipoSeccionVitrina Tipo, EstadoCampanaVitrina Estado,
    ModoCampanaVitrina Modo, string Titulo, int Prioridad, int Limite,
    DateTimeOffset? Inicio, DateTimeOffset? Fin, IReadOnlyList<int> Productos,
    IReadOnlyList<int> Categorias);

public sealed record CampanaVitrinaDto(
    int Id, long Version, TipoSeccionVitrina Tipo, EstadoCampanaVitrina Estado,
    ModoCampanaVitrina Modo, string Titulo, int Prioridad, int Limite,
    DateTimeOffset? Inicio, DateTimeOffset? Fin, IReadOnlyList<int> Productos,
    IReadOnlyList<int> Categorias, bool Vigente);
