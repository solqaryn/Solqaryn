"""Conciliacion fisica de solo lectura para trazabilidad sintetica QA."""
from dataclasses import dataclass
from datetime import date
from typing import Callable


@dataclass(frozen=True)
class Fixture:
    empresa_a: int
    empresa_b: int
    variante: int
    lote: int
    serie: int
    codigo: str
    numero: str
    fabricacion: str
    vencimiento: str
    alerta: int

    def __post_init__(self):
        for key in ('empresa_a','empresa_b','variante','lote','serie'):
            value=getattr(self,key)
            if type(value) is not int or not 0 < value <= 2147483647:
                raise ValueError('Invalid fixture identity: '+key)
        if self.empresa_a == self.empresa_b:
            raise ValueError('Distinct tenants required')
        for key,limit in (('codigo',100),('numero',120)):
            value=getattr(self,key)
            if not isinstance(value,str) or not value or value!=value.strip().upper() or len(value)>limit:
                raise ValueError('Invalid normalized identifier: '+key)
        if type(self.alerta) is not int or not 0 <= self.alerta <= 2147483647:
            raise ValueError('Invalid alert days')
        for key in ('fabricacion','vencimiento'):
            value=getattr(self,key)
            if not isinstance(value,str) or date.fromisoformat(value).isoformat()!=value:
                raise ValueError('Invalid date: '+key)
        if self.fabricacion>self.vencimiento:
            raise ValueError('Invalid date range')


def physical_checks(f: Fixture):
    a,b,v,l,s=f.empresa_a,f.empresa_b,f.variante,f.lote,f.serie
    code,serial=f.codigo.encode('utf-8').hex().upper(),f.numero.encode('utf-8').hex().upper()
    return {
        'owned_policy': (f'''SELECT COUNT(*) FROM ProductoVariantes v JOIN Productos p ON p.Id=v.ProductoId AND p.EmpresaId=v.EmpresaId WHERE v.EmpresaId={a} AND v.Id={v} AND v.Activo=1 AND v.Eliminado=0 AND v.ControlaLote=1 AND v.ControlaNumeroSerie=1 AND v.ControlaFechaVencimiento=1 AND v.DiasAlertaVencimiento={f.alerta};''','1'),
        'exact_lot': (f"""SELECT COUNT(*) FROM LotesInventario l JOIN ProductoVariantes v ON v.Id=l.ProductoVarianteId WHERE v.EmpresaId={a} AND l.Id={l} AND l.ProductoVarianteId={v} AND HEX(l.Codigo)='{code}' AND l.Activo=1 AND DATE(l.FechaFabricacion)='{f.fabricacion}' AND DATE(l.FechaVencimiento)='{f.vencimiento}' AND l.FechaVencimiento>=l.FechaFabricacion;""",'1'),
        'exact_series': (f"""SELECT COUNT(*) FROM SeriesInventario s JOIN LotesInventario l ON l.Id=s.LoteInventarioId AND l.ProductoVarianteId=s.ProductoVarianteId JOIN ProductoVariantes v ON v.Id=s.ProductoVarianteId WHERE v.EmpresaId={a} AND s.Id={s} AND s.ProductoVarianteId={v} AND s.LoteInventarioId={l} AND HEX(s.NumeroSerie)='{serial}' AND s.Estado=1 AND l.Activo=1;""",'1'),
        'one_lot_for_variant': (f'SELECT COUNT(*) FROM LotesInventario l JOIN ProductoVariantes v ON v.Id=l.ProductoVarianteId WHERE v.EmpresaId={a} AND l.ProductoVarianteId={v};','1'),
        'one_series_for_variant': (f'SELECT COUNT(*) FROM SeriesInventario s JOIN ProductoVariantes v ON v.Id=s.ProductoVarianteId WHERE v.EmpresaId={a} AND s.ProductoVarianteId={v};','1'),
        'unique_lot_code': (f"SELECT COUNT(*) FROM LotesInventario WHERE ProductoVarianteId={v} AND HEX(Codigo)='{code}';",'1'),
        'unique_serial_number': (f"SELECT COUNT(*) FROM SeriesInventario WHERE HEX(NumeroSerie)='{serial}';",'1'),
        'no_stock_adoption': (f'SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={a} AND ProductoVarianteId={v} AND (StockFisico<>0 OR StockReservado<>0 OR StockTransito<>0 OR StockDisponible<>0);','0'),
        'no_invalid_lot_dates': (f'SELECT COUNT(*) FROM LotesInventario l JOIN ProductoVariantes v ON v.Id=l.ProductoVarianteId WHERE v.EmpresaId={a} AND l.ProductoVarianteId={v} AND (l.FechaVencimiento IS NULL OR (l.FechaFabricacion IS NOT NULL AND l.FechaVencimiento<l.FechaFabricacion));','0'),
        'no_wrong_lot_owner': (f'''SELECT COUNT(*) FROM SeriesInventario s JOIN ProductoVariantes v ON v.Id=s.ProductoVarianteId LEFT JOIN LotesInventario l ON l.Id=s.LoteInventarioId AND l.ProductoVarianteId=s.ProductoVarianteId WHERE v.EmpresaId={a} AND s.ProductoVarianteId={v} AND (s.LoteInventarioId IS NULL OR l.Id IS NULL);''','0'),
        'tenant_b_empty': (f'''SELECT (SELECT COUNT(*) FROM ProductoVariantes WHERE EmpresaId={b})+(SELECT COUNT(*) FROM LotesInventario l JOIN ProductoVariantes v ON v.Id=l.ProductoVarianteId WHERE v.EmpresaId={b})+(SELECT COUNT(*) FROM SeriesInventario s JOIN ProductoVariantes v ON v.Id=s.ProductoVarianteId WHERE v.EmpresaId={b})+(SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={b});''','0'),
    }


def preflight(sql: Callable[[str,str],str]):
    example=Fixture(1,2,3,4,5,'QA-LOTE','QA-SERIE','2026-01-01','2027-01-01',30)
    for label,(query,_) in physical_checks(example).items():
        if not sql('EXPLAIN '+query,'preflight '+label).strip():
            raise RuntimeError('Missing reconciliation plan: '+label)


def reconcile(sql: Callable[[str,str],str],fixture: Fixture):
    results={}
    for label,(query,expected) in physical_checks(fixture).items():
        try:
            results[label]=sql(query,'reconcile '+label).strip()==expected
        except Exception:
            results[label]=False
    return results
