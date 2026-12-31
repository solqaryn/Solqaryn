using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class CorreoPredeterminadoQaTests
{
    private static Dictionary<string,string?> Config() => new()
    {
        ["RecuperacionCorreo:Proveedor"]="MicrosoftGraph",
        ["RecuperacionCorreo:PredeterminadoQaHabilitado"]="true",
        ["RecuperacionCorreo:VerificacionContactoHabilitada"]="true",
        ["RecuperacionCorreo:CanalHabilitado"]="true",
        ["RecuperacionCorreo:TrabajadorHabilitado"]="true",
        ["RecuperacionContacto:VersionClave"]="71",
        ["RecuperacionContacto:Claves:71:Cifrado"]=Convert.ToBase64String(Enumerable.Repeat((byte)17,32).ToArray()),
        ["RecuperacionContacto:Claves:71:Comprobante"]=Convert.ToBase64String(Enumerable.Repeat((byte)29,32).ToArray())
    };

    [Theory]
    [InlineData(true,null,null,true)]
    [InlineData(false,null,null,false)]
    [InlineData(true,"RecuperacionCorreo:PredeterminadoQaHabilitado",null,false)]
    [InlineData(true,"RecuperacionCorreo:PredeterminadoQaHabilitado","false",false)]
    [InlineData(true,"RecuperacionCorreo:PredeterminadoQaHabilitado","inventado",false)]
    [InlineData(true,"RecuperacionCorreo:Proveedor","Smtp",false)]
    [InlineData(true,"RecuperacionCorreo:CanalHabilitado","false",false)]
    [InlineData(true,"RecuperacionCorreo:TrabajadorHabilitado","false",false)]
    [InlineData(true,"RecuperacionCorreo:VerificacionContactoHabilitada","false",false)]
    [InlineData(true,"RecuperacionContacto:VersionClave",null,false)]
    [InlineData(true,"RecuperacionContacto:Claves:71:Cifrado","invalida",false)]
    [InlineData(true,"RecuperacionContacto:Claves:71:Comprobante",null,false)]
    public void CorreoEsUnicoCanalYNoSeAbreFueraDeQa(bool qa,string? campo,string? valor,bool activo)
    {
        var datos=Config();
        if(campo is not null)datos[campo]=valor;
        var cfg=new ConfigurationBuilder().AddInMemoryCollection(datos).Build();
        Assert.Equal(activo,CorreoPredeterminadoQa.Acreditado(cfg,qa));
        var servicios=new ServiceCollection();
        servicios.AddMotorRecuperacion(cfg,qa);
        servicios.RegistrarVerificacionContactoCorreoQa(cfg,qa);
        using var proveedor=servicios.BuildServiceProvider();
        using var scope=proveedor.CreateScope();
        var canal=scope.ServiceProvider.GetRequiredService<ICanalMotorRecuperacion>();
        foreach(var empresa in new[]{0,195,202})
        foreach(var personal in new[]{true,false})
        foreach(var tipo in Enum.GetValues<CanalContactoRecuperacion>())
            Assert.Equal(activo&&tipo==CanalContactoRecuperacion.Correo,canal.Habilitado(tipo,empresa,personal));
        var entrega=Assert.Single(servicios,x=>x.ServiceType==typeof(IEntregaVerificacionContacto));
        Assert.Equal(activo?typeof(ColaCorreoVerificacionContacto):typeof(EntregaVerificacionContactoDeshabilitada),entrega.ImplementationType);
        Assert.DoesNotContain(servicios,x=>x.ServiceType==typeof(ITransporteCorreoRecuperacion));
    }

    [Theory]
    [InlineData("false")]
    [InlineData("true")]
    [InlineData("malformado")]
    public void EnsayoPresenteInvalidoNuncaAbreCanalPermanente(string ensayo)
    {
        var datos=Config();datos["EnsayoCorreoQa:Activo"]=ensayo;
        var cfg=new ConfigurationBuilder().AddInMemoryCollection(datos).Build();
        Assert.False(CorreoPredeterminadoQa.Acreditado(cfg,true));
        var servicios=new ServiceCollection();servicios.AddMotorRecuperacion(cfg,true);
        using var p=servicios.BuildServiceProvider();using var s=p.CreateScope();
        var canal=s.ServiceProvider.GetRequiredService<ICanalMotorRecuperacion>();
        Assert.False(canal.Habilitado(CanalContactoRecuperacion.Correo,195,true));
        Assert.False(canal.Habilitado(CanalContactoRecuperacion.Correo,0,true));
    }
}
