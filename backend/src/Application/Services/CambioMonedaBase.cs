using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Services;

/// <summary>
/// GEO-05: este contrato se ejecutará dentro de una transacción con
/// exclusión de escrituras monetarias de la empresa. Nunca cambia históricos.
/// </summary>
public static class CambioMonedaBase
{
    public static bool RequiereCambioDeUnidad(MonedaBaseResumenDto actual, MonedaBaseResumenDto seleccion)
    {
        PrecisionMonetaria.CodigoCanonico(actual.Codigo);
        PrecisionMonetaria.CodigoCanonico(seleccion.Codigo);
        PrecisionMonetaria.ExigirRepresentable(seleccion.Decimales);
        if (seleccion.Legado || seleccion.PaisId is not >0 || seleccion.EspecificacionId is not >0)
            throw new BusinessRuleException("Selecciona una moneda vigente y su país.");
        return !string.Equals(actual.Codigo, seleccion.Codigo, StringComparison.Ordinal) ||
            actual.Decimales != seleccion.Decimales;
    }

    public static void ExigirCambioPermitido(MonedaBaseResumenDto actual, MonedaBaseResumenDto seleccion, bool tieneDatosMonetarios)
    {
        if (RequiereCambioDeUnidad(actual, seleccion) && tieneDatosMonetarios)
            throw new ConflictException("La empresa tiene datos monetarios históricos u operativos. No se puede modificar la unidad base sin un proceso autorizado de conversión.");
    }

    public static void ExigirSinCambioLibre(string codigoActual,string? codigoSolicitado)
    {
        if (!string.Equals(codigoActual,codigoSolicitado,StringComparison.Ordinal))
            throw new BusinessRuleException("Selecciona una moneda del catálogo. No se permiten cambios de código libre.");
    }
}
