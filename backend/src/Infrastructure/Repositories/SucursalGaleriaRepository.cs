using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class SucursalGaleriaRepository(AppDbContext db, IAuditoriaService auditoria) : ISucursalGaleriaRepository
{
    private sealed record Foto(string Id, string ContentType);
    private sealed record Estado(List<Foto> Fotos, List<string> Pendientes);

    public async Task<SucursalGaleria?> ObtenerAsync(StorageTenantContext tenant, int sucursalId, CancellationToken ct)
    {
        ExigirAutoridad(tenant, sucursalId);
        if (!await db.Set<Sucursal>().AnyAsync(s => s.Id == sucursalId &&
            s.EmpresaId == tenant.EmpresaId && !s.Eliminado, ct))
            throw new ForbiddenAccessException("La sucursal no pertenece a la empresa autorizada.");
        return await LeerAsync(tenant, sucursalId, ct);
    }

    public async Task<bool> IntentarGuardarAsync(StorageTenantContext tenant, SucursalGaleria galeria,
        string versionEsperada, int cantidadAnterior, int cantidadNueva, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(galeria);
        ExigirAutoridad(tenant, galeria.SucursalId);
        if (galeria.EmpresaId != tenant.EmpresaId)
            throw new ForbiddenAccessException("No se puede escribir una galería de otra empresa.");
        if (!EsId(galeria.Version) || galeria.Version == versionEsperada)
            throw new BusinessRuleException("La versión de galería no es válida.");
        var nuevo = LeerEstado(galeria);
        ExigirUnidadTrabajoLimpia();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        if (!await BloquearSucursalAsync(tenant, galeria.SucursalId, tx, ct)) return false;
        var anterior = await LeerAsync(tenant, galeria.SucursalId, ct);
        if ((anterior?.Version ?? string.Empty) != versionEsperada) return false;
        var previo = LeerEstado(anterior);
        var nuevasIds = nuevo.Fotos.Select(f => f.Id).ToHashSet(StringComparer.Ordinal);
        var retiradas = previo.Fotos.Where(f => !nuevasIds.Contains(f.Id)).Select(f => f.Id);
        // Una limpieza concurrente puede haber quitado marcas desde la lectura
        // del servicio. No volver a introducirlas ni aceptar IDs inventados.
        var pendientesActuales = previo.Pendientes.Concat(retiradas).ToHashSet(StringComparer.Ordinal);
        var pendientes = nuevo.Pendientes.Where(pendientesActuales.Contains).ToList();
        if (!pendientesActuales.SetEquals(pendientes) ||
            nuevo.Fotos.Any(f => previo.Pendientes.Contains(f.Id)) ||
            nuevo.Fotos.Any(f => previo.Fotos.Any(p => p.Id == f.Id && p.ContentType != f.ContentType)) ||
            cantidadAnterior != previo.Fotos.Count || cantidadNueva != nuevo.Fotos.Count)
            throw new BusinessRuleException("La transición de galería no coincide con su estado vigente.");
        var marcasJson = JsonSerializer.Serialize(pendientes);
        int filas;
        if (anterior is null)
            filas = await db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO SucursalesGalerias (EmpresaId,SucursalId,Version,ImagenesJson,PendientesRetiroJson)
                VALUES ({tenant.EmpresaId},{galeria.SucursalId},{galeria.Version},{galeria.ImagenesJson},{marcasJson})
                """, ct);
        else
            filas = await db.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE SucursalesGalerias SET Version={galeria.Version}, ImagenesJson={galeria.ImagenesJson}, PendientesRetiroJson={marcasJson}
                WHERE EmpresaId={tenant.EmpresaId} AND SucursalId={galeria.SucursalId} AND Version={versionEsperada}
                """, ct);
        if (filas != 1) throw new InvalidOperationException("Branch gallery write did not affect exactly one row.");

        await auditoria.RegistrarEstrictoAsync(ModuloSistema.Sucursales, AccionPermiso.Editar,
            "Galería privada de sucursal actualizada.", galeria.SucursalId, nameof(SucursalGaleria),
            valoresAnteriores: new { Version = versionEsperada, Cantidad = cantidadAnterior },
            valoresNuevos: new { galeria.Version, Cantidad = cantidadNueva, RetirosPendientes = pendientes.Count });
        ct.ThrowIfCancellationRequested();
        // Si falla CommitAsync, propagar el resultado incierto. No devolver false.
        await tx.CommitAsync(ct);
        return true;
    }

    public async Task<bool> ConfirmarRetirosAsync(StorageTenantContext tenant, int sucursalId,
        string version, IReadOnlyCollection<string> imagenesRetiradas, CancellationToken ct)
    {
        ExigirAutoridad(tenant, sucursalId);
        ArgumentNullException.ThrowIfNull(imagenesRetiradas);
        if (!EsId(version) || imagenesRetiradas.Count > 50 || imagenesRetiradas.Any(id => !EsId(id)))
            throw new BusinessRuleException("Las confirmaciones de retirada no son válidas.");
        ExigirUnidadTrabajoLimpia();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        if (!await BloquearSucursalAsync(tenant, sucursalId, tx, ct)) return false;
        var actual = await LeerAsync(tenant, sucursalId, ct);
        if (actual is null || actual.Version != version) return false;
        var estado = LeerEstado(actual);
        if (estado.Fotos.Any(f => imagenesRetiradas.Contains(f.Id))) return false;
        var restantes = estado.Pendientes.Except(imagenesRetiradas, StringComparer.Ordinal).ToList();
        if (restantes.Count != estado.Pendientes.Count)
        {
            var json = JsonSerializer.Serialize(restantes);
            var filas = await db.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE SucursalesGalerias SET PendientesRetiroJson={json}
                WHERE EmpresaId={tenant.EmpresaId} AND SucursalId={sucursalId} AND Version={version}
                """, ct);
            if (filas != 1) throw new InvalidOperationException("Branch gallery retirement confirmation mismatch.");
            await auditoria.RegistrarEstrictoAsync(ModuloSistema.Sucursales, AccionPermiso.Editar,
                "Retirada física de fotografías de sucursal confirmada.", sucursalId, nameof(SucursalGaleria),
                valoresAnteriores: new { RetirosPendientes = estado.Pendientes.Count },
                valoresNuevos: new { RetirosPendientes = restantes.Count, Version = version });
        }
        await tx.CommitAsync(ct);
        return true;
    }

    private Task<SucursalGaleria?> LeerAsync(StorageTenantContext tenant, int sucursalId, CancellationToken ct) =>
        db.Set<SucursalGaleria>().AsNoTracking().SingleOrDefaultAsync(g =>
            g.EmpresaId == tenant.EmpresaId && g.SucursalId == sucursalId, ct);

    private void ExigirAutoridad(StorageTenantContext tenant, int sucursalId)
    {
        ArgumentNullException.ThrowIfNull(tenant);
        if (sucursalId <= 0 || db.AuthorizedEmpresaId != tenant.EmpresaId)
            throw new ForbiddenAccessException("La galería requiere autoridad empresarial privada.");
    }

    private void ExigirUnidadTrabajoLimpia()
    {
        if (db.Database.CurrentTransaction is not null || db.ChangeTracker.HasChanges())
            throw new InvalidOperationException("Branch gallery requires an independent clean transaction.");
    }

    private async Task<bool> BloquearSucursalAsync(StorageTenantContext tenant, int sucursalId,
        IDbContextTransaction tx, CancellationToken ct)
    {
        // Lock de la fila padre, también cuando todavía no existe una galería.
        // Serializa primera creación, modificación y retirada para la sucursal.
        await using var cmd = db.Database.GetDbConnection().CreateCommand();
        cmd.Transaction = tx.GetDbTransaction();
        cmd.CommandText = "SELECT Id FROM Sucursales WHERE Id=@sucursal AND EmpresaId=@empresa AND Eliminado=0 FOR UPDATE";
        var sucursal = cmd.CreateParameter(); sucursal.ParameterName = "@sucursal"; sucursal.Value = sucursalId;
        var empresa = cmd.CreateParameter(); empresa.ParameterName = "@empresa"; empresa.Value = tenant.EmpresaId;
        cmd.Parameters.Add(sucursal); cmd.Parameters.Add(empresa);
        var result = await cmd.ExecuteScalarAsync(ct);
        return result is not null && result is not DBNull;
    }

    private static bool EsId(string? id) => Guid.TryParseExact(id, "N", out var guid) && id == guid.ToString("N");

    private static Estado LeerEstado(SucursalGaleria? galeria)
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
