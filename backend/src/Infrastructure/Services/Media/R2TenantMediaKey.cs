using System.Globalization;
using System.Text.RegularExpressions;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Services.Media;

// The path is derived from the verified tenant and a closed resource type.
// No caller-supplied URL, prefix, host or arbitrary object key is accepted.
internal sealed class R2TenantMediaKey
{
    internal enum MediaKind { GaleriaPrivada, DocumentoPrivado, EvidenciaLotePrivada, ImagenEmpresa, LogoPlataforma, Perfil, EvidenciaSeriePrivada, ActivoDocumentoPrivado }
    private R2TenantMediaKey(string value, MediaKind kind, int? tenantId = null, int? userId = null)
    { Value = value; Kind = kind; TenantId = tenantId; UserId = userId; }
    public string Value { get; }
    public MediaKind Kind { get; }
    public int? TenantId { get; }
    public int? UserId { get; }
    public int MaxBytes => Kind switch
    {
        MediaKind.GaleriaPrivada => 4 * 1024 * 1024,
        MediaKind.DocumentoPrivado or MediaKind.EvidenciaLotePrivada or MediaKind.EvidenciaSeriePrivada or MediaKind.ActivoDocumentoPrivado => 10 * 1024 * 1024,
        _ => 15 * 1024 * 1024
    };
    public bool PermiteMime(string mime) => mime is "image/jpeg" or "image/png" or "image/webp" ||
        ((Kind is MediaKind.DocumentoPrivado or MediaKind.EvidenciaLotePrivada or MediaKind.EvidenciaSeriePrivada or MediaKind.ActivoDocumentoPrivado) && mime == "application/pdf");
    public const string VisualReference = "r2:v1:";
    public const string DocumentReference = "r2-private:v1:";

    public static R2TenantMediaKey Visual(StorageTenantContext tenant, bool category, string id)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        CheckId(id);
        return new($"qa/v1/empresas/{Number(tenant.EmpresaId)}/publicable/{(category ? "categorias" : "imagenes")}/{id}",
            MediaKind.ImagenEmpresa, tenant.EmpresaId);
    }
    public static R2TenantMediaKey Logo(string id)
    {
        CheckId(id);
        return new($"qa/v1/plataforma/logo/{id}", MediaKind.LogoPlataforma);
    }
    public static R2TenantMediaKey Profile(int user, string id)
    {
        CheckId(id);
        if (user <= 0) throw Denied();
        return new($"qa/v1/identidades/{Number(user)}/perfil/{id}", MediaKind.Perfil, userId:user);
    }
    public static R2TenantMediaKey Document(StorageTenantContext tenant, string id, string extension)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        CheckId(id);
        if (extension is not ("pdf" or "jpg" or "png" or "webp")) throw Denied();
        return new($"qa/v1/empresas/{Number(tenant.EmpresaId)}/privado/compras/{id}.{extension}", MediaKind.DocumentoPrivado, tenant.EmpresaId);
    }

    public static R2TenantMediaKey EvidenciaLote(StorageTenantContext tenant,int variante,int lote,int evento,string id,string mime)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if(tenant.EmpresaId<=0||variante<=0||lote<=0||evento<=0)throw Denied();
        CheckId(id);
        var ext=mime switch { "application/pdf"=>"pdf","image/jpeg"=>"jpg","image/png"=>"png","image/webp"=>"webp",_=>throw Denied() };
        return new($"qa/v1/empresas/{Number(tenant.EmpresaId)}/privado/lotes/{Number(variante)}/{Number(lote)}/eventos/{Number(evento)}/{id}.{ext}",
            MediaKind.EvidenciaLotePrivada,tenant.EmpresaId);
    }

    public static R2TenantMediaKey EvidenciaSerie(StorageTenantContext tenant,int variante,int serie,int evento,string id,string mime)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if(tenant.EmpresaId<=0||variante<=0||serie<=0||evento<=0)throw Denied();
        CheckId(id);
        var ext=mime switch { "application/pdf"=>"pdf","image/jpeg"=>"jpg","image/png"=>"png","image/webp"=>"webp",_=>throw Denied() };
        return new($"qa/v1/empresas/{Number(tenant.EmpresaId)}/privado/series/{Number(variante)}/{Number(serie)}/eventos/{Number(evento)}/{id}.{ext}",
            MediaKind.EvidenciaSeriePrivada,tenant.EmpresaId);
    }

    public static R2TenantMediaKey ActivoDocumento(StorageTenantContext tenant,int activo,string id,string mime)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if(tenant.EmpresaId<=0||activo<=0)throw Denied();
        CheckId(id);
        var ext=mime switch{"application/pdf"=>"pdf","image/jpeg"=>"jpg","image/png"=>"png","image/webp"=>"webp",_=>throw Denied()};
        return new($"qa/v1/empresas/{Number(tenant.EmpresaId)}/privado/activos-fijos/{Number(activo)}/documentos/{id}.{ext}",
            MediaKind.ActivoDocumentoPrivado,tenant.EmpresaId);
    }

    // Closed parser for persisted references. The transport is never called with
    // a client URL, external host or unconstrained provider key.
    public static R2TenantMediaKey Parse(string value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > 180) throw Denied();
        var match = Regex.Match(value, @"\Aqa/v1/empresas/([1-9][0-9]{0,9})/publicable/(imagenes|categorias)/([a-f0-9]{32})\z");
        if (match.Success && int.TryParse(match.Groups[1].Value, out var tenant))
            return new(value, MediaKind.ImagenEmpresa, tenant);
        match = Regex.Match(value, @"\Aqa/v1/plataforma/logo/[a-f0-9]{32}\z");
        if (match.Success) return new(value, MediaKind.LogoPlataforma);
        match = Regex.Match(value, @"\Aqa/v1/identidades/([1-9][0-9]{0,9})/perfil/[a-f0-9]{32}\z");
        if (match.Success && int.TryParse(match.Groups[1].Value,out var user))
            return new(value, MediaKind.Perfil, userId:user);
        match = Regex.Match(value, @"\Aqa/v1/empresas/([1-9][0-9]{0,9})/privado/compras/[a-f0-9]{32}\.(pdf|jpg|png|webp)\z");
        if (match.Success && int.TryParse(match.Groups[1].Value,out tenant))
            return new(value, MediaKind.DocumentoPrivado, tenant);
        throw Denied();
    }

    public static R2TenantMediaKey FromVisualReference(string value)
    {
        if (!value.StartsWith(VisualReference, StringComparison.Ordinal)) throw Denied();
        var key=Parse(value[VisualReference.Length..]);
        if (key.Kind is not (MediaKind.ImagenEmpresa or MediaKind.LogoPlataforma or MediaKind.Perfil)) throw Denied();
        return key;
    }
    public void ExigirEmpresa(StorageTenantContext tenant)
    {
        if (TenantId != tenant.EmpresaId) throw Denied();
    }
    private static void CheckId(string id)
    {
        if (!Guid.TryParseExact(id,"N",out var guid) || guid.ToString("N") != id) throw Denied();
    }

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
        return new R2TenantMediaKey($"qa/v1/empresas/{Number(tenant.EmpresaId)}/privado/{resource}/{id}", MediaKind.GaleriaPrivada, tenant.EmpresaId);
    }

    private static string Number(int value) => value.ToString(CultureInfo.InvariantCulture);
    private static ForbiddenAccessException Denied() => new("Identificador de almacenamiento privado no autorizado.");
}
