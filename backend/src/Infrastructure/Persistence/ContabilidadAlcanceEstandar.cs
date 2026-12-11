using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>Autoridad contable sin cambios físicos ni atribución histórica por inferencia.</summary>
internal static class ContabilidadAlcanceEstandar
{
    internal static bool Afecta(object entity) =>
        entity is CuentaContable or PeriodoContable or AsientoContable or AsientoDetalle or ConfiguracionContable;

    internal static void Configure(ModelBuilder model, AppDbContext db)
    {
        model.Entity<CuentaContable>().HasQueryFilter("ContabilidadEmpresa", c =>
            !db.CommercialRequestRequiresTenant || (db.AuthorizedEmpresaId.HasValue &&
                db.RegistrosAuditoria.Count(r => r.Entidad == nameof(CuentaContable) && r.ReferenciaId == c.Id &&
                    r.Modulo == ModuloSistema.Finanzas && r.Accion == AccionPermiso.Crear &&
                    r.Motivo == ContabilidadEvidencia.MotivoTitularidad && r.Resultado == "Exito") == 1 &&
                db.RegistrosAuditoria.Any(r => r.Entidad == nameof(CuentaContable) && r.ReferenciaId == c.Id &&
                    r.Modulo == ModuloSistema.Finanzas && r.Accion == AccionPermiso.Crear &&
                    r.Motivo == ContabilidadEvidencia.MotivoTitularidad && r.Resultado == "Exito" &&
                    r.EmpresaId == db.AuthorizedEmpresaId && r.UsuarioId > 0 &&
                    r.AmbitoAutoridad == AmbitoAutorizacion.Empresa &&
                    r.OrigenAutorizacion == OrigenAutorizacion.MembresiaEmpresa)));
        model.Entity<PeriodoContable>().HasQueryFilter("ContabilidadEmpresa", p =>
            !db.CommercialRequestRequiresTenant || (db.AuthorizedEmpresaId.HasValue &&
                db.RegistrosAuditoria.Count(r => r.Entidad == nameof(PeriodoContable) && r.ReferenciaId == p.Id &&
                    r.Modulo == ModuloSistema.Configuracion && r.Accion == AccionPermiso.Crear &&
                    r.Motivo == ContabilidadEvidencia.MotivoTitularidad && r.Resultado == "Exito") == 1 &&
                db.RegistrosAuditoria.Any(r => r.Entidad == nameof(PeriodoContable) && r.ReferenciaId == p.Id &&
                    r.Modulo == ModuloSistema.Configuracion && r.Accion == AccionPermiso.Crear &&
                    r.Motivo == ContabilidadEvidencia.MotivoTitularidad && r.Resultado == "Exito" &&
                    r.EmpresaId == db.AuthorizedEmpresaId && r.UsuarioId > 0 &&
                    r.AmbitoAutoridad == AmbitoAutorizacion.Empresa &&
                    r.OrigenAutorizacion == OrigenAutorizacion.MembresiaEmpresa)));
        model.Entity<AsientoContable>().HasQueryFilter("ContabilidadEmpresa", a =>
            !db.CommercialRequestRequiresTenant || (db.AuthorizedEmpresaId.HasValue &&
                db.RegistrosAuditoria.Count(r => r.Entidad == nameof(AsientoContable) && r.ReferenciaId == a.Id &&
                    r.Modulo == ModuloSistema.Finanzas && r.Accion == AccionPermiso.Crear &&
                    r.Motivo == ContabilidadEvidencia.MotivoTitularidad && r.Resultado == "Exito") == 1 &&
                db.RegistrosAuditoria.Any(r => r.Entidad == nameof(AsientoContable) && r.ReferenciaId == a.Id &&
                    r.Modulo == ModuloSistema.Finanzas && r.Accion == AccionPermiso.Crear &&
                    r.Motivo == ContabilidadEvidencia.MotivoTitularidad && r.Resultado == "Exito" &&
                    r.EmpresaId == db.AuthorizedEmpresaId && r.UsuarioId > 0 &&
                    r.AmbitoAutoridad == AmbitoAutorizacion.Empresa &&
                    r.OrigenAutorizacion == OrigenAutorizacion.MembresiaEmpresa)));
        model.Entity<AsientoDetalle>().HasQueryFilter("ContabilidadEmpresa", d =>
            !db.CommercialRequestRequiresTenant || (db.AuthorizedEmpresaId.HasValue &&
                db.AsientosContables.Any(a => a.Id == d.AsientoContableId)));
        model.Entity<ConfiguracionContable>().HasQueryFilter("ContabilidadEmpresa", c =>
            !db.CommercialRequestRequiresTenant || (db.AuthorizedEmpresaId.HasValue &&
                db.Set<CuentaContable>().Any(a => a.Id == c.CuentaDebeId) &&
                db.Set<CuentaContable>().Any(a => a.Id == c.CuentaHaberId)));
    }

    internal static async Task ValidateWritesAsync(AppDbContext db, CancellationToken ct)
    {
        if (!db.CommercialRequestRequiresTenant) return;
        var entries = db.ChangeTracker.Entries()
            .Where(e => Afecta(e.Entity) && e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)
            .ToList();
        if (entries.Count == 0) return;
        if (db.AuthorizedEmpresaId is not int empresa || empresa <= 0 ||
            db.ContabilidadEmpresaEscritura != empresa || db.Database.CurrentTransaction is null)
            throw new ForbiddenAccessException("Las escrituras contables requieren una operación empresarial transaccional.");
        foreach (var entry in entries)
        {
            if (entry.State == EntityState.Deleted)
                throw new ForbiddenAccessException("No se permite eliminar registros contables mediante esta operación.");
            switch (entry.Entity)
            {
                case CuentaContable cuenta:
                    if (entry.State != EntityState.Added &&
                        !await db.Set<CuentaContable>().AsNoTracking().AnyAsync(c => c.Id == cuenta.Id, ct))
                        throw new ForbiddenAccessException("La cuenta contable no está disponible.");
                    if (cuenta.CuentaPadreId is int padre &&
                        !await db.Set<CuentaContable>().AsNoTracking().AnyAsync(c => c.Id == padre, ct))
                        throw new ForbiddenAccessException("La cuenta padre no está disponible.");
                    if (entry.State == EntityState.Added) db.ContabilidadAltasPendientes.Add(cuenta);
                    break;
                case PeriodoContable periodo:
                    if (entry.State != EntityState.Added &&
                        !await db.PeriodosContables.AsNoTracking().AnyAsync(p => p.Id == periodo.Id, ct))
                        throw new ForbiddenAccessException("El período contable no está disponible.");
                    if (entry.State == EntityState.Added) db.ContabilidadAltasPendientes.Add(periodo);
                    break;
                case AsientoContable asiento:
                    if (entry.State != EntityState.Added)
                        throw new ForbiddenAccessException("El asiento confirmado no puede modificarse.");
                    db.ContabilidadAltasPendientes.Add(asiento);
                    break;
                case AsientoDetalle detalle:
                    if (entry.State != EntityState.Added ||
                        !entries.Any(e => e.State == EntityState.Added && e.Entity is AsientoContable a &&
                            a.Detalles.Contains(detalle)) ||
                        !await db.Set<CuentaContable>().AsNoTracking().AnyAsync(c => c.Id == detalle.CuentaContableId, ct))
                        throw new ForbiddenAccessException("La línea contable requiere un asiento nuevo y una cuenta propia.");
                    break;
                default:
                    throw new ForbiddenAccessException("No existe una operación HTTP autorizada para modificar esta configuración contable.");
            }
        }
    }

    internal static async Task VerificarAltasAsync(AppDbContext db)
    {
        foreach (var entity in db.ContabilidadAltasPendientes)
        {
            var confirmed = entity switch
            {
                CuentaContable c => c.Id > 0 && await db.Set<CuentaContable>().AsNoTracking().AnyAsync(x => x.Id == c.Id),
                PeriodoContable p => p.Id > 0 && await db.PeriodosContables.AsNoTracking().AnyAsync(x => x.Id == p.Id),
                AsientoContable a => a.Id > 0 && await db.AsientosContables.AsNoTracking().AnyAsync(x => x.Id == a.Id),
                _ => false
            };
            if (!confirmed)
                throw new ConflictException("No se confirmó la titularidad de la creación contable.");
        }
    }
}
