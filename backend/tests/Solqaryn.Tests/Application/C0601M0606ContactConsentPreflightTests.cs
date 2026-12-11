using Solqaryn.Application.AutomationV5;
using Xunit;
using Preflight = Solqaryn.Application.AutomationV5.C0601ContactConsentPreflight;

namespace Solqaryn.Tests.Application;

public sealed class C0601M0606ContactConsentPreflightTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 11, 16, 0, 0, TimeSpan.Zero);
    private static readonly string Digest = new('a', 64);

    private sealed class FixedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class Source(Func<CancellationToken, ValueTask<C0601ContactPolicySnapshot?>> read)
        : IC0601InstitutionalContactPolicySource
    {
        public ValueTask<C0601ContactPolicySnapshot?> ReadCurrentAsync(CancellationToken cancellationToken)
            => read(cancellationToken);
    }

    // Synthetic fixture only. It does not establish an institutional approval.
    private static C0601ContactPolicySnapshot ApprovedFixture() =>
        new("revision-7", Digest, Now.AddDays(-1), Now.AddDays(1),
            true, true, true, true, true, false);

    private static Preflight.ConsentIntent Consent() => new(true, "revision-7", Digest);

    private static Preflight Create(C0601ContactPolicySnapshot? policy) =>
        new(new Source(_ => ValueTask.FromResult(policy)), new FixedClock());

    [Fact]
    public async Task ExactConsentAgainstSyntheticVerifiedPolicyIsOnlyACandidate()
    {
        var result = await Create(ApprovedFixture()).PrepareAsync(Consent());
        Assert.Equal("CONTACT_CONSENT_CANDIDATE_ONLY", result.Code);
        Assert.True(result.IsCandidateForFurtherAdmission);
        Assert.False(result.AuthorizesLeadCapture);
        Assert.False(result.AuthorizesPersistence);
        Assert.False(result.AuthorizesProviderDispatch);
        Assert.False(result.CertifiesLegalApproval);
    }

    [Fact]
    public async Task UnacceptedOrMalformedConsentDoesNotReadPolicy()
    {
        var reads = 0;
        var service = new Preflight(new Source(_ =>
        {
            reads++;
            return ValueTask.FromResult<C0601ContactPolicySnapshot?>(ApprovedFixture());
        }), new FixedClock());
        foreach (var intent in new Preflight.ConsentIntent?[]
        {
            null, Consent() with { ExplicitlyAccepted = false },
            Consent() with { Revision = null }, Consent() with { Revision = " revision-7" },
            Consent() with { Revision = new string('a', 81) },
            Consent() with { ContentSha256 = new string('A', 64) },
            Consent() with { ContentSha256 = "bad" }
        })
        {
            var result = await service.PrepareAsync(intent);
            Assert.Equal("CONTACT_CONSENT_REQUIRED", result.Code);
            Assert.False(result.IsCandidateForFurtherAdmission);
        }
        Assert.Equal(0, reads);
    }

    [Fact]
    public async Task MissingUnapprovedRevokedOrOutOfWindowPolicyIsDenied()
    {
        var valid = ApprovedFixture();
        foreach (var policy in new C0601ContactPolicySnapshot?[]
        {
            null, valid with { SourceVersionVerified = false },
            valid with { InstitutionalScope = false },
            valid with { LegalApprovalVerified = false },
            valid with { RetentionApprovalVerified = false },
            valid with { ContactEnabled = false }, valid with { Revoked = true },
            valid with { ValidFromUtc = Now.AddSeconds(1) },
            valid with { ValidUntilUtc = Now },
            valid with { ValidFromUtc = Now, ValidUntilUtc = Now },
            valid with { ValidUntilUtc = valid.ValidUntilUtc.ToOffset(TimeSpan.FromHours(1)) },
            valid with { Revision = "bad revision" }, valid with { ContentSha256 = "bad" }
        })
        {
            var result = await Create(policy).PrepareAsync(Consent());
            Assert.Equal("CONTACT_POLICY_UNAVAILABLE", result.Code);
            Assert.False(result.IsCandidateForFurtherAdmission);
            Assert.False(result.AuthorizesLeadCapture);
        }
    }

    [Fact]
    public async Task ExactOrdinalVersionAndDigestAreRequired()
    {
        var service = Create(ApprovedFixture());
        foreach (var intent in new[]
        {
            Consent() with { Revision = "revision-6" },
            Consent() with { Revision = "Revision-7" },
            Consent() with { ContentSha256 = new string('b', 64) }
        })
        {
            var result = await service.PrepareAsync(intent);
            Assert.Equal("CONTACT_CONSENT_REVISION_MISMATCH", result.Code);
            Assert.False(result.IsCandidateForFurtherAdmission);
        }
    }

    [Fact]
    public async Task StartInclusiveExpiryExclusiveAndRevocationAreReevaluated()
    {
        var policy = ApprovedFixture() with { ValidFromUtc = Now };
        var reads = 0;
        var service = new Preflight(new Source(_ =>
        {
            reads++;
            return ValueTask.FromResult<C0601ContactPolicySnapshot?>(policy);
        }), new FixedClock());
        Assert.True((await service.PrepareAsync(Consent())).IsCandidateForFurtherAdmission);
        policy = policy with { Revoked = true };
        Assert.False((await service.PrepareAsync(Consent())).IsCandidateForFurtherAdmission);
        policy = policy with { Revoked = false, Revision = "revision-8" };
        Assert.Equal("CONTACT_CONSENT_REVISION_MISMATCH", (await service.PrepareAsync(Consent())).Code);
        Assert.Equal(3, reads);
    }

    [Fact]
    public async Task SourceFailureAndProviderLocalTimeoutFailClosedWithoutExceptionDetails()
    {
        foreach (var error in new Exception[]
        {
            new InvalidOperationException("private provider detail"),
            new OperationCanceledException("private provider timeout")
        })
        {
            var service = new Preflight(new Source(_ => throw error), new FixedClock());
            var result = await service.PrepareAsync(Consent());
            Assert.Equal("CONTACT_POLICY_UNAVAILABLE", result.Code);
            Assert.False(result.IsCandidateForFurtherAdmission);
        }
    }

    [Fact]
    public async Task CallerCancellationBeforeAndDuringReadNeverProducesCandidate()
    {
        var reads = 0;
        using var cts = new CancellationTokenSource();
        var service = new Preflight(new Source(_ =>
        {
            reads++;
            cts.Cancel();
            return ValueTask.FromResult<C0601ContactPolicySnapshot?>(ApprovedFixture());
        }), new FixedClock());
        await Assert.ThrowsAnyAsync<OperationCanceledException>(async () =>
            await service.PrepareAsync(Consent(), new CancellationToken(true)));
        Assert.Equal(0, reads);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(async () =>
            await service.PrepareAsync(Consent(), cts.Token));
        Assert.Equal(1, reads);
    }

    // Synthetic bounds only; no institutional D04 approval is inferred.
    private static C0601ContactInputLimits Limits() => new(true, true, 40, 80, 120, 8, 32);
    private static C0601ContactPolicySnapshot ContactFixture() =>
        ApprovedFixture() with { InputLimits = Limits() };
    private static Preflight.ContactPayload Payload(string? name = "Ana",
        string? email = "persona@example.invalid", string? message = "Consulta breve",
        string? nonce = "A1b2_C3d4") => new(name, email, message, nonce);

    [Fact]
    public async Task MinimalValidatedContactIsOnlyACandidateAndNeverEchoesPayload()
    {
        var service = Create(ContactFixture());
        foreach (var payload in new[] { Payload(), Payload(name: null),
            Payload(message: "Consulta\nsegunda linea"), Payload(message: new string('x', 120)),
            Payload(nonce: new string('a', 8)), Payload(nonce: new string('b', 32)) })
        {
            var result = await service.PrepareContactAsync(Consent(), payload);
            Assert.Equal("CONTACT_PAYLOAD_CANDIDATE_ONLY", result.Code);
            Assert.True(result.IsCandidateForFurtherAdmission);
            Assert.False(result.AuthorizesLeadCapture);
            Assert.False(result.AuthorizesPersistence);
            Assert.False(result.AuthorizesProviderDispatch);
            Assert.False(result.CertifiesLegalApproval);
            Assert.Equal("CONTACT_PAYLOAD", payload.ToString());
            Assert.DoesNotContain("persona@example.invalid", result.ToString());
        }
    }

    [Fact]
    public async Task MissingUnapprovedOrInvalidServerInputLimitsDenyWithoutDefault()
    {
        var policy = ContactFixture();
        foreach (var limits in new C0601ContactInputLimits?[]
        {
            null, Limits() with { SourceVerified = false },
            Limits() with { SecurityApprovalVerified = false },
            Limits() with { MaxNameLength = -1 },
            Limits() with { MaxEmailLength = 0 },
            Limits() with { MaxMessageLength = 0 },
            Limits() with { MinNonceLength = 0 },
            Limits() with { MaxNonceLength = 7 }
        })
        {
            var result = await Create(policy with { InputLimits = limits })
                .PrepareContactAsync(Consent(), Payload());
            Assert.Equal("CONTACT_INPUT_POLICY_UNAVAILABLE", result.Code);
            Assert.False(result.IsCandidateForFurtherAdmission);
        }
        var noName = Create(policy with { InputLimits = Limits() with { MaxNameLength = 0 } });
        Assert.False((await noName.PrepareContactAsync(Consent(), Payload())).IsCandidateForFurtherAdmission);
        Assert.True((await noName.PrepareContactAsync(Consent(), Payload(name: null))).IsCandidateForFurtherAdmission);
    }

    [Fact]
    public async Task InvalidMinimalPayloadIsRejectedWithOneNeutralCode()
    {
        var service = Create(ContactFixture());
        foreach (var payload in new Preflight.ContactPayload?[]
        {
            null, Payload(name: ""), Payload(name: new string('x', 41)),
            Payload(name: "<b>Ana</b>"), Payload(email: null), Payload(email: "not-an-email"),
            Payload(email: "Ana <persona@example.invalid>"),
            Payload(email: "a@example.invalid,b@example.invalid"),
            Payload(email: "a@example.invalid\r\nBcc: b@example.invalid"),
            Payload(email: new string('x', 81) + "@example.invalid"),
            Payload(message: null), Payload(message: " "), Payload(message: new string('x', 121)),
            Payload(message: "<script>alert(1)</script>"), Payload(message: "a\0b"),
            Payload(message: "a\ud800b"), Payload(nonce: null), Payload(nonce: "short"),
            Payload(nonce: new string('a', 33)), Payload(nonce: "abcdefgh!"),
            Payload(nonce: "abcd efgh")
        })
        {
            var result = await service.PrepareContactAsync(Consent(), payload);
            Assert.Equal("CONTACT_PAYLOAD_INVALID", result.Code);
            Assert.False(result.IsCandidateForFurtherAdmission);
            Assert.False(result.AuthorizesPersistence);
        }
    }

    [Fact]
    public async Task ConsentAndInputLimitsComeFromOneFreshReadPerAttempt()
    {
        var policy = ContactFixture();
        var reads = 0;
        var service = new Preflight(new Source(_ =>
        {
            reads++;
            return ValueTask.FromResult<C0601ContactPolicySnapshot?>(policy);
        }), new FixedClock());
        Assert.Equal("CONTACT_CONSENT_REQUIRED",
            (await service.PrepareContactAsync(Consent() with { ExplicitlyAccepted = false }, Payload())).Code);
        Assert.Equal(0, reads);
        Assert.True((await service.PrepareContactAsync(Consent(), Payload())).IsCandidateForFurtherAdmission);
        Assert.Equal(1, reads);
        policy = policy with { InputLimits = Limits() with { MaxMessageLength = 2 } };
        Assert.Equal("CONTACT_PAYLOAD_INVALID", (await service.PrepareContactAsync(Consent(), Payload())).Code);
        Assert.Equal(2, reads);
        policy = policy with { Revoked = true };
        Assert.Equal("CONTACT_POLICY_UNAVAILABLE", (await service.PrepareContactAsync(Consent(), Payload())).Code);
        Assert.Equal(3, reads);
    }

    [Fact]
    public async Task ContactCancellationAfterPolicyReadCannotProduceCandidate()
    {
        using var cts = new CancellationTokenSource();
        var service = new Preflight(new Source(_ =>
        {
            cts.Cancel();
            return ValueTask.FromResult<C0601ContactPolicySnapshot?>(ContactFixture());
        }), new FixedClock());
        await Assert.ThrowsAnyAsync<OperationCanceledException>(async () =>
            await service.PrepareContactAsync(Consent(), Payload(), cts.Token));
    }
}
