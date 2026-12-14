"""Conciliacion QA de solo lectura para conteo ciego y ajuste borrador."""
from dataclasses import dataclass
from typing import Callable

@dataclass(frozen=True)
class Fixture:
    empresa_a: int
    empresa_b: int
    usuario_a: int
    almacen: int
    variante: int
    conteo: int
    ajuste: int
    esperado: int
    contado: int
    observaciones: str
    def __post_init__(self):
        for n in ("empresa_a","empresa_b","usuario_a","almacen","variante","conteo","ajuste"):
            x=getattr(self,n)
            if type(x) is not int or not 0<x<=2147483647:
                raise ValueError("Invalid fixture id: "+n)
        if self.empresa_a==self.empresa_b:
            raise ValueError("Distinct tenants required")
        for n in ("esperado","contado"):
            x=getattr(self,n)
            if type(x) is not int or not 0<=x<=2147483647:
                raise ValueError("Invalid physical quantity: "+n)
        if self.esperado==self.contado:
            raise ValueError("Nonzero difference required")
        if not isinstance(self.observaciones,str) or not 0<len(self.observaciones)<=1000:
            raise ValueError("Invalid observation")

def physical_checks(f: Fixture):
    a,b,u,w,v,c,j=f.empresa_a,f.empresa_b,f.usuario_a,f.almacen,f.variante,f.conteo,f.ajuste
    initial,counted=f.esperado,f.contado
    delta=counted-initial
    obs=f.observaciones.encode("utf-8").hex().upper()
    return {
      "one_count":(f"SELECT COUNT(*) FROM ConteosInventario WHERE EmpresaId={a};","1"),
      "one_line":(f"SELECT COUNT(*) FROM ConteoInventarioDetalles WHERE EmpresaId={a};","1"),
      "approved_count":(f"""SELECT COUNT(*) FROM ConteosInventario c JOIN Almacenes w ON w.Id=c.AlmacenId JOIN Sucursales s ON s.Id=w.SucursalId AND s.EmpresaId=c.EmpresaId
WHERE c.EmpresaId={a} AND c.Id={c} AND c.AlmacenId={w} AND c.Tipo=5 AND c.Estado=4 AND c.EsCiego=1 AND c.UbicacionAlmacenId IS NULL AND c.CategoriaId IS NULL AND HEX(c.Observaciones)='{obs}'
AND c.FechaInicio IS NOT NULL AND c.FechaCierre IS NOT NULL AND c.FechaAprobacion IS NOT NULL AND c.FechaInicio<=c.FechaCierre AND c.FechaCierre<=c.FechaAprobacion AND c.IniciadoPorUsuarioId={u} AND c.CerradoPorUsuarioId={u} AND c.AprobadoPorUsuarioId={u} AND c.FechaCancelacion IS NULL;""","1"),
      "physical_line":(f"""SELECT COUNT(*) FROM ConteoInventarioDetalles d JOIN ConteosInventario c ON c.Id=d.ConteoInventarioId AND c.EmpresaId=d.EmpresaId AND c.AlmacenId=d.AlmacenId
JOIN ProductoVariantes v ON v.Id=d.ProductoVarianteId AND v.EmpresaId=d.EmpresaId
WHERE d.EmpresaId={a} AND d.ConteoInventarioId={c} AND d.AlmacenId={w} AND d.ProductoVarianteId={v} AND d.UbicacionAlmacenId IS NULL AND d.UbicacionNormalizada=0 AND d.SnapshotMaterializado=1 AND d.StockEsperadoSnapshot={initial} AND d.CantidadContada={counted} AND d.Diferencia={delta} AND d.ContadoPorUsuarioId={u} AND d.FechaConteo IS NOT NULL AND d.FechaConteo<=c.FechaCierre AND d.AjusteInventarioId={j};""","1"),
      "one_adjustment":(f"SELECT COUNT(*) FROM AjustesInventario WHERE EmpresaId={a};","1"),
      "draft_adjustment":(f"""SELECT COUNT(*) FROM AjustesInventario j JOIN ConteoInventarioDetalles d ON d.AjusteInventarioId=j.Id AND d.EmpresaId=j.EmpresaId
WHERE j.EmpresaId={a} AND j.Id={j} AND d.ConteoInventarioId={c} AND j.Estado='Borrador' AND j.FechaConfirmacion IS NULL AND j.FechaAnulacion IS NULL;""","1"),
      "one_adjustment_line":(f"SELECT COUNT(*) FROM AjusteInventarioDetalles WHERE EmpresaId={a};","1"),
      "adjustment_target":(f"""SELECT COUNT(*) FROM AjusteInventarioDetalles ad JOIN AjustesInventario j ON j.Id=ad.AjusteInventarioId AND j.EmpresaId=ad.EmpresaId JOIN ConteoInventarioDetalles d ON d.AjusteInventarioId=j.Id AND d.EmpresaId=j.EmpresaId JOIN ProductoVariantes v ON v.Id=ad.ProductoVarianteId AND v.EmpresaId=ad.EmpresaId AND v.ProductoId=ad.ProductoId
WHERE ad.EmpresaId={a} AND ad.AjusteInventarioId={j} AND d.ConteoInventarioId={c} AND ad.ProductoVarianteId={v} AND ad.ProductoVarianteId=d.ProductoVarianteId AND ad.AlmacenId={w} AND ad.AlmacenId=d.AlmacenId AND ad.UbicacionAlmacenId IS NULL AND ad.CantidadObjetivo={counted} AND ad.CantidadObjetivo=d.CantidadContada AND ad.CantidadAnteriorSnapshot IS NULL AND ad.CantidadNuevaSnapshot IS NULL;""","1"),
      "one_stock":(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={a};","1"),
      "unchanged_stock":(f"""SELECT COUNT(*) FROM ExistenciasVariante e JOIN Almacenes w ON w.Id=e.AlmacenId JOIN Sucursales s ON s.Id=w.SucursalId AND s.EmpresaId=e.EmpresaId JOIN ProductoVariantes v ON v.Id=e.ProductoVarianteId AND v.EmpresaId=e.EmpresaId
WHERE e.EmpresaId={a} AND e.AlmacenId={w} AND e.ProductoVarianteId={v} AND e.UbicacionAlmacenId IS NULL AND e.StockFisico={initial} AND e.StockDisponible={initial} AND e.StockReservado=0 AND e.StockTransito=0;""","1"),
      "no_adjustment_kardex":(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={a} AND AjusteInventarioId IS NOT NULL;","0"),
      "b_isolation":(f"""SELECT (SELECT COUNT(*) FROM ConteosInventario WHERE EmpresaId={b})+(SELECT COUNT(*) FROM ConteoInventarioDetalles WHERE EmpresaId={b})+(SELECT COUNT(*) FROM AjustesInventario WHERE EmpresaId={b})+(SELECT COUNT(*) FROM AjusteInventarioDetalles WHERE EmpresaId={b})+(SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={b})+(SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={b})+(SELECT COUNT(*) FROM Productos WHERE EmpresaId={b})+(SELECT COUNT(*) FROM ProductoVariantes WHERE EmpresaId={b});""","0")
    }

def preflight(sql: Callable[[str,str],str]):
    sentinel=Fixture(1,2,1,1,1,1,1,12,9,"QA-L34-EDIT")
    for label,(query,_) in physical_checks(sentinel).items():
        if not sql("EXPLAIN "+query,"preflight "+label).strip():
            raise RuntimeError("Reconciliation plan missing: "+label)

def reconcile(sql: Callable[[str,str],str],fixture: Fixture):
    results={}
    for label,(query,expected) in physical_checks(fixture).items():
        try:
            results[label]=sql(query,"reconcile "+label).strip()==expected
        except Exception:
            results[label]=False
    return results
