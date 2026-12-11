using System.Data.Common;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>
/// La creación y su evidencia de auditoría son indivisibles. El bloqueo de la
/// raíz empresarial vive sólo durante la transacción MySQL, no en memoria.
/// No modifica el modelo, el esquema, el catálogo ni las entidades de IAM.
/// </summary>
public sealed class FinanzasRegistroAtomico(
    AppDbContext db, IUnitOfWork unit, IAuditoriaService auditoria,
    ICurrentUserService current, IUsuarioScopeService scope, IPermisoService permisos)
    : IFinanzasRegistroAtomico
{
    public async Task<T> EjecutarAsync<T>(string entidad, int usuarioId, string claveHash, string huella,
        Func<Task<T>> crear, Func<int, Task<T?>> consultar, Func<T, int> obtenerId) where T : class
    {
        if (entidad != nameof(MovimientoFinanciero) && entidad != nameof(RevisionFinanciera))
            throw new ArgumentException("Entidad financiera no admitida.", nameof(entidad));
        if (db.AuthorizedEmpresaId is not int empresaId || empresaId <= 0 ||
            usuarioId <= 0 || !current.EstaAutenticado || current.UsuarioId != usuarioId)
            throw new ForbiddenAccessException("La solicitud financiera requiere autoridad empresarial vigente.");
        if (!HashValido(claveHash) || !HashValido(huella))
            throw new BusinessRuleException("Identidad de solicitud financiera inválida.");
        if (db.Database.CurrentTransaction is not null)
            throw new ConflictException("El registro financiero requiere su propia transacción.");

        T? resultado = null;
        await unit.ExecuteInTransactionAsync(async () =>
        {
            resultado = null;
            // Primero el bloqueo, antes de cualquier lectura consistente de la
            // transacción: dos contextos no pueden confirmar la misma solicitud.
            await BloquearEmpresaAsync(empresaId);
            var vigente = await scope.ObtenerActualAsync(empresaId);
            if (db.AuthorizedEmpresaId != empresaId || current.UsuarioId != usuarioId ||
                vigente is null || vigente.EmpresaId != empresaId || vigente.UsuarioId != usuarioId ||
                (entidad == nameof(RevisionFinanciera) && !vigente.EsAdministrador))
                throw new ForbiddenAccessException("La autoridad de la solicitud financiera cambió.");
            await permisos.VerificarPermisoAsync(empresaId, ModuloSistema.Finanzas, AccionPermiso.Crear);

            var previa = await BuscarAsync(empresaId, usuarioId, entidad, claveHash);
            if (previa is not null)
            {
                var id = VerificarEvidencia(previa.Value, claveHash, huella);
                resultado = await consultar(id) ??
                    throw new ConflictException("El registro confirmado no está disponible. No se creó otro.");
                if (obtenerId(resultado) != id)
                    throw new ConflictException("No se confirmó la identidad del registro anterior.");
                return;
            }

            resultado = await crear();
            var nuevoId = obtenerId(resultado);
            if (nuevoId <= 0) throw new ConflictException("La creación financiera no devolvió una identidad.");
            await auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas, AccionPermiso.Crear,
                entidad == nameof(MovimientoFinanciero) ? "Registró un movimiento financiero manual." : "Registró una revisión financiera.",
                referenciaId: nuevoId, entidad: entidad,
                valoresNuevos: new { Id = nuevoId, ClaveSolicitudHash = claveHash, HuellaSolicitud = huella });

            // Nunca confirmar el movimiento si el registro estricto de auditoría
            // no se escribió en la misma conexión/transacción y con la autoridad exacta.
            var evidencia = await BuscarAsync(empresaId, usuarioId, entidad, claveHash);
            if (evidencia is null || VerificarEvidencia(evidencia.Value, claveHash, huella) != nuevoId)
                throw new ConflictException("No se confirmó la evidencia de la creación financiera.");
        });

        return resultado ?? throw new ConflictException("No se confirmó la operación financiera.");
    }

    private static bool HashValido(string valor) =>
        valor.Length == 64 && valor.All(c => c is >= '0' and <= '9' or >= 'A' and <= 'F');

    private DbCommand Comando(string sql)
    {
        var transaction = db.Database.CurrentTransaction ??
            throw new InvalidOperationException("No hay transacción financiera activa.");
        var command = db.Database.GetDbConnection().CreateCommand();
        command.Transaction = transaction.GetDbTransaction();
        command.CommandText = sql;
        return command;
    }

    private static void Parametro(DbCommand command, string nombre, object valor)
    {
        var parametro = command.CreateParameter();
        parametro.ParameterName = nombre;
        parametro.Value = valor;
        command.Parameters.Add(parametro);
    }

    private async Task BloquearEmpresaAsync(int empresaId)
    {
        await using var command = Comando("SELECT Id FROM Empresas WHERE Id = @empresa AND Activa = 1 FOR UPDATE");
        Parametro(command, "@empresa", empresaId);
        var resultado = await command.ExecuteScalarAsync();
        if (resultado is null || resultado == DBNull.Value || Convert.ToInt32(resultado) != empresaId)
            throw new ForbiddenAccessException("No existe una empresa activa autorizada para la solicitud.");
    }

    private async Task<(int Id, string Json)?> BuscarAsync(int empresaId, int usuarioId, string entidad, string claveHash)
    {
        await using var command = Comando("""
            SELECT ReferenciaId, ValoresNuevos
            FROM RegistrosAuditoria
            WHERE EmpresaId = @empresa AND UsuarioId = @usuario
              AND AmbitoAutoridad = 1 AND OrigenAutorizacion = 1
              AND Modulo = 'Finanzas' AND Accion = 'Crear' AND Entidad = @entidad AND Resultado = 'Exito'
              AND JSON_UNQUOTE(JSON_EXTRACT(ValoresNuevos, '$.ClaveSolicitudHash')) = @clave
            LIMIT 2
            """);
        Parametro(command, "@empresa", empresaId);
        Parametro(command, "@usuario", usuarioId);
        Parametro(command, "@entidad", entidad);
        Parametro(command, "@clave", claveHash);
        await using var reader = await command.ExecuteReaderAsync();
        if (!await reader.ReadAsync()) return null;
        if (reader.IsDBNull(0) || reader.IsDBNull(1))
            throw new ConflictException("Evidencia financiera incompleta.");
        var resultado = (reader.GetInt32(0), reader.GetString(1));
        if (await reader.ReadAsync())
            throw new ConflictException("Hay evidencia financiera ambigua; no se realizará otra creación.");
        return resultado;
    }

    private static int VerificarEvidencia((int Id, string Json) evidencia, string claveHash, string huella)
    {
        try
        {
            using var json = JsonDocument.Parse(evidencia.Json);
            var valor = json.RootElement;
            if (evidencia.Id > 0 && valor.GetProperty("Id").GetInt32() == evidencia.Id &&
                string.Equals(valor.GetProperty("ClaveSolicitudHash").GetString(), claveHash, StringComparison.Ordinal) &&
                string.Equals(valor.GetProperty("HuellaSolicitud").GetString(), huella, StringComparison.Ordinal))
                return evidencia.Id;
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException or FormatException)
        {
            throw new ConflictException("La evidencia de la solicitud financiera es inválida.");
        }
        throw new ConflictException("La clave de solicitud ya corresponde a otros datos financieros.");
    }
}
