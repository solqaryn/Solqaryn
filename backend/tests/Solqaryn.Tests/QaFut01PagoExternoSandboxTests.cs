using System.Globalization;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFut01PagoExternoSandboxTests
{
    private static readonly AlcancePagoExterno A=new(101,Guid.Parse("69800537-4809-4b94-b132-2bf135090147"));
    private static readonly AlcancePagoExterno B=new(102,Guid.Parse("a5f544f4-7244-4ad3-ae77-fa78657703d7"));
    private const string Ern="synthetic-order-a";
    private const string Token="synthetic-token-a";
    private const string Reference="synthetic-ref-a";
    private const string Wsk="synthetic-only-secret-test";
    private static readonly Uri CertUrl=new("https://sandbox.pagadito.com/certificados/solo-fixture.pem");
    private static readonly DateTimeOffset Now=new(2026,12,29,20,0,0,TimeSpan.Zero);

    private static PedidoVenta Pedido(string moneda="USD", int id=11, bool fiscal=true)
    {
        var cliente=new Cliente{Id=31,Nombre="Cliente sintético",Activo=true};
        var snapshot=new FiscalCheckoutSnapshot(2,[new(1,null,2,15m,12m,2)],
            [new(1,"Impuesto","TST",10,24,2.4m,false,1)],2,moneda,1,1);
        var p=PedidoVenta.CrearDesdeCheckout(cliente,[new(1,null,"QA",null,null,2,12m)],3m,moneda,"tarifa","{}",null,true,
            fiscal?snapshot:null);
        p.Id=id;
        return p;
    }
    private static PagoExternoSandbox Intencion()=>PagoExternoSandbox.DesdePedido(A,A.EmpresaId,31,Pedido(),Ern);
    private static EvidenciaPagoExterno Evento(EstadoRespuestaPasarela estado=EstadoRespuestaPasarela.Completado)=>
        new(A,Ern,Token,"event-qa-a",new string('A',64),29.4m,"USD",estado,Reference);
    private static ConsultaPagoExterno Consulta(EstadoRespuestaPasarela estado=EstadoRespuestaPasarela.Completado)=>
        new(A,Token,estado,Reference);

    [Fact]
    public void ImporteProvieneDelPedidoFiscalIncluyeEnvioYNoCambiaMoneda()
    {
        var i=Intencion();
        Assert.Equal(29.4m,i.ImportePedido);Assert.Equal(i.ImportePedido,i.ImporteCobro);
        Assert.Equal("USD",i.MonedaPedido);Assert.Equal("USD",i.MonedaCobro);
        Assert.Equal(11,i.PedidoId);Assert.Equal(31,i.ClienteId);
    }

    [Theory]
    [InlineData("HNL")][InlineData("GTQ")]
    public void NoSeConvierteMonedaDePedidoSinCapacidadAcreditada(string moneda)
    {
        var p=Pedido(moneda);
        Assert.Throws<InvalidOperationException>(()=>PagoExternoSandbox.DesdePedido(A,A.EmpresaId,31,p,Ern));
        Assert.Equal(moneda,p.MonedaCheckout);
        Assert.Equal(29.4m,p.Total);
    }

    [Fact]
    public void PropietarioClienteCuentaYDocumentoPersistidoSonObligatorios()
    {
        Assert.Throws<InvalidOperationException>(()=>PagoExternoSandbox.DesdePedido(A,B.EmpresaId,31,Pedido(),Ern));
        Assert.Throws<InvalidOperationException>(()=>PagoExternoSandbox.DesdePedido(A,A.EmpresaId,32,Pedido(),Ern));
        Assert.Throws<InvalidOperationException>(()=>PagoExternoSandbox.DesdePedido(new(A.EmpresaId,Guid.Empty),A.EmpresaId,31,Pedido(),Ern));
        Assert.Throws<InvalidOperationException>(()=>PagoExternoSandbox.DesdePedido(A,A.EmpresaId,31,Pedido(id:0),Ern));
        Assert.Throws<InvalidOperationException>(()=>PagoExternoSandbox.DesdePedido(A,A.EmpresaId,31,Pedido(fiscal:false),Ern));
        Assert.Throws<InvalidOperationException>(()=>PagoExternoSandbox.DesdePedido(A,A.EmpresaId,31,Pedido(),"bad|ern"));
    }

    [Theory]
    [InlineData(0)][InlineData(1)][InlineData(2)][InlineData(3)][InlineData(4)][InlineData(5)][InlineData(6)][InlineData(7)][InlineData(8)]
    public void IdentidadEventoConsultaImporteMonedaYReferenciaFallanCerrado(int caso)
    {
        var i=Intencion();var e=Evento();var c=Consulta();
        switch(caso)
        {
            case 0:e=e with{Alcance=B};break;
            case 1:c=c with{Alcance=B};break;
            case 2:e=e with{Ern="other-ern"};break;
            case 3:e=e with{Token="other-token"};break;
            case 4:c=c with{Token="other-token"};break;
            case 5:e=e with{Importe=29.41m};break;
            case 6:e=e with{Moneda="HNL"};break;
            case 7:e=e with{HuellaCuerpo="invalid"};break;
            case 8:c=c with{Referencia="different"};break;
        }
        Assert.Equal(new DecisionPagoExterno(AccionPagoExterno.Rechazar,EstadoPagoExterno.Pendiente),i.Evaluar(Token,EstadoPagoExterno.Pendiente,e,c));
    }

    [Theory]
    [InlineData(EstadoRespuestaPasarela.Verificando,EstadoPagoExterno.EnVerificacion)]
    [InlineData(EstadoRespuestaPasarela.Completado,EstadoPagoExterno.CompletadoProveedor)]
    [InlineData(EstadoRespuestaPasarela.Cancelado,EstadoPagoExterno.Cancelado)]
    [InlineData(EstadoRespuestaPasarela.Fallido,EstadoPagoExterno.Fallido)]
    [InlineData(EstadoRespuestaPasarela.Expirado,EstadoPagoExterno.Expirado)]
    public void DosEvidenciasCoincidentesPermitenSoloEstadoExterno(EstadoRespuestaPasarela respuesta,EstadoPagoExterno esperado)
    {
        var i=Intencion();
        Assert.Equal(new DecisionPagoExterno(AccionPagoExterno.Aplicar,esperado),i.Evaluar(Token,EstadoPagoExterno.Pendiente,Evento(respuesta),Consulta(respuesta)));
        Assert.Equal(new DecisionPagoExterno(AccionPagoExterno.Ignorar,esperado),i.Evaluar(Token,esperado,Evento(respuesta),Consulta(respuesta)));
    }

    [Fact]
    public void DesordenRevocacionYExitoTardioNoAlteranContabilidad()
    {
        var i=Intencion();
        Assert.Equal(AccionPagoExterno.EsperarConsulta,i.Evaluar(Token,EstadoPagoExterno.Pendiente,Evento(),Consulta(EstadoRespuestaPasarela.Verificando)).Accion);
        Assert.Equal(AccionPagoExterno.Ignorar,i.Evaluar(Token,EstadoPagoExterno.CompletadoProveedor,Evento(EstadoRespuestaPasarela.Registrado),Consulta(EstadoRespuestaPasarela.Registrado)).Accion);
        Assert.Equal(new DecisionPagoExterno(AccionPagoExterno.Conciliar,EstadoPagoExterno.RevocadoPorConciliar),i.Evaluar(Token,EstadoPagoExterno.CompletadoProveedor,Evento(EstadoRespuestaPasarela.Revocado),Consulta(EstadoRespuestaPasarela.Revocado),Reference));
        Assert.Equal(new DecisionPagoExterno(AccionPagoExterno.Conciliar,EstadoPagoExterno.Expirado),i.Evaluar(Token,EstadoPagoExterno.Expirado,Evento(),Consulta()));
        Assert.Equal(new DecisionPagoExterno(AccionPagoExterno.Ignorar,EstadoPagoExterno.RevocadoPorConciliar),i.Evaluar(Token,EstadoPagoExterno.RevocadoPorConciliar,Evento(),Consulta()));
    }

    private static byte[] Body(string status="COMPLETED", string amount="29.40", string currency="USD")=>
        Encoding.UTF8.GetBytes($"{{\"id\":\"event-qa-a\",\"event_type\":\"TRANSACTION.STATUS.CHANGE\",\"resource\":{{\"token\":\"{Token}\",\"ern\":\"{Ern}\",\"amount\":{{\"total\":\"{amount}\",\"currency\":\"{currency}\"}},\"status\":\"{status}\",\"reference\":\"{Reference}\"}}}}");

    private static X509Certificate2 Cert(RSA rsa)
    {
        var req=new CertificateRequest("CN=fixture-pago-qa",rsa,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1);
        return req.CreateSelfSigned(Now.AddDays(-1),Now.AddDays(10));
    }
    private static PagaditoWebhookHeaders Headers(RSA rsa,byte[] bytes,DateTimeOffset? stamp=null,string? secret=null)
    {
        var ts=(stamp??Now).ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture);
        var crc=PagaditoSandboxWebhookVerifier.Crc32(bytes).ToString(CultureInfo.InvariantCulture);
        var sig=rsa.SignData(Encoding.UTF8.GetBytes($"notice-qa-a|{ts}|event-qa-a|{crc}|{secret??Wsk}"),HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1);
        return new("notice-qa-a",ts,"RSA-SHA256",CertUrl.AbsoluteUri,Convert.ToBase64String(sig));
    }
    private static PagaditoSandboxWebhookVerifier Verifier(X509Certificate2 cert)=>
        new(CertUrl,Convert.ToHexString(SHA256.HashData(cert.RawData)),"RSA-SHA256");

    [Fact]
    public void FirmaRsaYChecksumExactoDevuelvenEvidenciaPeroNoCobro()
    {
        using var rsa=RSA.Create(2048);using var cert=Cert(rsa);
        var body=Body();var e=Verifier(cert).Verificar(body,Headers(rsa,body),A,cert,Wsk,Now);
        Assert.NotNull(e);Assert.Equal(Evento().Importe,e.Importe);Assert.Equal(Ern,e.Ern);Assert.Equal("notice-qa-a",e.NotificacionId);
        Assert.Equal(Convert.ToHexString(SHA256.HashData(body)),e.HuellaCuerpo);
        Assert.Equal(0xCBF43926u,PagaditoSandboxWebhookVerifier.Crc32("123456789"u8));
    }

    [Theory]
    [InlineData(0)][InlineData(1)][InlineData(2)][InlineData(3)][InlineData(4)][InlineData(5)]
    [InlineData(6)][InlineData(7)][InlineData(8)][InlineData(9)][InlineData(10)][InlineData(11)]
    public void RechazaFirmaManipulacionUrlAlgoritmoReplaysYJsonAmbiguo(int caso)
    {
        using var rsa=RSA.Create(2048);using var cert=Cert(rsa);
        using var otherRsa=RSA.Create(2048);using var otherCert=Cert(otherRsa);
        var body=Body();var h=Headers(rsa,body);var key=Wsk;var actual=cert;
        switch(caso)
        {
            case 0:body=Body(amount:"29.41");break;
            case 1:h=h with{CertUrl="https://sandbox.pagadito.com.evil.invalid/cert.pem"};break;
            case 2:h=h with{Algorithm="md5"};break;
            case 3:h=Headers(rsa,body,Now.AddDays(-3).AddSeconds(-1));break;
            case 4:h=Headers(rsa,body,Now.AddMinutes(6));break;
            case 5:key="other-synthetic-secret-test";break;
            case 6:actual=otherCert;break;
            case 7:h=h with{Signature="not a signature"};break;
            case 8:body=Encoding.UTF8.GetBytes(Encoding.UTF8.GetString(body).Replace("\"total\":\"29.40\"","\"total\":\"29.40\",\"total\":\"99.99\""));h=Headers(rsa,body);break;
            case 9:body=Body(status:"7");h=Headers(rsa,body);break;
            case 10:body=Body(amount:"29.401");h=Headers(rsa,body);break;
            case 11:body=new byte[66000];h=Headers(rsa,body);break;
        }
        Assert.Null(Verifier(cert).Verificar(body,h,A,actual,key,Now));
    }

    [Fact]
    public void NoAceptaCertificadoDeServidorInseguroOProduccion()
    {
        var pin=new string('A',64);
        Assert.Throws<ArgumentException>(()=>new PagaditoSandboxWebhookVerifier(new("https://comercios.pagadito.com/cert.pem"),pin,"RSA-SHA256"));
        Assert.Throws<ArgumentException>(()=>new PagaditoSandboxWebhookVerifier(new("https://sandbox.pagadito.com/cert.pem?x=y"),pin,"RSA-SHA256"));
        Assert.Throws<ArgumentException>(()=>new PagaditoSandboxWebhookVerifier(CertUrl,pin,"sha1"));
    }

    [Fact]
    public async Task ProtocoloUsaEndpointSandboxYTotalDelPedidoSinDatosDeTarjeta()
    {
        using var req=PagaditoSandboxWspgProtocol.RegistroCandidato(Intencion(),"connection-qa",
            new("https://solqarynqa.cloud/empresa-sintetica"));
        Assert.Equal(new Uri("https://sandbox.pagadito.com/comercios/wspg/charges.php"),req.RequestUri);
        Assert.Equal(HttpMethod.Post,req.Method);
        var xml=System.Xml.Linq.XDocument.Parse(await req.Content!.ReadAsStringAsync());
        var operacion=xml.Descendants().Single(x=>x.Name.LocalName=="exec_trans");
        Assert.Equal(Ern,operacion.Element("ern")!.Value);
        Assert.Equal("29.40",operacion.Element("amount")!.Value);
        using var details=System.Text.Json.JsonDocument.Parse(operacion.Element("details")!.Value);
        Assert.Equal(29.40m,details.RootElement[0].GetProperty("price").GetDecimal());
        Assert.DoesNotContain("Cliente",operacion.Value);
        Assert.Throws<ArgumentException>(()=>PagaditoSandboxWspgProtocol.RegistroCandidato(Intencion(),"connection-qa",new("https://solqaryn.com/empresa")));
    }
    private static byte[] Soap(string operation,string payload)
    {
        var envelope=new System.Xml.Linq.XElement(System.Xml.Linq.XName.Get("Envelope","http://schemas.xmlsoap.org/soap/envelope/"),
            new System.Xml.Linq.XElement(System.Xml.Linq.XName.Get("Body","http://schemas.xmlsoap.org/soap/envelope/"),
                new System.Xml.Linq.XElement(System.Xml.Linq.XName.Get(operation,"urn:wspg"),
                    new System.Xml.Linq.XElement("return",payload))));
        return Encoding.UTF8.GetBytes(envelope.ToString());
    }
    [Fact]
    public async Task ConexionYConsultaSeSeparanDelRetornoPublico()
    {
        using var req=PagaditoSandboxWspgProtocol.Conexion("merchant-synthetic",Wsk);
        Assert.Equal(PagaditoSandboxWspgProtocol.Endpoint,req.RequestUri);
        Assert.Contains("urn:ws#connect",req.Headers.GetValues("SOAPAction").Single());
        using var status=PagaditoSandboxWspgProtocol.Consulta("connection-qa",Token);
        Assert.Contains(Token,await status.Content!.ReadAsStringAsync());
        Assert.Equal("connection-qa",PagaditoSandboxWspgProtocol.InterpretarConexion(
            Soap("connectResponse","{\"code\":\"PG1001\",\"value\":\"connection-qa\"}")));
        var result=PagaditoSandboxWspgProtocol.InterpretarConsulta(Soap("get_statusResponse",
            "{\"code\":\"PG1003\",\"value\":{\"status\":\"COMPLETED\",\"reference\":\"synthetic-ref-a\"}}"),A,Token);
        Assert.Equal(Consulta(),result);
    }
    [Theory]
    [InlineData("{\"code\":\"PG3007\",\"value\":{\"status\":\"COMPLETED\",\"reference\":\"synthetic-ref-a\"}}")]
    [InlineData("{\"code\":\"PG1003\",\"value\":{\"status\":\"COMPLETED\"}}")]
    [InlineData("{\"code\":\"PG1003\",\"value\":{\"status\":\"COMPLETED\",\"reference\":\"a\",\"reference\":\"b\"}}")]
    [InlineData("{\"code\":\"PG1003\",\"value\":{\"status\":\"COMPLETED\",\"status\":\"CANCELED\",\"reference\":\"a\"}}")]
    [InlineData("{\"code\":\"PG1003\",\"value\":{\"status\":\"unknown\"}}")]
    public void ConsultaRechazaErrorAmbiguedadEstadoDesconocidoYReferenciaAusente(string payload)
    {
        Assert.Null(PagaditoSandboxWspgProtocol.InterpretarConsulta(Soap("get_statusResponse",payload),A,Token));
    }
    [Fact]
    public void SoapNoResuelveEntidadesExternasNiAceptaRetornoComoAutenticacion()
    {
        var x=Encoding.UTF8.GetBytes("<!DOCTYPE x [<!ENTITY y SYSTEM 'file:///no-acceso'>]><x>&y;</x>");
        Assert.Null(PagaditoSandboxWspgProtocol.InterpretarConsulta(x,A,Token));
        Assert.Null(PagaditoSandboxWspgProtocol.InterpretarConsulta(Soap("exec_transResponse","{\"code\":\"PG1003\",\"value\":{\"status\":\"COMPLETED\",\"reference\":\"a\"}}"),A,Token));
    }
}
