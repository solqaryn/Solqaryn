namespace Solqaryn.Application.AutomationV5;

/// <summary>
/// Institutional policy evidence supplied exclusively by a verified server
/// adapter. No client may construct the authoritative snapshot. No persistence,
/// legal approval or publication is established by this record alone.
/// </summary>
public sealed record C0601ContactPolicySnapshot(
    string Revision, string ContentSha256,
    DateTimeOffset ValidFromUtc, DateTimeOffset ValidUntilUtc,
    bool SourceVersionVerified, bool InstitutionalScope,
    bool LegalApprovalVerified, bool RetentionApprovalVerified,
    bool ContactEnabled, bool Revoked);

public interface IC0601InstitutionalContactPolicySource
{
    // No client-selected tenant, host, revision or policy identifier.
    ValueTask<C0601ContactPolicySnapshot?> ReadCurrentAsync(CancellationToken cancellationToken);
}

/// <summary>
/// OP07 consent preflight only, before collecting contact details.
/// The client supplies its explicit decision and the revision/digest it saw,
/// never evidence of legal approval. The result grants no capture or side effect.
/// </summary>
public sealed class C0601ContactConsentPreflight(
    IC0601InstitutionalContactPolicySource policySource, TimeProvider clock)
{
    private readonly IC0601InstitutionalContactPolicySource _policy =
        policySource ?? throw new ArgumentNullException(nameof(policySource));
    private readonly TimeProvider _clock = clock ?? throw new ArgumentNullException(nameof(clock));

    public sealed record ConsentIntent(bool ExplicitlyAccepted, string? Revision, string? ContentSha256);

    public readonly record struct Decision(string Code, bool IsCandidateForFurtherAdmission)
    {
        public bool AuthorizesLeadCapture => false;
        public bool AuthorizesPersistence => false;
        public bool AuthorizesProviderDispatch => false;
        public bool CertifiesLegalApproval => false;
    }

    public async ValueTask<Decision> PrepareAsync(
        ConsentIntent? intent, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        // Reject missing or malformed consent before making any source request.
        // This boundary never accepts a name, email, message or tenant identifier.
        if (intent is null || !intent.ExplicitlyAccepted ||
            !ValidRevision(intent.Revision) || !ValidDigest(intent.ContentSha256))
            return Deny("CONTACT_CONSENT_REQUIRED");

        C0601ContactPolicySnapshot? policy;
        DateTimeOffset now;
        try
        {
            // Re-read the authoritative source on every attempt; no cached
            // consent or earlier policy can survive revocation or revision.
            policy = await _policy.ReadCurrentAsync(cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            now = _clock.GetUtcNow();
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            cancellationToken.ThrowIfCancellationRequested();
            return Deny("CONTACT_POLICY_UNAVAILABLE");
        }

        cancellationToken.ThrowIfCancellationRequested();
        if (policy is null || !policy.SourceVersionVerified || !policy.InstitutionalScope ||
            !policy.LegalApprovalVerified || !policy.RetentionApprovalVerified ||
            !policy.ContactEnabled || policy.Revoked ||
            !ValidRevision(policy.Revision) || !ValidDigest(policy.ContentSha256) ||
            now.Offset != TimeSpan.Zero || policy.ValidFromUtc.Offset != TimeSpan.Zero ||
            policy.ValidUntilUtc.Offset != TimeSpan.Zero ||
            policy.ValidUntilUtc <= policy.ValidFromUtc ||
            now < policy.ValidFromUtc || now >= policy.ValidUntilUtc)
            return Deny("CONTACT_POLICY_UNAVAILABLE");

        if (!string.Equals(intent.Revision, policy.Revision, StringComparison.Ordinal) ||
            !string.Equals(intent.ContentSha256, policy.ContentSha256, StringComparison.Ordinal))
            return Deny("CONTACT_CONSENT_REVISION_MISMATCH");

        // No capture or admission grant: a future real endpoint must recheck
        // current policy, validated bounded DTO, rate limit and durable nonce
        // atomically with its authorized persistence. No SMTP or event is sent.
        return new("CONTACT_CONSENT_CANDIDATE_ONLY", true);
    }

    private static Decision Deny(string code) => new(code, false);

    private static bool IsAsciiAlphaNumeric(char c) =>
        c is >= 'a' and <= 'z' or >= 'A' and <= 'Z' or >= '0' and <= '9';

    private static bool ValidRevision(string? value) =>
        value is { Length: >= 1 and <= 80 } && IsAsciiAlphaNumeric(value[0]) &&
        value.All(c => IsAsciiAlphaNumeric(c) || c is '-' or '_' or '.');

    private static bool ValidDigest(string? value) =>
        value is { Length: 64 } && value.All(c => c is >= '0' and <= '9' or >= 'a' and <= 'f');
}
