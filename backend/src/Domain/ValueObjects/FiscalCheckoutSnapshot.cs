using System.Text.Json;
using System.Text.Json.Serialization;

namespace Solqaryn.Domain.ValueObjects;

/// <summary>Desglose monetario inmutable de un borrador de pedido, no una factura.</summary>
public sealed record FiscalCheckoutLinea(int ProductoId, int? ProductoVarianteId, int Unidades,
    decimal PrecioBase, decimal PrecioUnitario,
    [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] int? DecimalesMoneda=null)
{
    public decimal Bruto => FiscalCheckoutSnapshot.Moneda(PrecioBase * Unidades,DecimalesMoneda??2);
    public decimal Neto => FiscalCheckoutSnapshot.Moneda(PrecioUnitario * Unidades,DecimalesMoneda??2);
}
public sealed record FiscalCheckoutImpuesto(int ImpuestoId, string Nombre, string Codigo,
    decimal Tasa, decimal BaseImponible, decimal Monto, bool IncluidoEnPrecio,
    [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] int? ReglaImpuestoPerfilFiscalId=null);

public sealed record FiscalCheckoutSnapshot(int Version, IReadOnlyList<FiscalCheckoutLinea> Lineas,
    IReadOnlyList<FiscalCheckoutImpuesto> Impuestos,
    [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] int? DecimalesMoneda=null,
    [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] string? CodigoMoneda=null,
    [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] int? EspecificacionMonedaId=null,
    [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] int? PerfilFiscalRegionalId=null)
{
    public decimal ImporteProductos => Lineas.Sum(x => x.Bruto);
    public decimal Subtotal => Lineas.Sum(x => x.Neto);
    public decimal TotalDescuento => ImporteProductos - Subtotal;
    public decimal ImpuestoIncluido => Impuestos.Where(x => x.IncluidoEnPrecio).Sum(x => x.Monto);
    public decimal ImpuestoAdicional => Impuestos.Where(x => !x.IncluidoEnPrecio).Sum(x => x.Monto);
    [JsonIgnore] public int Precision=>DecimalesMoneda??2;
    public static decimal Moneda(decimal value,int precision=2)
    {
        if(precision is <0 or >2)throw new InvalidOperationException("Precisión monetaria no representable.");
        return Math.Round(value,precision,MidpointRounding.AwayFromZero);
    }

    public void Validar()
    {
        var legado=Version==1 && DecimalesMoneda is null && CodigoMoneda is null && EspecificacionMonedaId is null;
        var normalizado=Version==2 && DecimalesMoneda is >=0 and <=2 && EspecificacionMonedaId is >0 &&
            CodigoMoneda is {Length:3} && CodigoMoneda.All(c=>c is >= 'A' and <= 'Z');
        if ((!legado&&!normalizado) || PerfilFiscalRegionalId is <=0 || (PerfilFiscalRegionalId.HasValue&&!normalizado) || Lineas is null || Lineas.Count is < 1 or > 50 ||
            Impuestos is null || Impuestos.Count > 128 ||
            Lineas.Any(x => x is null || x.DecimalesMoneda!=DecimalesMoneda || x.ProductoId <= 0 || x.ProductoVarianteId is <= 0 ||
                x.Unidades is < 1 or > 999 || x.PrecioUnitario <= 0 ||
                x.PrecioBase < x.PrecioUnitario || x.PrecioBase >= 100000000000000m ||
                decimal.Round(x.PrecioBase, 4) != x.PrecioBase ||
                decimal.Round(x.PrecioUnitario, 4) != x.PrecioUnitario ||
                (normalizado&&(Moneda(x.PrecioBase,Precision)!=x.PrecioBase||Moneda(x.PrecioUnitario,Precision)!=x.PrecioUnitario))) ||
            Lineas.Select(x => (x.ProductoId, x.ProductoVarianteId)).Distinct().Count() != Lineas.Count ||
            Impuestos.Any(x => x is null || x.ImpuestoId <= 0 || string.IsNullOrWhiteSpace(x.Nombre) ||
                string.IsNullOrWhiteSpace(x.Codigo) || x.Tasa < 0 || x.BaseImponible < 0 || x.Monto <= 0 ||
                Moneda(x.BaseImponible,Precision) != x.BaseImponible || Moneda(x.Monto,Precision) != x.Monto) ||
            Impuestos.Any(x => x.ReglaImpuestoPerfilFiscalId is <=0 || x.ReglaImpuestoPerfilFiscalId.HasValue!=PerfilFiscalRegionalId.HasValue) ||
            Impuestos.Select(x => x.ImpuestoId).Distinct().Count() != Impuestos.Count ||
            ImpuestoIncluido > ImporteProductos || ImporteProductos + ImpuestoAdicional >= 10000000000000000m)
            throw new InvalidOperationException("El snapshot fiscal del checkout no es válido.");
    }
    public string Serializar()
    {
        Validar();
        var json = JsonSerializer.Serialize(this);
        if (json.Length > 32000) throw new InvalidOperationException("Desglose fiscal demasiado extenso.");
        return json;
    }
    public static FiscalCheckoutSnapshot? Leer(string? entrega)
    {
        if (entrega is null) return null;
        using var json = JsonDocument.Parse(entrega);
        if (json.RootElement.ValueKind != JsonValueKind.Object)
            throw new InvalidOperationException("El snapshot de checkout no es un objeto.");
        if (!json.RootElement.TryGetProperty("Fiscal", out var value)) return null;
        var fiscal = value.Deserialize<FiscalCheckoutSnapshot>()
            ?? throw new InvalidOperationException("Snapshot fiscal persistido inválido.");
        fiscal.Validar();
        return fiscal;
    }
}
