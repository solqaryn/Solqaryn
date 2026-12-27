using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Solqaryn.Infrastructure.Services.Media;

namespace Solqaryn.API.Services;

public sealed class R2VisualCapability
{
    private readonly byte[] key;
    private readonly TimeProvider clock;
    private static readonly byte[] Purpose=Encoding.UTF8.GetBytes("solqaryn-qa-r2-visual-v1");
    public R2VisualCapability(IConfiguration configuration,TimeProvider clock):
        this(ReadKey(configuration),clock){}
    internal R2VisualCapability(byte[] key,TimeProvider clock)
    {
        if(key.Length!=32)throw new InvalidOperationException("Clave de entrega R2 QA inválida.");
        this.key=key.ToArray();this.clock=clock;
    }
    private static byte[] ReadKey(IConfiguration c)
    {
        if(c["MediaStorage:R2:DeliveryKeyFile"]!="/run/qa-media/delivery.key")throw new InvalidOperationException("Falta montaje privado de entrega R2 QA.");
        return File.ReadAllBytes("/run/qa-media/delivery.key");
    }
    public string Seal(R2VisualGrant grant)
    {
        var plaintext=JsonSerializer.SerializeToUtf8Bytes(grant);
        var nonce=RandomNumberGenerator.GetBytes(12);
        var result=new byte[28+plaintext.Length];
        nonce.CopyTo(result,0);
        using var cipher=new AesGcm(key,16);
        cipher.Encrypt(nonce,plaintext,result.AsSpan(28),result.AsSpan(12,16),Purpose);
        return WebEncoders.Base64UrlEncode(result);
    }
    public R2VisualGrant? Open(string token)
    {
        if(token.Length is <40 or >2048)return null;
        try
        {
            var encoded=WebEncoders.Base64UrlDecode(token);
            if(encoded.Length<=28 || WebEncoders.Base64UrlEncode(encoded)!=token)return null;
            var plaintext=new byte[encoded.Length-28];
            using var cipher=new AesGcm(key,16);
            cipher.Decrypt(encoded.AsSpan(0,12),encoded.AsSpan(28),encoded.AsSpan(12,16),plaintext,Purpose);
            var grant=JsonSerializer.Deserialize<R2VisualGrant>(plaintext);
            return grant is not null && grant.Expires>clock.GetUtcNow().ToUnixTimeSeconds()?grant:null;
        }
        catch(Exception ex) when(ex is CryptographicException or FormatException or JsonException or ArgumentException){return null;}
    }
}
