using System.Globalization;

namespace Solqaryn.Domain.ValueObjects;

/// <summary>Decimal exacto para API/JSON. Nunca pasar por double ni notación exponencial.</summary>
public static class DecimalIntercambioFx
{
    public static bool TryParse(string? texto,int maxEnteros,int maxDecimales,out decimal valor)
    {
        valor=0;
        if(string.IsNullOrEmpty(texto)||maxEnteros<1||maxDecimales<0||
           texto.Length>maxEnteros+maxDecimales+1)return false;
        int enteros=0,fraccion=0;bool punto=false;
        foreach(char c in texto)
        {
            if(c=='.'&&!punto){punto=true;continue;}
            if(c is <'0' or >'9')return false;
            if(punto)fraccion++;else enteros++;
        }
        if(enteros<1||enteros>maxEnteros||fraccion>maxDecimales||(punto&&fraccion==0))return false;
        return decimal.TryParse(texto,NumberStyles.AllowDecimalPoint,CultureInfo.InvariantCulture,out valor)&&valor>0;
    }
    public static string Formatear(decimal valor)=>valor.ToString("0.############################",CultureInfo.InvariantCulture);
}
