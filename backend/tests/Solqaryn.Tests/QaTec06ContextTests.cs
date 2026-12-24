using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaTec06ContextTests
{
    [Fact]
    public void ContextoEfYAutoridadVerificada_NoCompartenIdentidadNiPermisos()
    {
        var first = new DefaultHttpContext();
        first.Request.Headers["X-Empresa-Id"] = "99";
        var second = new DefaultHttpContext();
        var accessor = new Mock<IHttpContextAccessor>();
        accessor.SetupProperty(x => x.HttpContext, first);
        using var services = new ServiceCollection()
            .AddSingleton(accessor.Object)
            .AddDbContext<AppDbContext>(options => options.UseInMemoryDatabase("qa-context"))
            .BuildServiceProvider();
        using var scopeA = services.CreateScope();
        var a = scopeA.ServiceProvider.GetRequiredService<AppDbContext>();
        using var scopeB = services.CreateScope();
        var b = scopeB.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.NotEqual(a.ContextId.InstanceId, b.ContextId.InstanceId);
        Assert.True(a.CommercialRequestRequiresTenant);
        Assert.Null(a.AuthorizedEmpresaId);
        Assert.Null(a.CommercialReadEmpresaId);
        Assert.Null(a.CommercialWriteEmpresaId);

        first.Items[AppDbContext.AuthorizedCommercialReadEmpresaItemKey] = 11;
        first.Items[AppDbContext.PublicStoreRegistryTenantItemKey] = 12;
        first.Items[AppDbContext.PublicStoreTenantItemKey] = 13;
        Assert.Equal(11, a.CommercialReadEmpresaId);
        Assert.Null(a.CommercialWriteEmpresaId);
        Assert.False(a.CommercialPrivateWriteAuthorized);

        first.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = 14;
        Assert.Equal(14, a.AuthorizedEmpresaId);
        Assert.Equal(14, a.CommercialReadEmpresaId);
        Assert.Equal(14, a.CommercialWriteEmpresaId);
        Assert.True(a.CommercialPrivateWriteAuthorized);
        Assert.Null(a.PublicStoreEmpresaId);

        // Tipos o valores inválidos y headers sin verificación no otorgan autoridad.
        accessor.Object.HttpContext = second;
        second.Request.Headers["X-Empresa-Id"] = "99";
        second.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = "14";
        second.Items[AppDbContext.AuthorizedCommercialReadEmpresaItemKey] = -1;
        second.Items[AppDbContext.PublicStoreRegistryTenantItemKey] = 0;
        Assert.Null(b.CommercialReadEmpresaId);
        Assert.Null(b.CommercialWriteEmpresaId);
        Assert.False(b.CommercialPrivateWriteAuthorized);
        second.Items[AppDbContext.PublicStoreTenantItemKey] = 21;
        Assert.Equal(21, b.PublicStoreEmpresaId);
        Assert.Null(b.AuthorizedEmpresaId);
        Assert.Null(b.CommercialWriteEmpresaId);
        Assert.False(b.CommercialPrivateWriteAuthorized);
        Assert.NotEqual(a.ContextId.InstanceId, b.ContextId.InstanceId);
    }
}
