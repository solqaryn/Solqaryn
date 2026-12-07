using System.Data;
using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>One hint per authenticated actor. No permission or session issuance.
/// Oracle MySQL transaction and actor lock serialize concurrent first inserts and changes.</summary>
public sealed class C0301PreferenciaEmpresaService(
    AppDbContext db, ICurrentUserService current, IUsuarioScopeService scopes)
    : IC0301PreferenciaEmpresaService
{
    private sealed record Row(int EmpresaId, long Version, DateTime? ExpiraUtc,
        DateTime? RevocadaUtc, string Operacion);
    private static PreferenciaEmpresaResultado Denied() => new("DENEGADA");
    private static PreferenciaEmpresaResultado Unavailable() => new("NO_DISPONIBLE");

    public Task<PreferenciaEmpresaResultado> ResolverAsync(int actorId, int rolBaseId,
        DateTimeOffset finSesion, CancellationToken ct = default) =>
        ExecuteAsync(actorId, rolBaseId, finSesion, null, ct);

    public Task<PreferenciaEmpresaResultado> GuardarAsync(int actorId, int rolBaseId,
        DateTimeOffset finSesion, PreferenciaEmpresaSeleccion seleccion, CancellationToken ct = default)
    {
        if (seleccion is null || seleccion.EmpresaId <= 0 || seleccion.VersionEsperada is <= 0 ||
            seleccion.OperacionId == Guid.Empty)
            return Task.FromResult(new PreferenciaEmpresaResultado("INVALIDA"));
        return ExecuteAsync(actorId, rolBaseId, finSesion, seleccion, ct);
    }

    private bool ActorMatches(int actor, int role, DateTimeOffset expiry) =>
        actor > 0 && role > 0 && current.EstaAutenticado &&
        current.UsuarioId == actor && current.RolId == role && expiry > DateTimeOffset.UtcNow;

    private async Task<bool> BaseValidAsync(int actor, int role, DateTimeOffset expiry, CancellationToken ct) =>
        ActorMatches(actor, role, expiry) &&
        await scopes.SesionBaseVigenteAsync(actor, role, ct) &&
        await db.Usuarios.AsNoTracking().AnyAsync(u => u.Id == actor && u.RolId == role &&
            u.Activo && !u.Eliminado && !u.Bloqueado && u.RolEntidad.Activo &&
            !u.RolEntidad.Eliminado && u.RolEntidad.Ambito == AmbitoAutorizacion.Empresa, ct) &&
        ActorMatches(actor, role, expiry);

    private async Task<bool> MembershipValidAsync(int actor, int empresa, CancellationToken ct)
    {
        var scope = await scopes.ObtenerActualAsync(empresa, ct);
        return scope is not null && scope.UsuarioId == actor && scope.EmpresaId == empresa && scope.RolId > 0;
    }

    private DbCommand Command(IDbContextTransaction tx, string sql, params (string Name, object Value)[] args)
    {
        var cmd = db.Database.GetDbConnection().CreateCommand();
        cmd.Transaction = tx.GetDbTransaction();
        cmd.CommandText = sql;
        foreach (var arg in args)
        {
            var p = cmd.CreateParameter();
            p.ParameterName = arg.Name;
            p.Value = arg.Value;
            cmd.Parameters.Add(p);
        }
        return cmd;
    }

    private async Task<Row?> ReadAsync(IDbContextTransaction tx, int actor, CancellationToken ct)
    {
        await using var cmd = Command(tx, """
            SELECT EmpresaId, Version, ExpiraUtc, RevocadaUtc, UltimaOperacion
            FROM PreferenciasEmpresaUsuario WHERE UsuarioId=@actor FOR UPDATE
            """, ("@actor", actor));
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return null;
        return new Row(reader.GetInt32(0), reader.GetInt64(1),
            reader.IsDBNull(2) ? null : reader.GetDateTime(2),
            reader.IsDBNull(3) ? null : reader.GetDateTime(3),
            // Oracle MySql.Data materializes CHAR(36) UUIDs as Guid, not always string.
            reader.GetValue(4) is Guid operation ? operation.ToString("D") : reader.GetString(4));
    }

    private static bool Active(Row row) => row.RevocadaUtc is null &&
        (row.ExpiraUtc is null || row.ExpiraUtc.Value > DateTime.UtcNow);

    private async Task<PreferenciaEmpresaResultado> ExecuteAsync(int actor, int role,
        DateTimeOffset expiry, PreferenciaEmpresaSeleccion? selection, CancellationToken ct)
    {
        if (!ActorMatches(actor, role, expiry) || db.Database.CurrentTransaction is not null)
            return Denied();
        try
        {
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            // A row that exists even when the preference does not; no client chooses the actor.
            await using (var actorLock = Command(tx,
                "SELECT Id FROM Usuarios WHERE Id=@actor FOR UPDATE", ("@actor", actor)))
                if (await actorLock.ExecuteScalarAsync(ct) is null) return Denied();

            if (!await BaseValidAsync(actor, role, expiry, ct)) return Denied();
            var row = await ReadAsync(tx, actor, ct);
            if (selection is null)
            {
                if (row is null)
                {
                    if (!await BaseValidAsync(actor, role, expiry, ct)) return Denied();
                    await tx.CommitAsync(ct);
                    return new("SIN_PREFERENCIA");
                }

                var valid = Active(row) && await MembershipValidAsync(actor, row.EmpresaId, ct);
                if (!valid && row.RevocadaUtc is null)
                {
                    if (row.Version == long.MaxValue) return Unavailable();
                    await using var revoke = Command(tx, """
                        UPDATE PreferenciasEmpresaUsuario SET RevocadaUtc=UTC_TIMESTAMP(6),
                            Version=Version+1, ActualizadoUtc=UTC_TIMESTAMP(6)
                        WHERE UsuarioId=@actor
                        """, ("@actor", actor));
                    if (await revoke.ExecuteNonQueryAsync(ct) != 1) return Unavailable();
                    var revoked = await ReadAsync(tx, actor, ct);
                    if (revoked is null || revoked.EmpresaId != row.EmpresaId ||
                        revoked.RevocadaUtc is null || revoked.Version != row.Version + 1) return Unavailable();
                    row = revoked;
                }
                if (!await BaseValidAsync(actor, role, expiry, ct)) return Denied();
                if (valid && (!Active(row) || !await MembershipValidAsync(actor, row.EmpresaId, ct) ||
                    !ActorMatches(actor, role, expiry))) return Denied();
                await tx.CommitAsync(ct);
                return valid ? new("OK", row.EmpresaId, row.Version) : new("SIN_PREFERENCIA", null, row.Version);
            }

            if (!await MembershipValidAsync(actor, selection.EmpresaId, ct)) return Denied();
            var operation = selection.OperacionId.ToString("D");
            // Only the immediately preceding exact command can be replayed.
            if (row is not null && row.Operacion == operation)
            {
                if (row.EmpresaId != selection.EmpresaId || !Active(row) ||
                    selection.VersionEsperada != (row.Version == 1 ? (long?)null : row.Version - 1))
                    return new("CONFLICTO");
                if (!await BaseValidAsync(actor, role, expiry, ct) ||
                    !await MembershipValidAsync(actor, row.EmpresaId, ct) ||
                    !ActorMatches(actor, role, expiry)) return Denied();
                await tx.CommitAsync(ct);
                return new("OK", row.EmpresaId, row.Version);
            }
            if (selection.VersionEsperada != row?.Version || row?.Version == long.MaxValue)
                return new("CONFLICTO");

            var next = (row?.Version ?? 0L) + 1L;
            // No arbitrary TTL: a durable hint persists between sessions; an explicitly
            // stored expiry or observed revoked membership invalidates it on resolution.
            var sql = row is null ? """
                INSERT INTO PreferenciasEmpresaUsuario
                    (UsuarioId, EmpresaId, Version, ActualizadoUtc, ExpiraUtc, RevocadaUtc, UltimaOperacion)
                VALUES (@actor,@empresa,@version,UTC_TIMESTAMP(6),NULL,NULL,@operation)
                """ : """
                UPDATE PreferenciasEmpresaUsuario SET EmpresaId=@empresa, Version=@version,
                    ActualizadoUtc=UTC_TIMESTAMP(6), ExpiraUtc=NULL, RevocadaUtc=NULL,
                    UltimaOperacion=@operation WHERE UsuarioId=@actor
                """;
            await using (var write = Command(tx, sql, ("@actor", actor), ("@empresa", selection.EmpresaId),
                ("@version", next), ("@operation", operation)))
                if (await write.ExecuteNonQueryAsync(ct) != 1) return Unavailable();
            var persisted = await ReadAsync(tx, actor, ct);
            if (persisted is null || persisted.EmpresaId != selection.EmpresaId ||
                persisted.Version != next || persisted.Operacion != operation || !Active(persisted))
                return Unavailable();
            if (!await BaseValidAsync(actor, role, expiry, ct) ||
                !await MembershipValidAsync(actor, selection.EmpresaId, ct) ||
                !ActorMatches(actor, role, expiry)) return Denied();

            await tx.CommitAsync(ct);
            return new("OK", persisted.EmpresaId, persisted.Version);
        }
        catch (DbException)
        {
            // Disposal rolls back a failed transaction. A failed commit is uncertain:
            // caller must resolve current state before a retry; no automatic replay.
            return Unavailable();
        }
    }
}
