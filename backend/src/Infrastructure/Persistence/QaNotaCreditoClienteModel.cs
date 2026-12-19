using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Solqaryn.Domain.Entities;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Infrastructure.Persistence;

internal static class QaNotaCreditoClienteModel
{
    internal static void Configure(ModelBuilder model, AppDbContext db)
    {
        var nota = model.Entity<NotaCreditoCliente>();
        nota.HasAlternateKey(x => new { x.FacturaId, x.Id }).HasName("AK_NotasCliente_Factura_Id");
        model.Entity<DevolucionCliente>().HasAlternateKey(x => new { x.VentaId, x.Id }).HasName("AK_DevolCli_Venta_Id");
        var factura = model.Entity<Factura>();
        factura.Property(x => x.TotalCreditoAplicado).HasPrecision(18,2).HasDefaultValue(0m);
        var em = model.Entity<EmisionNotaCreditoCliente>();
        em.ToTable("EmisionesNotasCreditoCliente", t =>
        {
            t.HasCheckConstraint("CK_EmNotaCli_Importe", "`Importe` > 0");
            t.HasCheckConstraint("CK_EmNotaCli_Anulacion", "(`AnuladaUtc` IS NULL AND `AnuladaPorUsuarioId` IS NULL AND `MotivoAnulacion` IS NULL) OR (`AnuladaUtc` IS NOT NULL AND `AnuladaUtc` >= `EmitidaUtc` AND `AnuladaPorUsuarioId` IS NOT NULL AND `MotivoAnulacion` IS NOT NULL AND CHAR_LENGTH(`MotivoAnulacion`) > 0)");
        });
        em.HasKey(x => x.Id);
        em.HasAlternateKey(x => new { x.EmpresaId, x.Id }).HasName("AK_EmNotaCli_Emp_Id");
        em.Property(x => x.Importe).HasPrecision(18,2);
        em.Property(x => x.Moneda).HasMaxLength(3).IsRequired();
        em.Property(x => x.MotivoAnulacion).HasMaxLength(500);
        em.HasIndex(x => x.NotaCreditoClienteId).IsUnique().HasDatabaseName("UX_EmNotaCli_Nota");
        em.HasIndex(x => new { x.EmpresaId, x.FacturaOrigenId, x.AnuladaUtc }).HasDatabaseName("IX_EmNotaCli_Factura");
        em.HasIndex(x => new { x.EmpresaId, x.DevolucionClienteId, x.AnuladaUtc }).HasDatabaseName("IX_EmNotaCli_Devol");
        em.HasOne<Empresa>().WithMany().HasForeignKey(x => x.EmpresaId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_EmNotaCli_Empresa");
        em.HasOne<NotaCreditoCliente>().WithMany()
            .HasForeignKey(x => new { x.FacturaOrigenId, x.NotaCreditoClienteId })
            .HasPrincipalKey(x => new { x.FacturaId, x.Id })
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_EmNotaCli_Nota");
        em.HasOne<DevolucionCliente>().WithMany()
            .HasForeignKey(x => new { x.VentaOrigenId, x.DevolucionClienteId })
            .HasPrincipalKey(x => new { x.VentaId, x.Id })
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_EmNotaCli_Devolucion");
        em.HasQueryFilter("NotaClienteTenant", x => db.AuthorizedEmpresaId.HasValue && x.EmpresaId == db.AuthorizedEmpresaId.Value);

        var ap = model.Entity<AplicacionNotaCreditoCliente>();
        ap.ToTable("AplicacionesNotasCreditoCliente", t =>
        {
            t.HasCheckConstraint("CK_ApNotaCli_Importe", "`Importe` > 0");
            t.HasCheckConstraint("CK_ApNotaCli_Reversion", "(`RevertidaUtc` IS NULL AND `RevertidaPorUsuarioId` IS NULL AND `MotivoReversion` IS NULL) OR (`RevertidaUtc` IS NOT NULL AND `RevertidaUtc` >= `AplicadaUtc` AND `RevertidaPorUsuarioId` IS NOT NULL AND `MotivoReversion` IS NOT NULL AND CHAR_LENGTH(`MotivoReversion`) > 0)");
        });
        ap.HasKey(x => x.Id);
        ap.Property(x => x.Importe).HasPrecision(18,2);
        ap.Property(x => x.ClaveOperacion).HasMaxLength(120).IsRequired();
        ap.Property(x => x.MotivoReversion).HasMaxLength(500);
        ap.HasIndex(x => new { x.EmisionId, x.ClaveOperacion }).IsUnique().HasDatabaseName("UX_ApNotaCli_Operacion");
        ap.HasIndex(x => new { x.EmpresaId, x.FacturaId, x.RevertidaUtc }).HasDatabaseName("IX_ApNotaCli_Factura");
        ap.HasIndex(x => new { x.EmpresaId, x.EmisionId, x.RevertidaUtc }).HasDatabaseName("IX_ApNotaCli_Emision");
        ap.HasOne<EmisionNotaCreditoCliente>().WithMany()
            .HasForeignKey(x => new { x.EmpresaId, x.EmisionId })
            .HasPrincipalKey(x => new { x.EmpresaId, x.Id })
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ApNotaCli_Emision");
        ap.HasQueryFilter("NotaClienteTenant", x => db.AuthorizedEmpresaId.HasValue && x.EmpresaId == db.AuthorizedEmpresaId.Value);
        // FKs a Facturas por EmpresaId + Id existen en la migración Oracle. No
        // convertir el owner nullable de Facturas históricas en clave EF obligatoria.
    }

    internal static void ValidarEscrituras(AppDbContext db)
    {
        foreach (var e in db.ChangeTracker.Entries<EmisionNotaCreditoCliente>())
            Validar(e, e.Entity.EmpresaId, db.AuthorizedEmpresaId,
                nameof(EmisionNotaCreditoCliente.AnuladaUtc), nameof(EmisionNotaCreditoCliente.AnuladaPorUsuarioId),
                nameof(EmisionNotaCreditoCliente.MotivoAnulacion));
        foreach (var e in db.ChangeTracker.Entries<AplicacionNotaCreditoCliente>())
            Validar(e, e.Entity.EmpresaId, db.AuthorizedEmpresaId,
                nameof(AplicacionNotaCreditoCliente.RevertidaUtc), nameof(AplicacionNotaCreditoCliente.RevertidaPorUsuarioId),
                nameof(AplicacionNotaCreditoCliente.MotivoReversion));
    }

    private static void Validar(EntityEntry e,int empresa,int? autorizada, params string[] mutables)
    {
        if (e.State is not (EntityState.Added or EntityState.Modified or EntityState.Deleted)) return;
        if (autorizada is not > 0 || empresa != autorizada || e.State == EntityState.Deleted ||
            e.State == EntityState.Modified && e.Properties.Any(p => p.IsModified && !mutables.Contains(p.Metadata.Name)))
            throw new ForbiddenAccessException("La operación no puede modificar el origen o el registro de otra empresa.");
    }
}
