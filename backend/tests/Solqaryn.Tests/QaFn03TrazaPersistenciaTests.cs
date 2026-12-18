using Microsoft.EntityFrameworkCore;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn03TrazaPersistenciaTests
{
    [Fact]
    public void Eventos_poseen_fk_compuesta_por_empresa_y_clave_de_origen_inequivoca()
    {
        using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("qa-fn03-tra-ef").Options);
        var p = db.Model.FindEntityType(typeof(PartidaTrazabilidadComercial))!;
        var e = db.Model.FindEntityType(typeof(TransicionTrazabilidadComercial))!;
        Assert.Contains(e.GetForeignKeys(), fk => fk.PrincipalEntityType == p &&
            fk.Properties.Select(x => x.Name).SequenceEqual(new[] { "EmpresaId", "PartidaTrazabilidadComercialId" }));
        Assert.Contains(e.GetIndexes(), i => i.IsUnique && i.Properties.Select(x => x.Name)
            .SequenceEqual(new[] { "EmpresaId", "PartidaTrazabilidadComercialId", "Etapa", "DetalleOrigenId" }));
        Assert.Contains(p.GetForeignKeys(), fk => fk.PrincipalEntityType.ClrType == typeof(LoteInventario) &&
            fk.Properties.Select(x => x.Name).SequenceEqual(new[] { "ProductoVarianteId", "LoteInventarioId" }));
        Assert.Contains(e.GetForeignKeys(), fk => fk.PrincipalEntityType.ClrType == typeof(MovimientoInventario));
    }

    [Fact]
    public void Movimiento_fisico_trazable_sin_kardex_o_reserva_con_kardex_son_invalidos()
    {
        Assert.Throws<InvalidOperationException>(() => new TransicionTrazabilidadComercial(1, 2,
            new(EtapaCustodiaComercial.Salida, 3, 1, DetalleReservaId: 4), null));
        Assert.Throws<InvalidOperationException>(() => new TransicionTrazabilidadComercial(1, 2,
            new(EtapaCustodiaComercial.Reserva, 4, 1), 5));
    }
}
