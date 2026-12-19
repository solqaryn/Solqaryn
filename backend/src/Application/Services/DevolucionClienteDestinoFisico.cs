using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

/// <summary>Una ubicación raíz es explícita (null); elegir otro almacén no
/// modifica ni la identidad ni el costo de la salida original.</summary>
public static class DevolucionClienteDestinoFisico
{
    public static DevolucionClientePlanificadorFisico.Llave Resolver(int empresaId,
        DevolucionClientePlanificadorFisico.Llave origen, bool cuarentena,
        Almacen almacenDestino, UbicacionAlmacen? ubicacionDestino)
    {
        ArgumentNullException.ThrowIfNull(origen);
        ArgumentNullException.ThrowIfNull(almacenDestino);
        if (empresaId <= 0 || origen.VarianteId <= 0 || origen.AlmacenId <= 0 || origen.UbicacionId is <= 0 ||
            almacenDestino.Id <= 0 || !almacenDestino.Activo || almacenDestino.Eliminado ||
            almacenDestino.Sucursal is not { Activa: true, Eliminado: false } sucursal ||
            sucursal.Id != almacenDestino.SucursalId || sucursal.EmpresaId != empresaId)
            throw new BusinessRuleException("El destino debe pertenecer a una sucursal activa de la empresa.");

        if (ubicacionDestino is not null && (ubicacionDestino.Id <= 0 || ubicacionDestino.Eliminado ||
            !ubicacionDestino.Activa || ubicacionDestino.AlmacenId != almacenDestino.Id))
            throw new BusinessRuleException("La ubicación de reingreso no pertenece al almacén de destino o está inactiva.");

        var ubicacionId = ubicacionDestino?.Id;
        if (cuarentena)
        {
            if (almacenDestino.Tipo != TipoAlmacen.Cuarentena)
                throw new BusinessRuleException("La mercancía no comercializable requiere un almacén explícito de Cuarentena.");
        }
        else if (almacenDestino.Tipo is not (TipoAlmacen.Tienda or TipoAlmacen.Bodega) ||
            almacenDestino.Id != origen.AlmacenId || ubicacionId != origen.UbicacionId)
        {
            throw new BusinessRuleException("La mercancía apta debe reingresar a la posición vendible de la salida original.");
        }

        return new(origen.VarianteId, almacenDestino.Id, ubicacionId);
    }
}
