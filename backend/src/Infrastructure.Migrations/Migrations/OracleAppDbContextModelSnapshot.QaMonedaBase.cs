using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaMonedaBase(ModelBuilder model)
    {
        const string moneda="Solqaryn.Domain.Entities.Moneda";
        const string especificacion="Solqaryn.Domain.Entities.MonedaEspecificacion";
        const string paisMoneda="Solqaryn.Domain.Entities.PaisMoneda";
        model.Entity(moneda,b=>b.HasAlternateKey("Id","Codigo").HasName("AK_Moneda_IdCodigo"));
        model.Entity(especificacion,b=>{
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("MonedaId").HasColumnType("int");
            b.Property<int>("Version").HasColumnType("int");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<string>("Simbolo").IsRequired().HasMaxLength(12).HasColumnType("varchar(12)");
            b.Property<int>("Decimales").HasColumnType("int");
            b.Property<DateTime>("FechaRegistroUtc").HasColumnType("datetime(6)");
            b.Property<bool>("Activa").HasColumnType("tinyint(1)");
            b.Property<int?>("ClaveActiva").HasColumnType("int");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasAlternateKey("MonedaId","Id").HasName("AK_MonedaEspecificacion_MonedaId");
            b.HasIndex("MonedaId","Version").IsUnique().HasDatabaseName("UX_MonedaEspecificacion_Version");
            b.HasIndex("MonedaId","ClaveActiva").IsUnique().HasDatabaseName("UX_MonedaEspecificacion_Activa");
            b.HasIndex("FuenteId").HasDatabaseName("IX_MonedaEspecificacion_Fuente");
            b.ToTable("MonedaEspecificaciones",t=>{
                t.HasCheckConstraint("CK_MonedaEspecificacion_Version","Version > 0 AND Revision > 0");
                t.HasCheckConstraint("CK_MonedaEspecificacion_Decimales","Decimales BETWEEN 0 AND 4");
                t.HasCheckConstraint("CK_MonedaEspecificacion_Estado","(Activa=1 AND ClaveActiva IS NOT NULL AND ClaveActiva=1) OR (Activa=0 AND ClaveActiva IS NULL)");
            });
        });
        model.Entity(especificacion,b=>{
            b.HasOne(moneda,null).WithMany().HasForeignKey("MonedaId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_MonedaEspecificacion_Moneda");
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico",null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_MonedaEspecificacion_Fuente");
        });
        void Agregar(string entidad,string tabla,bool configuracion)
        {
            model.Entity(entidad,b=>{
                b.Property<int?>("MonedaCatalogoId").HasColumnType("int");
                b.Property<int?>("MonedaEspecificacionId").HasColumnType("int");
                if(configuracion)
                {
                    b.Property<int?>("PaisMonedaBaseId").HasColumnType("int");
                    b.HasOne(paisMoneda,null).WithMany().HasForeignKey("PaisMonedaBaseId","MonedaCatalogoId").HasPrincipalKey("PaisId","MonedaId").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{tabla}_PaisMonedaBase");
                    b.HasIndex("PaisMonedaBaseId","MonedaCatalogoId").HasDatabaseName($"IX_{tabla}_PaisMonedaBase");
                }
                b.HasOne(moneda,null).WithMany().HasForeignKey("MonedaCatalogoId","Moneda").HasPrincipalKey("Id","Codigo").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{tabla}_MonedaCodigo");
                b.HasOne(especificacion,null).WithMany().HasForeignKey("MonedaCatalogoId","MonedaEspecificacionId").HasPrincipalKey("MonedaId","Id").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{tabla}_MonedaEspecificacion");
                b.HasIndex("MonedaCatalogoId","Moneda").HasDatabaseName($"IX_{tabla}_MonedaCodigo");
                b.HasIndex("MonedaCatalogoId","MonedaEspecificacionId").HasDatabaseName($"IX_{tabla}_MonedaEspecificacion");
                b.ToTable(tabla,t=>t.HasCheckConstraint(configuracion?$"CK_{tabla}_MonedaBaseSeleccion":"CK_CuentaBancaria_Moneda_Seleccion",
                    configuracion?"(PaisMonedaBaseId IS NULL AND MonedaCatalogoId IS NULL AND MonedaEspecificacionId IS NULL) OR (PaisMonedaBaseId IS NOT NULL AND MonedaCatalogoId IS NOT NULL AND MonedaEspecificacionId IS NOT NULL)":
                    "(MonedaCatalogoId IS NULL AND MonedaEspecificacionId IS NULL) OR (MonedaCatalogoId IS NOT NULL AND MonedaEspecificacionId IS NOT NULL)"));
            });
        }
        Agregar("Solqaryn.Domain.Entities.ConfigEmpresa","ConfigEmpresas",true);
        Agregar("Solqaryn.Domain.Entities.EmpresaConfiguracion","EmpresaConfiguraciones",true);
        Agregar("Solqaryn.Domain.Entities.Bancos.CuentaBancaria","CuentasBancarias",false);
        model.Entity("Solqaryn.Domain.Entities.Bancos.CuentaBancaria",b=>{
            b.Property<int?>("MonedaBaseAltaEspecificacionId").HasColumnType("int");
            b.HasOne(especificacion,null).WithMany().HasForeignKey("MonedaBaseAltaEspecificacionId")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CuentasBancarias_MonedaBaseAlta");
            b.HasIndex("MonedaBaseAltaEspecificacionId").HasDatabaseName("IX_CuentasBancarias_MonedaBaseAlta");
            b.ToTable("CuentasBancarias",t=>t.HasCheckConstraint("CK_CuentaBancaria_MonedaSecundaria",
                "MonedaBaseAltaEspecificacionId IS NULL OR (MonedaCatalogoId IS NOT NULL AND MonedaEspecificacionId IS NOT NULL AND MonedaEspecificacionId<>MonedaBaseAltaEspecificacionId AND SaldoInicial=0)"));
        });
        QaLiquidacion(model);
    }
}
