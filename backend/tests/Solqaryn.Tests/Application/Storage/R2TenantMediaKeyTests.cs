using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Services.Media;
using Xunit;

namespace Solqaryn.Tests.Application.Storage;

public class R2TenantMediaKeyTests
{
    private const string Photo = "8897665544332211aabbccddeeff0000";
    private static StorageTenantContext Tenant(int id) =>
        StorageTenantContext.Desde(new UsuarioTenantScopeActual(2, id, 1, "QA", true));

    [Fact]
    public void Same_photo_id_in_distinct_tenants_cannot_resolve_same_object()
    {
        var one = R2TenantMediaKey.Sucursal(Tenant(7), 12, Photo).Value;
        var two = R2TenantMediaKey.Sucursal(Tenant(8), 12, Photo).Value;
        Assert.Equal($"qa/v1/empresas/7/privado/sucursales/12/{Photo}", one);
        Assert.Equal($"qa/v1/empresas/8/privado/sucursales/12/{Photo}", two);
        Assert.NotEqual(one, two);
    }

    [Fact]
    public void Register_type_and_owner_are_part_of_the_private_key()
    {
        var tenant = Tenant(7);
        var a = R2TenantMediaKey.Registro(tenant, new(TipoRegistroGaleria.Almacen, 12), Photo).Value;
        var b = R2TenantMediaKey.Registro(tenant, new(TipoRegistroGaleria.Proveedor, 12), Photo).Value;
        var c = R2TenantMediaKey.Registro(tenant, new(TipoRegistroGaleria.Almacen, 13), Photo).Value;
        Assert.Equal($"qa/v1/empresas/7/privado/almacenes/12/galeria/{Photo}", a);
        Assert.NotEqual(a, b);
        Assert.NotEqual(a, c);
    }

    [Theory]
    [InlineData("../otro")]
    [InlineData("https://r2.example/x")]
    [InlineData("8897665544332211AABBCCDDEEFF0000")]
    [InlineData("88976655-4433-2211-aabb-ccddeeff0000")]
    [InlineData("")]
    public void Arbitrary_locators_are_rejected(string value) =>
        Assert.Throws<ForbiddenAccessException>(() => R2TenantMediaKey.Sucursal(Tenant(7), 12, value));

    [Fact]
    public void Unknown_or_invalid_resource_is_rejected()
    {
        Assert.Throws<ForbiddenAccessException>(() => R2TenantMediaKey.Sucursal(Tenant(7), 0, Photo));
        Assert.Throws<ForbiddenAccessException>(() => R2TenantMediaKey.Registro(Tenant(7), new((TipoRegistroGaleria)99, 1), Photo));
    }

    [Fact]
    public void Visual_profile_and_document_keys_are_disjoint()
    {
        var a=R2TenantMediaKey.Visual(Tenant(7),false,Photo);
        var b=R2TenantMediaKey.Visual(Tenant(8),false,Photo);
        var profile=R2TenantMediaKey.Profile(7,Photo);
        var document=R2TenantMediaKey.Document(Tenant(7),Photo,"pdf");
        Assert.NotEqual(a.Value,b.Value);
        Assert.Throws<ForbiddenAccessException>(()=>a.ExigirEmpresa(Tenant(8)));
        Assert.Equal(7,R2TenantMediaKey.FromVisualReference("r2:v1:"+a.Value).TenantId);
        Assert.Equal(7,R2TenantMediaKey.FromVisualReference("r2:v1:"+profile.Value).UserId);
        Assert.Throws<ForbiddenAccessException>(()=>R2TenantMediaKey.FromVisualReference("r2:v1:"+document.Value));
        Assert.Throws<ForbiddenAccessException>(()=>R2TenantMediaKey.FromVisualReference("r2:v1:"+R2TenantMediaKey.Sucursal(Tenant(7),1,Photo).Value));
    }
}
