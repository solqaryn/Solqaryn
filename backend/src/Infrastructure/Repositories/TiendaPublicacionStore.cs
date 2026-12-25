using Microsoft.EntityFrameworkCore;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class TiendaPublicacionStore(AppDbContext db, IAuditoriaService auditoria, ICurrentUserService current, IUsuarioScopeService scope) : ITiendaPublicacionStore
{
    private async Task ValidarAsync(int empresa, bool mutar, CancellationToken ct)
    {
        if (empresa <= 0 || !current.EstaAutenticado)
            throw new ForbiddenAccessException("No hay una empresa autorizada.");
        if (current.EsSesionPlataforma && current.EmpresaEntradaId is null &&
            current.RevisionPlataformaId is null && db.AuthorizedEmpresaId is null &&
            await scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,
                mutar ? AccionPermiso.Editar : AccionPermiso.Ver, ct))
            return;
        if (!mutar && !current.EsSesionPlataforma && db.AuthorizedEmpresaId == empresa) return;
        throw new ForbiddenAccessException("Se requiere autorización de plataforma para administrar la publicación.");
    }

    public Task AutorizarMutacionAsync(int empresaId,CancellationToken ct)=>ValidarAsync(empresaId,true,ct);
    public async Task AuditarVinculacionAsync(int empresaId,string estado,CancellationToken ct)
    {
        await ValidarAsync(empresaId,true,ct);
        await auditoria.RegistrarEstrictoAsync(ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,"Vinculación de dominio de empresa.",empresaId,entidad:nameof(TiendaPublicacion),valoresNuevos:new {Estado=estado});
    }

    public async Task<bool> EmpresaActivaAsync(int empresa, CancellationToken ct)
    {
        await ValidarAsync(empresa, false, ct);
        return await db.Set<Empresa>().AnyAsync(e => e.Id == empresa && e.Activa && !e.Eliminado, ct);
    }

    public async Task<TiendaPublicacion?> LeerAsync(int empresa, CancellationToken ct)
    {
        await ValidarAsync(empresa, false, ct);
        return await db.Set<TiendaPublicacion>().AsNoTracking().SingleOrDefaultAsync(x => x.EmpresaId == empresa, ct);
    }

    public async Task GuardarAsync(TiendaPublicacion registro, string? versionAnterior, CancellationToken ct)
    {
        await ValidarAsync(registro.EmpresaId, true, ct);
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
            await auditoria.RegistrarEstrictoAsync(ModuloSistema.ConfiguracionPlataforma, AccionPermiso.Editar,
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
        new { x.EmpresaId, x.Slug, x.Publicada, x.SlugAutorizado, x.SubdominioAutorizado, x.DominioPropioAutorizado, x.SlugHabilitado, x.SubdominioHabilitado, x.DominioPropioHabilitado, x.SlugPrivadoHabilitado, x.SubdominioPrivadoHabilitado, x.DominioPropioPrivadoHabilitado, x.DominioPropio,
            x.Principal, x.DominioVerificadoUtc, x.DominioValidoHastaUtc };
}
