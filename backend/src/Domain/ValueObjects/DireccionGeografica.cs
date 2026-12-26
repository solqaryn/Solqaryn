namespace Solqaryn.Domain.ValueObjects;

/// <summary>Identidad territorial autorizada; los nombres visibles se obtienen del catálogo.</summary>
public sealed record DireccionGeograficaEntrada(int PaisId,int? DivisionId,int? LocalidadId,string? Zona,string? CodigoPostal,string? Complemento);

/// <summary>Snapshot histórico de la dirección, sin inferir una identidad de texto libre.</summary>
public sealed record DireccionGeograficaSnapshot(int PaisId,string PaisCodigo,string PaisNombre,int? DivisionId,
    string? DivisionNombre,int? LocalidadId,string? LocalidadNombre,string? Zona,string? CodigoPostal,string? Complemento,
    IReadOnlyList<int> CaminoDivisiones)
{
    public static void ValidarForma(DireccionGeograficaEntrada e)
    {
        ArgumentNullException.ThrowIfNull(e);
        if(e.PaisId<=0||e.DivisionId is <=0||e.LocalidadId is <=0||
           (e.LocalidadId.HasValue&&!e.DivisionId.HasValue))
            throw new InvalidOperationException("Selecciona un país y una jerarquía territorial coherente.");
        ValidarTexto(e.Zona,150);ValidarTexto(e.CodigoPostal,32);ValidarTexto(e.Complemento,500);
    }
    private static void ValidarTexto(string? valor,int maximo)
    {
        if(valor is not null&&(valor.Trim().Length>maximo||valor.Any(char.IsControl)))
            throw new InvalidOperationException("El detalle de dirección contiene caracteres no permitidos o supera su límite.");
    }
}
