using MySqlConnector;
using Solqaryn.Application.AutomationV5;
using Boundary = Solqaryn.Application.AutomationV5.C0604PortalWorkDispatchBoundary;
using Solqaryn.Infrastructure.AutomationV5;
using Xunit;
using Queue = Solqaryn.Infrastructure.AutomationV5.C0604IsolatedMySqlDurableQueue;

namespace Solqaryn.Tests.Integration;

public sealed class C0604DurableMySqlQueueIntegrationTests
{
    [Fact]
    [Trait("Category", "Integration")]
    public async Task InnoDbTenantIsolationAtomicIdempotencyLeasesAndDeadLetter()
    {
        // Only the dedicated isolated GitHub 8.4 lane sets this connection.
        // A generic lane without it cannot claim a real DB integration pass.
        var connectionString = Environment.GetEnvironmentVariable("C0604_MYSQL84_TEST");
        if (string.IsNullOrWhiteSpace(connectionString)) return;

        const string table = "v22_c0604_portal_work";
        const string quotaTable = "v22_c0604_portal_quota_scope";
        await using var admin = new MySqlConnection(connectionString);
        await admin.OpenAsync();
        await using (var create = admin.CreateCommand())
        {
            create.CommandText = $"""
                CREATE TABLE IF NOT EXISTS {table} (
                  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                  tenant_id INT NOT NULL,
                  customer_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                  resource_id VARCHAR(128) NOT NULL,
                  operation VARCHAR(64) NOT NULL,
                  idempotency_key VARCHAR(64) NOT NULL,
                  idempotency_key_digest BINARY(32) NOT NULL,
                  resource_version BIGINT NOT NULL,
                  state VARCHAR(8) NOT NULL,
                  attempts INT NOT NULL DEFAULT 0,
                  leased_by VARCHAR(64) NULL,
                  lease_until_utc DATETIME(6) NULL,
                  next_attempt_utc DATETIME(6) NULL,
                  UNIQUE KEY uq_customer_operation_idempotency (tenant_id,customer_id,operation,idempotency_key_digest),
                  KEY ix_scope_active (tenant_id,operation,state,id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
                """;
            await create.ExecuteNonQueryAsync();
        }
        try
        {
            await using (var createQuota = admin.CreateCommand())
            {
                createQuota.CommandText = $"""
                    CREATE TABLE IF NOT EXISTS {quotaTable} (
                      tenant_id INT NOT NULL,
                      operation VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                      PRIMARY KEY (tenant_id,operation)
                    ) ENGINE=InnoDB;
                    """;
                await createQuota.ExecuteNonQueryAsync();
            }
            await using (var clear = admin.CreateCommand())
            {
                clear.CommandText = $"DELETE FROM {table}";
                await clear.ExecuteNonQueryAsync();
                clear.CommandText = $"DELETE FROM {quotaTable}";
                await clear.ExecuteNonQueryAsync();
            }
            var queue = new Queue(() => new MySqlConnection(connectionString), (_, _) => 16);
            var now = new DateTime(2026, 11, 20, 12, 0, 0, DateTimeKind.Utc);
            Assert.Equal(Queue.Reservation.Rejected,
                await queue.ReserveAsync(0, "actor_default", "customer_A", "customer-preference-sync", "request_0001", 1));
            Assert.Equal(Queue.Reservation.Rejected,
                await queue.ReserveAsync(11, "actor_default", "customer_A", "transfer-funds", "request_0001", 1));
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(11, "actor_default", "customer_A", "customer-preference-sync", "request_0001", 3));
            Assert.Equal(Queue.Reservation.Duplicate,
                await queue.ReserveAsync(11, "actor_default", "customer_A", "customer-preference-sync", "request_0001", 3));
            // R2 regression: case aliases share the canonical reservation digest.
            // It is NOT the same exact idempotency key and must fail closed.
            Assert.Equal(Queue.Reservation.Conflict,
                await queue.ReserveAsync(11, "actor_default", "customer_A", "customer-preference-sync", "REQUEST_0001", 3));
            Assert.Equal(Queue.Reservation.Conflict,
                await queue.ReserveAsync(11, "actor_default", "customer_B", "customer-preference-sync", "request_0001", 3));
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(12, "actor_default", "customer_B", "customer-preference-sync", "request_0001", 3));

            Assert.Null(await queue.TryLeaseAsync(13, "actor_default", "worker_13", now, 1, 2));
            var first = await queue.TryLeaseAsync(11, "actor_default", "worker_A", now, 1, 2);
            Assert.NotNull(first);
            Assert.Equal("customer_A", first!.ResourceId);
            Assert.Equal(1, first.Attempt);
            Assert.Null(await queue.TryLeaseAsync(11, "actor_default", "worker_B", now, 1, 2));
            Assert.False(await queue.SettleAsync(12, "actor_default", first.Id, "worker_A", first.Attempt, now, true, 2));
            Assert.False(await queue.SettleAsync(11, "actor_default", first.Id, "worker_B", first.Attempt, now, true, 2));
            // The fixture uses a case-insensitive collation. Worker identities
            // must still match the original lease byte-for-byte, not by SQL collation.
            Assert.False(await queue.SettleAsync(11, "actor_default", first.Id, "WORKER_A", first.Attempt, now, true, 2));

            Assert.True(await queue.SettleAsync(11, "actor_default", first.Id, "worker_A", first.Attempt, now, false, 2));
            var retry = await queue.TryLeaseAsync(11, "actor_default", "worker_B", now.AddSeconds(1), 1, 2);
            Assert.NotNull(retry);
            Assert.Equal(first.Id, retry!.Id);
            Assert.Equal(2, retry.Attempt);
            Assert.True(await queue.SettleAsync(11, "actor_default", retry.Id, "worker_B", retry.Attempt, now.AddSeconds(2), false, 2));
            Assert.Null(await queue.TryLeaseAsync(11, "actor_default", "worker_C", now.AddMinutes(2), 1, 2));

            var otherTenant = await queue.TryLeaseAsync(12, "actor_default", "worker_C", now, 1, 2);
            Assert.NotNull(otherTenant);
            Assert.True(await queue.SettleAsync(12, "actor_default", otherTenant!.Id, "worker_C", otherTenant!.Attempt, now, true, 2));
            Assert.Null(await queue.TryLeaseAsync(12, "actor_default", "worker_D", now.AddMinutes(5), 1, 2));

            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(14, "actor_default", "customer_C", "customer-reservation-confirmation", "request_0002", 4));
            var leased = await queue.TryLeaseAsync(14, "actor_default", "worker_D", now, 1, 2);
            Assert.NotNull(leased);
            var reclaimed = await queue.TryLeaseAsync(14, "actor_default", "worker_E", now.AddMinutes(2), 1, 2);
            Assert.NotNull(reclaimed);
            Assert.Equal(leased!.Id, reclaimed!.Id);
            Assert.False(await queue.SettleAsync(14, "actor_default", leased.Id, "worker_D", leased.Attempt, now.AddMinutes(2), true, 2));
            Assert.True(await queue.SettleAsync(14, "actor_default", reclaimed.Id, "worker_E", reclaimed.Attempt, now.AddMinutes(2), true, 2));

            // Regression: a worker that crashes after its final lease leaves no ACK.
            // A later worker must mark the expired attempt DEAD, never deliver twice.
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(15, "actor_default", "customer_D", "customer-preference-sync", "request_0003", 1));
            var abandoned = await queue.TryLeaseAsync(15, "actor_default", "worker_crashed", now, 1, 1);
            Assert.NotNull(abandoned);
            Assert.Equal(1, abandoned!.Attempt);
            Assert.Null(await queue.TryLeaseAsync(16, "actor_default", "foreign_worker", now.AddMinutes(2), 1, 1));
            Assert.Null(await queue.TryLeaseAsync(15, "actor_default", "worker_after_crash", now.AddMinutes(2), 1, 1));
            Assert.False(await queue.SettleAsync(15, "actor_default", abandoned.Id, "worker_crashed", abandoned.Attempt, now.AddMinutes(2), true, 1));

            // Regression P2: a process may reuse the same workerId after a crash.
            // A stale ACK from its first lease must never settle its later lease.
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(17, "actor_default", "customer_E", "customer-preference-sync", "request_0004", 5));
            var firstLease = await queue.TryLeaseAsync(17, "actor_default", "worker_shared", now, 1, 2);
            Assert.NotNull(firstLease);
            Assert.Equal(1, firstLease!.Attempt);
            var secondLease = await queue.TryLeaseAsync(17, "actor_default", "worker_shared", now.AddMinutes(2), 1, 2);
            Assert.NotNull(secondLease);
            Assert.Equal(firstLease!.Id, secondLease!.Id);
            Assert.Equal(2, secondLease!.Attempt);
            Assert.False(await queue.SettleAsync(17, "actor_default", firstLease!.Id, "worker_shared",
                firstLease.Attempt, now.AddMinutes(2), true, 2));
            Assert.True(await queue.SettleAsync(17, "actor_default", secondLease!.Id, "worker_shared",
                secondLease.Attempt, now.AddMinutes(2), true, 2));

            // Retry policy reduction: pending work at the new limit must reach
            // DEAD, not disappear from the lease selector forever. Keep other
            // tenants and an unexpired lease untouched.
            foreach (var tenant in new[] { 18, 19 })
            {
                Assert.Equal(Queue.Reservation.Stored,
                    await queue.ReserveAsync(tenant, "actor_default", "customer_retry", "customer-preference-sync", "request_retry", 1));
                var attempted = await queue.TryLeaseAsync(tenant, "actor_default", "worker_retry", now, 1, 2);
                Assert.NotNull(attempted);
                Assert.True(await queue.SettleAsync(tenant, "actor_default", attempted!.Id, "worker_retry",
                    attempted.Attempt, now, false, 2));
            }
            Assert.Null(await queue.TryLeaseAsync(18, "actor_default", "worker_reduced", now.AddSeconds(1), 1, 1));
            Assert.Null(await queue.TryLeaseAsync(18, "actor_default", "worker_raised", now.AddSeconds(2), 1, 2));

            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(20, "actor_default", "customer_active", "customer-preference-sync", "request_active", 1));
            var active = await queue.TryLeaseAsync(20, "actor_default", "worker_active", now, 1, 2);
            Assert.NotNull(active);
            Assert.Null(await queue.TryLeaseAsync(20, "actor_default", "worker_reduced", now.AddSeconds(1), 1, 1));

            // A policy reduction must not strand an active SECOND attempt.
            // Both ACK and NACK must settle the exact still-valid lease; a
            // stale first-attempt settlement remains denied by the SQL CAS.
            foreach (var tenant in new[] { 21, 22 })
            {
                Assert.Equal(Queue.Reservation.Stored,
                    await queue.ReserveAsync(tenant, "actor_default", "customer_reduce_active",
                        "customer-preference-sync", "request_reduce", 1));
                var original = await queue.TryLeaseAsync(tenant, "actor_default", "worker_reduce", now, 1, 2);
                Assert.NotNull(original);
                Assert.True(await queue.SettleAsync(tenant, "actor_default", original!.Id, "worker_reduce",
                    original.Attempt, now, false, 2));
                var second = await queue.TryLeaseAsync(tenant, "actor_default", "worker_reduce", now.AddSeconds(1), 1, 2);
                Assert.NotNull(second);
                Assert.Equal(original.Id, second!.Id);
                Assert.Equal(2, second.Attempt);
                Assert.Null(await queue.TryLeaseAsync(tenant, "actor_default", "worker_reduced",
                    now.AddSeconds(2), 1, 1));
                Assert.False(await queue.SettleAsync(tenant, "actor_default", second.Id, "worker_reduce",
                    original.Attempt, now.AddSeconds(2), true, 1));
                Assert.True(await queue.SettleAsync(tenant, "actor_default", second.Id, "worker_reduce",
                    second.Attempt, now.AddSeconds(2), tenant == 21, 1));
                Assert.Null(await queue.TryLeaseAsync(tenant, "actor_default", "worker_after",
                    now.AddMinutes(2), 1, 2));
            }

            var snapshot = new List<(int Tenant, string State, int Attempts)>();
            await using (var inspect = admin.CreateCommand())
            {
                inspect.CommandText = $"SELECT tenant_id,state,attempts FROM {table} ORDER BY tenant_id";
                await using var reader = await inspect.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                    snapshot.Add((reader.GetInt32(0), reader.GetString(1), reader.GetInt32(2)));
            }
            Assert.Contains(snapshot, x => x == (11, "DEAD", 2));
            Assert.Contains(snapshot, x => x == (12, "DONE", 1));
            Assert.Contains(snapshot, x => x == (14, "DONE", 2));
            Assert.Contains(snapshot, x => x == (15, "DEAD", 1));
            Assert.Contains(snapshot, x => x == (17, "DONE", 2));
            Assert.Contains(snapshot, x => x == (18, "DEAD", 1));
            Assert.Contains(snapshot, x => x == (19, "PENDING", 1));
            Assert.Contains(snapshot, x => x == (20, "LEASED", 1));
            Assert.Contains(snapshot, x => x == (21, "DONE", 2));
            Assert.Contains(snapshot, x => x == (22, "DEAD", 2));
            Assert.Equal(10, snapshot.Count);
            Assert.True(await queue.SettleAsync(20, "actor_default", active!.Id, "worker_active", active.Attempt,
                now.AddSeconds(2), true, 1));

            // D01 / IDX10: one tenant may contain different authenticated customers.
            // The same key can be used independently by another customer or operation.
            const string sync = "customer-preference-sync";
            const string confirm = "customer-reservation-confirmation";
            const string request = "request_scope_01";
            Assert.Equal(Queue.Reservation.Rejected,
                await queue.ReserveAsync(31, null, "resource_31", sync, request, 1));
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(31, "actor_A1", "resource_31", sync, request, 1));
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(31, "actor_A2", "resource_31", sync, request, 1));
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(31, "actor_A1", "resource_31", confirm, request, 1));
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(32, "actor_A1", "resource_31", sync, request, 1));
            Assert.Equal(Queue.Reservation.Duplicate,
                await queue.ReserveAsync(31, "actor_A1", "resource_31", sync, request, 1));
            Assert.Equal(Queue.Reservation.Conflict,
                await queue.ReserveAsync(31, "actor_A1", "resource_31", sync, request, 2));
            Assert.Equal(Queue.Reservation.Conflict,
                await queue.ReserveAsync(31, "actor_A1", "resource_other", sync, request, 1));
            Assert.Equal(Queue.Reservation.Conflict,
                await queue.ReserveAsync(31, "actor_A1", "resource_31", sync, "REQUEST_SCOPE_01", 1));

            Assert.Null(await queue.TryLeaseAsync(31, "actor_a1", "worker_scope", now, 1, 2));
            var a1 = await queue.TryLeaseAsync(31, "actor_A1", "worker_scope", now, 1, 2);
            var a2 = await queue.TryLeaseAsync(31, "actor_A2", "worker_scope", now, 1, 2);
            var b1 = await queue.TryLeaseAsync(32, "actor_A1", "worker_scope", now, 1, 2);
            Assert.NotNull(a1);
            Assert.NotNull(a2);
            Assert.NotNull(b1);
            Assert.Equal("actor_A1", a1!.CustomerId);
            Assert.Equal("actor_A2", a2!.CustomerId);
            Assert.NotEqual(a1.Id, a2.Id);
            Assert.NotEqual(a1.Id, b1!.Id);
            Assert.False(await queue.SettleAsync(31, "actor_A2", a1.Id, "worker_scope", a1.Attempt, now, true, 2));
            Assert.False(await queue.SettleAsync(32, "actor_A1", a1.Id, "worker_scope", a1.Attempt, now, true, 2));
            Assert.False(await queue.SettleAsync(31, "actor_a1", a1.Id, "worker_scope", a1.Attempt, now, true, 2));
            Assert.True(await queue.SettleAsync(31, "actor_A1", a1.Id, "worker_scope", a1.Attempt, now, true, 2));

            var nextA1 = await queue.TryLeaseAsync(31, "actor_A1", "worker_scope", now, 1, 1);
            Assert.NotNull(nextA1);
            Assert.Equal(confirm, nextA1!.Operation);
            Assert.Null(await queue.TryLeaseAsync(31, "actor_A1", "worker_scope", now.AddMinutes(2), 1, 1));
            // Exhausting A1's expired work must not dead-letter A2 or B1.
            var nextA2 = await queue.TryLeaseAsync(31, "actor_A2", "worker_scope", now.AddMinutes(2), 1, 2);
            var nextB1 = await queue.TryLeaseAsync(32, "actor_A1", "worker_scope", now.AddMinutes(2), 1, 2);
            Assert.NotNull(nextA2);
            Assert.NotNull(nextB1);
            Assert.Equal(a2.Id, nextA2!.Id);
            Assert.Equal(b1.Id, nextB1!.Id);
            Assert.Equal(2, nextA2.Attempt);
            Assert.Equal(2, nextB1.Attempt);
            Assert.True(await queue.SettleAsync(31, "actor_A2", nextA2.Id, "worker_scope", nextA2.Attempt, now.AddMinutes(2), true, 2));
            Assert.True(await queue.SettleAsync(32, "actor_A1", nextB1.Id, "worker_scope", nextB1.Attempt, now.AddMinutes(2), true, 2));
            await using (var inspectScope = admin.CreateCommand())
            {
                inspectScope.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id IN (31,32) AND ((state='DONE' AND attempts IN (1,2)) OR (state='DEAD' AND attempts=1))";
                Assert.Equal(4L, Convert.ToInt64(await inspectScope.ExecuteScalarAsync()));
                inspectScope.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=31 AND customer_id='actor_A1' AND operation='customer-reservation-confirmation' AND state='DEAD'";
                Assert.Equal(1L, Convert.ToInt64(await inspectScope.ExecuteScalarAsync()));
            }

            // D07: no immediate NACK redelivery; delay doubles and survives a new queue instance.
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(41, "actor_A1", "resource_retry", sync, request, 1));
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(41, "actor_A2", "resource_retry", sync, request, 1));
            var n1 = await queue.TryLeaseAsync(41, "actor_A1", "worker_retry", now, 1, 3);
            Assert.NotNull(n1);
            Assert.True(await queue.SettleAsync(41, "actor_A1", n1!.Id, "worker_retry", n1.Attempt, now, false, 3));
            var restarted = new Queue(() => new MySqlConnection(connectionString), (_, _) => 16);
            Assert.Null(await restarted.TryLeaseAsync(41, "actor_A1", "worker_retry", now, 1, 3));
            var independent = await restarted.TryLeaseAsync(41, "actor_A2", "worker_retry", now, 1, 3);
            Assert.NotNull(independent);
            Assert.True(await restarted.SettleAsync(41, "actor_A2", independent!.Id, "worker_retry", independent.Attempt, now, true, 3));
            var n2 = await restarted.TryLeaseAsync(41, "actor_A1", "worker_retry", now.AddSeconds(1), 1, 3);
            Assert.NotNull(n2);
            Assert.Equal(n1.Id, n2!.Id);
            Assert.Equal(2, n2.Attempt);
            Assert.True(await restarted.SettleAsync(41, "actor_A1", n2.Id, "worker_retry", n2.Attempt, now.AddSeconds(1), false, 3));
            Assert.Null(await queue.TryLeaseAsync(41, "actor_A1", "worker_retry", now.AddSeconds(2), 1, 3));
            var n3 = await queue.TryLeaseAsync(41, "actor_A1", "worker_retry", now.AddSeconds(3), 1, 3);
            Assert.NotNull(n3);
            Assert.Equal(3, n3!.Attempt);
            Assert.True(await queue.SettleAsync(41, "actor_A1", n3.Id, "worker_retry", n3.Attempt, now.AddSeconds(3), true, 3));

            // A crashed worker's expired lease respects the persisted retry delay.
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(42, "actor_A1", "resource_stale", sync, request, 1));
            var stale = await queue.TryLeaseAsync(42, "actor_A1", "worker_retry", now, 1, 2);
            Assert.NotNull(stale);
            Assert.Null(await restarted.TryLeaseAsync(42, "actor_A1", "worker_retry", now.AddMinutes(1), 1, 2));
            var afterDelay = await restarted.TryLeaseAsync(42, "actor_A1", "worker_retry", now.AddMinutes(1).AddSeconds(1), 1, 2);
            Assert.NotNull(afterDelay);
            Assert.Equal(stale!.Id, afterDelay!.Id);
            Assert.Equal(2, afterDelay.Attempt);
            Assert.False(await restarted.SettleAsync(42, "actor_A1", stale.Id, "worker_retry", stale.Attempt, now.AddMinutes(1).AddSeconds(1), true, 2));
            Assert.True(await restarted.SettleAsync(42, "actor_A1", afterDelay.Id, "worker_retry", afterDelay.Attempt, now.AddMinutes(1).AddSeconds(1), true, 2));

            // D08: concurrent independent connections cannot overfill a tenant/
            // operation bucket, even when they belong to distinct customers.
            var bounded = new Queue(() => new MySqlConnection(connectionString), (_, _) => 1);
            var boundedPeer = new Queue(() => new MySqlConnection(connectionString), (_, _) => 1);
            var reservations = await Task.WhenAll(
                bounded.ReserveAsync(51, "actor_A1", "resource_A1", sync, request, 1),
                boundedPeer.ReserveAsync(51, "actor_A2", "resource_A2", sync, request, 1));
            Assert.Single(reservations, x => x == Queue.Reservation.Stored);
            Assert.Single(reservations, x => x == Queue.Reservation.CapacityExceeded);
            var firstWon = reservations[0] == Queue.Reservation.Stored;
            var winner = firstWon ? "actor_A1" : "actor_A2";
            var loser = firstWon ? "actor_A2" : "actor_A1";
            var winningResource = firstWon ? "resource_A1" : "resource_A2";
            var losingResource = firstWon ? "resource_A2" : "resource_A1";
            Assert.Equal(Queue.Reservation.Duplicate,
                await boundedPeer.ReserveAsync(51, winner, winningResource, sync, request, 1));
            Assert.Equal(Queue.Reservation.Conflict,
                await boundedPeer.ReserveAsync(51, winner, winningResource, sync, request, 2));
            Assert.Equal(Queue.Reservation.Stored,
                await bounded.ReserveAsync(51, loser, losingResource, confirm, request, 1));
            Assert.Equal(Queue.Reservation.Stored,
                await bounded.ReserveAsync(52, loser, losingResource, sync, request, 1));
            var winnerWork = await bounded.TryLeaseAsync(51, winner, "worker_quota", now, 1, 1);
            Assert.NotNull(winnerWork);
            Assert.Equal(sync, winnerWork!.Operation);
            Assert.Equal(Queue.Reservation.CapacityExceeded,
                await boundedPeer.ReserveAsync(51, loser, losingResource, sync, request, 1));
            Assert.True(await bounded.SettleAsync(51, winner, winnerWork.Id, "worker_quota",
                winnerWork.Attempt, now, true, 1));
            Assert.Equal(Queue.Reservation.Stored,
                await boundedPeer.ReserveAsync(51, loser, losingResource, sync, request, 1));
            // Capacity rejection must not leave a durable idempotency reservation.
            Assert.Equal(Queue.Reservation.Duplicate,
                await bounded.ReserveAsync(51, loser, losingResource, sync, request, 1));
            await using (var inspectQuota = admin.CreateCommand())
            {
                inspectQuota.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=51 AND operation='customer-preference-sync' AND state IN ('PENDING','LEASED')";
                Assert.Equal(1L, Convert.ToInt64(await inspectQuota.ExecuteScalarAsync()));
                inspectQuota.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=51 AND operation='customer-preference-sync'";
                Assert.Equal(2L, Convert.ToInt64(await inspectQuota.ExecuteScalarAsync()));
            }
            var disabled = new Queue(() => throw new InvalidOperationException("No DB access on missing capacity policy"), (_, _) => 0);
            Assert.Equal(Queue.Reservation.Rejected,
                await disabled.ReserveAsync(53, "actor_A1", "resource_53", sync, request, 1));

            // R2: exercise a real non-binary customer collation in the ephemeral
            // fixture. SQL equality must not turn another customer into the owner.
            await using (var drift = admin.CreateCommand())
            {
                drift.CommandText = $"ALTER TABLE {table} MODIFY customer_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL";
                await drift.ExecuteNonQueryAsync();
            }
            const string exactCustomer = "actor_CaseExact";
            const string aliasCustomer = "actor_caseexact";
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(61, exactCustomer, "resource_case", sync, request, 1));
            Assert.Equal(Queue.Reservation.Conflict,
                await queue.ReserveAsync(61, aliasCustomer, "resource_case", sync, request, 1));
            Assert.Equal(Queue.Reservation.Duplicate,
                await queue.ReserveAsync(61, exactCustomer, "resource_case", sync, request, 1));
            Assert.Null(await queue.TryLeaseAsync(61, aliasCustomer, "worker_case", now, 1, 2));
            var caseLease = await queue.TryLeaseAsync(61, exactCustomer, "worker_case", now, 1, 2);
            Assert.NotNull(caseLease);
            Assert.Equal(exactCustomer, caseLease!.CustomerId);
            Assert.False(await queue.SettleAsync(61, aliasCustomer, caseLease.Id,
                "worker_case", caseLease.Attempt, now, true, 2));
            // The alias also cannot dead-letter the exact owner's expired lease.
            Assert.Null(await queue.TryLeaseAsync(61, aliasCustomer, "worker_case", now.AddMinutes(2), 1, 1));
            var caseRetry = await queue.TryLeaseAsync(61, exactCustomer, "worker_case", now.AddMinutes(2), 1, 2);
            Assert.NotNull(caseRetry);
            Assert.Equal(caseLease.Id, caseRetry!.Id);
            Assert.Equal(2, caseRetry.Attempt);
            Assert.True(await queue.SettleAsync(61, exactCustomer, caseRetry.Id,
                "worker_case", caseRetry.Attempt, now.AddMinutes(2), true, 2));

            // Exercise the actual Application-to-Infrastructure reservation port
            // with two isolated tenant scopes and a server-supplied capacity of one.
            var bridgeStore = new Queue(() => new MySqlConnection(connectionString), (_, _) => 1);
            IC0604PortalWorkQueue bridgeA = new C0604IsolatedMySqlPortalWorkQueue(bridgeStore, 62, "actor_bridge_A", "resource_bridge_A", sync, 1);
            IC0604PortalWorkQueue bridgeB = new C0604IsolatedMySqlPortalWorkQueue(bridgeStore, 63, "actor_bridge_B", "resource_bridge_B", sync, 1);
            IC0604PortalWorkQueue sameTenantOtherCustomer = new C0604IsolatedMySqlPortalWorkQueue(
                bridgeStore, 62, "actor_bridge_other", "resource_other", sync, 1);
            var command = new Boundary.Command("resource_bridge_A", "customer-preference-sync", "bridge_0001", 1);
            Assert.Equal(C0604PortalWorkReservation.Stored, await bridgeA.EnqueueAsync(command, default));
            Assert.Equal(C0604PortalWorkReservation.Duplicate, await bridgeA.EnqueueAsync(command, default));
            // A different version, resource or operation must not reach the durable store.
            Assert.Equal(C0604PortalWorkReservation.Rejected,
                await bridgeA.EnqueueAsync(command with { ExpectedVersion = 2 }, default));
            Assert.Equal(C0604PortalWorkReservation.Rejected,
                await bridgeA.EnqueueAsync(command with { ResourceId = "resource_other", IdempotencyKey = "bridge_0002" }, default));
            Assert.Equal(C0604PortalWorkReservation.Rejected,
                await bridgeA.EnqueueAsync(command with { Operation = confirm, IdempotencyKey = "bridge_0003" }, default));
            // A separate genuine server decision for version 2 still preserves store conflict semantics.
            IC0604PortalWorkQueue bridgeARevision2 = new C0604IsolatedMySqlPortalWorkQueue(
                bridgeStore, 62, "actor_bridge_A", "resource_bridge_A", sync, 2);
            Assert.Equal(C0604PortalWorkReservation.Conflict,
                await bridgeARevision2.EnqueueAsync(command with { ExpectedVersion = 2 }, default));
            Assert.Equal(C0604PortalWorkReservation.CapacityExceeded,
                await sameTenantOtherCustomer.EnqueueAsync(command with { ResourceId = "resource_other" }, default));
            Assert.Equal(C0604PortalWorkReservation.Rejected,
                await bridgeA.EnqueueAsync(command with { Operation = "not-allowed" }, default));
            Assert.Equal(C0604PortalWorkReservation.Stored,
                await bridgeB.EnqueueAsync(command with { ResourceId = "resource_bridge_B" }, default));
            await using (var inspectBinding = admin.CreateCommand())
            {
                inspectBinding.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=62 AND customer_id='actor_bridge_A'";
                Assert.Equal(1L, Convert.ToInt64(await inspectBinding.ExecuteScalarAsync()));
            }
            Assert.Null(await bridgeStore.TryLeaseAsync(62, "actor_bridge_other", "worker_bridge", now, 1, 2));
            var bridgeLeaseA = await bridgeStore.TryLeaseAsync(62, "actor_bridge_A", "worker_bridge", now, 1, 2);
            var bridgeLeaseB = await bridgeStore.TryLeaseAsync(63, "actor_bridge_B", "worker_bridge", now, 1, 2);
            Assert.NotNull(bridgeLeaseA);
            Assert.NotNull(bridgeLeaseB);
            Assert.Equal("resource_bridge_A", bridgeLeaseA!.ResourceId);
            Assert.Equal("resource_bridge_B", bridgeLeaseB!.ResourceId);
            Assert.False(await bridgeStore.SettleAsync(63, "actor_bridge_B", bridgeLeaseA.Id,
                "worker_bridge", bridgeLeaseA.Attempt, now, true, 2));
            Assert.True(await bridgeStore.SettleAsync(62, "actor_bridge_A", bridgeLeaseA.Id,
                "worker_bridge", bridgeLeaseA.Attempt, now, true, 2));
            Assert.True(await bridgeStore.SettleAsync(63, "actor_bridge_B", bridgeLeaseB.Id,
                "worker_bridge", bridgeLeaseB.Attempt, now, true, 2));

            // R1: the exact durable queue must refuse schema drift before DML.
            // This DDL is limited to the already isolated MySQL CI fixture.
            async Task ChangeFixtureAsync(string sql)
            {
                await using var change = admin.CreateCommand();
                change.CommandText = sql;
                await change.ExecuteNonQueryAsync();
            }

            async Task<long> GuardRowsAsync()
            {
                await using var count = admin.CreateCommand();
                count.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=64";
                return Convert.ToInt64(await count.ExecuteScalarAsync());
            }

            async Task AssertGuardRejectsReservationAsync()
            {
                await Assert.ThrowsAsync<InvalidOperationException>(() =>
                    queue.ReserveAsync(64, "actor_guard", "resource_guard", sync, "guard_0001", 1));
                Assert.Equal(0L, await GuardRowsAsync());
            }

            await ChangeFixtureAsync($"ALTER TABLE {quotaTable} ENGINE=MyISAM");
            await AssertGuardRejectsReservationAsync();
            await ChangeFixtureAsync($"ALTER TABLE {quotaTable} ENGINE=InnoDB");

            await ChangeFixtureAsync($"ALTER TABLE {quotaTable} DROP PRIMARY KEY");
            await AssertGuardRejectsReservationAsync();
            await ChangeFixtureAsync($"ALTER TABLE {quotaTable} ADD PRIMARY KEY (tenant_id,operation)");

            await ChangeFixtureAsync($"ALTER TABLE {table} DROP INDEX uq_customer_operation_idempotency");
            await AssertGuardRejectsReservationAsync();
            await ChangeFixtureAsync($"ALTER TABLE {table} ADD UNIQUE KEY uq_customer_operation_idempotency (tenant_id,customer_id,operation,idempotency_key_digest)");

            await ChangeFixtureAsync($"CREATE TRIGGER v22_c0604_guard_rewrite BEFORE INSERT ON {table} FOR EACH ROW SET NEW.resource_version=NEW.resource_version+1");
            await AssertGuardRejectsReservationAsync();
            await ChangeFixtureAsync("DROP TRIGGER v22_c0604_guard_rewrite");

            // The lease and settlement paths must apply the same guard, not only Reserve.
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(64, "actor_guard", "resource_guard", sync, "guard_0001", 1));
            var guardLease = await queue.TryLeaseAsync(64, "actor_guard", "worker_guard", now, 1, 2);
            Assert.NotNull(guardLease);
            await ChangeFixtureAsync($"ALTER TABLE {table} ENGINE=MyISAM");
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                queue.ReserveAsync(65, "actor_guard", "resource_guard", sync, "guard_0002", 1));
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                queue.TryLeaseAsync(64, "actor_guard", "worker_guard", now.AddMinutes(2), 1, 2));
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                queue.SettleAsync(64, "actor_guard", guardLease!.Id, "worker_guard", guardLease.Attempt, now, true, 2));
            await ChangeFixtureAsync($"ALTER TABLE {table} ENGINE=InnoDB");
            Assert.Equal(1L, await GuardRowsAsync());
            Assert.True(await queue.SettleAsync(64, "actor_guard", guardLease!.Id,
                "worker_guard", guardLease.Attempt, now, true, 2));
            Assert.Equal(Queue.Reservation.Duplicate,
                await queue.ReserveAsync(64, "actor_guard", "resource_guard", sync, "guard_0001", 1));

            // Corrupt only the isolated fixture. No malformed persisted payload
            // may escape as a leased job; failure rolls back any prior mutation.
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(66, "actor_fence", "resource_fence", sync, "fence_0001", 1));
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(67, "actor_fence", "resource_fence", sync, "fence_0001", 1));
            var mutations = new (string Damage, string Restore)[]
            {
                ("operation='transfer-funds'", "operation='customer-preference-sync'"),
                ("resource_id='invalid space'", "resource_id='resource_fence'"),
                ("resource_version=0", "resource_version=1"),
                ("idempotency_key='short'", "idempotency_key='fence_0001'"),
                ("idempotency_key_digest=UNHEX(REPEAT('00',32))",
                    "idempotency_key_digest=UNHEX(SHA2('FENCE_0001',256))"),
                ("attempts=-1", "attempts=0"),
                ("state='pending'", "state='PENDING'"),
                ("leased_by='unexpected_worker'", "leased_by=NULL")
            };
            foreach (var (damage, restore) in mutations)
            {
                await ChangeFixtureAsync($"UPDATE {table} SET {damage} WHERE tenant_id=66");
                await Assert.ThrowsAsync<InvalidOperationException>(() =>
                    queue.TryLeaseAsync(66, "actor_fence", "worker_fence", now, 1, 2));
                await using (var unchanged = admin.CreateCommand())
                {
                    unchanged.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=66 AND lease_until_utc IS NULL AND next_attempt_utc IS NULL AND CAST(state AS BINARY)<> 'LEASED'";
                    Assert.Equal(1L, Convert.ToInt64(await unchanged.ExecuteScalarAsync()));
                }
                await ChangeFixtureAsync($"UPDATE {table} SET {restore} WHERE tenant_id=66");
            }
            // Exact payload replay must fail closed for corrupt lifecycle metadata.
            var replayMutations = new (string Damage, string Restore)[]
            {
                ("state='pending'", "state='PENDING'"),
                ("attempts=-1", "attempts=0"),
                ("attempts=11", "attempts=0"),
                ("leased_by='unexpected_worker'", "leased_by=NULL"),
                ("state='LEASED'", "state='PENDING'"),
                ("state='DONE'", "state='PENDING'")
            };
            foreach (var (damage, restore) in replayMutations)
            {
                await ChangeFixtureAsync($"UPDATE {table} SET {damage} WHERE tenant_id=66");
                await Assert.ThrowsAsync<InvalidOperationException>(() =>
                    queue.ReserveAsync(66, "actor_fence", "resource_fence", sync, "fence_0001", 1));
                Assert.Equal(Queue.Reservation.Conflict,
                    await queue.ReserveAsync(66, "actor_fence", "other_resource", sync, "fence_0001", 1));
                await ChangeFixtureAsync($"UPDATE {table} SET {restore} WHERE tenant_id=66");
                Assert.Equal(Queue.Reservation.Duplicate,
                    await queue.ReserveAsync(66, "actor_fence", "resource_fence", sync, "fence_0001", 1));
            }
            var other = await queue.TryLeaseAsync(67, "actor_fence", "worker_fence", now, 1, 2);
            Assert.NotNull(other);
            Assert.True(await queue.SettleAsync(67, "actor_fence", other!.Id, "worker_fence", other.Attempt, now, true, 2));
            var valid = await queue.TryLeaseAsync(66, "actor_fence", "worker_fence", now, 1, 2);
            Assert.NotNull(valid);
            Assert.Equal(1, valid!.Attempt);
            // A corrupt envelope must not become DONE or retryable via a live ACK/NACK.
            // Both results and the isolated persistent lease are checked before restoration.
            var settleMutations = new (string Damage, string Restore)[]
            {
                ("operation='transfer-funds'", "operation='customer-preference-sync'"),
                ("resource_id='invalid space'", "resource_id='resource_fence'"),
                ("resource_version=0", "resource_version=1"),
                ("idempotency_key='short'", "idempotency_key='fence_0001'"),
                ("idempotency_key_digest=UNHEX(REPEAT('00',32))",
                    "idempotency_key_digest=UNHEX(SHA2('FENCE_0001',256))")
            };
            foreach (var (damage, restore) in settleMutations)
            {
                await ChangeFixtureAsync($"UPDATE {table} SET {damage} WHERE tenant_id=66");
                Assert.False(await queue.SettleAsync(67, "actor_fence", valid.Id,
                    "worker_fence", valid.Attempt, now, true, 2));
                foreach (var ack in new[] { true, false })
                {
                    await Assert.ThrowsAsync<InvalidOperationException>(() =>
                        queue.SettleAsync(66, "actor_fence", valid.Id, "worker_fence", valid.Attempt, now, ack, 2));
                    await using var unchangedLease = admin.CreateCommand();
                    unchangedLease.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=66 AND CAST(state AS BINARY)='LEASED' AND attempts=1 AND CAST(leased_by AS BINARY)='worker_fence' AND lease_until_utc IS NOT NULL";
                    Assert.Equal(1L, Convert.ToInt64(await unchangedLease.ExecuteScalarAsync()));
                }
                // At the final expired attempt the automatic DEAD transition
                // must reject the same damage instead of hiding it as terminal.
                await Assert.ThrowsAsync<InvalidOperationException>(() =>
                    queue.TryLeaseAsync(66, "actor_fence", "worker_fence", now.AddMinutes(2), 1, 1));
                await using (var unchangedExpiry = admin.CreateCommand())
                {
                    unchangedExpiry.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=66 AND CAST(state AS BINARY)='LEASED' AND attempts=1 AND CAST(leased_by AS BINARY)='worker_fence' AND lease_until_utc IS NOT NULL";
                    Assert.Equal(1L, Convert.ToInt64(await unchangedExpiry.ExecuteScalarAsync()));
                }
                await ChangeFixtureAsync($"UPDATE {table} SET {restore} WHERE tenant_id=66");
            }
            // A reduced retry limit must not turn a corrupt PENDING row into
            // DEAD either. After restoration it must exhaust normally.
            Assert.Equal(Queue.Reservation.Stored,
                await queue.ReserveAsync(68, "actor_fence", "resource_fence", sync, "fence_0001", 1));
            var pending = await queue.TryLeaseAsync(68, "actor_fence", "worker_fence", now, 1, 2);
            Assert.NotNull(pending);
            Assert.True(await queue.SettleAsync(68, "actor_fence", pending!.Id, "worker_fence", pending.Attempt, now, false, 2));
            foreach (var (damage, restore) in settleMutations)
            {
                await ChangeFixtureAsync($"UPDATE {table} SET {damage} WHERE tenant_id=68");
                await Assert.ThrowsAsync<InvalidOperationException>(() =>
                    queue.TryLeaseAsync(68, "actor_fence", "worker_fence", now.AddMinutes(2), 1, 1));
                await using (var unchangedPending = admin.CreateCommand())
                {
                    unchangedPending.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=68 AND CAST(state AS BINARY)='PENDING' AND attempts=1 AND leased_by IS NULL AND lease_until_utc IS NULL";
                    Assert.Equal(1L, Convert.ToInt64(await unchangedPending.ExecuteScalarAsync()));
                }
                await ChangeFixtureAsync($"UPDATE {table} SET {restore} WHERE tenant_id=68");
            }
            // The case-insensitive storage collation must not hide an exhausted
            // lowercase state from validation or normalize it into DEAD.
            await ChangeFixtureAsync($"UPDATE {table} SET state='pending' WHERE tenant_id=68");
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                queue.TryLeaseAsync(68, "actor_fence", "worker_fence", now.AddMinutes(2), 1, 1));
            await using (var alias = admin.CreateCommand())
            {
                alias.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=68 AND CAST(state AS BINARY)='pending' AND attempts=1 AND leased_by IS NULL AND lease_until_utc IS NULL";
                Assert.Equal(1L, Convert.ToInt64(await alias.ExecuteScalarAsync()));
            }
            await ChangeFixtureAsync($"UPDATE {table} SET state='PENDING' WHERE tenant_id=68");
            Assert.Null(await queue.TryLeaseAsync(68, "actor_fence", "worker_fence", now.AddMinutes(2), 1, 1));
            await using (var dead = admin.CreateCommand())
            {
                dead.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=68 AND CAST(state AS BINARY)='DEAD' AND attempts=1 AND leased_by IS NULL AND lease_until_utc IS NULL AND next_attempt_utc IS NULL";
                Assert.Equal(1L, Convert.ToInt64(await dead.ExecuteScalarAsync()));
            }
            await using (var otherScope = admin.CreateCommand())
            {
                otherScope.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=67 AND CAST(state AS BINARY)='DONE' AND attempts=1";
                Assert.Equal(1L, Convert.ToInt64(await otherScope.ExecuteScalarAsync()));
            }
            await ChangeFixtureAsync($"UPDATE {table} SET state='leased' WHERE tenant_id=66");
            Assert.False(await queue.SettleAsync(66, "actor_fence", valid.Id, "worker_fence", valid.Attempt, now, true, 2));
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                queue.TryLeaseAsync(66, "actor_fence", "worker_fence", now.AddMinutes(2), 1, 1));
            await using (var alias = admin.CreateCommand())
            {
                alias.CommandText = $"SELECT COUNT(*) FROM {table} WHERE tenant_id=66 AND CAST(state AS BINARY)='leased' AND attempts=1 AND CAST(leased_by AS BINARY)='worker_fence' AND lease_until_utc IS NOT NULL";
                Assert.Equal(1L, Convert.ToInt64(await alias.ExecuteScalarAsync()));
            }
            await ChangeFixtureAsync($"UPDATE {table} SET state='LEASED' WHERE tenant_id=66");
            Assert.True(await queue.SettleAsync(66, "actor_fence", valid.Id, "worker_fence", valid.Attempt, now, true, 2));
            Assert.Equal(Queue.Reservation.Duplicate,
                await queue.ReserveAsync(66, "actor_fence", "resource_fence", sync, "fence_0001", 1));

        }
        finally
        {
            await using var drop = admin.CreateCommand();
            drop.CommandText = $"DROP TABLE IF EXISTS {table}";
            await drop.ExecuteNonQueryAsync();
            drop.CommandText = $"DROP TABLE IF EXISTS {quotaTable}";
            await drop.ExecuteNonQueryAsync();
        }
    }
}
