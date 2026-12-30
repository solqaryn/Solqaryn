using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>GEO-05. Sólo la selección explícita añade referencias; el legado no se infiere.</summary>
public static class MonedaBaseModel
{
    public static void Configure(ModelBuilder model)
    {
        model.Entity<Moneda>().HasAlternateKey(x=>new{x.Id,x.Codigo}).HasName("AK_Moneda_IdCodigo");
        Configurar(model.Entity<ConfigEmpresa>(),"ConfigEmpresas");
        Configurar(model.Entity<EmpresaConfiguracion>(),"EmpresaConfiguraciones");
        // Los instrumentos monetarios históricos conservan su código, y un instrumento nuevo
        // deberá referir la especificación autorizada de la empresa; no es conversión FX.
        var cuenta=model.Entity<CuentaBancaria>();
        cuenta.Property<int?>(nameof(CuentaBancaria.MonedaCatalogoId));
        cuenta.Property<int?>(nameof(CuentaBancaria.MonedaEspecificacionId));
        cuenta.Property<int?>(nameof(CuentaBancaria.MonedaBaseAltaEspecificacionId));
        cuenta.HasOne<MonedaEspecificacion>().WithMany().HasForeignKey(nameof(CuentaBancaria.MonedaBaseAltaEspecificacionId))
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CuentasBancarias_MonedaBaseAlta");
        cuenta.HasIndex(nameof(CuentaBancaria.MonedaBaseAltaEspecificacionId)).HasDatabaseName("IX_CuentasBancarias_MonedaBaseAlta");
        cuenta.ToTable("CuentasBancarias",t=>t.HasCheckConstraint("CK_CuentaBancaria_MonedaSecundaria",
            "MonedaBaseAltaEspecificacionId IS NULL OR (MonedaCatalogoId IS NOT NULL AND MonedaEspecificacionId IS NOT NULL AND MonedaEspecificacionId<>MonedaBaseAltaEspecificacionId AND SaldoInicial=0)"));
        cuenta.HasOne<Moneda>().WithMany().HasForeignKey("MonedaCatalogoId","Moneda")
            .HasPrincipalKey(nameof(Moneda.Id),nameof(Moneda.Codigo)).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CuentasBancarias_MonedaCodigo");
        cuenta.HasOne<MonedaEspecificacion>().WithMany().HasForeignKey("MonedaCatalogoId","MonedaEspecificacionId")
            .HasPrincipalKey(nameof(MonedaEspecificacion.MonedaId),nameof(MonedaEspecificacion.Id)).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CuentasBancarias_MonedaEspecificacion");
        cuenta.HasIndex("MonedaCatalogoId","Moneda").HasDatabaseName("IX_CuentasBancarias_MonedaCodigo");
        cuenta.HasIndex("MonedaCatalogoId","MonedaEspecificacionId").HasDatabaseName("IX_CuentasBancarias_MonedaEspecificacion");
        cuenta.ToTable("CuentasBancarias",t=>t.HasCheckConstraint("CK_CuentaBancaria_Moneda_Seleccion",
            "(MonedaCatalogoId IS NULL AND MonedaEspecificacionId IS NULL) OR (MonedaCatalogoId IS NOT NULL AND MonedaEspecificacionId IS NOT NULL)"));
    }
    private static void Configurar<T>(EntityTypeBuilder<T> b,string tabla) where T:class
    {
        b.Property<int?>("PaisMonedaBaseId");
        b.Property<int?>("MonedaCatalogoId");
        b.Property<int?>("MonedaEspecificacionId");
        b.HasOne<PaisMoneda>().WithMany().HasForeignKey("PaisMonedaBaseId","MonedaCatalogoId")
            .HasPrincipalKey(nameof(PaisMoneda.PaisId),nameof(PaisMoneda.MonedaId)).OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName($"FK_{tabla}_PaisMonedaBase");
        b.HasOne<Moneda>().WithMany().HasForeignKey("MonedaCatalogoId","Moneda")
            .HasPrincipalKey(nameof(Moneda.Id),nameof(Moneda.Codigo)).OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName($"FK_{tabla}_MonedaCodigo");
        b.HasOne<MonedaEspecificacion>().WithMany().HasForeignKey("MonedaCatalogoId","MonedaEspecificacionId")
            .HasPrincipalKey(nameof(MonedaEspecificacion.MonedaId),nameof(MonedaEspecificacion.Id)).OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName($"FK_{tabla}_MonedaEspecificacion");
        b.HasIndex("PaisMonedaBaseId","MonedaCatalogoId").HasDatabaseName($"IX_{tabla}_PaisMonedaBase");
        b.HasIndex("MonedaCatalogoId","Moneda").HasDatabaseName($"IX_{tabla}_MonedaCodigo");
        b.HasIndex("MonedaCatalogoId","MonedaEspecificacionId").HasDatabaseName($"IX_{tabla}_MonedaEspecificacion");
        b.ToTable(tabla,t=>t.HasCheckConstraint($"CK_{tabla}_MonedaBaseSeleccion",
            "(PaisMonedaBaseId IS NULL AND MonedaCatalogoId IS NULL AND MonedaEspecificacionId IS NULL) OR "+
            "(PaisMonedaBaseId IS NOT NULL AND MonedaCatalogoId IS NOT NULL AND MonedaEspecificacionId IS NOT NULL)"));
    }
}
