using System.Net;
using Solqaryn.Domain.ValueObjects;

namespace Solqaryn.Infrastructure.Services;

/// <summary>
/// Sólo conexión y consulta servidor-a-servidor del sandbox. Sin registro, captura,
/// reembolso, tráfico a producción ni activación en composición del API.
/// </summary>
public sealed class PagaditoSandboxReadGateway:IDisposable
{
    private readonly HttpClient _http;
    public PagaditoSandboxReadGateway():this(new SocketsHttpHandler
    {
        AllowAutoRedirect=false,UseCookies=false,AutomaticDecompression=DecompressionMethods.None,
        ConnectTimeout=TimeSpan.FromSeconds(8),MaxResponseHeadersLength=16,
        PooledConnectionLifetime=TimeSpan.FromMinutes(5)
    }){}
    internal PagaditoSandboxReadGateway(HttpMessageHandler handler)
    {
        _http=new HttpClient(handler,disposeHandler:true){Timeout=TimeSpan.FromSeconds(15)};
    }

    public async Task<ConsultaPagoExterno?> ConsultarAsync(AlcancePagoExterno alcance,string uid,string wsk,
        string tokenTransaccion,CancellationToken ct=default)
    {
        if(alcance is null||alcance.EmpresaId<=0||alcance.CuentaProveedorId==Guid.Empty||
            !PagoExternoSandbox.Identificador(tokenTransaccion,128))
            throw new ArgumentException("Ámbito o transacción sandbox inválida.");
        try
        {
            using var connect=PagaditoSandboxWspgProtocol.Conexion(uid,wsk);
            var respuesta=await LeerAsync(connect,ct);
            if(respuesta is null)return null;
            var conexion=PagaditoSandboxWspgProtocol.InterpretarConexion(respuesta);
            if(conexion is null)return null;
            using var status=PagaditoSandboxWspgProtocol.Consulta(conexion,tokenTransaccion);
            var consulta=await LeerAsync(status,ct);
            return consulta is null?null:PagaditoSandboxWspgProtocol.InterpretarConsulta(consulta,alcance,tokenTransaccion);
        }
        catch(HttpRequestException){return null;}
        catch(IOException){return null;}
        catch(OperationCanceledException) when(!ct.IsCancellationRequested){return null;}
    }

    private async Task<byte[]?> LeerAsync(HttpRequestMessage request,CancellationToken ct)
    {
        if(request.RequestUri!=PagaditoSandboxWspgProtocol.Endpoint||request.Method!=HttpMethod.Post)
            throw new InvalidOperationException("Destino sandbox no autorizado.");
        // El mismo timeout cubre cabeceras y contenido; no seguir redirecciones.
        using var bounded=CancellationTokenSource.CreateLinkedTokenSource(ct);
        bounded.CancelAfter(TimeSpan.FromSeconds(15));
        using var response=await _http.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,bounded.Token);
        if(!response.IsSuccessStatusCode||response.RequestMessage?.RequestUri!=PagaditoSandboxWspgProtocol.Endpoint||
            response.Content.Headers.ContentLength is >65536)return null;
        await using var input=await response.Content.ReadAsStreamAsync(bounded.Token);
        using var output=new MemoryStream();
        var buffer=new byte[4096];
        int n;
        while((n=await input.ReadAsync(buffer,bounded.Token))>0)
        {
            if(output.Length+n>65536)return null;
            output.Write(buffer,0,n);
        }
        return output.ToArray();
    }
    public void Dispose()=>_http.Dispose();
}
