using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Services;

/// <summary>Reglas acotadas y deterministas, sin regex libre ni país implícito.</summary>
public static class NormalizacionTelefonica
{
    private static bool Digito(char c) => c is >= '0' and <= '9';
    private static bool Digitos(string s) => s.All(Digito);
    private static BusinessRuleException Invalido() => new("El teléfono no corresponde a la regla de numeración seleccionada.");

    public static void ValidarRegla(string codigo, IReadOnlyList<RangoTelefonicoDto>? rangos)
    {
        if (codigo.Length is < 1 or > 3 || codigo[0] == '0' || !Digitos(codigo) ||
            rangos is null || rangos.Count is < 1 or > 200 ||
            rangos.Any(r => r is null || r.PrefijoNacional is null || r.LongitudMin < 1 || r.LongitudMax < r.LongitudMin ||
                r.LongitudMax > 15-codigo.Length || r.PrefijoNacional.Length > r.LongitudMin ||
                !Digitos(r.PrefijoNacional) || r.Troncal is not null && (r.Troncal.Length > 5 || !Digitos(r.Troncal))))
            throw new BusinessRuleException("Los rangos de numeración no son válidos.");
        if (rangos.Select(r => (r.PrefijoNacional,r.LongitudMin,r.LongitudMax,r.Troncal??"")).Distinct().Count()!=rangos.Count)
            throw new BusinessRuleException("Los rangos de numeración no pueden estar duplicados.");
    }

    public static string? Normalizar(string? original, string codigo, IReadOnlyList<RangoTelefonicoDto> rangos, bool requerido)
    {
        if (string.IsNullOrEmpty(original) || original.All(c=>c==' '))
            return requerido ? throw new BusinessRuleException("El teléfono es obligatorio.") : null;
        if (original.Length > 64 || original.Any(c => !(Digito(c) || c is '+' or ' ' or '-' or '(' or ')')))
            throw Invalido();
        ValidarRegla(codigo,rangos);
        var s=original.Trim(' ');
        var internacional=s[0]=='+';
        var numeros=new System.Text.StringBuilder(15);
        var paren=false;
        var parenDigitos=0;
        for (var i=internacional?1:0;i<s.Length;i++)
        {
            var c=s[i];
            if (Digito(c)) { numeros.Append(c); if(paren)parenDigitos++; }
            else if(c=='('&&!paren){paren=true;parenDigitos=0;}
            else if(c==')'&&paren&&parenDigitos>0)paren=false;
            else if(c is ' ' or '-') { }
            else throw Invalido();
        }
        if(paren||numeros.Length==0)throw Invalido();
        var entrada=numeros.ToString();
        if(internacional && (entrada.Length>15||!entrada.StartsWith(codigo,StringComparison.Ordinal)))throw Invalido();
        var nacional=internacional?entrada[codigo.Length..]:entrada;
        var candidatos=new HashSet<string>(StringComparer.Ordinal);
        foreach(var rango in rangos)
        {
            void Agregar(string n)
            {
                if(n.Length>=rango.LongitudMin&&n.Length<=rango.LongitudMax&&n.StartsWith(rango.PrefijoNacional,StringComparison.Ordinal))
                    candidatos.Add("+"+codigo+n);
            }
            Agregar(nacional);
            if(!internacional&&rango.Troncal is {Length:>0} troncal&&nacional.StartsWith(troncal,StringComparison.Ordinal))
                Agregar(nacional[troncal.Length..]);
        }
        if(candidatos.Count!=1)throw Invalido();
        return candidatos.Single();
    }

    public static string Enmascarar(string? e164) =>
        string.IsNullOrEmpty(e164) ? "••••" : "••••"+new string(e164.Where(Digito).TakeLast(4).ToArray());
}
