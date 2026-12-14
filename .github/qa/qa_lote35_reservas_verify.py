"""Read-only reconciliation of four synthetic QA inventory reservations."""
from dataclasses import dataclass
from typing import Callable

@dataclass(frozen=True)
class Fixture:
    empresa_a: int
    empresa_b: int
    usuario_a: int
    almacen: int
    variante: int
    consumida: int
    liberada: int
    cancelada: int
    expirada: int
    motivo: str

    def __post_init__(self):
        for name in ('empresa_a','empresa_b','usuario_a','almacen','variante','consumida','liberada','cancelada','expirada'):
            value = getattr(self, name)
            if type(value) is not int or not 0 < value <= 2147483647:
                raise ValueError('Invalid fixture identity: '+name)
        if self.empresa_a == self.empresa_b or len({self.consumida,self.liberada,self.cancelada,self.expirada}) != 4:
            raise ValueError('Distinct fixture identities required')
        if not isinstance(self.motivo,str) or not 0 < len(self.motivo) <= 500:
            raise ValueError('Invalid fixture reason')


def physical_checks(f: Fixture):
    a,b,u,w,v = f.empresa_a,f.empresa_b,f.usuario_a,f.almacen,f.variante
    c,l,k,e = f.consumida,f.liberada,f.cancelada,f.expirada
    reason = f.motivo.encode('utf-8').hex().upper()
    base = f'EmpresaId={a} AND VentaId IS NULL AND PedidoVentaId IS NULL'
    active = f'FechaActivacion IS NOT NULL AND ActivadaPorUsuarioId={u}'
    no_consume = 'FechaConsumo IS NULL AND ConsumidaPorUsuarioId IS NULL'
    no_release = 'FechaLiberacion IS NULL AND LiberadaPorUsuarioId IS NULL AND MotivoLiberacion IS NULL'
    no_cancel = 'FechaCancelacion IS NULL AND CanceladaPorUsuarioId IS NULL AND MotivoCancelacion IS NULL'
    no_expire = 'FechaExpiracionAplicada IS NULL AND ExpiradaPorUsuarioId IS NULL'
    return {
        'four_reservations': (f'SELECT COUNT(*) FROM ReservasInventario WHERE EmpresaId={a};','4'),
        'four_lines': (f'SELECT COUNT(*) FROM ReservaInventarioDetalles WHERE EmpresaId={a};','4'),
        'consumed': (f'SELECT COUNT(*) FROM ReservasInventario WHERE {base} AND Id={c} AND Estado=2 AND {active} AND FechaExpiracion IS NULL AND FechaConsumo>=FechaActivacion AND ConsumidaPorUsuarioId={u} AND {no_release} AND {no_cancel} AND {no_expire};','1'),
        'released': (f"SELECT COUNT(*) FROM ReservasInventario WHERE {base} AND Id={l} AND Estado=3 AND {active} AND FechaExpiracion IS NULL AND FechaLiberacion>=FechaActivacion AND LiberadaPorUsuarioId={u} AND HEX(MotivoLiberacion)='{reason}' AND {no_consume} AND {no_cancel} AND {no_expire};",'1'),
        'cancelled': (f"SELECT COUNT(*) FROM ReservasInventario WHERE {base} AND Id={k} AND Estado=5 AND {active} AND FechaExpiracion IS NULL AND FechaCancelacion>=FechaActivacion AND CanceladaPorUsuarioId={u} AND HEX(MotivoCancelacion)='{reason}' AND {no_consume} AND {no_release} AND {no_expire};",'1'),
        'expired': (f'SELECT COUNT(*) FROM ReservasInventario WHERE {base} AND Id={e} AND Estado=4 AND {active} AND FechaExpiracion>FechaActivacion AND FechaExpiracionAplicada>=FechaExpiracion AND ExpiradaPorUsuarioId={u} AND {no_consume} AND {no_release} AND {no_cancel};','1'),
        'owned_exact_lines': (f'''SELECT COUNT(*) FROM ReservaInventarioDetalles d JOIN ReservasInventario r ON r.Id=d.ReservaInventarioId AND r.EmpresaId=d.EmpresaId JOIN ProductoVariantes v ON v.Id=d.ProductoVarianteId AND v.EmpresaId=d.EmpresaId JOIN Almacenes w ON w.Id=d.AlmacenId JOIN Sucursales s ON s.Id=w.SucursalId AND s.EmpresaId=d.EmpresaId WHERE d.EmpresaId={a} AND d.ProductoVarianteId={v} AND d.AlmacenId={w} AND d.UbicacionAlmacenId IS NULL AND d.UbicacionNormalizada=0 AND ((d.ReservaInventarioId={c} AND d.CantidadReservada=4 AND d.CantidadConsumida=4) OR (d.ReservaInventarioId IN ({l},{k},{e}) AND d.CantidadReservada=2 AND d.CantidadConsumida=0));''','4'),
        'distinct_headers': (f'SELECT COUNT(DISTINCT ReservaInventarioId) FROM ReservaInventarioDetalles WHERE EmpresaId={a};','4'),
        'no_active_or_draft': (f'SELECT COUNT(*) FROM ReservasInventario WHERE EmpresaId={a} AND Estado IN (0,1);','0'),
        'no_sales_links': (f'SELECT COUNT(*) FROM ReservasInventario WHERE EmpresaId={a} AND (VentaId IS NOT NULL OR PedidoVentaId IS NOT NULL);','0'),
        'one_stock': (f'SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={a};','1'),
        'unchanged_physical': (f'''SELECT COUNT(*) FROM ExistenciasVariante x JOIN ProductoVariantes v ON v.Id=x.ProductoVarianteId AND v.EmpresaId=x.EmpresaId JOIN Almacenes w ON w.Id=x.AlmacenId JOIN Sucursales s ON s.Id=w.SucursalId AND s.EmpresaId=x.EmpresaId WHERE x.EmpresaId={a} AND x.ProductoVarianteId={v} AND x.AlmacenId={w} AND x.UbicacionAlmacenId IS NULL AND x.UbicacionAlmacenIdUnica=0 AND x.StockFisico=12 AND x.StockReservado=0 AND x.StockDisponible=12 AND x.StockTransito=0;''','1'),
        'b_isolation': (f'''SELECT (SELECT COUNT(*) FROM ReservasInventario WHERE EmpresaId={b})+(SELECT COUNT(*) FROM ReservaInventarioDetalles WHERE EmpresaId={b})+(SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={b})+(SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={b})+(SELECT COUNT(*) FROM Productos WHERE EmpresaId={b})+(SELECT COUNT(*) FROM ProductoVariantes WHERE EmpresaId={b});''','0'),
    }


def preflight(sql: Callable[[str,str],str]):
    for label,(query,_) in physical_checks(Fixture(1,2,1,1,1,1,2,3,4,'QA-TEST')).items():
        if not sql('EXPLAIN '+query,'preflight '+label).strip():
            raise RuntimeError('Missing reconciliation plan: '+label)


def reconcile(sql: Callable[[str,str],str], fixture: Fixture):
    results={}
    for label,(query,expected) in physical_checks(fixture).items():
        try:
            results[label]=sql(query,'reconcile '+label).strip()==expected
        except Exception:
            results[label]=False
    return results
