using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Hosting;
using Solqaryn.API.AutomationV5;
using System.Security.Cryptography;
using MySql.Data.MySqlClient;
using Solqaryn.Application.AutomationV5;
using Solqaryn.Infrastructure.AutomationV5;
using Xunit;

namespace Solqaryn.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class C0601M0606ContactAdmissionMysqlTests
{
    [Fact]
    public async Task VerifiedContactReservesExactlyOnceAcrossPhysicalWorkersAndEnforcesBothQuotas()
    {
        // Existing isolated CI MySQL service; a new unique schema, not the review queue.
        var raw = Environment.GetEnvironmentVariable("C0601_M0305_MYSQL_TEST")
            ?? throw new InvalidOperationException("EPHEMERAL_MYSQL84_REQUIRED");
        var root = new MySqlConnectionStringBuilder(raw);
        if (root.Server is not ("127.0.0.1" or "localhost") || root.Port != 3306 || root.UserID != "root")
            throw new InvalidOperationException("EPHEMERAL_LOOPBACK_ONLY");
        var schema = "c0601_contact_" + Guid.NewGuid().ToString("N");
        await using var admin = new MySqlConnection(raw);
        await admin.OpenAsync();
        await using (var version = admin.CreateCommand())
        {
            version.CommandText = "SELECT VERSION()";
            Assert.StartsWith("8.4.", Convert.ToString(await version.ExecuteScalarAsync())!);
        }
        await using (var create = admin.CreateCommand())
        {
            create.CommandText = "CREATE DATABASE " + schema;
            await create.ExecuteNonQueryAsync();
        }
        var isolated = new MySqlConnectionStringBuilder(raw) { Database = schema, Pooling = false }.ConnectionString;
        try
        {
            await Sql(isolated, "CREATE TABLE ContactAdmissionGuard (GuardId INT NOT NULL PRIMARY KEY) ENGINE=InnoDB");
            await Sql(isolated, "INSERT INTO ContactAdmissionGuard (GuardId) VALUES (1)");
            await Sql(isolated, """
                CREATE TABLE ContactAdmissionNonce (
                    NonceDigest CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
                    PartitionDigest CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                    CreatedUtc DATETIME(6) NOT NULL, ExpiresUtc DATETIME(6) NOT NULL,
                    KEY IX_ContactAdmission_Window (CreatedUtc),
                    KEY IX_ContactAdmission_Partition (PartitionDigest, CreatedUtc)
                ) ENGINE=InnoDB
                """);

            var clock = new Clock { Now = new DateTimeOffset(2026, 12, 11, 18, 0, 0, TimeSpan.Zero) };
            var digest = new string('a', 64);
            // Synthetic values only, not a legal or commercial approval.
            var source = new PolicySource(new C0601ContactPolicySnapshot("legal-fixture", digest,
                clock.Now.AddHours(-1), clock.Now.AddHours(1), true, true, true, true, true, false)
            {
                InputLimits = new(true, true, 40, 100, 100, 8, 64),
                AdmissionPolicy = new(true, true, 2, 3, TimeSpan.FromMinutes(5), TimeSpan.FromMinutes(20))
            });
            var preflight = new C0601ContactConsentPreflight(source, clock);
            var intent = new C0601ContactConsentPreflight.ConsentIntent(true, "legal-fixture", digest);
            var contextA = new ContextSource(new string('b', 64));
            var contextB = new ContextSource(new string('c', 64));
            var key = RandomNumberGenerator.GetBytes(32);
            C0601ContactAdmissionGate Gate(ContextSource context) =>
                new(new C0601IsolatedContactAdmissionStore(() => new MySqlConnection(isolated)), context, key);
            var worker1 = Gate(contextA);
            var worker2 = Gate(contextA);
            var workerB = Gate(contextB);
            C0601ContactConsentPreflight.ContactPayload Payload(string nonce) =>
                new("Fixture", "example@example.invalid", "synthetic contact", nonce);
            Task<C0601ContactConsentPreflight.Decision> Attempt(string nonce, C0601ContactAdmissionGate worker) =>
                preflight.ReserveContactAsync(intent, Payload(nonce), worker).AsTask();

            var replay = await Task.WhenAll(Enumerable.Range(0, 6).Select(i =>
                Attempt("nonce0001", i % 2 == 0 ? worker1 : worker2)));
            Assert.Single(replay.Where(x => x.Code == "CONTACT_ADMISSION_RESERVED_ONLY"));
            Assert.Equal(5, replay.Count(x => x.Code == "CONTACT_NONCE_ALREADY_USED"));
            Assert.All(replay, x => { Assert.False(x.AuthorizesLeadCapture); Assert.False(x.AuthorizesPersistence); Assert.False(x.AuthorizesProviderDispatch); });
            Assert.Equal(1L, await Rows(isolated));
            var partitionRace = await Task.WhenAll(Attempt("nonce0002", worker1), Attempt("nonce0003", worker2));
            Assert.Single(partitionRace.Where(x => x.IsCandidateForFurtherAdmission));
            Assert.Single(partitionRace.Where(x => x.Code == "CONTACT_RATE_LIMITED"));
            Assert.Equal("CONTACT_NONCE_ALREADY_USED", (await Attempt("nonce0001", workerB)).Code);
            Assert.True((await Attempt("nonce0004", workerB)).IsCandidateForFurtherAdmission);
            Assert.Equal("CONTACT_RATE_LIMITED", (await Attempt("nonce0005", workerB)).Code);
            Assert.Equal(3L, await Rows(isolated));

            // Exact window boundary, old nonce remains denied pending authorized purge.
            clock.Now = clock.Now.AddMinutes(5);
            Assert.True((await Attempt("nonce0006", worker2)).IsCandidateForFurtherAdmission);
            Assert.Equal("CONTACT_NONCE_ALREADY_USED", (await Attempt("nonce0001", worker1)).Code);
            var original = source.Value;
            // A policy change while obtaining the trusted partition must not consume a nonce.
            foreach (var changed in new[]
            {
                original with { Revoked = true },
                original with { Revision = "changed-fixture" },
                original with { AdmissionPolicy = original.AdmissionPolicy! with { MaxGlobal = 4 } }
            })
            {
                source.Value = original;
                var racing = Gate(new ContextSource(new string('b', 64), () => source.Value = changed));
                var denied = await Attempt("race0001", racing);
                Assert.Equal("CONTACT_POLICY_UNAVAILABLE", denied.Code);
                Assert.False(denied.IsCandidateForFurtherAdmission);
                Assert.Equal(4L, await Rows(isolated));
            }
            source.Value = original;
            source.Value = original with { AdmissionPolicy = null };
            Assert.Equal("CONTACT_ADMISSION_POLICY_UNAVAILABLE", (await Attempt("nonce0007", worker1)).Code);
            source.Value = original with { Revoked = true };
            Assert.Equal("CONTACT_POLICY_UNAVAILABLE", (await Attempt("nonce0007", worker1)).Code);
            source.Value = original;
            Assert.False((await Attempt("short", worker1)).IsCandidateForFurtherAdmission);
            Assert.Equal("CONTACT_ADMISSION_UNAVAILABLE", (await Attempt("nonce0007", Gate(new ContextSource(null)))).Code);
            clock.Now = clock.Now.AddMinutes(-1);
            Assert.Equal("CONTACT_ADMISSION_UNAVAILABLE", (await Attempt("nonce0007", worker1)).Code);
            clock.Now = clock.Now.AddMinutes(1);
            await Assert.ThrowsAnyAsync<OperationCanceledException>(async () =>
                await preflight.ReserveContactAsync(intent, Payload("nonce0007"), worker1, new CancellationToken(true)));
            await Sql(isolated, "DELETE FROM ContactAdmissionGuard WHERE GuardId=1");
            Assert.Equal("CONTACT_ADMISSION_UNAVAILABLE", (await Attempt("nonce0007", worker1)).Code);
            Assert.Equal(4L, await Rows(isolated));

            // Complete the actual HTTP boundary -> preflight -> gate -> physical store path.
            // Separate hosts represent independent workers. All policy data is synthetic.
            await Sql(isolated, "INSERT INTO ContactAdmissionGuard (GuardId) VALUES (1)");
            clock.Now = clock.Now.AddMinutes(5);
            var profile = new C0601ContactHttpPolicy(true, true, "legal-fixture", digest,
                1024, 20, TimeSpan.FromMinutes(1), 4, TimeSpan.FromSeconds(30));
            source.Value = original with { HttpPolicy = profile };
            using var boundary1 = new C0601ContactHttpBoundary(profile, source, clock, worker1);
            using var boundary2 = new C0601ContactHttpBoundary(profile, source, clock, worker2);
            using var boundaryB = new C0601ContactHttpBoundary(profile, source, clock, workerB);
            Task<IHost> HostFor(C0601ContactHttpBoundary boundary) =>
                new HostBuilder().ConfigureWebHost(web => web.UseTestServer().Configure(app =>
                    app.Run(async ctx => ctx.Response.StatusCode = await boundary.HandleAsync(ctx.Request))))
                    .StartAsync();
            using var host1 = await HostFor(boundary1);
            using var host2 = await HostFor(boundary2);
            using var hostB = await HostFor(boundaryB);
            using var client1 = host1.GetTestClient();
            using var client2 = host2.GetTestClient();
            using var clientB = hostB.GetTestClient();
            string Body(string nonce, bool accepted = true) => JsonSerializer.Serialize(new
            {
                explicitlyAccepted = accepted, revision = "legal-fixture", contentSha256 = digest,
                email = "example@example.invalid", message = "synthetic contact", nonce
            });
            async Task<HttpStatusCode> Send(HttpClient client, string body)
            {
                using var content = new StringContent(body, Encoding.UTF8, "application/json");
                content.Headers.ContentLength = Encoding.UTF8.GetByteCount(body);
                using var response = await client.PostAsync("/isolated-contact", content);
                Assert.Empty(await response.Content.ReadAsStringAsync());
                return response.StatusCode;
            }

            Assert.Equal(HttpStatusCode.BadRequest, await Send(client1, Body("http0001", false)));
            Assert.Equal(HttpStatusCode.BadRequest, await Send(client1,
                Body("http0001").Insert(1, "\"tenantId\":\"synthetic\",")));
            Assert.Equal(HttpStatusCode.BadRequest, await Send(client1, "{"));
            // Raw JSON escapes reach JsonDocument without replacement by the serializer.
            Assert.Equal(HttpStatusCode.BadRequest, await Send(client1,
                Body("http0001").Insert(1, "\"name\":\"\\uD800\",")));
            Assert.Equal(HttpStatusCode.BadRequest, await Send(client1,
                Body("http0001").Insert(1, "\"name\":\"\\uDC00\",")));
            Assert.Equal(HttpStatusCode.BadRequest, await Send(client1,
                Body("http0001").Insert(1, "\"\\uD800\":\"x\",")));
            Assert.Equal((HttpStatusCode)413, await Send(client1, new string('x', 1025)));
            Assert.Equal(4L, await Rows(isolated));

            // A valid surrogate pair is still admitted through the same physical path.
            var httpReplay = await Task.WhenAll(Send(client1,
                Body("http0001").Insert(1, "\"name\":\"\\uD83D\\uDE00\",")),
                Send(client2, Body("http0001")));
            Assert.All(httpReplay, status => Assert.Equal(HttpStatusCode.Accepted, status));
            Assert.Equal(5L, await Rows(isolated));
            Assert.Equal(HttpStatusCode.Accepted, await Send(client2, Body("http0002")));
            Assert.Equal(HttpStatusCode.TooManyRequests, await Send(client1, Body("http0003")));
            Assert.Equal(HttpStatusCode.Accepted, await Send(clientB, Body("http0004")));
            Assert.Equal(HttpStatusCode.TooManyRequests, await Send(clientB, Body("http0005")));
            Assert.Equal(7L, await Rows(isolated));

            // Source decoding failures are server-side unavailability, not malformed
            // client input. A valid request cannot reserve a nonce on either failure.
            foreach (var failure in new Exception[] { new JsonException(), new DecoderFallbackException() })
            {
                source.Failure = failure;
                Assert.Equal(HttpStatusCode.ServiceUnavailable, await Send(client2, Body("http0006")));
                Assert.Equal(7L, await Rows(isolated));
            }
            source.Failure = null;

            // Even a matching source/profile must not read contact input for a
            // noncanonical revision. The old boundary parsed malformed bodies
            // and reported 400 before the consent preflight could reject it.
            var verified = source.Value;
            foreach (var invalidRevision in new[] { "/invalid", "legal/fixture", new string('a', 81) })
            {
                var invalidProfile = profile with { Revision = invalidRevision };
                source.Value = verified with { Revision = invalidRevision, HttpPolicy = invalidProfile };
                using var invalidBoundary = new C0601ContactHttpBoundary(invalidProfile, source, clock, worker2);
                using var invalidHost = await HostFor(invalidBoundary);
                using var invalidClient = invalidHost.GetTestClient();
                Assert.Equal(HttpStatusCode.ServiceUnavailable, await Send(invalidClient, "{"));
                Assert.Equal(HttpStatusCode.ServiceUnavailable, await Send(invalidClient, Body("http0006")));
                Assert.Equal(7L, await Rows(isolated));
            }
            // Unapproved D04/OPT09 policy must deny before allocating or
            // reading contact bytes, even when HTTP policy and consent match.
            foreach (var unavailable in new[]
            {
                verified with { InputLimits = null },
                verified with { InputLimits = (verified.InputLimits!) with { SecurityApprovalVerified = false } },
                verified with { InputLimits = (verified.InputLimits!) with { MaxMessageLength = 0 } },
                verified with { AdmissionPolicy = null },
                verified with { AdmissionPolicy = (verified.AdmissionPolicy!) with { SourceVerified = false } },
                verified with { AdmissionPolicy = (verified.AdmissionPolicy!) with { MaxGlobal = 1 } }
            })
            {
                source.Value = unavailable;
                using var deniedBoundary = new C0601ContactHttpBoundary(profile, source, clock, worker2);
                using var bodyStream = new System.IO.MemoryStream(Encoding.UTF8.GetBytes("{"));
                var context = new DefaultHttpContext();
                context.Request.Method = HttpMethods.Post;
                context.Request.ContentType = "application/json";
                context.Request.ContentLength = bodyStream.Length;
                context.Request.Body = bodyStream;
                Assert.Equal(503, await deniedBoundary.HandleAsync(context.Request));
                Assert.Equal(0L, bodyStream.Position);
                Assert.Equal(7L, await Rows(isolated));
            }
            source.Value = verified;
            // An uppercase persisted digest under ascii_bin is not equivalent:
            // without validation it disappears from the partition count. Use
            // a new window and two legitimate A attempts before corrupting it.
            clock.Now = clock.Now.AddMinutes(5);
            Assert.True((await Attempt("corrupt001", worker1)).IsCandidateForFurtherAdmission);
            Assert.True((await Attempt("corrupt002", worker2)).IsCandidateForFurtherAdmission);
            Assert.Equal(9L, await Rows(isolated));
            await Sql(isolated, "UPDATE ContactAdmissionNonce SET PartitionDigest=UPPER(PartitionDigest)");
            Assert.Equal("CONTACT_ADMISSION_UNAVAILABLE", (await Attempt("corrupt003", worker1)).Code);
            Assert.Equal(9L, await Rows(isolated));
            await Sql(isolated, "UPDATE ContactAdmissionNonce SET PartitionDigest=LOWER(PartitionDigest)");
            Assert.Equal("CONTACT_RATE_LIMITED", (await Attempt("corrupt003", worker1)).Code);
            Assert.Equal(9L, await Rows(isolated));
            // Historical nonce corruption must not reopen replay even after
            // the rate window expires; no row may be rewritten by the store.
            clock.Now = clock.Now.AddMinutes(5);
            await Sql(isolated, "UPDATE ContactAdmissionNonce SET NonceDigest=UPPER(NonceDigest)");
            Assert.Equal("CONTACT_ADMISSION_UNAVAILABLE", (await Attempt("nonce0001", worker1)).Code);
            Assert.Equal(9L, await Rows(isolated));
            await Sql(isolated, "UPDATE ContactAdmissionNonce SET NonceDigest=LOWER(NonceDigest)");
            Assert.Equal("CONTACT_NONCE_ALREADY_USED", (await Attempt("nonce0001", worker1)).Code);
            Assert.Equal(9L, await Rows(isolated));
            await Sql(isolated, "UPDATE ContactAdmissionNonce SET ExpiresUtc=CreatedUtc");
            Assert.Equal("CONTACT_ADMISSION_UNAVAILABLE", (await Attempt("corrupt004", worker1)).Code);
            Assert.Equal(9L, await Rows(isolated));
            await Sql(isolated, "UPDATE ContactAdmissionNonce SET ExpiresUtc=DATE_ADD(CreatedUtc, INTERVAL 20 MINUTE)");
            Assert.Equal("CONTACT_NONCE_ALREADY_USED", (await Attempt("nonce0001", worker1)).Code);
            Assert.Equal(9L, await Rows(isolated));
            source.Value = verified with { Revoked = true };
            Assert.Equal(HttpStatusCode.ServiceUnavailable, await Send(client2, Body("http0006")));
            Assert.Equal(9L, await Rows(isolated));
        }
        finally
        {
            await using var drop = admin.CreateCommand();
            drop.CommandText = "DROP DATABASE " + schema;
            await drop.ExecuteNonQueryAsync();
        }
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; }
        public override DateTimeOffset GetUtcNow() => Now;
    }
    private sealed class PolicySource(C0601ContactPolicySnapshot value) : IC0601InstitutionalContactPolicySource
    {
        public C0601ContactPolicySnapshot Value { get; set; } = value;
        public Exception? Failure { get; set; }
        public ValueTask<C0601ContactPolicySnapshot?> ReadCurrentAsync(CancellationToken token)
        {
            token.ThrowIfCancellationRequested();
            if (Failure is not null) throw Failure;
            return ValueTask.FromResult<C0601ContactPolicySnapshot?>(Value);
        }
    }
    private sealed class ContextSource(string? value, Action? onRead = null) : IC0601ContactAbuseContextSource
    {
        public async ValueTask<string?> ReadVerifiedPartitionAsync(CancellationToken token)
        {
            if (onRead is not null)
            {
                await Task.Yield();
                token.ThrowIfCancellationRequested();
                onRead();
            }
            return value;
        }
    }
    private static async Task Sql(string connection, string statement)
    {
        await using var db = new MySqlConnection(connection);
        await db.OpenAsync();
        await using var cmd = db.CreateCommand();
        cmd.CommandText = statement;
        await cmd.ExecuteNonQueryAsync();
    }
    private static async Task<long> Rows(string connection)
    {
        await using var db = new MySqlConnection(connection);
        await db.OpenAsync();
        await using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT COUNT(*) FROM ContactAdmissionNonce";
        return Convert.ToInt64(await cmd.ExecuteScalarAsync());
    }
}
