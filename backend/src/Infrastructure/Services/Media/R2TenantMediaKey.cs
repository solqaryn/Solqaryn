using System.Globalization;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Services.Media;

// The path is derived from the verified tenant and a closed resource type.
// No caller-supplied URL, prefix, host or arbitrary object key is accepted.
internal sealed class R2TenantMediaKey
{
    private R2TenantMediaKey(string value) => Value = value;
    public string Value { get; }

    public static R2TenantMediaKey Sucursal(StorageTenantContext tenant, int sucursalId, string imagenId)
    {
        if (sucursalId <= 0) throw Denied();
        return PrivateGallery(tenant, $"sucursales/{Number(sucursalId)}", imagenId);
    }

    public static R2TenantMediaKey Registro(StorageTenantContext tenant, RegistroGaleriaClave clave, string imagenId)
    {
        if (!clave.EsValida) throw Denied();
        return PrivateGallery(tenant, clave.SegmentoPrivado, imagenId);
    }

    private static R2TenantMediaKey PrivateGallery(StorageTenantContext tenant, string resource, string id)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if (tenant.EmpresaId <= 0 || !Guid.TryParseExact(id, "N", out var guid) ||
            !string.Equals(guid.ToString("N"), id, StringComparison.Ordinal)) throw Denied();
        return new R2TenantMediaKey($"qa/v1/empresas/{Number(tenant.EmpresaId)}/privado/{resource}/{id}");
    }

    private static string Number(int value) => value.ToString(CultureInfo.InvariantCulture);
    private static ForbiddenAccessException Denied() => new("Identificador de almacenamiento privado no autorizado.");
}
