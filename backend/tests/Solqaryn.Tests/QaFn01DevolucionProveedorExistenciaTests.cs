using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFn01DevolucionProveedorExistenciaTests
{
    private static DevolucionProveedorDetalle Linea(int id, decimal cantidad, int? ubicacion = null) =>
        new() { Id = id, DevolucionProveedorId = 7, RecepcionCompraDetalleId = 100 + id,
            ProductoId = 2, ProductoVarianteId = 3, AlmacenId = 4, UbicacionAlmacenId = ubicacion,
            Cantidad = cantidad, CostoUnitarioSnapshot = 100m };

    [Fact]
    public async Task Dos_lineas_en_misma_clave_no_pierden_su_identidad_en_salida_y_reversion()
    {
        var documento = new DevolucionProveedor { Id = 7, Detalles = [Linea(2, 3m), Linea(1, 2m)] };
        var plan = DevolucionProveedorExistenciaMaterializador.Preparar(documento);
        var stock = new StockFalso(10, 2);
        var ejecutor = new DevolucionProveedorExistenciaMaterializador(stock);

        var salida = await ejecutor.AplicarAsync(plan, await ejecutor.BloquearAsync(plan, false), false);
        Assert.Equal(new[] { 1, 2 }, salida.Select(s => s.Linea.DetalleId).ToArray());
        Assert.Equal(new[] { (10, 8), (8, 5) }, salida.Select(s => (s.StockAnterior, s.StockNuevo)).ToArray());
        Assert.True(stock.ValidoDisponible);

        var reverso = await ejecutor.AplicarAsync(plan, await ejecutor.BloquearAsync(plan, true), true);
        Assert.Equal(new[] { (5, 7), (7, 10) }, reverso.Select(s => (s.StockAnterior, s.StockNuevo)).ToArray());
        Assert.Equal(2, stock.Estado.StockReservado);
        Assert.True(stock.BloqueoDeReversion);
    }

    [Fact]
    public async Task Disponibilidad_negativa_no_aplica_ninguna_linea()
    {
        var documento = new DevolucionProveedor { Id = 7, Detalles = [Linea(1, 2m), Linea(2, 3m)] };
        var plan = DevolucionProveedorExistenciaMaterializador.Preparar(documento);
        var stock = new StockFalso(6, 2);
        var ejecutor = new DevolucionProveedorExistenciaMaterializador(stock);
        var lockSet = await ejecutor.BloquearAsync(plan, false);

        await Assert.ThrowsAsync<BusinessRuleException>(() => ejecutor.AplicarAsync(plan, lockSet, false));
        Assert.Equal(0, stock.Cambios);
        Assert.Equal(6, stock.Estado.StockFisico);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(1.5)]
    public void Rechaza_cantidad_incompatible_con_stock_entero(double cantidad)
    {
        var documento = new DevolucionProveedor { Id = 7, Detalles = [Linea(1, (decimal)cantidad)] };
        Assert.Throws<BusinessRuleException>(() => DevolucionProveedorExistenciaMaterializador.Preparar(documento));
    }

    [Fact]
    public void Conserva_raiz_y_ubicacion_como_claves_distintas()
    {
        var documento = new DevolucionProveedor { Id = 7, Detalles = [Linea(1, 1m), Linea(2, 1m, 9)] };
        var plan = DevolucionProveedorExistenciaMaterializador.Preparar(documento);
        Assert.Null(plan[0].Demanda.UbicacionAlmacenId);
        Assert.Equal(9, plan[1].Demanda.UbicacionAlmacenId);
    }

    private sealed class StockFalso(int fisico, int reservado) : IExistenciaVarianteConcurrencyService
    {
        private readonly InventarioExistenciaClave _clave = new(3, 4, null);
        public ExistenciaVariante Estado { get; } = CrearEstado(fisico, reservado);
        private static ExistenciaVariante CrearEstado(int fisico, int reservado)
        {
            var estado = new ExistenciaVariante();
            estado.EstablecerStocks(fisico, reservado, 0, 0, null);
            return estado;
        }
        public bool ValidoDisponible { get; private set; }
        public bool BloqueoDeReversion { get; private set; }
        public int Cambios { get; private set; }

        public Task<InventarioExistenciaLockSet> BloquearYValidarExistenciasAsync(
            IEnumerable<InventarioDemandaExistencia> demandas, bool esDeduccion = true)
        {
            ValidoDisponible = esDeduccion;
            Assert.All(demandas, d => Assert.Equal(_clave, d.Clave));
            return Task.FromResult(new InventarioExistenciaLockSet(
                new Dictionary<InventarioExistenciaClave, ExistenciaVariante> { [_clave] = Estado }));
        }

        public Task<InventarioExistenciaLockSet> BloquearExistenciasParaReversionAsync(
            IEnumerable<InventarioDemandaExistencia> demandas)
        {
            BloqueoDeReversion = true;
            return BloquearYValidarExistenciasAsync(demandas, false);
        }

        public Task AjustarStockFisicoPesimistaAsync(InventarioExistenciaClave clave,
            int cantidadActualEsperada, int cantidadNueva)
        {
            Assert.Equal(_clave, clave);
            Assert.Equal(cantidadActualEsperada, Estado.StockFisico);
            Estado.EstablecerStocks(cantidadNueva, Estado.StockReservado, Estado.StockTransito, Estado.StockMinimo, Estado.StockMaximo);
            Cambios++;
            return Task.CompletedTask;
        }
    }
}
