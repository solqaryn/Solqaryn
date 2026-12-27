using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Infrastructure.Services.Media;

// The SDK signs S3 requests. Only the explicitly configured QA bucket is
// reachable; the IPv4-only connection preserves the provider's source-IP ACL.
internal sealed class R2PrivateGalleryStorage : IDisposable
{
    private const string Bucket = "solqaryn-qa-media";
    private readonly IAmazonS3 _client;
    private readonly bool _ownsClient;

    internal R2PrivateGalleryStorage(IAmazonS3 client) => _client = client;

    public R2PrivateGalleryStorage(IConfiguration config)
    {
        if (config["TiendaPublicacion:ProveedorHosting"] != "hostinger-vps" ||
            config["MediaStorage:Environment"] != "qa" ||
            config["MediaStorage:R2:Bucket"] != Bucket ||
            !Regex.IsMatch(config["MediaStorage:R2:AccountId"] ?? "", @"\A[a-f0-9]{32}\z"))
            throw new BusinessRuleException("El almacenamiento privado R2 QA no está configurado.");

        var path = config["MediaStorage:R2:CredentialsFile"];
        if (path != "/run/qa-media/credentials.json")
            throw new BusinessRuleException("La credencial R2 QA debe proceder del montaje privado.");
        try
        {
            using var file = File.OpenRead(path);
            using var doc = JsonDocument.Parse(file);
            var id = doc.RootElement.GetProperty("accessKeyId").GetString() ?? "";
            var secret = doc.RootElement.GetProperty("secretAccessKey").GetString() ?? "";
            if (!Regex.IsMatch(id, @"\A[a-fA-F0-9]{32}\z") || !Regex.IsMatch(secret, @"\A[a-fA-F0-9]{64}\z"))
                throw new InvalidOperationException();
            var host = config["MediaStorage:R2:AccountId"] + ".r2.cloudflarestorage.com";
            _client = new AmazonS3Client(new BasicAWSCredentials(id, secret), new AmazonS3Config
            {
                ServiceURL = "https://" + host,
                AuthenticationRegion = "auto",
                ForcePathStyle = true,
                MaxErrorRetry = 0,
                RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
                ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED,
                HttpClientFactory = new R2Ipv4Factory(host),
            });
            _ownsClient = true;
        }
        catch
        {
            // Do not emit paths, credentials, SDK exception details or object names.
            throw new BusinessRuleException("No se pudo inicializar el almacenamiento privado R2 QA.");
        }
    }

    internal async Task PutVerifiedAsync(R2TenantMediaKey key, MemoryStream bytes, string contentType, CancellationToken ct)
    {
        if (!key.PermiteMime(contentType) || bytes.Length <= 0 || bytes.Length > key.MaxBytes)
            throw Error();
        var data = bytes.ToArray();
        var hash = SHA256.HashData(data);
        using var body = new MemoryStream(data, writable: false);
        var request = new PutObjectRequest
        {
            BucketName = Bucket,
            Key = key.Value,
            InputStream = body,
            ContentType = contentType,
            IfNoneMatch = "*",
            DisablePayloadSigning = true,
            DisableDefaultChecksumValidation = true
        };
        request.Metadata["sha256"] = Convert.ToHexString(hash);
        request.Headers.CacheControl = "private, no-store";
        try
        {
            try
            {
                var response = await _client.PutObjectAsync(request, ct);
                if (response.HttpStatusCode != HttpStatusCode.OK) throw Error();
            }
            catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.PreconditionFailed)
            {
                // Same exact resource can be resumed only if byte/MIME readback agrees.
                // Never overwrite an existing key, even on collision.
            }
            using var actual = await GetVerifiedAsync(key, contentType, ct);
            if (actual is null || !CryptographicOperations.FixedTimeEquals(SHA256.HashData(actual.ToArray()), hash))
                throw Error();
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (BusinessRuleException) { throw; }
        catch { throw Error(); }
    }

    internal async Task<MemoryStream?> GetVerifiedAsync(R2TenantMediaKey key, string contentType, CancellationToken ct)
    {
        if (!key.PermiteMime(contentType)) throw Error();
        var result = await GetMediaAsync(key,ct,contentType);
        return result is null ? null : (MemoryStream)result.Value.Contenido;
    }

    internal async Task<(Stream Contenido,string ContentType)?> GetMediaAsync(R2TenantMediaKey key, CancellationToken ct, string? expectedMime = null)
    {
        try
        {
            using var response = await _client.GetObjectAsync(Bucket, key.Value, ct);
            var actualMime = response.Headers.ContentType ?? string.Empty;
            if (response.HttpStatusCode != HttpStatusCode.OK ||
                !key.PermiteMime(actualMime) ||
                (expectedMime is not null && actualMime != expectedMime) ||
                (response.ContentLength <= 0 || response.ContentLength > key.MaxBytes))
                throw Error();
            var result = new MemoryStream((int)response.ContentLength);
            try
            {
                var buffer = new byte[64 * 1024];
                int count;
                while ((count = await response.ResponseStream.ReadAsync(buffer.AsMemory(), ct)) != 0)
                {
                    if (result.Length + count > key.MaxBytes) throw Error();
                    await result.WriteAsync(buffer.AsMemory(0, count), ct);
                }
                if (result.Length != response.ContentLength) throw Error();
                var expected = response.Metadata["sha256"];
                if (expected is null || !Regex.IsMatch(expected, @"\A[a-fA-F0-9]{64}\z") ||
                    !CryptographicOperations.FixedTimeEquals(Convert.FromHexString(expected), SHA256.HashData(result.ToArray())))
                    throw Error();
                result.Position = 0;
                return (result,actualMime);
            }
            catch { result.Dispose(); throw; }
        }
        catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound && ex.ErrorCode == "NoSuchKey")
        {
            return null;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (BusinessRuleException) { throw; }
        catch { throw Error(); }
    }

    internal async Task DeleteAsync(R2TenantMediaKey key, CancellationToken ct)
    {
        try
        {
            var response = await _client.DeleteObjectAsync(Bucket, key.Value, ct);
            if (response.HttpStatusCode != HttpStatusCode.NoContent) throw Error();
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (BusinessRuleException) { throw; }
        catch { throw Error(); }
    }

    private static BusinessRuleException Error() => new("R2 no confirmó la operación privada de galería.");
    public void Dispose() { if (_ownsClient) _client.Dispose(); }

    private sealed class R2Ipv4Factory(string host) : HttpClientFactory
    {
        public override HttpClient CreateHttpClient(IClientConfig clientConfig) =>
            new(new SocketsHttpHandler
            {
                AllowAutoRedirect = false,
                UseProxy = false,
                UseCookies = false,
                AutomaticDecompression = DecompressionMethods.None,
                PooledConnectionLifetime = TimeSpan.FromMinutes(5),
                ConnectTimeout = TimeSpan.FromSeconds(8),
                ConnectCallback = async (context, ct) =>
                {
                    if (!string.Equals(context.DnsEndPoint.Host, host, StringComparison.OrdinalIgnoreCase) ||
                        context.DnsEndPoint.Port != 443) throw new HttpRequestException("Destino R2 no autorizado.");
                    var socket = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
                    try
                    {
                        var ips = await Dns.GetHostAddressesAsync(host, AddressFamily.InterNetwork, ct);
                        if (ips.Length == 0) throw new HttpRequestException("R2 no tiene resolución IPv4.");
                        await socket.ConnectAsync(ips, 443, ct);
                        return new NetworkStream(socket, ownsSocket: true);
                    }
                    catch { socket.Dispose(); throw; }
                }
            }) { Timeout = TimeSpan.FromSeconds(45) };
    }
}
