using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Services;

/// <summary>Reglas puras de presentación. El producto y sus precios siguen siendo autoridad ERP.</summary>
public static class CampanaVitrinaPolicy
{
    public const int MaxCampanas = 100;
    public const int MaxReferenciasPorClase = 100;
    public static GuardarCampanaVitrinaDto Normalizar(GuardarCampanaVitrinaDto dto)
    {
        var titulo = dto.Titulo?.Trim() ?? "";
        if (!Enum.IsDefined(dto.Tipo) || !Enum.IsDefined(dto.Estado) || !Enum.IsDefined(dto.Modo))
            throw new BusinessRuleException("Tipo, estado o selección comercial inválidos.");
        if (titulo.Length is < 1 or > 80 || titulo.Any(char.IsControl))
            throw new BusinessRuleException("El título debe tener de 1 a 80 caracteres visibles.");
        if (dto.Prioridad is < 1 or > 100 || dto.Limite is < 1 or > 50)
            throw new BusinessRuleException("Prioridad de 1 a 100 y máximo de 1 a 50 productos.");
        if (dto.Version < 0 || dto.Version == long.MaxValue)
            throw new BusinessRuleException("Versión inválida.");
        if (dto.Inicio.HasValue && dto.Fin.HasValue && dto.Inicio.Value >= dto.Fin.Value)
            throw new BusinessRuleException("El final debe ser posterior al inicio.");
        var productos = NormalizarIds(dto.Productos);
        var categorias = NormalizarIds(dto.Categorias);
        if (dto.Estado == EstadoCampanaVitrina.Publicada && dto.Modo == ModoCampanaVitrina.Manual &&
            productos.Length == 0 && categorias.Length == 0)
            throw new BusinessRuleException("La publicación manual requiere productos o categorías.");
        var ranking= dto.Tipo == TipoSeccionVitrina.MasVendido;
        if (ranking && (dto.Modo != ModoCampanaVitrina.Automatico ||
            !RankingValido(dto.RankingDias,dto.RankingCanal,dto.RankingCriterio)))
            throw new BusinessRuleException("Más vendido requiere modo automático, período de 1 a 365 días, canal y criterio válidos.");
        return dto with { Titulo=titulo, Productos=productos, Categorias=categorias,
            RankingDias=ranking?dto.RankingDias:null, RankingCanal=ranking?dto.RankingCanal:null,
            RankingCriterio=ranking?dto.RankingCriterio:null,
            Inicio=dto.Inicio?.ToUniversalTime(), Fin=dto.Fin?.ToUniversalTime() };
    }

    public static bool RankingValido(int? dias,CanalRankingVitrina? canal,CriterioRankingVitrina? criterio) =>
        dias is >=1 and <=365 && canal.HasValue && Enum.IsDefined(canal.Value) &&
        criterio.HasValue && Enum.IsDefined(criterio.Value);

    private static int[] NormalizarIds(IReadOnlyList<int>? ids)
    {
        if (ids is null || ids.Count > MaxReferenciasPorClase || ids.Any(x=>x<=0) || ids.Distinct().Count()!=ids.Count)
            throw new BusinessRuleException("La selección contiene valores inválidos, duplicados o supera el límite.");
        return ids.OrderBy(x=>x).ToArray();
    }

    public static bool Vigente(CampanaVitrina fila, DateTime utc) =>
        fila.Estado == EstadoCampanaVitrina.Publicada &&
        (!fila.InicioUtc.HasValue || fila.InicioUtc.Value <= utc) &&
        (!fila.FinUtc.HasValue || utc < fila.FinUtc.Value);

    // Una misma referencia directa y por categoría se proyecta sólo una vez, preservando el orden canónico recibido.
    // La elegibilidad, stock, precio y descuento se resuelven por el catálogo ERP antes de invocar esta proyección.
    public static IReadOnlyList<int> LimitarSinDuplicados(IEnumerable<int> ids, int limite)
    {
        if (limite is < 1 or > 50) throw new BusinessRuleException("Límite inválido.");
        return ids.Where(x=>x>0).Distinct().Take(limite).ToArray();
    }
}
