import sqlite3
import unittest
from qa_lote34_conteos_verify import Fixture, preflight, reconcile, physical_checks

class VerifyCounts(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(':memory:')
        self.db.executescript("""
        CREATE TABLE Sucursales(Id, EmpresaId);
        CREATE TABLE Almacenes(Id, SucursalId);
        CREATE TABLE Productos(Id, EmpresaId);
        CREATE TABLE ProductoVariantes(Id, EmpresaId, ProductoId);
        CREATE TABLE ConteosInventario(Id, EmpresaId, AlmacenId, Tipo, Estado, EsCiego, UbicacionAlmacenId, CategoriaId, Observaciones, FechaInicio, FechaCierre, FechaAprobacion, IniciadoPorUsuarioId, CerradoPorUsuarioId, AprobadoPorUsuarioId, FechaCancelacion);
        CREATE TABLE ConteoInventarioDetalles(Id, EmpresaId, ConteoInventarioId, AlmacenId, ProductoVarianteId, UbicacionAlmacenId, UbicacionNormalizada, SnapshotMaterializado, StockEsperadoSnapshot, CantidadContada, Diferencia, ContadoPorUsuarioId, FechaConteo, AjusteInventarioId);
        CREATE TABLE AjustesInventario(Id, EmpresaId, Estado, FechaConfirmacion, FechaAnulacion);
        CREATE TABLE AjusteInventarioDetalles(Id, EmpresaId, AjusteInventarioId, ProductoVarianteId, ProductoId, AlmacenId, UbicacionAlmacenId, CantidadObjetivo, CantidadAnteriorSnapshot, CantidadNuevaSnapshot);
        CREATE TABLE ExistenciasVariante(Id, EmpresaId, AlmacenId, ProductoVarianteId, UbicacionAlmacenId, StockFisico, StockDisponible, StockReservado, StockTransito);
        CREATE TABLE MovimientosInventario(Id, EmpresaId, AjusteInventarioId);
        INSERT INTO Sucursales VALUES (101,1),(102,2);
        INSERT INTO Almacenes VALUES (201,101),(202,102);
        INSERT INTO Productos VALUES (301,1);
        INSERT INTO ProductoVariantes VALUES (401,1,301);
        INSERT INTO ConteosInventario VALUES (501,1,201,5,4,1,NULL,NULL,'QA-L34-EDIT','2026-12-14T12:00:00','2026-12-14T12:02:00','2026-12-14T12:03:00',7,7,7,NULL);
        INSERT INTO ConteoInventarioDetalles VALUES (601,1,501,201,401,NULL,0,1,12,9,-3,7,'2026-12-14T12:01:00',701);
        INSERT INTO AjustesInventario VALUES (701,1,'Borrador',NULL,NULL);
        INSERT INTO AjusteInventarioDetalles VALUES (801,1,701,401,301,201,NULL,9,NULL,NULL);
        INSERT INTO ExistenciasVariante VALUES (901,1,201,401,NULL,12,12,0,0);
        """)
        self.fixture=Fixture(1,2,7,201,401,501,701,12,9,'QA-L34-EDIT')
    def tearDown(self):
        self.db.close()
    def sql(self,query,_stage):
        row=self.db.execute(query).fetchone()
        return str(row[0]) if row else ''
    def test_positive_and_preflight(self):
        preflight(self.sql)
        actual=reconcile(self.sql,self.fixture)
        self.assertEqual(len(actual),12)
        self.assertTrue(all(actual.values()),actual)
    def test_mutated_stock(self):
        self.db.execute('UPDATE ExistenciasVariante SET StockFisico=9, StockDisponible=9')
        self.assertFalse(reconcile(self.sql,self.fixture)['unchanged_stock'])
    def test_wrong_count(self):
        self.db.execute('UPDATE ConteoInventarioDetalles SET Diferencia=2')
        self.assertFalse(reconcile(self.sql,self.fixture)['physical_line'])
    def test_duplicate_adjustment(self):
        self.db.execute("INSERT INTO AjustesInventario VALUES(702,1,'Borrador',NULL,NULL)")
        self.assertFalse(reconcile(self.sql,self.fixture)['one_adjustment'])
    def test_foreign_stock(self):
        self.db.execute('UPDATE Sucursales SET EmpresaId=2 WHERE Id=101')
        actual=reconcile(self.sql,self.fixture)
        self.assertFalse(actual['approved_count'])
        self.assertFalse(actual['unchanged_stock'])
    def test_cross_tenant_data(self):
        self.db.execute('INSERT INTO Productos VALUES(302,2)')
        self.assertFalse(reconcile(self.sql,self.fixture)['b_isolation'])
    def test_no_adjustment_kardex(self):
        self.db.execute('INSERT INTO MovimientosInventario VALUES(99,1,701)')
        self.assertFalse(reconcile(self.sql,self.fixture)['no_adjustment_kardex'])
    def test_input_validation(self):
        with self.assertRaises(ValueError):
            Fixture(1,1,7,201,401,501,701,12,9,'QA')
        with self.assertRaises(ValueError):
            Fixture(1,2,7,201,401,501,701,12,12,'QA')
        quoted=Fixture(1,2,7,201,401,501,701,12,9,"Q'; DROP TABLE x;")
        self.assertNotIn('DROP TABLE',physical_checks(quoted)['approved_count'][0])
    def test_preflight_failure(self):
        with self.assertRaises(RuntimeError):
            preflight(lambda q,stage:'')
    def test_sql_failure_fails_closed(self):
        def fail(query,stage):
            raise RuntimeError('simulated failure')
        self.assertFalse(any(reconcile(fail,self.fixture).values()))

if __name__=='__main__':
    unittest.main()
