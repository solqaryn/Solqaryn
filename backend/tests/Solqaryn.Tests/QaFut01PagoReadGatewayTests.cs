using System.Net;
using System.Text;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFut01PagoReadGatewayTests
{
    private static readonly AlcancePagoExterno A=new(11,Guid.Parse("a3cf8775-4972-427b-8348-3ae6754fc8ed"));
    private sealed class Stub(Func<HttpRequestMessage,int,HttpResponseMessage> result):HttpMessageHandler
    {
        public int Calls{get;private set;}
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken ct)
        {
            Assert.Equal(PagaditoSandboxWspgProtocol.Endpoint,request.RequestUri);
            Assert.Equal(HttpMethod.Post,request.Method);
            var response=result(request,++Calls);response.RequestMessage=request;return Task.FromResult(response);
        }
    }
    private static HttpResponseMessage Soap(string operation,string payload)
    {
        var envelope=new System.Xml.Linq.XElement(System.Xml.Linq.XName.Get("Envelope","http://schemas.xmlsoap.org/soap/envelope/"),
            new System.Xml.Linq.XElement(System.Xml.Linq.XName.Get("Body","http://schemas.xmlsoap.org/soap/envelope/"),
                new System.Xml.Linq.XElement(System.Xml.Linq.XName.Get(operation,"urn:wspg"),new System.Xml.Linq.XElement("return",payload))));
        return new(HttpStatusCode.OK){Content=new StringContent(envelope.ToString(),Encoding.UTF8,"text/xml")};
    }

    [Fact]
    public async Task SoloConexionYConsultaSinRegistro()
    {
        using var handler=new Stub((req,n)=>{
            var action=req.Headers.GetValues("SOAPAction").Single();
            if(n==1){Assert.Contains("urn:ws#connect",action);return Soap("connectResponse","{\"code\":\"PG1001\",\"value\":\"fixture-session\"}");}
            Assert.Equal(2,n);Assert.Contains("urn:ws#get_status",action);
            return Soap("get_statusResponse","{\"code\":\"PG1003\",\"value\":{\"status\":\"COMPLETED\",\"reference\":\"fixture-reference\"}}");
        });
        using var gateway=new PagaditoSandboxReadGateway(handler);
        var result=await gateway.ConsultarAsync(A,"merchant-fixture","secret-fixture-only","fixture-transaction");
        Assert.Equal(new ConsultaPagoExterno(A,"fixture-transaction",EstadoRespuestaPasarela.Completado,"fixture-reference"),result);
        Assert.Equal(2,handler.Calls);
    }

    [Theory]
    [InlineData(0)][InlineData(1)][InlineData(2)]
    public async Task FallaCerradoSinRepetirConexionNiConsultar(int mode)
    {
        using var handler=new Stub((_,_)=>mode switch
        {
            0=>new HttpResponseMessage(HttpStatusCode.Redirect){Headers={Location=new Uri("https://comercios.pagadito.com/wspg/charges.php")}},
            1=>new HttpResponseMessage(HttpStatusCode.OK){Content=new ByteArrayContent(new byte[65537])},
            _=>Soap("connectResponse","{\"code\":\"PG3001\",\"value\":\"fixture-session\"}")
        });
        using var gateway=new PagaditoSandboxReadGateway(handler);
        Assert.Null(await gateway.ConsultarAsync(A,"merchant-fixture","secret-fixture-only","fixture-transaction"));
        Assert.Equal(1,handler.Calls);
    }
}
