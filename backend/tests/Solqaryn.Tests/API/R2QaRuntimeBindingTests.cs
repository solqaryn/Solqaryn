using Microsoft.Extensions.Configuration;
using Solqaryn.Infrastructure.Services.Media;
using Xunit;

namespace Solqaryn.Tests.API;

public sealed class R2QaRuntimeBindingTests
{
    [Fact]
    public void SharedRender_ExactQaOnly()
    {
        var values=new Dictionary<string,string?>{
            ["RENDER"]="true",["ASPNETCORE_ENVIRONMENT"]="Staging",["SOLQARYN_ENV"]="QA",
            ["SOLQARYN_QA_SHARED_DB_ACTIVE"]="true",["Database:ApplyMigrationsOnStartup"]="false",
            ["MediaStorage:Provider"]="r2",["MediaStorage:Environment"]="qa"};
        IConfiguration Config()=>new ConfigurationBuilder().AddInMemoryCollection(values).Build();
        Assert.True(R2QaRuntimeBinding.IsAuthorized(Config()));
        Assert.Equal("https://solqarynqa-nu.vercel.app",R2QaRuntimeBinding.VisualOrigin(Config()));
        foreach(var key in values.Keys.ToArray()) {
            var old=values[key];values[key]="invalid";
            Assert.False(R2QaRuntimeBinding.IsSharedRenderQa(Config()));
            values[key]=old;
        }
        values["TiendaPublicacion:ProveedorHosting"]="hostinger-vps";
        Assert.False(R2QaRuntimeBinding.IsSharedRenderQa(Config()));
    }
}
