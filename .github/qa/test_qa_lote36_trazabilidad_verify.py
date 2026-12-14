import unittest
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
        self.assertIn('l.EmpresaId=s.EmpresaId',c['exact_series'][0])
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
