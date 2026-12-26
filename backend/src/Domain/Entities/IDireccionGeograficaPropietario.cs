namespace Solqaryn.Domain.Entities;

/// <summary>Columnas geográficas del propietario existente. El texto de domicilio se conserva en su campo actual.</summary>
public interface IDireccionGeograficaPropietario
{
    int? PaisDireccionId {get;set;}
    int? DivisionDireccionId {get;set;}
    int? LocalidadDireccionId {get;set;}
    string? ZonaDireccion {get;set;}
    string? CodigoPostalDireccion {get;set;}
}
