using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Services;

/// <summary>Borrador GEO-04. El formato no certifica identidad; la regla procede del catálogo verificado.</summary>
public static class NormalizacionDocumentoPais
{
    // Mascara declarativa: A=letra ASCII, N=dígito ASCII, X=alfanumérico ASCII.
    // Vacía permite longitud variable sin más restricciones; no ejecutar patrones libres.
    public static void ValidarRegla(int min,int max,string mascara,string separadores,string? algoritmoChecksum)
    {
        if(mascara is null||separadores is null||min is <1 or >50||max<min||max>50||mascara.Length>50||
          mascara.Any(c=>c is not ('A' or 'N' or 'X'))||
          (mascara.Length>0&&(min!=mascara.Length||max!=mascara.Length))||
          separadores.Any(c=>c is not (' ' or '-' or '.'))||separadores.Distinct().Count()!=separadores.Length)
            throw new BusinessRuleException("Regla de documento no válida.");
        // Algoritmo conocido, fijo y sin evaluación dinámica. Sólo puede ser asociado
        // por el catálogo a una fuente acreditada; no afirma que un país lo utilice.
        if(algoritmoChecksum is not null and not "LUHN_DECIMAL")
            throw new BusinessRuleException("Checksum no admitido.");
    }
    public static string? Normalizar(string? valor,int min,int max,string mascara,string separadores,
        string? algoritmoChecksum,bool requerido)
    {
        ValidarRegla(min,max,mascara,separadores,algoritmoChecksum);
        if(string.IsNullOrWhiteSpace(valor))
        {
            if(requerido)throw new BusinessRuleException("El documento es obligatorio.");
            return null;
        }
        if(valor.Length>100||valor.Any(c=>c is not (>= 'a' and <= 'z') and not (>= 'A' and <= 'Z') and not (>= '0' and <= '9')&&!separadores.Contains(c)))
            throw new BusinessRuleException("Formato de documento no válido.");
        var canonico=new string(valor.Where(c=>!separadores.Contains(c)).Select(char.ToUpperInvariant).ToArray());
        if(canonico.Length<min||canonico.Length>max)throw new BusinessRuleException("Longitud de documento no válida.");
        for(int i=0;i<mascara.Length;i++)
        {
            var c=canonico[i];var letra=c is >= 'A' and <= 'Z';var numero=c is >= '0' and <= '9';
            if(mascara[i]=='A'&&!letra||mascara[i]=='N'&&!numero||mascara[i]=='X'&&!letra&&!numero)
                throw new BusinessRuleException("Formato de documento no válido.");
        }
        if(algoritmoChecksum=="LUHN_DECIMAL"&&!LuhnDecimal(canonico))
            throw new BusinessRuleException("Dígito de comprobación no válido.");
        return canonico;
    }

    private static bool LuhnDecimal(string valor)
    {
        if(valor.Length<2||valor.Any(c=>c is < '0' or > '9'))return false;
        var suma=0;var duplicar=false;
        for(var i=valor.Length-1;i>=0;i--)
        {
            var n=valor[i]-'0';
            if(duplicar){n*=2;if(n>9)n-=9;}
            suma+=n;duplicar=!duplicar;
        }
        return suma%10==0;
    }

    public static string Enmascarar(string? canonico)=>string.IsNullOrEmpty(canonico)?"":canonico.Length<=4?"****":
        new string('*',canonico.Length-4)+canonico[^4..];
}
