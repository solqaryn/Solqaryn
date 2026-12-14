import unittest
from dataclasses import replace
from qa_lote35_reservas_verify import Fixture, physical_checks, preflight, reconcile

F=Fixture(101,102,103,104,105,106,107,108,109,'QA-TEST')

class VerifyTests(unittest.TestCase):
    def test_13_distinct_reads(self):
        checks=physical_checks(F)
        self.assertEqual(len(checks),13)
        self.assertEqual(len(set(query for query,_ in checks.values())),13)
        self.assertTrue(all(query.startswith('SELECT ') for query,_ in checks.values()))
    def test_exact_contract(self):
        c=physical_checks(F)
        self.assertIn('Estado=2',c['consumed'][0]); self.assertIn('Estado=3',c['released'][0])
        self.assertIn('Estado=5',c['cancelled'][0]); self.assertIn('Estado=4',c['expired'][0])
        self.assertIn('FechaExpiracionAplicada>=FechaExpiracion',c['expired'][0])
        self.assertIn('d.CantidadConsumida=4',c['owned_exact_lines'][0])
        self.assertIn('x.StockFisico=12',c['unchanged_physical'][0])
        self.assertIn('x.StockReservado=0',c['unchanged_physical'][0])
    def test_reason_encoded(self):
        reason="QA-' OR 1=1 --"
        c=physical_checks(replace(F,motivo=reason))
        self.assertIn(reason.encode().hex().upper(),c['released'][0]); self.assertNotIn(reason,c['released'][0])
    def test_bad_ids(self):
        for v in (0,-1,True,2147483648,'1 OR 1=1'):
            with self.subTest(v=v), self.assertRaises(ValueError): replace(F,consumida=v)
    def test_same_tenant(self):
        with self.assertRaises(ValueError): replace(F,empresa_b=F.empresa_a)
    def test_same_reservation(self):
        with self.assertRaises(ValueError): replace(F,expirada=F.consumida)
    def test_bad_reason(self):
        for v in ('', 'a'*501, None):
            with self.subTest(v=v), self.assertRaises(ValueError): replace(F,motivo=v)
    def test_positive(self):
        checks=physical_checks(F)
        self.assertTrue(all(reconcile(lambda q,s:checks[s.split(' ',1)[1]][1],F).values()))
    def test_every_check_can_fail(self):
        checks=physical_checks(F)
        for target in checks:
            result=reconcile(lambda q,s:'-1' if s=='reconcile '+target else checks[s.split(' ',1)[1]][1],F)
            self.assertEqual([k for k,v in result.items() if not v],[target])
    def test_sql_error_is_failure(self):
        def fail(q,s): raise RuntimeError('not available')
        self.assertFalse(any(reconcile(fail,F).values()))
    def test_no_false_pass_blank(self):
        self.assertFalse(any(reconcile(lambda q,s:'',F).values()))
    def test_preflight_every_query(self):
        calls=[]
        preflight(lambda q,s:calls.append(q) or 'plan')
        self.assertEqual(len(calls),13)
        self.assertTrue(all(q.startswith('EXPLAIN SELECT ') for q in calls))
    def test_preflight_fail_closed(self):
        with self.assertRaises(RuntimeError): preflight(lambda q,s:'')

if __name__=='__main__': unittest.main()
