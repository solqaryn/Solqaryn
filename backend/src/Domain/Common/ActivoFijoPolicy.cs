using System.Globalization;
using System.Text;

namespace Solqaryn.Domain.Common;

/// <summary>Identidad patrimonial independiente de Producto/Variante, sin operaciones de stock o contabilidad.</summary>
public static class ActivoFijoPolicy
{
    public const int CodigoMax=40, NombreMax=160, IdentificadorMax=120, ReferenciaMax=180, DescripcionMax=1000;
    public static string Codigo(string? value) => Normalizar(value,CodigoMax,"Código patrimonial",required:true,identity:true)!;
    public static string Nombre(string? value) => Normalizar(value,NombreMax,"Nombre",required:true,identity:false)!;
    public static string? Serie(string? value) => Normalizar(value,IdentificadorMax,"Serie",false,true);
    public static string? Placa(string? value) => Normalizar(value,IdentificadorMax,"Placa",false,true);
    public static string? Descripcion(string? value) => Normalizar(value,DescripcionMax,"Descripción",false,false);
    public static string? Referencia(string? value) => Normalizar(value,ReferenciaMax,"Referencia documental",false,false);

    public static void ValidarCategoria(int clase,bool exigeSerie,bool exigePlaca)
    {
        if(clase is <1 or >5) throw new ArgumentException("Clase patrimonial inválida.");
        if(exigePlaca&&clase!=1)throw new ArgumentException("La placa vehicular sólo corresponde a vehículos o flota.");
    }
    public static void ValidarActivo(int clase,bool exigeSerie,bool exigePlaca,string? serie,string? placa,
        DateOnly fecha,DateOnly fechaLocal,DateOnly? garantia,decimal valor,string moneda,string monedaEmpresa,
        int condicion,int sucursalId,int? almacenId,int? ubicacionId,int custodioId,int? compraId,string? referencia)
    {
        ValidarCategoria(clase,exigeSerie,exigePlaca);
        if(exigeSerie&&string.IsNullOrWhiteSpace(serie))throw new ArgumentException("La categoría requiere serie.");
        if(exigePlaca&&string.IsNullOrWhiteSpace(placa))throw new ArgumentException("La categoría requiere placa.");
        if(clase!=1&&placa is not null)throw new ArgumentException("La placa vehicular no corresponde a esta categoría.");
        if(fecha==default||fecha>fechaLocal||garantia.HasValue&&garantia.Value<fecha)throw new ArgumentException("Fecha de adquisición o garantía inválida.");
        if(valor<0||valor>9999999999999999.99m||decimal.Round(valor,2)!=valor)throw new ArgumentException("Valor patrimonial inválido.");
        if(moneda.Length!=3||moneda!=monedaEmpresa||moneda.Any(c=>c is <'A' or >'Z'))throw new ArgumentException("Moneda de adquisición ajena a la empresa.");
        if(condicion is <1 or >5)throw new ArgumentException("Condición física inválida.");
        if(sucursalId<=0||custodioId<=0||almacenId is <=0||ubicacionId is <=0||ubicacionId.HasValue!=almacenId.HasValue)
            throw new ArgumentException("Sucursal, ubicación y custodio deben ser coherentes.");
        if(compraId is <=0||(!compraId.HasValue&&string.IsNullOrWhiteSpace(referencia)))
            throw new ArgumentException("Indique el documento de adquisición o una referencia verificable.");
    }
    private static string? Normalizar(string? value,int max,string campo,bool required,bool identity)
    {
        if(string.IsNullOrWhiteSpace(value)){
            if(required) throw new ArgumentException(campo+" es obligatorio.");
            return null;
        }
        var normalized=value.Trim().Normalize(NormalizationForm.FormC);
        if(identity)normalized=normalized.ToUpperInvariant().Normalize(NormalizationForm.FormC);
        if(normalized.Length>max||normalized.Any(c=>char.IsControl(c)||char.GetUnicodeCategory(c)==UnicodeCategory.Format))
            throw new ArgumentException(campo+" tiene caracteres o longitud inválidos.");
        return normalized;
    }
}
