using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Application.Services;

public sealed record ContactoTelefonicoCambio(string? Valor,string? E164,int? ReglaId);

/// <summary>Conserva el histórico sin inferirlo. Toda edición nueva requiere selección explícita.</summary>
public static class ContactoTelefonicoEdicion
{
    public static async Task<ContactoTelefonicoCambio> ResolverAsync(IContactoTelefonicoService? telefonia,
        TelefonoEntradaDto? entrada,string? textoLegado,string? anterior,string? e164Anterior,int? reglaAnterior,
        CancellationToken ct=default)
    {
        if(entrada is null)
        {
            // Ausente no significa borrar. El único modo de cambiar o retirar un
            // contacto existente es confirmar un nuevo objeto de entrada.
            if(!string.IsNullOrWhiteSpace(textoLegado)&&!string.Equals(textoLegado.Trim(),anterior?.Trim(),StringComparison.Ordinal))
                throw new BusinessRuleException("Selecciona el país y prefijo para registrar o cambiar el teléfono.");
            return new(anterior,e164Anterior,reglaAnterior);
        }
        if(telefonia is null)throw new BusinessRuleException("La validación telefónica no está disponible.");
        var valor=await telefonia.NormalizarAsync(entrada,false,ct);
        // Guardar formato canónico en el campo utilizado por los snapshots nuevos.
        // Los valores históricos existentes permanecen hasta una edición explícita.
        return valor is null?new(null,null,null):new(valor.E164,valor.E164,valor.ReglaId);
    }
}
