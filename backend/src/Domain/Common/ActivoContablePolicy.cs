namespace Solqaryn.Domain.Common;

/// <summary>Reglas de valoración internas, seleccionadas explícitamente en contrato.
/// No determina un régimen fiscal ni contabiliza automáticamente.</summary>
public static class ActivoContablePolicy
{
    public const int LineaRectaMensual = 1;
    public const int UnidadesProduccion = 2;
    public const decimal MaxImporte = 9999999999999999.99m;

    public sealed record Contrato(int Metodo, decimal Costo, decimal Residual,
        int VidaMeses, decimal? VidaUnidades, int Decimales, MidpointRounding Redondeo,
        DateOnly Inicio);
    public sealed record Depreciacion(decimal Importe, decimal Acumulado, decimal ValorLibro,
        decimal Avance, int Mes);
    public sealed record Baja(decimal Costo, decimal DepreciacionAcumulada, decimal ValorLibro);

    public static void Validar(Contrato c)
    {
        ArgumentNullException.ThrowIfNull(c);
        if (c.Metodo is not (LineaRectaMensual or UnidadesProduccion) ||
            c.Decimales is < 0 or > 2 ||
            c.Redondeo is not (MidpointRounding.ToEven or MidpointRounding.AwayFromZero))
            throw new ArgumentException("Método, precisión o redondeo contable no soportado.");
        if (c.Inicio == default || c.VidaMeses is < 1 or > 1200 ||
            c.Costo <= 0m || c.Costo > MaxImporte || c.Residual < 0m || c.Residual >= c.Costo ||
            decimal.Round(c.Costo, c.Decimales) != c.Costo ||
            decimal.Round(c.Residual, c.Decimales) != c.Residual)
            throw new ArgumentException("Costo, residual, inicio o vida útil inválidos.");
        if (c.Metodo == UnidadesProduccion &&
            (c.VidaUnidades is null or <= 0m or > 999999999999.99m ||
             decimal.Round(c.VidaUnidades.GetValueOrDefault(), 2) != c.VidaUnidades.GetValueOrDefault()))
            throw new ArgumentException("La vida útil por unidades exige una cantidad positiva.");
        if (c.Metodo == LineaRectaMensual && c.VidaUnidades.HasValue)
            throw new ArgumentException("La vida por unidades sólo corresponde a su método.");
        try { _ = c.Inicio.AddMonths(c.VidaMeses); }
        catch (ArgumentOutOfRangeException)
        { throw new ArgumentException("El fin de vida útil excede el calendario admitido."); }
    }

    /// <summary>Reconoce el siguiente mes cerrado del calendario contractual.
    /// Calcula el acumulado objetivo, no la suma de cuotas redondeadas.</summary>
    public static Depreciacion Mensual(Contrato c, int mesPrevio, decimal acumulado, DateOnly fecha)
    {
        Validar(c);
        if (c.Metodo != LineaRectaMensual || mesPrevio < 0 || mesPrevio >= c.VidaMeses)
            throw new ArgumentException("No procede otro mes de depreciación lineal.");
        int mes = mesPrevio + 1;
        if (fecha < c.Inicio.AddMonths(mes))
            throw new ArgumentException("El mes contractual aún no ha concluido.");
        var esperado = Objetivo(c, mesPrevio, c.VidaMeses);
        if (acumulado != esperado)
            throw new ArgumentException("El acumulado anterior no coincide con el contrato.");
        var nuevo = Objetivo(c, mes, c.VidaMeses);
        return new(nuevo-acumulado, nuevo, c.Costo-nuevo, mes, mes);
    }

    /// <summary>Reconoce unidades ya producidas, sin permitir retroceso ni exceso.</summary>
    public static Depreciacion Unidades(Contrato c, decimal avancePrevio, decimal acumulado,
        decimal unidades, DateOnly fecha)
    {
        Validar(c);
        if (c.Metodo != UnidadesProduccion || !c.VidaUnidades.HasValue ||
            fecha < c.Inicio || avancePrevio < 0m || unidades <= 0m ||
            decimal.Round(avancePrevio, 2) != avancePrevio || decimal.Round(unidades, 2) != unidades ||
            avancePrevio >= c.VidaUnidades.Value || unidades > c.VidaUnidades.Value-avancePrevio)
            throw new ArgumentException("Producción fuera de la vida útil o avance inválido.");
        decimal avance = avancePrevio+unidades;
        if (acumulado != Objetivo(c, avancePrevio, c.VidaUnidades.Value))
            throw new ArgumentException("El acumulado anterior no coincide con el contrato.");
        var nuevo = Objetivo(c, avance, c.VidaUnidades.Value);
        return new(nuevo-acumulado, nuevo, c.Costo-nuevo, avance, 0);
    }

    /// <summary>Baja sin contraprestación: el importe pendiente es pérdida, no pago.</summary>
    public static Baja Disponer(Contrato c, decimal acumulado)
    {
        Validar(c);
        if (acumulado < 0 || acumulado > c.Costo-c.Residual ||
            decimal.Round(acumulado,c.Decimales) != acumulado)
            throw new ArgumentException("El saldo acumulado de la ficha no es válido.");
        return new(c.Costo, acumulado, c.Costo-acumulado);
    }

    private static decimal Objetivo(Contrato c, decimal avance, decimal vida)
    {
        if (avance == vida) return c.Costo-c.Residual;
        return decimal.Round((c.Costo-c.Residual)*(avance/vida), c.Decimales, c.Redondeo);
    }
}
