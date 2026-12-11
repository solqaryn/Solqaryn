using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Serializa operaciones por empresa sobre el esquema instalado.</summary>
public sealed class ContabilidadTransaccional(AppDbContext db, IUnitOfWork unit,
    ICurrentUserService current, IUsuarioScopeService scope, IPermisoService permisos)
    : IContabilidadTransaccional
{
    public async Task<T> EjecutarAsync<T>(ModuloSistema modulo, AccionPermiso accion, Func<Task<T>> operacion)
    {
        ArgumentNullException.ThrowIfNull(operacion);
        if (!db.CommercialRequestRequiresTenant || db.AuthorizedEmpresaId is not int empresaId ||
            empresaId <= 0 || current.UsuarioId is not int actor || actor <= 0 || !current.EstaAutenticado)
            throw new ForbiddenAccessException("La contabilidad requiere autoridad empresarial vigente.");
        if (db.Database.CurrentTransaction is not null || db.ContabilidadEmpresaEscritura.HasValue)
            throw new ConflictException("La operación contable requiere su propia transacción.");
        T resultado = default!;
        try
        {
            await unit.ExecuteInTransactionAsync(async () =>
            {
                await using (var command = db.Database.GetDbConnection().CreateCommand())
                {
                    command.Transaction = (db.Database.CurrentTransaction ??
                        throw new InvalidOperationException("No existe transacción contable.")).GetDbTransaction();
                    command.CommandText = "SELECT Id FROM Empresas WHERE Id = @empresa AND Activa = 1 FOR UPDATE";
                    var parameter = command.CreateParameter();
                    parameter.ParameterName = "@empresa";
                    parameter.Value = empresaId;
                    command.Parameters.Add(parameter);
                    var locked = await command.ExecuteScalarAsync();
                    if (locked is null || locked == DBNull.Value || Convert.ToInt32(locked) != empresaId)
                        throw new ForbiddenAccessException("La empresa contable no está disponible.");
                }
                var vigente = await scope.ObtenerActualAsync(empresaId);
                if (db.AuthorizedEmpresaId != empresaId || current.UsuarioId != actor ||
                    vigente is null || vigente.EmpresaId != empresaId || vigente.UsuarioId != actor)
                    throw new ForbiddenAccessException("La autoridad contable cambió.");
                await permisos.VerificarPermisoAsync(empresaId, modulo, accion);
                db.ContabilidadEmpresaEscritura = empresaId;
                db.ContabilidadAltasPendientes.Clear();
                try
                {
                    resultado = await operacion();
                    await ContabilidadAlcanceEstandar.VerificarAltasAsync(db);
                }
                finally
                {
                    db.ContabilidadAltasPendientes.Clear();
                    db.ContabilidadEmpresaEscritura = null;
                }
            });
        }
        catch (DbUpdateException ex) when (EsColisionContable(ex))
        {
            throw new ConflictException("No se pudo reservar el identificador o rango contable solicitado.");
        }
        return resultado;
    }

    private static bool EsColisionContable(DbUpdateException ex) =>
        MySqlProviderErrorClassifier.TryFind(ex, out var error) && error.Number == 1062 &&
        (error.Message.Contains("UX_CuentasContables_Codigo", StringComparison.Ordinal) ||
         error.Message.Contains("UX_PeriodosContables_Rango", StringComparison.Ordinal) ||
         error.Message.Contains("UX_AsientosContables_Numero", StringComparison.Ordinal));
}
