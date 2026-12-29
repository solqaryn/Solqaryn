using System.Data;
using System.Data.Common;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

/// <summary>Repositorio privado común; no registrado en DI hasta acreditar V9.</summary>
public sealed class RegistroGaleriaRepository(AppDbContext db, IAuditoriaService auditoria) : IRegistroGaleriaRepository
{
    private sealed record Foto(string Id, string ContentType);
    private sealed record Estado(List<Foto> Fotos, List<string> Pendientes);

    public async Task<RegistroGaleriaEstado?> ObtenerAsync(StorageTenantContext tenant, RegistroGaleriaClave clave, CancellationToken ct)
    {
        ExigirAutoridad(tenant, clave);
        ExigirUnidadTrabajoLimpia();
        var c = QaRegistroGaleriaSchema.Para(clave.Tipo);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        if (!await BloquearPropietarioAsync(tenant, clave, c, tx, ct))
            throw new ForbiddenAccessException("El registro no pertenece a la empresa autorizada.");
        var actual = await LeerAsync(tenant, clave, c, tx, ct);
        _ = LeerEstado(actual);
        await tx.CommitAsync(ct);
        return actual;
    }

    public async Task<bool> IntentarGuardarAsync(StorageTenantContext tenant, RegistroGaleriaEstado galeria,
        string versionEsperada, int cantidadAnterior, int cantidadNueva, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(galeria);
        var clave = galeria.Clave;
        ExigirAutoridad(tenant, clave);
        if (galeria.EmpresaId != tenant.EmpresaId)
            throw new ForbiddenAccessException("No se puede escribir una galería de otra empresa.");
        if (!EsId(galeria.Version) || galeria.Version == versionEsperada ||
            (versionEsperada != string.Empty && !EsId(versionEsperada)))
            throw new BusinessRuleException("La versión de galería no es válida.");
        var nuevo = LeerEstado(galeria);
        ExigirUnidadTrabajoLimpia();
        var c = QaRegistroGaleriaSchema.Para(clave.Tipo);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        if (!await BloquearPropietarioAsync(tenant, clave, c, tx, ct, edicion:true)) return false;
        var anterior = await LeerAsync(tenant, clave, c, tx, ct);
        if ((anterior?.Version ?? string.Empty) != versionEsperada) return false;
        var previo = LeerEstado(anterior);
        var nuevasIds = nuevo.Fotos.Select(f => f.Id).ToHashSet(StringComparer.Ordinal);
        var retiradas = previo.Fotos.Where(f => !nuevasIds.Contains(f.Id)).Select(f => f.Id);
        var pendientesActuales = previo.Pendientes.Concat(retiradas).ToHashSet(StringComparer.Ordinal);
        var pendientes = nuevo.Pendientes.Where(pendientesActuales.Contains).ToList();
        if (!pendientesActuales.SetEquals(pendientes) ||
            nuevo.Fotos.Any(f => previo.Pendientes.Contains(f.Id)) ||
            nuevo.Fotos.Any(f => previo.Fotos.Any(p => p.Id == f.Id && p.ContentType != f.ContentType)) ||
            cantidadAnterior != previo.Fotos.Count || cantidadNueva != nuevo.Fotos.Count)
            throw new BusinessRuleException("La transición de galería no coincide con su estado vigente.");

        var sql = anterior is null
            ? $"INSERT INTO {c.Tabla} (EmpresaId,{c.Columna},Version,ImagenesJson,PendientesRetiroJson) VALUES (@empresa,@registro,@version,@imagenes,@pendientes)"
            : $"UPDATE {c.Tabla} SET Version=@version, ImagenesJson=@imagenes, PendientesRetiroJson=@pendientes WHERE EmpresaId=@empresa AND {c.Columna}=@registro AND Version=@esperada";
        await using var cmd = Comando(tx, sql, ("@empresa", tenant.EmpresaId), ("@registro", clave.RegistroId),
            ("@version", galeria.Version), ("@imagenes", galeria.ImagenesJson), ("@pendientes", JsonSerializer.Serialize(pendientes)));
        if (anterior is not null) Parametro(cmd, "@esperada", versionEsperada);
        if (await cmd.ExecuteNonQueryAsync(ct) != 1)
            throw new InvalidOperationException("Gallery write did not affect exactly one row.");

        await auditoria.RegistrarEstrictoAsync(c.Modulo, c.AccionEdicion,
            "Galería privada actualizada.", clave.RegistroId, c.Entidad,
            valoresAnteriores: new { Version = versionEsperada, Cantidad = cantidadAnterior },
            valoresNuevos: new { galeria.Version, Cantidad = cantidadNueva, RetirosPendientes = pendientes.Count });
        ct.ThrowIfCancellationRequested();
        // No convertir un resultado incierto del commit en rechazo definitivo.
        await tx.CommitAsync(ct);
        return true;
    }

    public async Task<bool> ConfirmarRetirosAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        string version, IReadOnlyCollection<string> imagenesRetiradas, CancellationToken ct)
    {
        ExigirAutoridad(tenant, clave);
        ArgumentNullException.ThrowIfNull(imagenesRetiradas);
        if (!EsId(version) || imagenesRetiradas.Count > 50 || imagenesRetiradas.Any(id => !EsId(id)))
            throw new BusinessRuleException("Las confirmaciones de retirada no son válidas.");
        ExigirUnidadTrabajoLimpia();
        var c = QaRegistroGaleriaSchema.Para(clave.Tipo);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        if (!await BloquearPropietarioAsync(tenant, clave, c, tx, ct)) return false;
        var actual = await LeerAsync(tenant, clave, c, tx, ct);
        if (actual is null || actual.Version != version) return false;
        var estado = LeerEstado(actual);
        if (estado.Fotos.Any(f => imagenesRetiradas.Contains(f.Id))) return false;
        var restantes = estado.Pendientes.Except(imagenesRetiradas, StringComparer.Ordinal).ToList();
        if (restantes.Count != estado.Pendientes.Count)
        {
            await using var cmd = Comando(tx, $"UPDATE {c.Tabla} SET PendientesRetiroJson=@pendientes WHERE EmpresaId=@empresa AND {c.Columna}=@registro AND Version=@version",
                ("@pendientes", JsonSerializer.Serialize(restantes)), ("@empresa", tenant.EmpresaId),
                ("@registro", clave.RegistroId), ("@version", version));
            if (await cmd.ExecuteNonQueryAsync(ct) != 1)
                throw new InvalidOperationException("Gallery retirement confirmation mismatch.");
            await auditoria.RegistrarEstrictoAsync(c.Modulo, c.AccionEdicion,
                "Retirada física de fotografías confirmada.", clave.RegistroId, c.Entidad,
                valoresAnteriores: new { RetirosPendientes = estado.Pendientes.Count },
                valoresNuevos: new { RetirosPendientes = restantes.Count, Version = version });
        }
        ct.ThrowIfCancellationRequested();
        await tx.CommitAsync(ct);
        return true;
    }

    private void ExigirAutoridad(StorageTenantContext tenant, RegistroGaleriaClave clave)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if (!clave.EsValida || tenant.EmpresaId <= 0 || db.AuthorizedEmpresaId != tenant.EmpresaId)
            throw new ForbiddenAccessException("La galería requiere autoridad empresarial privada.");
    }

    private void ExigirUnidadTrabajoLimpia()
    {
        if (db.Database.CurrentTransaction is not null || db.ChangeTracker.HasChanges())
            throw new InvalidOperationException("Gallery requires an independent clean transaction.");
    }

    private async Task<bool> BloquearPropietarioAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        QaRegistroGaleriaSchema.Contrato c, IDbContextTransaction tx, CancellationToken ct, bool edicion=false)
    {
        // Los identificadores de SQL provienen exclusivamente del switch
        // cerrado de Infrastructure; valores de empresa/registro parametrizados.
        var vigencia=edicion&&c.VigenciaEdicion is not null ? $"({c.Vigencia}) AND ({c.VigenciaEdicion})" : c.Vigencia;
        await using var cmd = Comando(tx,
            $"SELECT {c.IdPadre} FROM {c.DesdePropietario} WHERE {c.IdPadre}=@registro AND {c.Empresa}=@empresa AND ({vigencia}) FOR UPDATE",
            ("@registro", clave.RegistroId), ("@empresa", tenant.EmpresaId));
        var result = await cmd.ExecuteScalarAsync(ct);
        return result is not null && result is not DBNull;
    }

    private async Task<RegistroGaleriaEstado?> LeerAsync(StorageTenantContext tenant, RegistroGaleriaClave clave,
        QaRegistroGaleriaSchema.Contrato c, IDbContextTransaction tx, CancellationToken ct)
    {
        // El lock de la cadena ya está adquirido. La unicidad por registro
        // evita colisiones; un owner inesperado nunca se devuelve al servicio.
        await using var cmd = Comando(tx,
            $"SELECT EmpresaId, Version, ImagenesJson, PendientesRetiroJson FROM {c.Tabla} WHERE {c.Columna}=@registro FOR UPDATE",
            ("@registro", clave.RegistroId));
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return null;
        if (reader.GetInt32(0) != tenant.EmpresaId)
            throw new ForbiddenAccessException("La galería no pertenece a la empresa autorizada.");
        var actual = new RegistroGaleriaEstado
        {
            EmpresaId = tenant.EmpresaId, Clave = clave, Version = reader.GetString(1),
            ImagenesJson = reader.GetString(2), PendientesRetiroJson = reader.GetString(3)
        };
        if (await reader.ReadAsync(ct))
            throw new InvalidOperationException("Gallery identity is not unique.");
        return actual;
    }

    private DbCommand Comando(IDbContextTransaction tx, string sql, params (string Nombre, object Valor)[] parametros)
    {
        var cmd = db.Database.GetDbConnection().CreateCommand();
        cmd.Transaction = tx.GetDbTransaction();
        cmd.CommandText = sql;
        foreach (var p in parametros) Parametro(cmd, p.Nombre, p.Valor);
        return cmd;
    }

    private static void Parametro(DbCommand cmd, string nombre, object valor)
    {
        var p = cmd.CreateParameter(); p.ParameterName = nombre; p.Value = valor;
        cmd.Parameters.Add(p);
    }

    private static bool EsId(string? id) => Guid.TryParseExact(id, "N", out var guid) && id == guid.ToString("N");

    private static Estado LeerEstado(RegistroGaleriaEstado? galeria)
    {
        if (galeria is null) return new Estado(new(), new());
        try
        {
            var fotos = JsonSerializer.Deserialize<List<Foto>>(galeria.ImagenesJson);
            var pendientes = JsonSerializer.Deserialize<List<string>>(galeria.PendientesRetiroJson);
            if (!EsId(galeria.Version) || fotos is null || pendientes is null || fotos.Count > 5 || pendientes.Count > 50 ||
                fotos.Any(f => f is null || !EsId(f.Id) || f.ContentType is not ("image/png" or "image/jpeg" or "image/webp")) ||
                pendientes.Any(id => !EsId(id)) || fotos.Select(f => f.Id).Distinct(StringComparer.Ordinal).Count() != fotos.Count ||
                pendientes.Distinct(StringComparer.Ordinal).Count() != pendientes.Count ||
                pendientes.Intersect(fotos.Select(f => f.Id), StringComparer.Ordinal).Any())
                throw new JsonException();
            return new Estado(fotos, pendientes);
        }
        catch (JsonException)
        {
            throw new BusinessRuleException("El estado persistido de la galería no es válido.");
        }
    }
}
