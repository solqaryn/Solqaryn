using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.ValueObjects;
namespace Solqaryn.Application.Services;
public static class DireccionGeograficaEdicion
{
    public static async Task AplicarAsync(IDireccionGeograficaService? servicio,IDireccionGeograficaPropietario propietario,DireccionGeograficaEntrada? entrada,CancellationToken ct=default)
    {
        if(entrada is null)return;
        if(servicio is null)throw new BusinessRuleException("El registro geográfico no está disponible.");
        await servicio.AplicarAsync(propietario,entrada,ct);
    }
    public static DireccionGeograficaEntrada? Leer(IDireccionGeograficaPropietario p)=>p.PaisDireccionId is int pais?
        new(pais,p.DivisionDireccionId,p.LocalidadDireccionId,p.ZonaDireccion,p.CodigoPostalDireccion,null):null;
}
