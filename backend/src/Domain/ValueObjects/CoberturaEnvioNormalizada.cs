namespace Solqaryn.Domain.ValueObjects;

/// <summary>Regla de cobertura canónica; si se indica división, se valida en el país y puede cubrir descendientes.</summary>
public sealed record CoberturaEnvioNormalizada(int? PaisId,int? DivisionId,int? LocalidadId,string? Zona,string? Modalidad,bool Predeterminada)
{
    public void Validar()
    {
        if(PaisId is <=0||DivisionId is <=0||LocalidadId is <=0||
           (!PaisId.HasValue&&(DivisionId.HasValue||LocalidadId.HasValue))||
           (LocalidadId.HasValue&&!DivisionId.HasValue)||
           (Predeterminada&&(PaisId.HasValue||DivisionId.HasValue||LocalidadId.HasValue||!string.IsNullOrWhiteSpace(Zona)||!string.IsNullOrWhiteSpace(Modalidad))))
           throw new InvalidOperationException("La cobertura geográfica no es coherente.");
    }
    public bool Coincide(DireccionGeograficaSnapshot destino,string? modalidad)
    {
        // CaminoDivisiones se obtiene del catálogo en servidor, nunca del DTO público.
        if(!PaisId.HasValue)return Predeterminada;
        return PaisId==destino.PaisId&&(!DivisionId.HasValue||destino.CaminoDivisiones.Contains(DivisionId.Value))&&
              (!LocalidadId.HasValue||LocalidadId==destino.LocalidadId)&&
              TextoOpcional(Zona,destino.Zona)&&TextoOpcional(Modalidad,modalidad);
    }
    private static bool TextoOpcional(string? regla,string? entrada)=>
        string.IsNullOrWhiteSpace(regla)||string.Equals(regla.Trim(),entrada?.Trim(),StringComparison.OrdinalIgnoreCase);
}
