using System.Security.Cryptography;
using System.Text;

namespace Solqaryn.Application.AutomationV5;

/// <summary>Server-verified OPT09 profile from the same policy snapshot as consent.</summary>
public sealed record C0601ContactAdmissionPolicy(
    bool SourceVerified, bool SecurityApprovalVerified,
    int MaxPerPartition, int MaxGlobal, TimeSpan RateWindow, TimeSpan ReplayWindow);

public enum C0601ContactReservationResult { Unavailable, Reserved, Duplicate, RateLimited }

/// <summary>Opaque, server-derived reservation metadata. Not an HTTP DTO or authorization.</summary>
public sealed record C0601ContactReservation(
    string PartitionDigest, string NonceDigest, DateTime CreatedUtc,
    DateTime WindowStartUtc, DateTime ExpiresUtc, int MaxPerPartition, int MaxGlobal)
{
    public override string ToString() => "CONTACT_RESERVATION";
}

/// <summary>Atomic reservation contract. Never stores a lead or dispatches a message.</summary>
public interface IC0601ContactAdmissionStore
{
    ValueTask<C0601ContactReservationResult> ReserveAsync(
        C0601ContactReservation request, CancellationToken cancellationToken);
}

/// <summary>A trusted server adapter returns a stable opaque partition; no client fields.</summary>
public interface IC0601ContactAbuseContextSource
{
    ValueTask<string?> ReadVerifiedPartitionAsync(CancellationToken cancellationToken);
}

/// <summary>
/// OP07 admission boundary after consent and payload validation. The partition
/// and digest key must be supplied by the trusted server, not HTTP input.
/// No default quota, live registration or contact persistence.
/// </summary>
public sealed class C0601ContactAdmissionGate
{
    private readonly IC0601ContactAdmissionStore _store;
    private readonly IC0601ContactAbuseContextSource _context;
    private readonly byte[] _digestKey;

    public C0601ContactAdmissionGate(IC0601ContactAdmissionStore store,
        IC0601ContactAbuseContextSource context, byte[] digestKey)
    {
        _store = store ?? throw new ArgumentNullException(nameof(store));
        _context = context ?? throw new ArgumentNullException(nameof(context));
        ArgumentNullException.ThrowIfNull(digestKey);
        if (digestKey.Length < 32) throw new ArgumentException("CONTACT_DIGEST_KEY_INVALID", nameof(digestKey));
        _digestKey = (byte[])digestKey.Clone();
    }

    internal async ValueTask<C0601ContactConsentPreflight.Decision> ReserveAsync(
        C0601ContactPolicySnapshot snapshot, string nonce, TimeProvider clock,
        IC0601InstitutionalContactPolicySource policySource, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var limits = snapshot.AdmissionPolicy;
        if (limits is null || !HasVerifiedAdmissionPolicy(limits))
            return new("CONTACT_ADMISSION_POLICY_UNAVAILABLE", false);

        try
        {
            var partition = await _context.ReadVerifiedPartitionAsync(cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            if (!IsDigest(partition))
                return new("CONTACT_ADMISSION_UNAVAILABLE", false);

            // Do not inherit stale consent, input limits or quotas across the context await.
            // Reject changed snapshots rather than mixing revisions. This is not an
            // atomic policy/store transaction; any future capture must revalidate.
            var current = await policySource.ReadCurrentAsync(cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            if (current is null || current != snapshot ||
                current.ValidFromUtc.Offset != TimeSpan.Zero ||
                current.ValidUntilUtc.Offset != TimeSpan.Zero)
                return new("CONTACT_POLICY_UNAVAILABLE", false);
            var now = clock.GetUtcNow();
            if (now.Offset != TimeSpan.Zero || now < snapshot.ValidFromUtc ||
                now >= snapshot.ValidUntilUtc)
                return new("CONTACT_POLICY_UNAVAILABLE", false);
            var instant = now.UtcDateTime;
            instant = instant.AddTicks(-(instant.Ticks % 10));
            var start = instant.Subtract(limits.RateWindow);
            var expiry = instant.Add(limits.ReplayWindow);
            if (start.Year < 1000)
                return new("CONTACT_ADMISSION_POLICY_UNAVAILABLE", false);

            // Separate domains. A nonce remains unique across partitions and
            // policy revisions; changing the quota profile cannot reset history.
            // No raw nonce, name, email, message or network address is stored.
            var attempt = new C0601ContactReservation(
                Digest("C0601:OP07:PARTITION:", partition!),
                Digest("C0601:OP07:NONCE:", nonce),
                instant, start, expiry, limits.MaxPerPartition, limits.MaxGlobal);
            var result = await _store.ReserveAsync(attempt, cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            return result switch
            {
                C0601ContactReservationResult.Reserved => new("CONTACT_ADMISSION_RESERVED_ONLY", true),
                C0601ContactReservationResult.Duplicate => new("CONTACT_NONCE_ALREADY_USED", false),
                C0601ContactReservationResult.RateLimited => new("CONTACT_RATE_LIMITED", false),
                _ => new("CONTACT_ADMISSION_UNAVAILABLE", false)
            };
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            cancellationToken.ThrowIfCancellationRequested();
            return new("CONTACT_ADMISSION_UNAVAILABLE", false);
        }
    }

    internal static bool HasVerifiedAdmissionPolicy(C0601ContactAdmissionPolicy? limits) =>
        limits is not null && limits.SourceVerified && limits.SecurityApprovalVerified &&
        limits.MaxPerPartition > 0 && limits.MaxGlobal >= limits.MaxPerPartition &&
        limits.RateWindow > TimeSpan.Zero && limits.ReplayWindow > TimeSpan.Zero &&
        limits.RateWindow.Ticks % 10 == 0 && limits.ReplayWindow.Ticks % 10 == 0;

    private string Digest(string domain, string value) => Convert.ToHexString(
        HMACSHA256.HashData(_digestKey, Encoding.UTF8.GetBytes(domain + value))).ToLowerInvariant();

    private static bool IsDigest(string? value) =>
        value is { Length: 64 } && value.All(c => c is >= '0' and <= '9' or >= 'a' and <= 'f');
}
