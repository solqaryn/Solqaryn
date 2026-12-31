using System.Security.Cryptography;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Security;
using Xunit;

namespace Solqaryn.Tests;

public sealed class VerificacionContactoCorreoOutboxTests
{
    private static readonly DateTime Ahora=new(2026,12,31,16,0,0,DateTimeKind.Utc);
    private static T Desafio<T>(T d) where T:IDesafioContactoRecuperacion
    {
        d.Id=Guid.NewGuid();d.Canal=CanalContactoRecuperacion.Correo;
        d.Proposito=PropositoContactoRecuperacion.RecuperarContrasena;d.Estado=EstadoDesafioContacto.Pendiente;
        d.Version=1;d.ClaveVersion=7;d.DestinoNonce=new byte[12];d.DestinoTag=new byte[16];
        d.DestinoCifrado=new byte[24];d.ComprobanteHmac=new byte[32];
        d.ConsentimientoUtc=Ahora;d.ConsentimientoVersion="recuperacion-contacto-v1";d.ExpiraUtc=Ahora.AddMinutes(10);
        return d;
    }
    private static VerificacionContactoCorreoOutbox Crear(IDesafioContactoRecuperacion d)
        =>VerificacionContactoCorreoOutbox.Crear(d,7,RandomNumberGenerator.GetBytes(12),RandomNumberGenerator.GetBytes(6),RandomNumberGenerator.GetBytes(16),Ahora);

    [Fact]
    public void DistinguePersonalGlobalDeClienteCompuestoYNoAceptaCruces()
    {
        var personal=Desafio(new UsuarioDesafioContacto{UsuarioId=17,VersionSesion=2});
        var clienteA=Desafio(new CuentaClienteDesafioContacto{EmpresaId=51,CuentaClienteId=17,SesionClienteId=19});
        var clienteB=Desafio(new CuentaClienteDesafioContacto{EmpresaId=52,CuentaClienteId=17,SesionClienteId=20});
        var p=Crear(personal);var a=Crear(clienteA);
        Assert.Equal(17,p.UsuarioId);Assert.Null(p.EmpresaId);Assert.Null(p.CuentaClienteId);
        Assert.Null(a.UsuarioId);Assert.Equal(51,a.EmpresaId);Assert.Equal(17,a.CuentaClienteId);
        Assert.True(a.CoincideActivo(clienteA,Ahora));
        Assert.True(p.CoincideActivo(personal,Ahora));
        clienteB.Id=clienteA.Id;Assert.False(a.CoincideActivo(clienteB,Ahora));
        clienteB.EmpresaId=51;clienteB.CuentaClienteId=18;Assert.False(a.CoincideActivo(clienteB,Ahora));
        Assert.False(p.CoincideActivo(clienteA,Ahora));
        var otro=Desafio(new CuentaClienteDesafioContacto{EmpresaId=51,CuentaClienteId=17,SesionClienteId=19});
        Assert.False(a.CoincideActivo(otro,Ahora));
    }

    [Fact]
    public void RechazaDesafioVencidoRevocadoSinSesionOCanalAjeno()
    {
        var d=Desafio(new UsuarioDesafioContacto{UsuarioId=17,VersionSesion=2});var o=Crear(d);
        Assert.False(o.CoincideActivo(d,d.ExpiraUtc));
        d.Estado=EstadoDesafioContacto.Revocado;Assert.False(o.CoincideActivo(d,Ahora));
        Assert.Throws<InvalidOperationException>(()=>Crear(d));
        d.Estado=EstadoDesafioContacto.Pendiente;d.VersionSesion=0;Assert.Throws<InvalidOperationException>(()=>Crear(d));
        d.VersionSesion=2;d.Canal=CanalContactoRecuperacion.WhatsApp;Assert.Throws<InvalidOperationException>(()=>Crear(d));
        d.Canal=CanalContactoRecuperacion.Correo;d.ClaveVersion=8;Assert.False(o.CoincideActivo(d,Ahora));
        Assert.Throws<InvalidOperationException>(()=>Crear(d));
        d.ClaveVersion=7;d.Id=Guid.Empty;Assert.Throws<InvalidOperationException>(()=>Crear(d));
        var c=Desafio(new CuentaClienteDesafioContacto{EmpresaId=51,CuentaClienteId=17,SesionClienteId=0});
        Assert.Throws<InvalidOperationException>(()=>Crear(c));
    }

    [Fact]
    public void CierreTerminalReutilizaContratoYRetiraMaterialCifrado()
    {
        var d=Desafio(new UsuarioDesafioContacto{UsuarioId=17,VersionSesion=2});
        var o=Crear(d);var id=Guid.NewGuid();
        var estado=new EstadoOutboxRecuperacion(o.Estado,o.Intentos,o.Revision,o.LeaseId,o.LeaseHastaUtc,o.NoAntesUtc,o.ExpiraUtc,o.CerradoUtc);
        var lease=EvaluadorOutboxRecuperacion.Adjudicar(estado,Ahora,id,true,false,3,TimeSpan.FromSeconds(30));
        Assert.True(lease.PuedeEntregar);
        o.Estado=lease.Estado.Estado;o.Revision=lease.Estado.Revision;o.Intentos=lease.Estado.Intentos;
        o.LeaseId=lease.Estado.LeaseId;o.LeaseHastaUtc=lease.Estado.LeaseHastaUtc;
        EstadoRecuperacionPersistencia.CerrarEntrega(o,EstadoEntregaRecuperacion.FalloTerminal,Ahora.AddSeconds(1));
        Assert.Null(o.Cifrado);Assert.Null(o.Nonce);Assert.Null(o.Tag);Assert.Null(o.ClaveVersion);
        Assert.Null(o.LeaseId);Assert.Null(o.LeaseHastaUtc);Assert.NotNull(o.CerradoUtc);
        Assert.False(o.CoincideActivo(d,Ahora.AddSeconds(1)));
    }

    [Fact]
    public void RechazaPayloadImproprioYConservaCopiaIndependiente()
    {
        var d=Desafio(new UsuarioDesafioContacto{UsuarioId=17,VersionSesion=2});
        var nonce=new byte[12];var cifrado=new byte[6];var tag=new byte[16];
        Assert.Throws<InvalidOperationException>(()=>VerificacionContactoCorreoOutbox.Crear(d,7,nonce,new byte[5],tag,Ahora));
        var o=VerificacionContactoCorreoOutbox.Crear(d,7,nonce,cifrado,tag,Ahora);
        nonce[0]=cifrado[0]=tag[0]=1;
        Assert.Equal(0,o.Nonce![0]);Assert.Equal(0,o.Cifrado![0]);Assert.Equal(0,o.Tag![0]);
    }
}
