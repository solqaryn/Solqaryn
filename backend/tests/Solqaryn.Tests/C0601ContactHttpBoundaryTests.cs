using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Hosting;
using Solqaryn.API.AutomationV5;
using Solqaryn.Application.AutomationV5;
using Xunit;

namespace Solqaryn.Tests;

public sealed class C0601ContactHttpBoundaryTests
{
    private static readonly string Digest = new('a', 64);
    private const string Revision = "synthetic-v1";
    private static C0601ContactHttpPolicy Profile(int attempts = 10) =>
        new(true, true, Revision, Digest, 1024, attempts, TimeSpan.FromMinutes(1), 2, TimeSpan.FromSeconds(5));
    private static C0601ContactPolicySnapshot Snapshot(C0601ContactHttpPolicy profile) =>
        new(Revision, Digest, DateTimeOffset.UnixEpoch, DateTimeOffset.MaxValue, true, true, true, true, true, false)
        {
            HttpPolicy = profile,
            InputLimits = new(true, true, 80, 128, 256, 8, 32),
            AdmissionPolicy = new(true, true, 10, 20, TimeSpan.FromMinutes(1), TimeSpan.FromMinutes(2))
        };
    private static string ValidBody() => JsonSerializer.Serialize(new
    {
        explicitlyAccepted = true, revision = Revision, contentSha256 = Digest,
        email = "synthetic@example.invalid", message = "synthetic", nonce = "nonce_0001"
    });

    [Fact]
    public async Task HttpPipelineReservesAndReturnsNeutralReplayWithoutEcho()
    {
        var profile = Profile();
        var source = new Source(Snapshot(profile));
        var store = new Store();
        using var boundary = Build(profile, source, store);
        using var host = await new HostBuilder().ConfigureWebHost(web => web.UseTestServer()
            .Configure(app => app.Run(async ctx => ctx.Response.StatusCode = await boundary.HandleAsync(ctx.Request))))
            .StartAsync();
        using var client = host.GetTestClient();
        for (var i = 0; i < 2; i++)
        {
            using var content = new StringContent(ValidBody(), Encoding.UTF8, "application/json");
            content.Headers.ContentLength = Encoding.UTF8.GetByteCount(ValidBody());
            using var response = await client.PostAsync("/isolated-contact", content);
            Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
            Assert.Empty(await response.Content.ReadAsStringAsync());
        }
        Assert.Equal(2, store.Calls);
        Assert.Equal(1, store.Unique);
    }

    [Fact]
    public async Task MalformedAttemptsConsumeEdgeBudgetBeforeParsingFurtherBodies()
    {
        var profile = Profile(1);
        var source = new Source(Snapshot(profile));
        var store = new Store();
        using var boundary = Build(profile, source, store);
        Assert.Equal(400, await boundary.HandleAsync(Request("{")));
        var next = Request(ValidBody());
        var unread = new CountingStream();
        next.Body = unread;
        Assert.Equal(429, await boundary.HandleAsync(next));
        Assert.Equal(0, unread.Reads);
        Assert.Equal(0, store.Calls);
        Assert.Equal(1, source.Calls);
    }

    [Fact]
    public async Task FramingAndMissingAuthorityRejectBeforeBodyRead()
    {
        var profile = Profile();
        var source = new Source(Snapshot(profile));
        var store = new Store();
        using var boundary = Build(profile, source, store);
        var request = Request(ValidBody());
        var unread = new CountingStream();
        request.Body = unread;
        request.ContentLength = 1025;
        Assert.Equal(413, await boundary.HandleAsync(request));
        request.ContentLength = null;
        Assert.Equal(400, await boundary.HandleAsync(request));
        request.ContentLength = 20;
        request.Headers["Content-Encoding"] = "gzip";
        Assert.Equal(415, await boundary.HandleAsync(request));
        request.Headers.Remove("Content-Encoding");
        Assert.Equal(0, source.Calls);
        source.Current = Snapshot(profile) with { Revoked = true };
        Assert.Equal(503, await boundary.HandleAsync(request));
        Assert.Equal(0, unread.Reads);
        Assert.Equal(0, store.Calls);
    }

    [Theory]
    [InlineData("duplicate")]
    [InlineData("unknown")]
    [InlineData("no-consent")]
    [InlineData("wrong-type")]
    [InlineData("short")]
    [InlineData("excess")]
    public async Task InvalidRequestNeverReserves(string kind)
    {
        var profile = Profile();
        var source = new Source(Snapshot(profile));
        var store = new Store();
        using var boundary = Build(profile, source, store);
        var body = ValidBody();
        body = kind switch
        {
            "duplicate" => body.Insert(1, "\"email\":\"other@example.invalid\","),
            "unknown" => body.Insert(1, "\"tenantId\":\"synthetic\","),
            "no-consent" => body.Replace("\"explicitlyAccepted\":true", "\"explicitlyAccepted\":false"),
            "wrong-type" => body.Replace("\"explicitlyAccepted\":true", "\"explicitlyAccepted\":\"true\""),
            _ => body
        };
        var request = Request(body);
        if (kind == "short") request.ContentLength += 1;
        if (kind == "excess") request.ContentLength -= 1;
        Assert.Equal(400, await boundary.HandleAsync(request));
        Assert.Equal(0, store.Calls);
    }

    [Fact]
    public async Task ProfileChangeBetweenEdgeAndReservationFailsClosed()
    {
        var profile = Profile();
        var source = new Source(Snapshot(profile)) { AfterFirst = Snapshot(profile with { MaxBodyBytes = 512 }) };
        var store = new Store();
        using var boundary = Build(profile, source, store);
        Assert.Equal(503, await boundary.HandleAsync(Request(ValidBody())));
        Assert.Equal(2, source.Calls);
        Assert.Equal(0, store.Calls);
    }

    [Fact]
    public async Task MissingSecurityApprovalCannotReadBody()
    {
        var profile = Profile() with { SecurityApprovalVerified = false };
        var source = new Source(Snapshot(profile));
        var store = new Store();
        using var boundary = Build(profile, source, store);
        var request = Request(ValidBody());
        var unread = new CountingStream();
        request.Body = unread;
        Assert.Equal(503, await boundary.HandleAsync(request));
        Assert.Equal(0, unread.Reads);
        Assert.Equal(0, source.Calls);
        Assert.Equal(0, store.Calls);
    }

    [Fact]
    public async Task ConcurrentAttemptRejectedBeforeReadAndCancellationReleasesSlot()
    {
        var profile = Profile() with { MaxConcurrent = 1 };
        var source = new Source(Snapshot(profile));
        var store = new Store();
        using var boundary = Build(profile, source, store);
        using var abort = new CancellationTokenSource();
        var first = Request(ValidBody());
        first.HttpContext.RequestAborted = abort.Token;
        var pending = new BlockingStream();
        first.Body = pending;
        var task = boundary.HandleAsync(first);
        await pending.Entered.Task.WaitAsync(TimeSpan.FromSeconds(3));
        var second = Request(ValidBody());
        var unread = new CountingStream();
        second.Body = unread;
        Assert.Equal(429, await boundary.HandleAsync(second));
        Assert.Equal(0, unread.Reads);
        abort.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => task);
        Assert.Equal(0, store.Calls);
        Assert.Equal(202, await boundary.HandleAsync(Request(ValidBody())));
        Assert.Equal(1, store.Calls);
    }

    [Fact]
    public async Task InvalidUtf8NeverReserves()
    {
        var profile = Profile();
        var source = new Source(Snapshot(profile));
        var store = new Store();
        using var boundary = Build(profile, source, store);
        var request = Request(ValidBody());
        var bytes = Encoding.UTF8.GetBytes(ValidBody());
        bytes[0] = 0xff;
        request.Body = new MemoryStream(bytes);
        Assert.Equal(400, await boundary.HandleAsync(request));
        Assert.Equal(0, store.Calls);
    }

    private sealed class BlockingStream : MemoryStream
    {
        public TaskCompletionSource<bool> Entered { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            Entered.TrySetResult(true);
            await Task.Delay(Timeout.InfiniteTimeSpan, cancellationToken);
            return 0;
        }
    }

    private static C0601ContactHttpBoundary Build(C0601ContactHttpPolicy profile, Source source, Store store) =>
        new(profile, source, TimeProvider.System,
            new C0601ContactAdmissionGate(store, new Context(), new byte[32]));
    private static HttpRequest Request(string body)
    {
        var bytes = Encoding.UTF8.GetBytes(body);
        var request = new DefaultHttpContext().Request;
        request.Method = "POST";
        request.ContentType = "application/json";
        request.ContentLength = bytes.Length;
        request.Body = new MemoryStream(bytes);
        return request;
    }

    private sealed class CountingStream : MemoryStream
    {
        public int Reads { get; private set; }
        public override ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            Reads++;
            return base.ReadAsync(buffer, cancellationToken);
        }
    }

    private sealed class Source(C0601ContactPolicySnapshot current) : IC0601InstitutionalContactPolicySource
    {
        public C0601ContactPolicySnapshot Current { get; set; } = current;
        public C0601ContactPolicySnapshot? AfterFirst { get; init; }
        public int Calls { get; private set; }
        public ValueTask<C0601ContactPolicySnapshot?> ReadCurrentAsync(CancellationToken cancellationToken)
        {
            Calls++;
            return ValueTask.FromResult<C0601ContactPolicySnapshot?>(Calls > 1 && AfterFirst is not null ? AfterFirst : Current);
        }
    }

    private sealed class Context : IC0601ContactAbuseContextSource
    {
        public ValueTask<string?> ReadVerifiedPartitionAsync(CancellationToken cancellationToken)
            => ValueTask.FromResult<string?>(new string('b', 64));
    }

    private sealed class Store : IC0601ContactAdmissionStore
    {
        private readonly HashSet<string> _nonces = new(StringComparer.Ordinal);
        public int Calls { get; private set; }
        public int Unique => _nonces.Count;
        public ValueTask<C0601ContactReservationResult> ReserveAsync(C0601ContactReservation request, CancellationToken cancellationToken)
        {
            Calls++;
            return ValueTask.FromResult(_nonces.Add(request.NonceDigest)
                ? C0601ContactReservationResult.Reserved : C0601ContactReservationResult.Duplicate);
        }
    }
}
