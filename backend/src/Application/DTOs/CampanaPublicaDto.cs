using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.DTOs;

// Criterios internos de lectura; no se publican referencias privadas ni versiones.
public sealed record CriterioCampanaPublica(int Id, TipoSeccionVitrina Tipo, ModoCampanaVitrina Modo,
    string Titulo, int Limite, IReadOnlyList<int> Productos, IReadOnlyList<int> Categorias, bool SeleccionConfigurada = false,
    int? RankingDias = null, CanalRankingVitrina? RankingCanal = null, CriterioRankingVitrina? RankingCriterio = null);

public sealed record SeccionCampanaPublicaDto(int Id, string Titulo, string Tipo,
    List<TiendaProductoResumenDto> Productos);
