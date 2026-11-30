"""Pure, fail-closed contract for the exact two historical synthetic tenants."""
PREFIX = 'qag912bf2c7108'
KINDS = ('sucursales', 'almacenes', 'ubicaciones-almacen', 'proveedores')
BEFORE = {'A': ('1:0', '0:1', '1:0', '0'), 'B': ('0:1', '1:0', '0:1', '0')}
AFTER = ('0:1', '0:1', '0:1', '0')

def validate_snapshot(side, records, finished=False):
    if side not in BEFORE or tuple(records) != KINDS:
        raise ValueError('Unexpected historical fixture shape')
    ids = [records[k][0] for k in KINDS]
    if any(type(i) is not int or i <= 0 for i in ids):
        raise ValueError('Invalid fixture identity')
    states = tuple(records[k][1] for k in KINDS)
    if states != (AFTER if finished else BEFORE[side]):
        raise ValueError('Historical fixture state changed')
    for k in KINDS:
        photos, pending = records[k][2:]
        expected = 4 if not finished and side == 'B' and k == 'almacenes' else 0
        if type(photos) is not int or type(pending) is not int or (photos, pending) != (expected, 0):
            raise ValueError('Historical fixture media state changed')

def guard(condition):
    # With sentinel 0 already present, a false guard raises duplicate-key.
    # mysql batch without --force aborts the uncommitted transaction.
    return 'INSERT INTO qa_v9_recovery_guard (n) SELECT IF((' + condition + '),1,0);\nDELETE FROM qa_v9_recovery_guard WHERE n=1;'

def self_test():
    for side in ('A', 'B'):
        rows = {k:(i+1, BEFORE[side][i], int(side == 'B' and k == 'almacenes')*4, 0) for i,k in enumerate(KINDS)}
        validate_snapshot(side, rows)
        bad = dict(rows)
        bad['almacenes'] = (rows['almacenes'][0], rows['almacenes'][1], 5, 0)
        try:
            validate_snapshot(side, bad)
        except ValueError:
            pass
        else:
            raise AssertionError('Media drift accepted')
        bad = dict(rows)
        bad['sucursales'] = (0, rows['sucursales'][1], 0, 0)
        try:
            validate_snapshot(side, bad)
        except ValueError:
            pass
        else:
            raise AssertionError('Invalid identity accepted')
        done = {k:(i+1,AFTER[i],0,0) for i,k in enumerate(KINDS)}
        validate_snapshot(side, done, finished=True)
    assert guard('ROW_COUNT()=1') == 'INSERT INTO qa_v9_recovery_guard (n) SELECT IF((ROW_COUNT()=1),1,0);\nDELETE FROM qa_v9_recovery_guard WHERE n=1;'
    print('QA_V9_RECOVERY_CONTRACT_SELF_TEST=PASS')

if __name__ == '__main__':
    self_test()
