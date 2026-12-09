using System.Globalization;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace Solqaryn.API.Security;

/// <summary>
/// Customer-only token exchange: independent audience and derived signing key.
/// A token proves a previously verified storefront session, not ERP membership,
/// a commercial operation grant, or authority to enqueue an external action.
/// </summary>
public sealed class CustomerPortalJwt
{
    private readonly string _issuer;
    private readonly string _audience;
    private readonly byte[] _signingKey;
    private readonly byte[] _proofKey;

    public CustomerPortalJwt(string issuer, string audience, string rootSecret)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(issuer);
        ArgumentException.ThrowIfNullOrWhiteSpace(audience);
        ArgumentException.ThrowIfNullOrWhiteSpace(rootSecret);
        var root = Encoding.UTF8.GetBytes(rootSecret);
        if (root.Length < 32) throw new ArgumentException("Invalid signing configuration.");
        _issuer = issuer + "/customer";
        _audience = audience + ":customer";
        _signingKey = HMACSHA256.HashData(root, "SOLQARYN:CUSTOMER:JWT:SIGNING:v1"u8);
        _proofKey = HMACSHA256.HashData(root, "SOLQARYN:CUSTOMER:JWT:SESSION:v1"u8);
        CryptographicOperations.ZeroMemory(root);
    }

    public sealed record Identity(int EmpresaId, int CustomerId, int AccountId,
        int SessionId, string SessionProof);
    public sealed record Issued(string Token, DateTime ExpiresUtc);

    public Issued? Issue(int empresa, int customer, int account, int session,
        string persistedTokenHash, DateTime sessionExpiresUtc, DateTime nowUtc)
    {
        if (empresa <= 0 || customer <= 0 || account <= 0 || session <= 0 ||
            !ValidHash(persistedTokenHash) || nowUtc.Kind != DateTimeKind.Utc)
            return null;
        var expires = DateTime.SpecifyKind(sessionExpiresUtc, DateTimeKind.Utc);
        if (expires > nowUtc.AddMinutes(5)) expires = nowUtc.AddMinutes(5);
        if (expires <= nowUtc.AddSeconds(1)) return null;
        var claims = new[]
        {
            new Claim("purpose", "storefront-customer"),
            new Claim("empresa", empresa.ToString(CultureInfo.InvariantCulture)),
            new Claim("customer", customer.ToString(CultureInfo.InvariantCulture)),
            new Claim("account", account.ToString(CultureInfo.InvariantCulture)),
            new Claim("session", session.ToString(CultureInfo.InvariantCulture)),
            new Claim("session_proof", Proof(persistedTokenHash)),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N"))
        };
        var token = new JwtSecurityToken(_issuer, _audience, claims, nowUtc, expires,
            new SigningCredentials(new SymmetricSecurityKey(_signingKey),
                SecurityAlgorithms.HmacSha256));
        return new Issued(new JwtSecurityTokenHandler().WriteToken(token), token.ValidTo);
    }

    public Identity? Read(string? raw)
    {
        if (raw is not { Length: > 0 and <= 4096 }) return null;
        try
        {
            var principal = new JwtSecurityTokenHandler { MapInboundClaims = false }
                .ValidateToken(raw, new TokenValidationParameters
                {
                    ValidateIssuer = true, ValidIssuer = _issuer,
                    ValidateAudience = true, ValidAudience = _audience,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(_signingKey),
                    ValidateLifetime = true, RequireExpirationTime = true,
                    RequireSignedTokens = true, ClockSkew = TimeSpan.Zero,
                    ValidAlgorithms = new[] { SecurityAlgorithms.HmacSha256 }
                }, out _);
            string? Single(string name)
            {
                var values = principal.FindAll(name).ToArray();
                return values.Length == 1 ? values[0].Value : null;
            }
            int Positive(string name) =>
                int.TryParse(Single(name), NumberStyles.None, CultureInfo.InvariantCulture,
                    out var id) && id > 0 ? id : 0;
            var empresa = Positive("empresa");
            var customer = Positive("customer");
            var account = Positive("account");
            var session = Positive("session");
            var proof = Single("session_proof");
            return Single("purpose") == "storefront-customer" && empresa > 0 &&
                customer > 0 && account > 0 && session > 0 && ValidHash(proof)
                ? new Identity(empresa, customer, account, session, proof!) : null;
        }
        catch (SecurityTokenException) { return null; }
        catch (ArgumentException) { return null; }
        catch (FormatException) { return null; }
    }

    public bool MatchesSession(Identity identity, string persistedTokenHash) =>
        ValidHash(persistedTokenHash) && ValidHash(identity.SessionProof) &&
        CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(identity.SessionProof),
            Encoding.ASCII.GetBytes(Proof(persistedTokenHash)));

    private string Proof(string hash) => Convert.ToHexString(
        HMACSHA256.HashData(_proofKey, Encoding.ASCII.GetBytes(hash))).ToLowerInvariant();

    private static bool ValidHash(string? value) =>
        value is { Length: 64 } && value.All(c => c is >= '0' and <= '9' or >= 'a' and <= 'f');
}
