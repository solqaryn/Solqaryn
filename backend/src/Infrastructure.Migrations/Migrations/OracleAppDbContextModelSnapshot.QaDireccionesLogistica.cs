using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
partial class OracleAppDbContextModelSnapshot
{
    private static void QaDireccionesLogistica(ModelBuilder model)
    {
        const string pais="Solqaryn.Domain.Entities.Pais";
        const string division="Solqaryn.Domain.Entities.DivisionAdministrativa";
        const string localidad="Solqaryn.Domain.Entities.LocalidadGeografica";
        model.Entity(localidad,b=>b.HasAlternateKey("PaisId","DivisionId","Id").HasName("AK_Localidad_PaisDivisionId"));
        foreach(var (tipo,tabla) in new (string,string)[]{("Empresa","Empresas"),("EmpresaConfiguracion","EmpresaConfiguraciones"),("Cliente","Clientes"),("Proveedor","Proveedores"),("Sucursal","Sucursales"),("TiendaDireccionCliente","TiendaDireccionesCliente"),("CostoEnvio","CostosEnvio")})
        {
            var s=QaDireccionesPhysicalContract.Prefijo(tabla);var c=QaDireccionesPhysicalContract.Clave(tabla);
            model.Entity("Solqaryn.Domain.Entities."+tipo,b=>{
                foreach(var k in new[]{"Pais","Division","Localidad"})b.Property<int?>(k+s+"Id").HasColumnType("int");
                if(s=="Direccion")
                {
                    b.Property<string>("ZonaDireccion").HasMaxLength(150).HasColumnType("varchar(150)");
                    b.Property<string>("CodigoPostalDireccion").HasMaxLength(32).HasColumnType("varchar(32)");
                }
                b.HasIndex($"Pais{s}Id",$"Division{s}Id",$"Localidad{s}Id").HasDatabaseName($"IX_{c}Localidad");
                b.HasOne(pais,null).WithMany().HasForeignKey($"Pais{s}Id").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{c}Pais");
                b.HasOne(division,null).WithMany().HasForeignKey($"Pais{s}Id",$"Division{s}Id").HasPrincipalKey("PaisId","Id").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{c}Division");
                b.HasOne(localidad,null).WithMany().HasForeignKey($"Pais{s}Id",$"Division{s}Id",$"Localidad{s}Id").HasPrincipalKey("PaisId","DivisionId","Id").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{c}Localidad");
                b.ToTable(tabla,t=>t.HasCheckConstraint($"CK_{c}Forma",s=="Direccion"?QaDireccionesPhysicalContract.FormaDireccion:QaDireccionesPhysicalContract.FormaCobertura));
            });
        }
    }
}
