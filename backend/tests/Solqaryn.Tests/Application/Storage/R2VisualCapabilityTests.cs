using System.Reflection;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Solqaryn.API.Controllers;
using Solqaryn.API.Filters;
using Solqaryn.Application.Services;
using Solqaryn.API.Services;
using Solqaryn.Infrastructure.Services.Media;
using Xunit;

namespace Solqaryn.Tests.Application.Storage;

public sealed class R2VisualCapabilityTests
{
    private sealed class Clock:TimeProvider
    {
        public DateTimeOffset Now=DateTimeOffset.UtcNow;
        public override DateTimeOffset GetUtcNow()=>Now;
    }
    private static R2VisualCapability Create(byte[] key,TimeProvider clock)=>
        (R2VisualCapability)typeof(R2VisualCapability).GetConstructor(BindingFlags.Instance|BindingFlags.NonPublic,null,
            new[]{typeof(byte[]),typeof(TimeProvider)},null)!.Invoke(new object[]{key,clock});
    [Fact]
    public void Capability_is_opaque_authenticated_and_expires()
    {
        var clock=new Clock();var key=RandomNumberGenerator.GetBytes(32);
        var protector=Create(key,clock);
        var descriptor=new R2VisualDescriptor("qa/v1/identidades/7/perfil/8897665544332211aabbccddeeff0000",null,7,false);
        var grant=new R2VisualGrant(descriptor,7,1,null,false,null,null,clock.Now.ToUnixTimeSeconds()+60);
        var token=protector.Seal(grant);
        Assert.DoesNotContain("identidades",token);
        Assert.Equal(grant,protector.Open(token));
        Assert.Null(protector.Open(token[..20]+(token[20]=='A'?"B":"A")+token[21..]));
        Assert.Null(Create(RandomNumberGenerator.GetBytes(32),clock).Open(token));
        clock.Now=clock.Now.AddMinutes(2);
        Assert.Null(protector.Open(token));
    }
    [Fact]
    public void Public_resolver_visual_scope_requires_server_marker_exact_tenant_and_route()
    {
        var ctx=new DefaultHttpContext();
        ctx.Request.Method="GET";
        ctx.Request.Path="/tiendas-publicadas/resolver";
        ctx.Request.Headers["X-Solqaryn-Public-Mode"]="slug";
        ctx.Request.Headers["X-Solqaryn-Public-Address"]="empresa-uno";
        Assert.Null(R2PublicVisualContext.Resolve(ctx,7));
        var marker=new R2PublicVisualContext(7,ModalidadDireccionTienda.Slug,"empresa-uno");
        ctx.Items[typeof(R2PublicVisualContext)]=marker;
        Assert.Equal(marker,R2PublicVisualContext.Resolve(ctx,7));
        Assert.Null(R2PublicVisualContext.Resolve(ctx,8));
        ctx.Request.Method="POST";
        Assert.Null(R2PublicVisualContext.Resolve(ctx,7));
        ctx.Request.Method="GET";
        ctx.Request.Path="/tienda/bootstrap";
        Assert.Null(R2PublicVisualContext.Resolve(ctx,7));
    }

    [Fact]
    public async Task Disabled_provider_rejects_all_delivery_without_resolving_storage()
    {
        using var services=new ServiceCollection().BuildServiceProvider();
        var controller=new MediaR2Controller(services)
        {ControllerContext=new ControllerContext{HttpContext=new DefaultHttpContext()}};
        Assert.IsType<NotFoundResult>(await controller.Visual(new string('a',64)));
        Assert.Contains("no-store",controller.Response.Headers.CacheControl.ToString());
        Assert.IsType<NotFoundResult>(await controller.Visual(new string('a',64),10000));
    }
}
