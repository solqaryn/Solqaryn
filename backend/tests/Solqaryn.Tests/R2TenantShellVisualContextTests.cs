using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Solqaryn.API.Filters;
using Xunit;

namespace Solqaryn.Tests;

public sealed class R2TenantShellVisualContextTests
{
    private const string Logo = "r2:v1:qa/empresa/9/logo";
    private static DefaultHttpContext Context(string path="/tenant-context/9/identidad")
    {
        var context=new DefaultHttpContext();
        context.Request.Method="GET";
        context.Request.Path=path;
        context.User=new ClaimsPrincipal(new ClaimsIdentity(new[]{new Claim("id","101")},"fixture"));
        return context;
    }

    [Fact]
    public void SoloElLogoExactoDeLaIdentidadVerificada()
    {
        var context=Context();
        Assert.False(R2TenantShellVisualContext.Allows(context,9,101,Logo));
        context.Items[typeof(R2TenantShellVisualContext)]=new R2TenantShellVisualContext(9,101,Logo);
        Assert.True(R2TenantShellVisualContext.Allows(context,9,101,Logo));
        Assert.False(R2TenantShellVisualContext.Allows(context,10,101,Logo));
        Assert.False(R2TenantShellVisualContext.Allows(context,9,102,Logo));
        Assert.False(R2TenantShellVisualContext.Allows(context,9,101,"r2:v1:qa/empresa/9/otro"));
        context.Request.Method="POST";
        Assert.False(R2TenantShellVisualContext.Allows(context,9,101,Logo));
        context.Request.Method="GET";
        context.Request.Path="/productos";
        Assert.False(R2TenantShellVisualContext.Allows(context,9,101,Logo));
        context.Request.Path="/tenant-context/9/identidad";
        context.User=new ClaimsPrincipal(new ClaimsIdentity());
        Assert.False(R2TenantShellVisualContext.Allows(context,9,101,Logo));
    }
}
