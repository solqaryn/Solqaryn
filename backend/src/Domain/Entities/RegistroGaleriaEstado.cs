using System.Globalization;

namespace Solqaryn.Domain.Entities;

// Lista cerrada: ampliar sólo cuando se acredite la propiedad de otro registro.
public enum TipoRegistroGaleria
{
    Almacen = 1,
    UbicacionAlmacen = 2,
    Proveedor = 3,
    Caja = 4,
    ActivoFijo = 5
}

public readonly record struct RegistroGaleriaClave(TipoRegistroGaleria Tipo, int RegistroId)
{
    public bool EsValida => RegistroId > 0 && Tipo is
        TipoRegistroGaleria.Almacen or TipoRegistroGaleria.UbicacionAlmacen or TipoRegistroGaleria.Proveedor or TipoRegistroGaleria.Caja or TipoRegistroGaleria.ActivoFijo;

    // No aceptar segmentos, URLs ni locators de los clientes.
    public string SegmentoPrivado
    {
        get
        {
            if (!EsValida) throw new InvalidOperationException("Registro de galería inválido.");
            var tipo = Tipo switch
            {
                TipoRegistroGaleria.Almacen => "almacenes",
                TipoRegistroGaleria.UbicacionAlmacen => "ubicaciones-almacen",
                TipoRegistroGaleria.Proveedor => "proveedores",
                TipoRegistroGaleria.Caja => "cajas",
                TipoRegistroGaleria.ActivoFijo => "activos-fijos",
                _ => throw new InvalidOperationException("Tipo de galería inválido.")
            };
            return tipo + "/" + RegistroId.ToString(CultureInfo.InvariantCulture) + "/galeria";
        }
    }
}

// Estado lógico de aplicación: todavía no es una entidad registrada en EF.
// Cada adaptador deberá preservar el tipo y la clave física de su registro.
public sealed class RegistroGaleriaEstado
{
    public int EmpresaId { get; init; }
    public RegistroGaleriaClave Clave { get; init; }
    public string Version { get; init; } = string.Empty;
    public string ImagenesJson { get; init; } = "[]";
    public string PendientesRetiroJson { get; init; } = "[]";
}
