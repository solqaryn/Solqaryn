using Solqaryn.Application.AutomationV5;
using Boundary = Solqaryn.Application.AutomationV5.C0604PortalWorkDispatchBoundary;
using Store = Solqaryn.Infrastructure.AutomationV5.C0604IsolatedMySqlDurableQueue;

namespace Solqaryn.Infrastructure.AutomationV5;

/// <summary>
/// Isolated reservation adapter. The scope must be supplied by a trusted server
/// authorizer after authenticating the customer and verifying the operation and
/// resource. This class does not establish that authority and is not registered
/// in DI. Never construct it from request-body tenant or customer identifiers.
/// </summary>
public sealed class C0604IsolatedMySqlPortalWorkQueue : IC0604PortalWorkQueue
{
    private readonly Store _store;
    private readonly int _trustedTenantId;
    private readonly string _trustedCustomerId;
    private readonly string _authorizedResourceId;
    private readonly string _authorizedOperation;
    private readonly long _authorizedVersion;

    public C0604IsolatedMySqlPortalWorkQueue(Store store, int trustedTenantId, string trustedCustomerId,
        string authorizedResourceId, string authorizedOperation, long authorizedVersion)
    {
        _store = store ?? throw new ArgumentNullException(nameof(store));
        _trustedTenantId = trustedTenantId;
        _trustedCustomerId = trustedCustomerId ?? throw new ArgumentNullException(nameof(trustedCustomerId));
        _authorizedResourceId = authorizedResourceId ?? throw new ArgumentNullException(nameof(authorizedResourceId));
        if (authorizedOperation is not ("customer-preference-sync" or "customer-reservation-confirmation"))
            throw new ArgumentException("Unsupported authorized operation.", nameof(authorizedOperation));
        if (authorizedVersion <= 0) throw new ArgumentOutOfRangeException(nameof(authorizedVersion));
        _authorizedOperation = authorizedOperation;
        _authorizedVersion = authorizedVersion;
    }

    public async ValueTask<C0604PortalWorkReservation> EnqueueAsync(
        Boundary.Command command, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(command);
        cancellationToken.ThrowIfCancellationRequested();
        // A server-authorized scope is specific to one resource, operation and version.
        // The caller cannot substitute another command after that decision.
        if (!string.Equals(command.ResourceId, _authorizedResourceId, StringComparison.Ordinal) ||
            !string.Equals(command.Operation, _authorizedOperation, StringComparison.Ordinal) ||
            command.ExpectedVersion != _authorizedVersion)
            return C0604PortalWorkReservation.Rejected;

        var reservation = await _store.ReserveAsync(
            _trustedTenantId, _trustedCustomerId, command.ResourceId, command.Operation,
            command.IdempotencyKey, command.ExpectedVersion, cancellationToken);

        return reservation switch
        {
            Store.Reservation.Stored => C0604PortalWorkReservation.Stored,
            Store.Reservation.Duplicate => C0604PortalWorkReservation.Duplicate,
            Store.Reservation.Conflict => C0604PortalWorkReservation.Conflict,
            Store.Reservation.CapacityExceeded => C0604PortalWorkReservation.CapacityExceeded,
            _ => C0604PortalWorkReservation.Rejected
        };
    }
}
