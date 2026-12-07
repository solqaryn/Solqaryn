using System.Globalization;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.AutomationV5;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Rules = Solqaryn.Domain.AutomationV5.C0803GymMembershipDomainRules;
using Service = Solqaryn.Application.AutomationV5.C0803GymMembershipApplicationService;

namespace Solqaryn.API.Security;

/// <summary>
/// C08-03.M03.03: read-only DEV probe of a signed bearer, current tenant role,
/// relational branch grant and branch ownership. OFF by default. A branch
/// read permission and technical SaaS subscription are NEVER a gym membership or door-opening permission.
/// </summary>
public sealed class C0803GymVerifiedActorSource(
    IHttpContextAccessor contexts,
    ICurrentUserService current,
    IUsuarioScopeService memberships,
    AppDbContext database,
    IConfiguration configuration) : IC0803VerifiedGymActorSource
{
    public async ValueTask<Service.AuthenticatedContext?> ReadCurrentAsync(
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (!configuration.GetValue<bool>("GymAuthorization:EnableReadOnlyProbe"))
            return null;

        var http = contexts.HttpContext;
        var rawTenant = Convert.ToString(http?.Request.RouteValues["tenantId"],
            CultureInfo.InvariantCulture);
        var rawBranch = Convert.ToString(http?.Request.RouteValues["branchId"],
            CultureInfo.InvariantCulture);
        if (http?.User.Identity?.IsAuthenticated != true ||
            !current.EstaAutenticado || current.UsuarioId is not > 0 ||
            !int.TryParse(rawTenant, NumberStyles.None, CultureInfo.InvariantCulture,
                out var tenantId) || tenantId <= 0 ||
            !string.Equals(rawTenant, tenantId.ToString(CultureInfo.InvariantCulture),
                StringComparison.Ordinal) ||
            !int.TryParse(rawBranch, NumberStyles.None, CultureInfo.InvariantCulture,
                out var branchId) || branchId <= 0 ||
            !string.Equals(rawBranch, branchId.ToString(CultureInfo.InvariantCulture),
                StringComparison.Ordinal))
            return null;

        var verifiedTenant = VerifiedCommercialTenant.Resolve(http);
        if (verifiedTenant.HasValue && verifiedTenant.Value != tenantId)
            return null;

        try
        {
            // A prepopulated ClaimsPrincipal is not proof: invoke the actual
            // registered JWT bearer validator (signature, issuer, audience, time).
            var bearer = await http.AuthenticateAsync(JwtBearerDefaults.AuthenticationScheme);
            cancellationToken.ThrowIfCancellationRequested();
            if (!bearer.Succeeded || bearer.Principal?.Identity?.IsAuthenticated != true)
                return null;

            var signedIds = bearer.Principal.FindAll("id").ToArray();
            if (signedIds.Length != 1 ||
                !int.TryParse(signedIds[0].Value, NumberStyles.None,
                    CultureInfo.InvariantCulture, out var actorId) ||
                actorId != current.UsuarioId.Value ||
                !string.Equals(signedIds[0].Value,
                    actorId.ToString(CultureInfo.InvariantCulture), StringComparison.Ordinal))
                return null;

            async Task<UsuarioTenantScopeActual?> CurrentScopeAsync() =>
                await memberships.ObtenerActualAsync(tenantId, cancellationToken);

            async Task<bool> CurrentBranchAndGrantAsync(int roleId)
            {
                var role = await database.Roles.IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(r => r.Id == roleId && r.Activo && !r.Eliminado &&
                        r.Ambito == AmbitoAutorizacion.Empresa &&
                        (r.EmpresaId == tenantId ||
                         (r.EmpresaId == null && r.EsSistema)), cancellationToken);
                cancellationToken.ThrowIfCancellationRequested();
                if (!role)
                    return false;

                var branch = await database.Set<Sucursal>().IgnoreQueryFilters()
                    .AsNoTracking().AnyAsync(s => s.Id == branchId &&
                        s.EmpresaId == tenantId && s.Activa && !s.Eliminado,
                        cancellationToken);
                cancellationToken.ThrowIfCancellationRequested();
                if (!branch)
                    return false;

                // Only read access to this branch is checked here; this is NOT
                // a gym-specific permission, SaaS billing state or door grant.
                return await (from grant in database.RolPermisos.IgnoreQueryFilters()
                                   .AsNoTracking()
                              join permission in database.Permisos.IgnoreQueryFilters()
                                      .AsNoTracking()
                                  on grant.PermisoId equals permission.Id
                              where grant.RolId == roleId &&
                                    permission.Ambito == AmbitoAutorizacion.Empresa &&
                                    permission.Modulo == ModuloSistema.Sucursales &&
                                    permission.Accion == AccionPermiso.Ver &&
                                    permission.Activo && !permission.Eliminado
                              select grant.Id).AnyAsync(cancellationToken);
            }

            // This permission is explicitly granted, separate from Sucursales.Ver.
            // The result is an evaluation prerequisite, not a door or payment grant.
            Task<bool> CurrentGymGrantAsync(int roleId) =>
                (from grant in database.RolPermisos.IgnoreQueryFilters().AsNoTracking()
                 join permission in database.Permisos.IgnoreQueryFilters().AsNoTracking()
                     on grant.PermisoId equals permission.Id
                 where grant.RolId == roleId &&
                       permission.Ambito == AmbitoAutorizacion.Empresa &&
                       permission.Modulo == ModuloSistema.Gimnasio &&
                       permission.Accion == AccionPermiso.EvaluateGymMembershipAccess &&
                       permission.Activo && !permission.Eliminado
                 select grant.Id).AnyAsync(cancellationToken);

            // Reuse the persisted SaaS subscription and plan, not a client assertion.
            // This is only the technical tenant entitlement prerequisite; it never
            // stands for the commercial gym member, plan or access permission.
            async Task<bool> CurrentSaaSSubscriptionAsync()
            {
                var now = DateTime.UtcNow;
                var planIds = await database.Set<Suscripcion>().AsNoTracking()
                    .Where(s => s.EmpresaId == tenantId &&
                        s.Estado == EstadoSuscripcion.Activa &&
                        s.InicioUtc <= now &&
                        (!s.FinUtc.HasValue || now < s.FinUtc.Value))
                    .Select(s => s.PlanId).Take(2).ToListAsync(cancellationToken);
                cancellationToken.ThrowIfCancellationRequested();
                // Ambiguous overlapping subscriptions must not grant authority.
                return planIds.Count == 1 && await database.Set<Plan>()
                    .AsNoTracking().AnyAsync(p => p.Id == planIds[0] &&
                        p.Activo, cancellationToken);
            }

            var scope = await CurrentScopeAsync();
            cancellationToken.ThrowIfCancellationRequested();
            if (scope is null || scope.UsuarioId != actorId ||
                scope.EmpresaId != tenantId || scope.RolId <= 0 ||
                !await CurrentBranchAndGrantAsync(scope.RolId))
                return null;
            cancellationToken.ThrowIfCancellationRequested();

            var gymGrant = await CurrentGymGrantAsync(scope.RolId);
            cancellationToken.ThrowIfCancellationRequested();
            var saasActive = await CurrentSaaSSubscriptionAsync();
            cancellationToken.ThrowIfCancellationRequested();

            // Re-read current scope/grant/branch after async queries. Revocation
            // or tenant-role changes must fail closed before any snapshot exits.
            var fresh = await CurrentScopeAsync();
            cancellationToken.ThrowIfCancellationRequested();
            if (fresh is null || fresh.UsuarioId != actorId ||
                fresh.EmpresaId != tenantId || fresh.RolId != scope.RolId ||
                !await CurrentBranchAndGrantAsync(fresh.RolId))
                return null;
            cancellationToken.ThrowIfCancellationRequested();

            // Re-read the SaaS entitlement after refreshing RBAC and membership.
            // A change during the snapshot fails closed. This is a read-only
            // preflight, not an atomic authorization to open doors or write data.
            if (saasActive != await CurrentSaaSSubscriptionAsync())
                return null;
            cancellationToken.ThrowIfCancellationRequested();

            if (gymGrant != await CurrentGymGrantAsync(fresh.RolId))
                return null;
            cancellationToken.ThrowIfCancellationRequested();

            // Membership/ERP reconciliation is still a separate mandatory gate.
            // This snapshot is never an atomic authorization to enter a gym.
            return new Service.AuthenticatedContext(
                new Rules.VerifiedActor(actorId, tenantId, branchId,
                    JwtVerified: true, SaaSMembershipActive: saasActive,
                    GymPermissionGrantedByServer: gymGrant, PermissionRevoked: false),
                FromTrustedServer: true, SignedJwtValidated: true,
                CurrentMembershipAndRbacFromDatabase: true,
                CurrentTenantResolved: true);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            // No PII, signed token, DB error, or exception detail escapes.
            return null;
        }
    }
}
