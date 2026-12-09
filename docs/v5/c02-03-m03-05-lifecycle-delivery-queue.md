# C02-03.M03.05 — isolated durable lifecycle delivery queue (DEV)

## Scope and boundaries

This delivery implements the "worker/proveedor/cola o integracion cuando aplique" criterion of PLAN_MAESTRO row 378 only as an **isolated, durable queue and worker lease boundary** over the already certified C02-03.M03.04 lifecycle receipts. It does NOT wire a production worker, commercial provider, AppDbContext, Empresa, DI, HTTP endpoint, IAM grant, background timer, payment, DNS, QA or PROD integration. The platform must not treat this as a live commercial activation or as proof of signed-JWT authorization. The queue cannot forge a lifecycle mutation: source rows must already exist as immutable committed receipts.

## Persistence and causal contract

- Source: V44C0203LifecycleReceipt primary audit and unique (TenantId, ResultRevision) from M03.04. CaptureCommittedAsync reads only the specified tenant's committed rows and writes an InnoDB outbox with a restrict foreign key; duplicate capture is idempotent and does not reset attempts, leases, completed acknowledgments or dead letters.
- Scope: MySQL 8.4.13 loopback, ephemeral schema c0203_m0304_<32-hex>, Oracle MySql.Data. No commercial database or connection string can pass the guard. Only positive integer tenant IDs. No raw payload, JWT, tenant secret or provider exception stored.
- Worker boundary: TryLeaseAsync claims one due row with FOR UPDATE, a fresh opaque fencing token and a 30-second lease. It orders revisions within a tenant, returns the committed target state, and has explicit false flags for authorization/grants/JWT. Concurrent claims cannot lease the same row simultaneously.
- Completion: TryAckAsync writes AckUtc only with the current unexpired token and the same tenant/revision; old tokens, cross-tenant calls and replayed acknowledgments are rejected.
- Partial failure: TryFailAsync safely releases the lease with a bounded retry delay (0..300 seconds). After the fourth failed attempt the row is quarantined durably in DeadLetterUtc. Retrying CaptureCommittedAsync does not revive it. No automatic provider calls are made.
- Privacy: no provider error string, PII or credentials are persisted or emitted; only source audit hashes are retained with SQL constraints.
- Isolation: any error returns fail-closed false/null rather than claiming a provider delivery occurred. Cancellation propagates; no background work or commercial side effect is launched.

## Verification and rollback

- A0: isolated Domain -> Infrastructure consumer boundary; no new packages, production API, provider, configuration, migrations, frontend or DI.
- A1: xUnit Category=Integration on real ephemeral MySQL, same source lifecycle store, two independent tenants A/B and committed receipts; idempotent capture, retry and no delivery to another tenant.
- A2: stale/mismatched fencing tokens, wrong tenant, untrusted DB DSN and closed-lease rejection. No live JWT test is claimed; JWT/provider integration requires separate authorization and coverage.
- A3: real InnoDB receipts and restrict FK, concurrent claim, failure retry, bounded dead letter and no source changes during delivery.
- A4: verify exact-SHA Scope Lock, V5, backend Release, Oracle MySQL integration and proportional security/ERP CI. The test must pass individually and the full relevant suite must remain green; do not count skipped/running as passing.
- A5: mandatory different Task author/reviewer with actual A0-A4 and BITACORA/readback. Until then, retain row 378 VALIDANDO. No phase-level or live tenant activation certification.
- Rollback: ordinary git revert of the single changeset; the test drops only its generated ephemeral schema. Existing commercial schema and previous certified row 377 remain intact.
