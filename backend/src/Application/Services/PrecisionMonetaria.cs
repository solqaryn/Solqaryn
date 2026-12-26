using Solqaryn.Application.Exceptions;
using System.Globalization;
namespace Solqaryn.Application.Services;

/// <summary>GEO-05. No FX: la unidad y precisión pertenecen al contrato de la operación.</summary>
public static class PrecisionMonetaria
{
    public const int MaximoDecimalesCatalogo=4;
    // El contrato físico de importes finales actual debe comprobarse antes de habilitar más de 2.
    public const int MaximoDecimalesOperativos=2;
    public static string CodigoCanonico(string? codigo)
    {
        var valor=codigo?.Trim()??"";
        if(valor.Length!=3||valor.Any(c=>c is not (>= 'A' and <= 'Z')))throw new BusinessRuleException("Código de moneda no válido.");
        return valor;
    }
    public static void ValidarRegla(string? simbolo,int decimales)
    {
        if(decimales is <0 or >MaximoDecimalesCatalogo)throw new BusinessRuleException("Precisión monetaria no válida.");
        if(string.IsNullOrWhiteSpace(simbolo)||simbolo.Length>12||simbolo.Any(char.IsControl)||simbolo.Contains('<')||simbolo.Contains('>'))
            throw new BusinessRuleException("Símbolo monetario no válido.");
    }
    public static void ExigirRepresentable(int decimales)
    {
        if(decimales is <0 or >MaximoDecimalesOperativos)
            throw new BusinessRuleException("La precisión de esta moneda requiere un contrato físico compatible.");
    }
    public static decimal Redondear(decimal valor,int decimales)
    {ExigirRepresentable(decimales);return Math.Round(valor,decimales,MidpointRounding.AwayFromZero);}
    public static decimal ExigirImporte(decimal valor,int decimales)
    {
        if(Redondear(valor,decimales)!=valor)throw new BusinessRuleException("El importe excede la precisión admitida por la moneda.");
        return valor;
    }
    public static string Formato(decimal valor,string codigo,string simbolo,int decimales,CultureInfo cultura)
    {
        CodigoCanonico(codigo);ValidarRegla(simbolo,decimales);ExigirRepresentable(decimales);
        return simbolo+" "+Redondear(valor,decimales).ToString("N"+decimales.ToString(CultureInfo.InvariantCulture),cultura)+" "+codigo;
    }
}
