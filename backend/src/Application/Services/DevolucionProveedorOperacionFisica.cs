using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Services;

/// <summary>Dependencias para la materialización de una devolución bajo la transacción documental.</summary>
public sealed record DevolucionProveedorOperacionFisica(
    Func<int?> EmpresaAutorizada,
    Func<int, bool> ActivadaEnEmpresa,
    IDevolucionProveedorBloqueoOrigen Bloqueo,
    DevolucionProveedorExistenciaMaterializador Existencias,
    DevolucionProveedorKardexRegistrar Kardex,
    IDevolucionProveedorTrazabilidad Trazabilidad,
    Func<ICosteoDevolucionProveedor?> Costeo)
{
    public Task BloquearAsync(DevolucionProveedor prelectura)
    {
        if (EmpresaAutorizada() is not int empresa || empresa <= 0 || !ActivadaEnEmpresa(empresa))
            throw new ForbiddenAccessException("La devolución física no está habilitada para la empresa autorizada.");
        return Bloqueo.BloquearAsync(empresa, prelectura.FacturaProveedorId, prelectura.RecepcionCompraId,
            prelectura.OrdenCompraId, prelectura.ProveedorId);
    }

    public static void VerificarOrigen(DevolucionProveedor documento, DevolucionProveedor prelectura)
    {
        if (documento.Id != prelectura.Id || documento.FacturaProveedorId != prelectura.FacturaProveedorId ||
            documento.RecepcionCompraId != prelectura.RecepcionCompraId ||
            documento.OrdenCompraId != prelectura.OrdenCompraId || documento.ProveedorId != prelectura.ProveedorId)
            throw new ConflictException("El origen de la devolución cambió. Vuelve a consultar antes de confirmar o anular.");
    }
}
