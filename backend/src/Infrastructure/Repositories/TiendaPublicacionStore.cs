using Microsoft.EntityFrameworkCore;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class TiendaPublicacionStore(AppDbContext db, IAuditoriaService auditoria) : ITiendaPublicacionStore
{
    private void Validar(int empresa)
    {
        if (db.AuthorizedEmpresaId != empresa || empresa <= 0)
            throw new ForbiddenAccessException("No hay una empresa autorizada.");
    }

    public Task<bool> EmpresaActivaAsync(int empresa, CancellationToken ct)
    {
        Validar(empresa);
        return db.Set<Empresa>().AnyAsync(e => e.Id == empresa && e.Activa, ct);
    }

    public Task<TiendaPublicacion?> LeerAsync(int empresa, CancellationToken ct)
    {
        Validar(empresa);
        return db.Set<TiendaPublicacion>().AsNoTracking().SingleOrDefaultAsync(x => x.EmpresaId == empresa, ct);
    }

    public async Task GuardarAsync(TiendaPublicacion registro, string? versionAnterior, CancellationToken ct)
    {
        Validar(registro.EmpresaId);
        var antes = await LeerAsync(registro.EmpresaId, ct);
        if (antes?.Version != versionAnterior)
            throw new ConflictException("La publicación cambió. Recarga antes de guardar.");

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        try
        {
            registro.Version = Guid.NewGuid().ToString("N");
            var entries = db.Set<TiendaPublicacion>();
            if (versionAnterior is null) entries.Add(registro);
            else
            {
                var entry = entries.Update(registro);
                entry.Property(x => x.Version).OriginalValue = versionAnterior;
            }
            await db.SaveChangesAsync(ct);
            await auditoria.RegistrarEstrictoAsync(ModuloSistema.Configuracion, AccionPermiso.Editar,
                "Registro de tienda actualizado.", registro.EmpresaId, entidad: nameof(TiendaPublicacion),
                valoresAnteriores: antes is null ? null : Auditoria(antes), valoresNuevos: Auditoria(registro));
            await tx.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("La publicación cambió. Recarga antes de guardar.");
        }
        catch (DbUpdateException ex) when (ex.GetBaseException() is MySqlException { Number: 1062 })
        {
            throw new ConflictException("Esa dirección no está disponible o la publicación cambió. Recarga e intenta de nuevo.");
        }
    }

    private static object Auditoria(TiendaPublicacion x) =>
        new { x.EmpresaId, x.Slug, x.Publicada, x.SubdominioHabilitado, x.DominioPropio,
            x.Principal, x.DominioVerificadoUtc, x.DominioValidoHastaUtc };
}
