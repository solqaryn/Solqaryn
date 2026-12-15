using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Http;
using Solqaryn.Application.AutomationV5;

namespace Solqaryn.API.AutomationV5;

/// <summary>OP07 isolated boundary; not mapped or registered by the live host.
/// One instance per server; explicit verified profile, no defaults.
/// Process-local limits protect parsing; durable admission remains mandatory.</summary>
public sealed class C0601ContactHttpBoundary : IDisposable
{
    private readonly C0601ContactHttpPolicy _profile;
    private readonly IC0601InstitutionalContactPolicySource _source;
    private readonly TimeProvider _clock;
    private readonly C0601ContactConsentPreflight _preflight;
    private readonly C0601ContactAdmissionGate _gate;
    private readonly FixedWindowRateLimiter? _rate;
    private readonly ConcurrencyLimiter? _concurrency;

    public C0601ContactHttpBoundary(C0601ContactHttpPolicy profile,
        IC0601InstitutionalContactPolicySource source, TimeProvider clock, C0601ContactAdmissionGate gate)
    {
        _profile = profile ?? throw new ArgumentNullException(nameof(profile));
        _source = source ?? throw new ArgumentNullException(nameof(source));
        _clock = clock ?? throw new ArgumentNullException(nameof(clock));
        _gate = gate ?? throw new ArgumentNullException(nameof(gate));
        _preflight = new(source, clock);
        // Technical resource ceilings, not approved policy values or defaults.
        if (!profile.SourceVerified || !profile.SecurityApprovalVerified ||
            !ValidRevision(profile.Revision) || profile.ContentSha256 is not { Length: 64 } ||
            !profile.ContentSha256.All(c => c is >= '0' and <= '9' or >= 'a' and <= 'f') ||
            profile.MaxBodyBytes is < 1 or > 65536 || profile.MaxAttempts is < 1 or > 10000 ||
            profile.MaxConcurrent is < 1 or > 32 ||
            profile.Window < TimeSpan.FromMilliseconds(1) || profile.Window > TimeSpan.FromHours(1) ||
            profile.Deadline < TimeSpan.FromMilliseconds(1) || profile.Deadline > TimeSpan.FromSeconds(30))
            return;
        _rate = new(new FixedWindowRateLimiterOptions
        {
            PermitLimit = profile.MaxAttempts, Window = profile.Window,
            QueueLimit = 0, AutoReplenishment = true
        });
        _concurrency = new(new ConcurrencyLimiterOptions { PermitLimit = profile.MaxConcurrent, QueueLimit = 0 });
    }

    // Status only, no PII, provider details or existence oracle.
    // 202 is an isolated reservation/replay result, never lead capture or dispatch.
    public async Task<int> HandleAsync(HttpRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        var aborted = request.HttpContext.RequestAborted;
        aborted.ThrowIfCancellationRequested();
        if (_rate is null || _concurrency is null) return 503;
        using var rate = _rate.AttemptAcquire(1);
        if (!rate.IsAcquired) return 429;
        using var concurrent = _concurrency.AttemptAcquire(1);
        if (!concurrent.IsAcquired) return 429;
        if (!HttpMethods.IsPost(request.Method)) return 405;
        if (request.Headers.ContainsKey("Content-Encoding") || request.Headers.ContainsKey("Transfer-Encoding") ||
            !(string.Equals(request.ContentType, "application/json", StringComparison.OrdinalIgnoreCase) ||
              string.Equals(request.ContentType, "application/json; charset=utf-8", StringComparison.OrdinalIgnoreCase)))
            return 415;
        if (request.ContentLength is not long length || length <= 0) return 400;
        if (length > _profile.MaxBodyBytes) return 413;
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(aborted);
        deadline.CancelAfter(_profile.Deadline);
        var token = deadline.Token;
        byte[]? buffer = null;
        try
        {
            // Verify current authority before reading or allocating the payload.
            var current = await _source.ReadCurrentAsync(token);
            token.ThrowIfCancellationRequested();
            var now = _clock.GetUtcNow();
            if (current is null || !current.SourceVersionVerified || !current.InstitutionalScope ||
                !current.LegalApprovalVerified || !current.RetentionApprovalVerified ||
                !current.ContactEnabled || current.Revoked || current.HttpPolicy != _profile ||
                !C0601ContactConsentPreflight.HasVerifiedContactPolicies(current) ||
                !string.Equals(current.Revision, _profile.Revision, StringComparison.Ordinal) ||
                !string.Equals(current.ContentSha256, _profile.ContentSha256, StringComparison.Ordinal) ||
                now.Offset != TimeSpan.Zero || current.ValidFromUtc.Offset != TimeSpan.Zero ||
                current.ValidUntilUtc.Offset != TimeSpan.Zero ||
                now < current.ValidFromUtc || now >= current.ValidUntilUtc)
                return 503;
            buffer = new byte[(int)length + 1];
            var total = 0;
            while (total < buffer.Length)
            {
                var count = await request.Body.ReadAsync(buffer.AsMemory(total), token);
                if (count == 0) break;
                total += count;
            }
            token.ThrowIfCancellationRequested();
            if (total != length) return 400;
            C0601ContactConsentPreflight.ConsentIntent? intent;
            C0601ContactConsentPreflight.ContactPayload? payload;
            try
            {
                _ = new UTF8Encoding(false, true).GetCharCount(buffer, 0, total);
                using var json = JsonDocument.Parse(buffer.AsMemory(0, total), new JsonDocumentOptions { MaxDepth = 2 });
                if (!TryRead(json.RootElement, out intent, out payload)) return 400;
            }
            catch (JsonException) { return 400; }
            catch (DecoderFallbackException) { return 400; }
            catch (InvalidOperationException)
            {
                // JsonDocument can accept the syntax of an escaped lone UTF-16
                // surrogate and fail only when a property name/value is decoded.
                // Treat that input as malformed, not as a provider failure.
                return 400;
            }
            var decision = await _preflight.ReserveHttpContactAsync(intent, payload, _gate, _profile, token);
            token.ThrowIfCancellationRequested();
            return decision.Code switch
            {
                "CONTACT_ADMISSION_RESERVED_ONLY" or "CONTACT_NONCE_ALREADY_USED" => 202,
                "CONTACT_RATE_LIMITED" => 429,
                "CONTACT_CONSENT_REQUIRED" or "CONTACT_CONSENT_REVISION_MISMATCH" or
                    "CONTACT_PAYLOAD_INVALID" => 400,
                _ => 503
            };
        }
        catch (OperationCanceledException) when (aborted.IsCancellationRequested) { throw; }
        catch (OperationCanceledException) when (deadline.IsCancellationRequested) { return 408; }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            aborted.ThrowIfCancellationRequested();
            return 503;
        }
        finally
        {
            if (buffer is not null) CryptographicOperations.ZeroMemory(buffer);
        }
    }

    private static bool TryRead(JsonElement root, out C0601ContactConsentPreflight.ConsentIntent? intent,
        out C0601ContactConsentPreflight.ContactPayload? payload)
    {
        intent = null;
        payload = null;
        if (root.ValueKind != JsonValueKind.Object) return false;
        var seen = new HashSet<string>(StringComparer.Ordinal);
        bool accepted = false;
        string? revision = null, digest = null, name = null, email = null, message = null, nonce = null;
        foreach (var property in root.EnumerateObject())
        {
            if (!seen.Add(property.Name)) return false;
            var value = property.Value;
            if (property.Name == "explicitlyAccepted")
            {
                if (value.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return false;
                accepted = value.GetBoolean();
                continue;
            }
            if (property.Name == "name" && value.ValueKind == JsonValueKind.Null) continue;
            if (value.ValueKind != JsonValueKind.String) return false;
            switch (property.Name)
            {
                case "revision": revision = value.GetString(); break;
                case "contentSha256": digest = value.GetString(); break;
                case "name": name = value.GetString(); break;
                case "email": email = value.GetString(); break;
                case "message": message = value.GetString(); break;
                case "nonce": nonce = value.GetString(); break;
                default: return false;
            }
        }
        if (!accepted || revision is null || digest is null || email is null || message is null || nonce is null)
            return false;
        intent = new(accepted, revision, digest);
        payload = new(name, email, message, nonce);
        return true;
    }

    // Match the consent preflight's canonical revision grammar before reading a body.
    private static bool ValidRevision(string? value) =>
        value is { Length: >= 1 and <= 80 } && IsAsciiAlphaNumeric(value[0]) &&
        value.All(c => IsAsciiAlphaNumeric(c) || c is '-' or '_' or '.');

    private static bool IsAsciiAlphaNumeric(char c) =>
        c is >= 'a' and <= 'z' or >= 'A' and <= 'Z' or >= '0' and <= '9';

    public void Dispose()
    {
        _rate?.Dispose();
        _concurrency?.Dispose();
    }
}
