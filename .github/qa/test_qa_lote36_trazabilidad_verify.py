import unittest
import sqlite3
from dataclasses import replace
from qa_lote36_trazabilidad_verify import Fixture, physical_checks, preflight, reconcile

F=Fixture(101,102,103,104,105,'QA-LOTE','QA-SERIE','2026-01-01','2027-01-01',30)

class VerifyTests(unittest.TestCase):
    def test_exact_read_only_contract(self):
        c=physical_checks(F)
        self.assertEqual(len(c),11)
        self.assertEqual(len({q for q,_ in c.values()}),11)
        self.assertTrue(all(q.startswith('SELECT ') and q.count(';')==1 and q.endswith(';') for q,_ in c.values()))
        self.assertIn('ControlaFechaVencimiento=1',c['owned_policy'][0])
        self.assertIn('DiasAlertaVencimiento=30',c['owned_policy'][0])
        self.assertIn("DATE(l.FechaVencimiento)='2027-01-01'",c['exact_lot'][0])
        self.assertIn('l.ProductoVarianteId=s.ProductoVarianteId',c['exact_series'][0])
        self.assertIn('v.Id=s.ProductoVarianteId WHERE v.EmpresaId=101',c['exact_series'][0])
        self.assertIn('v.Id=l.ProductoVarianteId WHERE v.EmpresaId=101',c['exact_lot'][0])
        self.assertFalse(any('l.EmpresaId' in q or 's.EmpresaId' in q for q,_ in c.values()))
        self.assertIn('s.Estado=1',c['exact_series'][0])
        self.assertIn('StockReservado<>0',c['no_stock_adoption'][0])
        self.assertIn('EmpresaId=102',c['tenant_b_empty'][0])
    def test_ids(self):
        for value in (0,-1,True,2147483648,'1 OR 1=1'):
            with self.subTest(value=value),self.assertRaises(ValueError): replace(F,variante=value)
    def test_distinct_tenants(self):
        with self.assertRaises(ValueError): replace(F,empresa_b=F.empresa_a)
    def test_normalized_identifiers(self):
        for value in ('','qa',' QA','X'*101,None):
            with self.subTest(value=value),self.assertRaises(ValueError): replace(F,codigo=value)
        with self.assertRaises(ValueError): replace(F,numero='X'*121)
    def test_hex(self):
        value="QA-' OR 1=1 --"
        q=physical_checks(replace(F,codigo=value))['exact_lot'][0]
        self.assertIn(value.encode().hex().upper(),q)
        self.assertNotIn(value,q)
    def test_dates(self):
        for value in ('20260101','2026-02-30','2025-12-31',None):
            with self.subTest(value=value),self.assertRaises(ValueError): replace(F,vencimiento=value)
    def test_alert_days(self):
        for value in (-1,True,2147483648,'30',None):
            with self.subTest(value=value),self.assertRaises(ValueError): replace(F,alerta=value)
    def test_positive_and_every_negative(self):
        c=physical_checks(F)
        self.assertTrue(all(reconcile(lambda q,s:c[s.split(' ',1)[1]][1],F).values()))
        for target in c:
            result=reconcile(lambda q,s:'-1' if s=='reconcile '+target else c[s.split(' ',1)[1]][1],F)
            self.assertEqual([k for k,v in result.items() if not v],[target])
    def test_failure_closed(self):
        def fail(q,s): raise RuntimeError('not available')
        self.assertFalse(any(reconcile(fail,F).values()))
        self.assertFalse(any(reconcile(lambda q,s:'',F).values()))
    def test_preflight_11(self):
        calls=[]
        preflight(lambda q,s:calls.append(q) or 'plan')
        self.assertEqual(len(calls),11)
        self.assertTrue(all(q.startswith('EXPLAIN SELECT ') for q in calls))
    def test_missing_plan_fails(self):
        with self.assertRaises(RuntimeError): preflight(lambda q,s:'')

class RelationalSchemaTests(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        # Lotes and series inherit company ownership via their variant.
        # Deliberately no EmpresaId columns on either child table.
        self.db.executescript("""
            CREATE TABLE Productos(Id INTEGER PRIMARY KEY, EmpresaId INTEGER NOT NULL);
            CREATE TABLE ProductoVariantes(Id INTEGER PRIMARY KEY, ProductoId INTEGER NOT NULL, EmpresaId INTEGER NOT NULL, Activo INTEGER, Eliminado INTEGER, ControlaLote INTEGER, ControlaNumeroSerie INTEGER, ControlaFechaVencimiento INTEGER, DiasAlertaVencimiento INTEGER);
            CREATE TABLE LotesInventario(Id INTEGER PRIMARY KEY, ProductoVarianteId INTEGER, Codigo TEXT, Activo INTEGER, FechaFabricacion TEXT, FechaVencimiento TEXT);
            CREATE TABLE SeriesInventario(Id INTEGER PRIMARY KEY, ProductoVarianteId INTEGER, LoteInventarioId INTEGER, NumeroSerie TEXT, Estado INTEGER);
            CREATE TABLE ExistenciasVariante(EmpresaId INTEGER, ProductoVarianteId INTEGER, StockFisico INTEGER, StockReservado INTEGER, StockTransito INTEGER, StockDisponible INTEGER);
            INSERT INTO Productos VALUES(1,101);
            INSERT INTO ProductoVariantes VALUES(103,1,101,1,0,1,1,1,30);
            INSERT INTO LotesInventario VALUES(104,103,'QA-LOTE',1,'2026-01-01','2027-01-01');
            INSERT INTO SeriesInventario VALUES(105,103,104,'QA-SERIE',1);
            INSERT INTO ExistenciasVariante VALUES(101,103,0,0,0,0);
        """)
    def query(self,q,stage):
        return str(self.db.execute(q).fetchone()[0])
    def result(self):
        return reconcile(self.query,F)
    def test_all_queries_on_relational_schema(self):
        for label,(q,expected) in physical_checks(F).items():
            with self.subTest(label=label):
                self.assertEqual(self.query(q,label),expected)
        self.assertTrue(all(self.result().values()))
    def test_foreign_tenant_cannot_satisfy_a(self):
        self.db.execute("UPDATE ProductoVariantes SET EmpresaId=102 WHERE Id=103")
        r=self.result()
        for key in ('owned_policy','exact_lot','exact_series','one_lot_for_variant','one_series_for_variant','tenant_b_empty'):
            self.assertFalse(r[key],key)
    def test_wrong_variant_lot_rejected(self):
        self.db.execute("INSERT INTO ProductoVariantes VALUES(106,1,101,1,0,1,1,1,30)")
        self.db.execute("INSERT INTO LotesInventario VALUES(107,106,'QA-OTRO',1,'2026-01-01','2027-01-01')")
        self.db.execute("UPDATE SeriesInventario SET LoteInventarioId=107 WHERE Id=105")
        r=self.result()
        self.assertFalse(r['exact_series'])
        self.assertFalse(r['no_wrong_lot_owner'])
    def test_invalid_dates_and_stock_detected(self):
        self.db.execute("UPDATE LotesInventario SET FechaVencimiento='2025-01-01' WHERE Id=104")
        self.db.execute("UPDATE ExistenciasVariante SET StockReservado=1 WHERE ProductoVarianteId=103")
        r=self.result()
        self.assertFalse(r['exact_lot'])
        self.assertFalse(r['no_invalid_lot_dates'])
        self.assertFalse(r['no_stock_adoption'])
    def test_duplicate_global_serial_detected(self):
        self.db.execute("INSERT INTO SeriesInventario VALUES(108,103,104,'QA-SERIE',1)")
        r=self.result()
        self.assertFalse(r['unique_serial_number'])
        self.assertFalse(r['one_series_for_variant'])
