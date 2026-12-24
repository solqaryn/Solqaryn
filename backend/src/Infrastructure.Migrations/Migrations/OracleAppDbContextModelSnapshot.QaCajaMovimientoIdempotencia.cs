using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaCajaMovimientoIdempotencia(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity("Solqaryn.Domain.Entities.Cajas.CajaMovimiento", b =>
        {
            b.Property<string>("ClaveIdempotencia").HasMaxLength(36).IsFixedLength().HasColumnType("char(36)");
            b.HasIndex("CajaSesionId", "ClaveIdempotencia").IsUnique().HasDatabaseName("UX_CajaMovimientos_Sesion_Clave");
        });
    }
}
