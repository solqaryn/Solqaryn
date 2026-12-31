using Microsoft.Extensions.Configuration;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;
public sealed class CanalCorreoEnsayoQaTests
{
    private sealed class Reloj(DateTimeOffset now):TimeProvider
    { public DateTimeOffset Actual=now; public override DateTimeOffset GetUtcNow()=>Actual; }
    private static CanalCorreoEnsayoQa Crear(Reloj reloj,string? activo="true",string? vence=null,string? personal="11:101,0:103",string? clientes="11:201,12:202")
    =>new(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
        ["EnsayoCorreoQa:Activo"]=activo,["EnsayoCorreoQa:VenceUtc"]=vence??reloj.Actual.AddMinutes(30).ToString("O"),
        ["EnsayoCorreoQa:UsuariosPorEntrada"]=personal,["EnsayoCorreoQa:ClientesPorEmpresa"]=clientes
    }).Build(),reloj);
    [Fact] public void SoloCorreoTitularExactoYEntrada()
    {
        var r=new Reloj(DateTimeOffset.UtcNow);var q=Crear(r);
        Assert.True(q.Habilitado(CanalContactoRecuperacion.Correo,11,true));
        Assert.True(q.PermiteTitular(CanalContactoRecuperacion.Correo,11,101,null,null));
        Assert.True(q.PermiteTitular(CanalContactoRecuperacion.Correo,0,103,null,null));
        Assert.True(q.PermiteTitular(CanalContactoRecuperacion.Correo,11,null,11,201));
        Assert.True(q.PermiteTitular(CanalContactoRecuperacion.Correo,12,null,12,202));
        Assert.False(q.PermiteTitular(CanalContactoRecuperacion.Correo,11,103,null,null));
        Assert.False(q.PermiteTitular(CanalContactoRecuperacion.Correo,0,101,null,null));
        Assert.False(q.PermiteTitular(CanalContactoRecuperacion.Correo,11,null,12,202));
        Assert.False(q.PermiteTitular(CanalContactoRecuperacion.Correo,11,null,11,202));
        Assert.False(q.PermiteTitular(CanalContactoRecuperacion.Correo,11,101,11,201));
        Assert.False(q.Habilitado(CanalContactoRecuperacion.Correo,13,false));
        Assert.False(q.Habilitado(CanalContactoRecuperacion.WhatsApp,11,true));
        Assert.False(q.Habilitado(CanalContactoRecuperacion.Sms,11,false));
        r.Actual=r.Actual.AddMinutes(30);
        Assert.False(q.Habilitado(CanalContactoRecuperacion.Correo,11,true));
        Assert.False(q.PermiteTitular(CanalContactoRecuperacion.Correo,11,101,null,null));
    }
    [Theory, InlineData(null,"11:101","11:201"),InlineData("false","11:101","11:201"),InlineData("x","11:101","11:201"),
        InlineData("true","11:101,11:101","11:201"),InlineData("true","11:0","11:201"),InlineData("true","11:101","0:201"),
        InlineData("true","",""),InlineData("true","*","11:201")]
    public void ConfiguracionDeshabilitadaOInvalidaNiega(string? a,string p,string c)
    {
        var r=new Reloj(DateTimeOffset.UtcNow);var q=Crear(r,a,personal:p,clientes:c);
        Assert.False(q.Habilitado(CanalContactoRecuperacion.Correo,11,true));
        Assert.False(q.PermiteTitular(CanalContactoRecuperacion.Correo,11,null,11,201));
    }
    [Fact] public void LimiteTemporalFijo()
    {
        var r=new Reloj(DateTimeOffset.UtcNow);
        Assert.False(Crear(r,vence:r.Actual.AddMinutes(91).ToString("O")).Habilitado(CanalContactoRecuperacion.Correo,11,true));
        Assert.False(Crear(r,vence:r.Actual.ToString("O")).Habilitado(CanalContactoRecuperacion.Correo,11,true));
    }
}
