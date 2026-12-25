namespace Solqaryn.Application.DTOs;

/// <summary>Grants globales y de revisión son ámbitos distintos del mismo catálogo.</summary>
public sealed class MatrizPlataformaDto
{
    public List<PermisoMatrizItemDto> Globales {get;set;}=new();
    public List<PermisoMatrizItemDto> Revision {get;set;}=new();
    public bool Protegida {get;set;}
}
