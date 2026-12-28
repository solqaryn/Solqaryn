using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaCampanasVitrina(ModelBuilder m)
    {
        const string campana="Solqaryn.Domain.Entities.CampanaVitrina";
        const string producto="Solqaryn.Domain.Entities.CampanaVitrinaProducto";
        const string categoria="Solqaryn.Domain.Entities.CampanaVitrinaCategoria";
        m.Entity(campana,b=>{
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("EmpresaId").HasColumnType("int");
            b.Property<int>("Tipo").HasColumnType("int");
            b.Property<int>("Estado").HasColumnType("int");
            b.Property<int>("Modo").HasColumnType("int");
            b.Property<string>("Titulo").IsRequired().HasMaxLength(80).HasColumnType("varchar(80)");
            b.Property<int>("Prioridad").HasColumnType("int");
            b.Property<int>("Limite").HasColumnType("int");
            b.Property<DateTime?>("InicioUtc").HasColumnType("datetime(6)");
            b.Property<DateTime?>("FinUtc").HasColumnType("datetime(6)");
            b.Property<int?>("RankingDias").HasColumnType("int");
            b.Property<int?>("RankingCanal").HasColumnType("int");
            b.Property<int?>("RankingCriterio").HasColumnType("int");
            b.Property<long>("Version").IsConcurrencyToken().HasColumnType("bigint");
            b.Property<DateTime>("ActualizadaUtc").HasColumnType("datetime(6)");
            b.HasKey("Id");
            b.HasAlternateKey("EmpresaId","Id").HasName("AK_CampanasVitrina_EmpresaId_Id");
            b.HasIndex("EmpresaId","Estado","Prioridad","Id").HasDatabaseName("IX_CampanasVitrina_EstadoOrden");
            b.ToTable("CampanasVitrina",t=>{
                t.HasCheckConstraint("CK_CampanaVitrina_Tipo","Tipo BETWEEN 1 AND 6");
                t.HasCheckConstraint("CK_CampanaVitrina_Estado","Estado BETWEEN 1 AND 3");
                t.HasCheckConstraint("CK_CampanaVitrina_Modo","Modo BETWEEN 1 AND 2");
                t.HasCheckConstraint("CK_CampanaVitrina_Limites","Prioridad BETWEEN 1 AND 100 AND Limite BETWEEN 1 AND 50 AND Version>0");
                t.HasCheckConstraint("CK_CampanaVitrina_Vigencia","InicioUtc IS NULL OR FinUtc IS NULL OR InicioUtc<FinUtc");
            });
        });
        m.Entity(producto,b=>{
            b.Property<int>("EmpresaId").HasColumnType("int");
            b.Property<int>("CampanaId").HasColumnType("int");
            b.Property<int>("ProductoId").HasColumnType("int");
            b.HasKey("EmpresaId","CampanaId","ProductoId");
            b.HasIndex("EmpresaId","ProductoId").HasDatabaseName("IX_CampanaVitrinaProductos_Producto");
            b.ToTable("CampanaVitrinaProductos");
            b.HasOne(campana,null).WithMany("Productos").HasForeignKey("EmpresaId","CampanaId")
                .HasPrincipalKey("EmpresaId","Id").OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("FK_CampanaVitrinaProductos_Campana").IsRequired();
        });
        m.Entity(categoria,b=>{
            b.Property<int>("EmpresaId").HasColumnType("int");
            b.Property<int>("CampanaId").HasColumnType("int");
            b.Property<int>("CategoriaId").HasColumnType("int");
            b.HasKey("EmpresaId","CampanaId","CategoriaId");
            b.HasIndex("EmpresaId","CategoriaId").HasDatabaseName("IX_CampanaVitrinaCategorias_Categoria");
            b.ToTable("CampanaVitrinaCategorias");
            b.HasOne(campana,null).WithMany("Categorias").HasForeignKey("EmpresaId","CampanaId")
                .HasPrincipalKey("EmpresaId","Id").OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("FK_CampanaVitrinaCategorias_Campana").IsRequired();
        });
        m.Entity("Solqaryn.Domain.Entities.Venta",b=>b.HasIndex("EmpresaId","Estado","FechaConfirmacion","Id")
            .HasDatabaseName("IX_Ventas_QaRankingConfirmacion"));
        m.Entity(campana,b=>b.HasOne("Solqaryn.Domain.Entities.Empresa",null).WithMany()
            .HasForeignKey("EmpresaId").OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_CampanasVitrina_Empresa").IsRequired());
    }
}
