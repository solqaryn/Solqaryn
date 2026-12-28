using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaCajaFisica(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity("Solqaryn.Domain.Entities.Cajas.Caja", b =>
        {
            b.Property<string>("Codigo").HasMaxLength(40).HasColumnType("varchar(40)");
            b.Property<int?>("SucursalId").HasColumnType("int");
            b.Property<int?>("AlmacenId").HasColumnType("int");
            b.Property<int?>("UbicacionAlmacenId").HasColumnType("int");
            b.Property<int?>("ResponsableUsuarioId").HasColumnType("int");
            b.HasIndex("EmpresaId","Codigo").IsUnique().HasDatabaseName("UX_Cajas_Empresa_CodigoFisico");
            b.HasIndex("EmpresaId","SucursalId").HasDatabaseName("IX_Cajas_Empresa_Sucursal");
            b.HasIndex("SucursalId","AlmacenId").HasDatabaseName("IX_Cajas_Sucursal_Almacen");
            b.HasIndex("AlmacenId","UbicacionAlmacenId").HasDatabaseName("IX_Cajas_Almacen_Ubicacion");
            b.HasIndex("ResponsableUsuarioId","EmpresaId").HasDatabaseName("IX_Cajas_Responsable_Empresa");
            b.ToTable("Cajas",null,t=>t.HasCheckConstraint("CK_Cajas_IdentidadFisica",QaCajaFisicaPhysicalContract.CheckCaja));
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.Almacen",b =>
        {
            b.HasIndex("SucursalId","Id").IsUnique().HasDatabaseName("UX_Almacenes_SucursalId_Id");
        });
        modelBuilder.Entity("Solqaryn.Domain.Entities.Cajas.CajaSesion",b =>
        {
            b.Property<string>("CodigoCajaApertura").HasMaxLength(40).HasColumnType("varchar(40)");
            b.Property<int?>("SucursalAperturaId").HasColumnType("int");
            b.Property<int?>("AlmacenAperturaId").HasColumnType("int");
            b.Property<int?>("UbicacionAperturaId").HasColumnType("int");
            b.Property<int?>("ResponsableAperturaUsuarioId").HasColumnType("int");
            b.ToTable("CajaSesiones",null,t=>t.HasCheckConstraint("CK_CajaSesiones_IdentidadApertura",QaCajaFisicaPhysicalContract.CheckSesion));
        });
    }
}
