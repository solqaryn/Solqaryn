using Solqaryn.Application.AutomationV5;
using Service = Solqaryn.Application.AutomationV5.C0803GymMembershipApplicationService;

namespace Solqaryn.Infrastructure.AutomationV5;

/// <summary>
/// Read-only provider for the disposable MySQL membership rehearsal. Scope is
/// derived from a verified actor, not the caller's tenant or a branch hint.
/// No production DI, commercial entitlement, ERP settlement or access grant.
/// </summary>
public sealed class C0803IsolatedGymMembershipSource(
    IC0803VerifiedGymActorSource actors,
    C0803IsolatedGymMembershipStore store) : IC0803VerifiedGymMembershipSource
{
    private static bool Valid(Service.AuthenticatedContext? context, int tenantId) =>
        context is { FromTrustedServer: true, SignedJwtValidated: true,
            CurrentMembershipAndRbacFromDatabase: true, CurrentTenantResolved: true,
            Actor: { ActorId: > 0, AuthorizedBranchId: > 0, JwtVerified: true,
                SaaSMembershipActive: true, GymPermissionGrantedByServer: true,
                PermissionRevoked: false } actor } &&
        tenantId > 0 && actor.TenantEmpresaId == tenantId;

    public async ValueTask<Service.VerifiedMembership?> ReadCurrentAsync(
        int tenantId, int memberId, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (tenantId <= 0 || memberId <= 0) return null;
        try
        {
            var before = await actors.ReadCurrentAsync(cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            if (!Valid(before, tenantId)) return null;
            var actor = before!.Actor!;
            var snapshot = await store.ReadAsync(actor.TenantEmpresaId, memberId,
                actor.AuthorizedBranchId, cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            if (snapshot is null || snapshot.TenantEmpresaId != actor.TenantEmpresaId ||
                snapshot.BranchId != actor.AuthorizedBranchId || snapshot.MemberId != memberId ||
                snapshot.Version <= 0 || snapshot.ErpPaymentReconciled) return null;
            var after = await actors.ReadCurrentAsync(cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            if (!Valid(after, tenantId) || after != before) return null;

            // Only the isolated membership snapshot and version were read.
            // No authoritative ERP source exists in this adapter; the
            // application service must deny the eligibility candidate.
            return new Service.VerifiedMembership(snapshot, true, true, false);
        }
        catch (OperationCanceledException) { throw; }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        { return null; }
    }
}
