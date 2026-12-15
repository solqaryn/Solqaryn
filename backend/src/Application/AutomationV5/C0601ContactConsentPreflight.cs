using System.Net.Mail;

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
    bool ContactEnabled, bool Revoked)
{
    // Same verified snapshot and revision as the consent decision.
    // Missing limits never enable the contact submission path.
    public C0601ContactInputLimits? InputLimits { get; init; }
    public C0601ContactAdmissionPolicy? AdmissionPolicy { get; init; }
    public C0601ContactHttpPolicy? HttpPolicy { get; init; }
}

/// <summary>
/// D04 limits supplied by the verified institutional source, never by
/// the browser. No default profile, legal approval or runtime grant.
/// </summary>
public sealed record C0601ContactInputLimits(
    bool SourceVerified, bool SecurityApprovalVerified,
    int MaxNameLength, int MaxEmailLength, int MaxMessageLength,
    int MinNonceLength, int MaxNonceLength);

/// <summary>Verified revision-bound server profile for the pre-DTO HTTP boundary.</summary>
public sealed record C0601ContactHttpPolicy(
    bool SourceVerified, bool SecurityApprovalVerified, string Revision, string ContentSha256,
    int MaxBodyBytes, int MaxAttempts, TimeSpan Window, int MaxConcurrent, TimeSpan Deadline);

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

    // Minimal, transient OP07 input; never use it as a log or response DTO.
    // Avoid a record's generated ToString exposing personal information.
    public sealed class ContactPayload(string? name, string? email, string? message, string? nonce)
    {
        public string? Name { get; } = name;
        public string? Email { get; } = email;
        public string? Message { get; } = message;
        public string? Nonce { get; } = nonce;
        public override string ToString() => "CONTACT_PAYLOAD";
    }

    public readonly record struct Decision(string Code, bool IsCandidateForFurtherAdmission)
    {
        public bool AuthorizesLeadCapture => false;
        public bool AuthorizesPersistence => false;
        public bool AuthorizesProviderDispatch => false;
        public bool CertifiesLegalApproval => false;
    }

    public ValueTask<Decision> PrepareAsync(
        ConsentIntent? intent, CancellationToken cancellationToken = default)
        => EvaluateAsync(intent, null, false, cancellationToken);

    // Validation of the minimal contact request, after the same authoritative
    // consent check. No HTTP route, capture, persistence or dispatch is enabled.
    public ValueTask<Decision> PrepareContactAsync(
        ConsentIntent? intent, ContactPayload? payload, CancellationToken cancellationToken = default)
        => EvaluateAsync(intent, payload, true, cancellationToken);

    // Only a server-owned gate can reserve an opaque admission attempt.
    // Even a successful reservation grants no contact capture or dispatch.
    public ValueTask<Decision> ReserveContactAsync(
        ConsentIntent? intent, ContactPayload? payload, C0601ContactAdmissionGate gate,
        CancellationToken cancellationToken = default)
        => gate is null ? ValueTask.FromResult(Deny("CONTACT_ADMISSION_UNAVAILABLE")) :
            EvaluateAsync(intent, payload, true, cancellationToken, gate);

    public ValueTask<Decision> ReserveHttpContactAsync(
        ConsentIntent? intent, ContactPayload? payload, C0601ContactAdmissionGate gate,
        C0601ContactHttpPolicy expectedHttpPolicy, CancellationToken cancellationToken = default)
        => gate is null || expectedHttpPolicy is null
            ? ValueTask.FromResult(Deny("CONTACT_ADMISSION_UNAVAILABLE"))
            : EvaluateAsync(intent, payload, true, cancellationToken, gate, expectedHttpPolicy);

    private async ValueTask<Decision> EvaluateAsync(
        ConsentIntent? intent, ContactPayload? payload, bool validatePayload,
        CancellationToken cancellationToken, C0601ContactAdmissionGate? gate = null,
        C0601ContactHttpPolicy? expectedHttpPolicy = null)
    {
        cancellationToken.ThrowIfCancellationRequested();

        // Reject missing or malformed consent before making any source request.
        // No payload fields are read or passed to the policy source before consent.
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

        // A policy change during body reading cannot inherit earlier admission.
        if (expectedHttpPolicy is not null &&
            (policy.HttpPolicy != expectedHttpPolicy ||
             !string.Equals(expectedHttpPolicy.Revision, policy.Revision, StringComparison.Ordinal) ||
             !string.Equals(expectedHttpPolicy.ContentSha256, policy.ContentSha256, StringComparison.Ordinal) ||
             !expectedHttpPolicy.SourceVerified || !expectedHttpPolicy.SecurityApprovalVerified))
            return Deny("CONTACT_HTTP_POLICY_UNAVAILABLE");

        // Reuse this exact policy read for validation. A separate snapshot
        // could combine a revoked consent revision with stale input limits.
        if (validatePayload)
        {
            var limits = policy.InputLimits;
            if (limits is null || !HasVerifiedInputLimits(limits))
                return Deny("CONTACT_INPUT_POLICY_UNAVAILABLE");

            var valid = ValidPayload(payload, limits);
            cancellationToken.ThrowIfCancellationRequested();
            if (!valid)
                return Deny("CONTACT_PAYLOAD_INVALID");

            if (gate is not null)
                return await gate.ReserveAsync(policy, payload!.Nonce!, _clock, _policy, cancellationToken);

            // Nonce shape is not replay protection. The caller must still
            // enforce durable idempotency, rate limits and consent at admission.
            return new("CONTACT_PAYLOAD_CANDIDATE_ONLY", true);
        }

        // No capture or admission grant. No SMTP or event is sent.
        return new("CONTACT_CONSENT_CANDIDATE_ONLY", true);
    }

    // Readiness only: no capture or admission authority. Share the same
    // validators with the HTTP boundary so unapproved policy cannot read PII.
    public static bool HasVerifiedContactPolicies(C0601ContactPolicySnapshot snapshot) =>
        HasVerifiedInputLimits(snapshot.InputLimits) &&
        C0601ContactAdmissionGate.HasVerifiedAdmissionPolicy(snapshot.AdmissionPolicy);

    private static bool HasVerifiedInputLimits(C0601ContactInputLimits? limits) =>
        limits is not null && limits.SourceVerified && limits.SecurityApprovalVerified &&
        limits.MaxNameLength >= 0 && limits.MaxEmailLength > 0 &&
        limits.MaxMessageLength > 0 && limits.MinNonceLength > 0 &&
        limits.MaxNonceLength >= limits.MinNonceLength;

    private static bool ValidPayload(ContactPayload? payload, C0601ContactInputLimits limits)
    {
        if (payload is null || (payload.Name is not null &&
                !ValidPlainText(payload.Name, limits.MaxNameLength, false)) ||
            !ValidPlainText(payload.Email, limits.MaxEmailLength, false) ||
            !ValidPlainText(payload.Message, limits.MaxMessageLength, true) ||
            payload.Nonce is not { } nonce || nonce.Length < limits.MinNonceLength ||
            nonce.Length > limits.MaxNonceLength ||
            !nonce.All(c => IsAsciiAlphaNumeric(c) || c is '-' or '_'))
            return false;

        // A single literal mailbox, not a header, list, comment or display name.
        // No normalization that might merge two distinct logical requests.
        var email = payload.Email!;
        return !email.Any(char.IsWhiteSpace) &&
            MailAddress.TryCreate(email, out var parsed) && parsed is not null &&
            parsed.DisplayName.Length == 0 &&
            string.Equals(parsed.Address, email, StringComparison.Ordinal);
    }

    private static bool ValidPlainText(string? value, int maxLength, bool allowLineFeed)
    {
        if (value is null || value.Length == 0 || value.Length > maxLength ||
            string.IsNullOrWhiteSpace(value))
            return false;

        // Plain text only. Consumers must still encode on output; rejecting
        // markup delimiters is not a general-purpose HTML sanitizer.
        for (var i = 0; i < value.Length; i++)
        {
            var c = value[i];
            if (c is '<' or '>' || (char.IsControl(c) && !(allowLineFeed && c == '\n')))
                return false;
            if (char.IsHighSurrogate(c))
            {
                if (i + 1 >= value.Length || !char.IsLowSurrogate(value[i + 1]))
                    return false;
                i++;
            }
            else if (char.IsLowSurrogate(c))
                return false;
        }
        return true;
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
