using Microsoft.AspNetCore.Http;
using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

// Autoridad de pertenencia privada; no sustituye RBAC de la futura ruta HTTP.
public interface IRegistroGaleriaPropiedad
{
    Task<bool> PerteneceAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, CancellationToken ct);
    // Caja exige identidad física y estado activo antes de cambiar las fotografías.
    Task<bool> PuedeEditarCajaAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, CancellationToken ct);
    Task<bool> PuedeEditarActivoFijoAsync(StorageTenantContext tenant,RegistroGaleriaClave clave,CancellationToken ct)=>Task.FromResult(false);
}

public interface IRegistroGaleriaRepository
{
    // Revalidar el owner y la cadena de relaciones en cada lectura.
    Task<RegistroGaleriaEstado?> ObtenerAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, CancellationToken ct);

    // Lock de propietario y padre, validación de versión, transición y auditoría
    // estricta en una única transacción. false sólo ante rechazo definitivo;
    // propagar excepción ante resultado incierto de commit.
    Task<bool> IntentarGuardarAsync(StorageTenantContext tenant, RegistroGaleriaEstado galeria,
        string versionEsperada, int cantidadAnterior, int cantidadNueva, CancellationToken ct);

    // No retirar una foto activa ni modificar orden/versión. Revalidar propiedad
    // dentro de la misma transacción; conservar marcas ante error o conflicto.
    Task<bool> ConfirmarRetirosAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        string version, IReadOnlyCollection<string> imagenesRetiradas, CancellationToken ct);
}

public interface IRegistroGaleriaStorage
{
    // Sanitizar bytes y usar entrega privada bajo ambiente/empresa/tipo/id.
    // El identificador de foto se genera en servidor antes del primer intento.
    Task<string> SubirAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, string imagenId,
        IFormFile archivo, CancellationToken ct);
    // Entregar bytes autenticados sin redirect, con límites y MIME verificados.
    Task<RegistroImagenContenido?> DescargarAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        string imagenId, string contentType, CancellationToken ct);
    // Idempotente: sólo confirmar ausencia o eliminación del objeto exacto.
    Task RetirarAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, string imagenId, CancellationToken ct);
}

public interface IRegistroGaleriaService
{
    Task<RegistroGaleriaDto?> ObtenerAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, CancellationToken ct);
    Task<RegistroGaleriaDto?> GuardarAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        ActualizarRegistroGaleriaDto dto, CancellationToken ct);
    Task<RegistroImagenContenido?> ObtenerImagenAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        string imagenId, CancellationToken ct);
}
