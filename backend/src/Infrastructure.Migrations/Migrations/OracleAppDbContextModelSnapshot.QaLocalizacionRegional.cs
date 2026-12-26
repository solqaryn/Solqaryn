using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
partial class OracleAppDbContextModelSnapshot
{
    private static void QaLocalizacionRegional(ModelBuilder model)
    {
        foreach(var (tipo,t) in new (string,string)[]{("EmpresaConfiguracion","EmpresaConfiguraciones"),("ConfigEmpresa","ConfigEmpresas"),("Usuario","Usuarios"),("UsuarioEmpresa","UsuarioEmpresas")})
            model.Entity("Solqaryn.Domain.Entities."+tipo,b=>{
                foreach(var p in new[]{"PaisLocalizacionId","IdiomaLocalizacionId","ZonaHorariaLocalizacionId"})b.Property<int?>(p).HasColumnType("int");
                b.HasIndex("PaisLocalizacionId","IdiomaLocalizacionId").HasDatabaseName($"IX_{t}_LocIdioma");
                b.HasIndex("PaisLocalizacionId","ZonaHorariaLocalizacionId").HasDatabaseName($"IX_{t}_LocZona");
                b.HasOne("Solqaryn.Domain.Entities.PaisIdioma",null).WithMany().HasForeignKey("PaisLocalizacionId","IdiomaLocalizacionId").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{t}_LocIdioma");
                b.HasOne("Solqaryn.Domain.Entities.PaisZonaHoraria",null).WithMany().HasForeignKey("PaisLocalizacionId","ZonaHorariaLocalizacionId").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{t}_LocZona");
                b.ToTable(t,tb=>tb.HasCheckConstraint($"CK_{t}_LocForma",QaLocalizacionRegionalPhysicalContract.Forma));
            });
    }
}
