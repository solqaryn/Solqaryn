using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Xml;
using System.Xml.Linq;
using Solqaryn.Domain.ValueObjects;

namespace Solqaryn.Infrastructure.Services;

/// <summary>
/// Mensajes WSPG sandbox, no conectados a DI ni rutas HTTP. Sin reintentos automáticos.
/// La forma exacta de exec_trans y del retorno debe acreditarse con WSDL y comercio sandbox
/// antes de habilitar el envío. No interpreta un retorno de navegador como pago.
/// </summary>
public static class PagaditoSandboxWspgProtocol
{
    public static readonly Uri Endpoint=new("https://sandbox.pagadito.com/comercios/wspg/charges.php");
    private static readonly XNamespace Soap="http://schemas.xmlsoap.org/soap/envelope/";
    private static readonly XNamespace Ns="urn:wspg";
    private static readonly XNamespace Xsi="http://www.w3.org/2001/XMLSchema-instance";
    private const string Xsd="http://www.w3.org/2001/XMLSchema";

    public static HttpRequestMessage Conexion(string uid,string wsk)
    {
        if(!PagoExternoSandbox.Identificador(uid,128)||!PagoExternoSandbox.Identificador(wsk,256)||wsk.Length<16)
            throw new ArgumentException("Credencial sandbox inválida.");
        return Solicitud("connect",("uid",uid),("wsk",wsk),("format_return","json"));
    }

    public static HttpRequestMessage Consulta(string conexion,string transaccion)
    {
        if(!PagoExternoSandbox.Identificador(conexion,128)||!PagoExternoSandbox.Identificador(transaccion,128))
            throw new ArgumentException("Identidad externa inválida.");
        return Solicitud("get_status",("token",conexion),("token_trans",transaccion),("format_return","json"));
    }

    // URL elegida previamente por la autoridad QA, nunca por un parámetro HTTP del comprador.
    // USD explícito mediante el contrato; se omite parámetro opcional currency hasta validar el WSDL real.
    public static HttpRequestMessage RegistroCandidato(PagoExternoSandbox intencion,string conexion,Uri urlComercioQa)
    {
        ArgumentNullException.ThrowIfNull(intencion);
        if(!PagoExternoSandbox.Identificador(conexion,128)||intencion.MonedaCobro!="USD"||
            urlComercioQa is null || !urlComercioQa.IsAbsoluteUri||urlComercioQa.Scheme!="https"||
            !urlComercioQa.IsDefaultPort||urlComercioQa.UserInfo.Length!=0||urlComercioQa.Query.Length!=0||
            urlComercioQa.Fragment.Length!=0||
            !(urlComercioQa.IdnHost=="solqarynqa.cloud"||urlComercioQa.IdnHost.EndsWith(".solqarynqa.cloud",StringComparison.Ordinal)||
            urlComercioQa.IdnHost=="solqaryn-qa.vercel.app"))
            throw new ArgumentException("Autoridad de comercio QA inválida.");
        var detalles=JsonSerializer.Serialize(new[]{new{quantity=1,description="Pedido sandbox",
            price=intencion.ImporteCobro,url_product=urlComercioQa.AbsoluteUri}});
        return Solicitud("exec_trans",("token",conexion),("ern",intencion.Ern),
            ("amount",intencion.ImporteCobro.ToString("0.00",CultureInfo.InvariantCulture)),
            ("details",detalles),("format_return","json"),("custom_params","{}"));
    }

    private static HttpRequestMessage Solicitud(string operacion,params (string Name,string Value)[] datos)
    {
        var root=new XElement(Soap+"Envelope",
            new XAttribute(XNamespace.Xmlns+"soap",Soap),new XAttribute(XNamespace.Xmlns+"m",Ns),
            new XAttribute(XNamespace.Xmlns+"xsi",Xsi),new XAttribute(XNamespace.Xmlns+"xsd",Xsd),
            new XElement(Soap+"Body",new XElement(Ns+operacion,new XAttribute(Soap+"encodingStyle","http://schemas.xmlsoap.org/soap/encoding/"),
                datos.Select(x=>new XElement(x.Name,new XAttribute(Xsi+"type","xsd:string"),x.Value)))));
        var req=new HttpRequestMessage(HttpMethod.Post,Endpoint)
        {Content=new StringContent(root.ToString(SaveOptions.DisableFormatting),Encoding.UTF8,"text/xml")};
        req.Headers.Add("SOAPAction",$"\"urn:ws#{operacion}\"");
        return req;
    }

    public static string? InterpretarConexion(ReadOnlyMemory<byte> respuesta)
    {
        using var json=Respuesta(respuesta,"connectResponse","PG1001");
        if(json is null||!Propiedad(json.RootElement,"value",out var valor)||valor.ValueKind!=JsonValueKind.String||
            !PagoExternoSandbox.Identificador(valor.GetString(),128))return null;
        return valor.GetString();
    }

    public static ConsultaPagoExterno? InterpretarConsulta(ReadOnlyMemory<byte> respuesta,AlcancePagoExterno alcance,string tokenConsultado)
    {
        if(alcance is null||alcance.EmpresaId<=0||alcance.CuentaProveedorId==Guid.Empty||!PagoExternoSandbox.Identificador(tokenConsultado,128))
            return null;
        using var json=Respuesta(respuesta,"get_statusResponse","PG1003");
        if(json is null||!Propiedad(json.RootElement,"value",out var valor)||!Propiedad(valor,"status",out var estado)||
            estado.ValueKind!=JsonValueKind.String)return null;
        var parsed=estado.GetString() switch
        {
            "REGISTERED"=>EstadoRespuestaPasarela.Registrado,"VERIFYING"=>EstadoRespuestaPasarela.Verificando,
            "COMPLETED"=>EstadoRespuestaPasarela.Completado,"REVOKED"=>EstadoRespuestaPasarela.Revocado,
            "FAILED"=>EstadoRespuestaPasarela.Fallido,"CANCELED"=>EstadoRespuestaPasarela.Cancelado,
            "EXPIRED"=>EstadoRespuestaPasarela.Expirado,_=>(EstadoRespuestaPasarela)(-1)
        };
        if(!Enum.IsDefined(parsed))return null;
        string? referencia=null;
        if(Propiedad(valor,"reference",out var r))
        {
            if(r.ValueKind!=JsonValueKind.String)return null;
            referencia=r.GetString();
            if(referencia?.Length==0)referencia=null;
            if(referencia is not null&&!PagoExternoSandbox.Identificador(referencia,128))return null;
        }
        else if(valor.EnumerateObject().Any(x=>x.NameEquals("reference")))return null;
        if((parsed is EstadoRespuestaPasarela.Completado or EstadoRespuestaPasarela.Revocado) && referencia is null)
            return null;
        return new(alcance,tokenConsultado,parsed,referencia);
    }

    // El contenido del proveedor no se incluye en errores ni logs. XML sin DTD ni resolución externa.
    private static JsonDocument? Respuesta(ReadOnlyMemory<byte> respuesta,string operacion,string codigo)
    {
        if(respuesta.Length is <=0 or >65536)return null;
        JsonDocument? json=null;
        try
        {
            using var stream=new MemoryStream(respuesta.ToArray(),writable:false);
            using var reader=XmlReader.Create(stream,new XmlReaderSettings{DtdProcessing=DtdProcessing.Prohibit,
                XmlResolver=null,MaxCharactersInDocument=65536});
            var xml=XDocument.Load(reader);
            if(xml.Root?.Name!=Soap+"Envelope")return null;
            var bodies=xml.Root.Elements(Soap+"Body").ToList();
            if(bodies.Count!=1)return null;
            var result=bodies[0].Elements().ToList();
            if(result.Count!=1||result[0].Name!=Ns+operacion)return null;
            var returns=result[0].Elements().ToList();
            if(returns.Count!=1||returns[0].Name!=XName.Get("return")||returns[0].HasElements)return null;
            json=JsonDocument.Parse(returns[0].Value,new JsonDocumentOptions{MaxDepth=12});
            if(Propiedad(json.RootElement,"code",out var c)&&c.ValueKind==JsonValueKind.String&&c.GetString()==codigo)
                return json;
            json.Dispose();return null;
        }
        catch(XmlException){json?.Dispose();return null;}
        catch(JsonException){json?.Dispose();return null;}
    }

    private static bool Propiedad(JsonElement obj,string name,out JsonElement value)
    {
        value=default;
        if(obj.ValueKind!=JsonValueKind.Object)return false;
        var n=0;
        foreach(var p in obj.EnumerateObject())if(p.NameEquals(name)){n++;value=p.Value;}
        return n==1;
    }
}
