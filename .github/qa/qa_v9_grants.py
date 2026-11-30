"""Validate the existing QA least-privilege contract. Never change live IAM."""
import re
import sys

REQUIRED = frozenset(("SELECT", "INSERT", "UPDATE", "CREATE", "REFERENCES", "TRIGGER"))
# SHOW GRANTS uses double quotes on the actual QA server; see the canonical
# aiven-qa-isolation workflow. MySQL can also use backticks and escape '_' .
QA_IDENTIFIERS = frozenset(
    quote + name + quote
    for quote in ('', chr(96), '"')
    for name in ('solqaryn_qa', r'solqaryn\_qa')
)
QA_SCOPES = frozenset(name + '.*' for name in QA_IDENTIFIERS)
FORBIDDEN = re.compile(r'\b(?:WITH\s+GRANT\s+OPTION|ROLE_ADMIN|REPLICATION_APPLIER|GRANT\s+OPTION)\b', re.I)

def assess(rows):
    allowed = set()
    violations = set()
    qa_count = 0
    global_usage = False
    for line in rows:
        # Do not print or broaden the authority of raw grants.
        if FORBIDDEN.search(line):
            violations.add("forbidden_delegation_or_admin")
            continue
        match = re.fullmatch(r"GRANT\s+(.+?)\s+ON\s+(.+?)\s+TO\s+.+", line.strip(), re.I)
        if not match:
            violations.add("unsupported_grant_role_or_revocation")
            continue
        values, scope = match.groups()
        scope = scope.strip()
        privileges = {value.strip().upper() for value in values.split(",")}
        if scope == "*.*":
            if privileges != {"USAGE"}:
                violations.add("global_privilege_not_usage")
            else:
                global_usage = True
        elif scope in QA_SCOPES:
            qa_count += 1
            if privileges in ({"ALL PRIVILEGES"}, {"ALL"}):
                allowed |= REQUIRED
            else:
                allowed |= privileges
        else:
            violations.add("scope_not_exact_QA")
    if not global_usage:
        violations.add("global_usage_not_proven")
    if not qa_count:
        violations.add("QA_schema_grant_not_recognized")
    return sorted(REQUIRED - allowed), sorted(violations)

def require_grants(rows):
    missing, violations = assess(rows)
    if missing or violations:
        raise RuntimeError("QA grants insufficient for exact V9 DDL; missing=" +
                           (",".join(missing) or "none") + "; contract=" +
                           (",".join(violations) or "ok"))
    print("QA_V9_EXACT_SCHEMA_GRANTS=PASS global=USAGE schema=QA required=6", flush=True)

def self_test():
    # Exact historical Aiven representation: the key regression case.
    account = ' TO "solqaryn_qa_user"@"%"'
    usage = "GRANT USAGE ON *.*" + account
    all_privileges = "SELECT, INSERT, UPDATE, CREATE, REFERENCES, TRIGGER"
    for scope in sorted(QA_SCOPES):
        for permissions in ("ALL PRIVILEGES", all_privileges):
            assert assess([usage, "GRANT "+permissions+" ON "+scope+account]) == ([], [])
    for scope in ('"solqaryn_dev".*', '"solqaryn_prod".*', '"solqaryn%".*', '"solqaryn_qa"."Sucursales"', '"solqaryn_qa".*.*', '"solqaryn_qa' + chr(96) + '.*'):
        assert assess([usage, "GRANT ALL PRIVILEGES ON "+scope+account])[1]
    exact = 'GRANT ALL PRIVILEGES ON "solqaryn_qa".*' + account
    assert assess([usage, exact]) == ([], [])
    assert assess([usage, exact + " WITH GRANT OPTION"])[1]
    assert assess([usage, exact, "GRANT ALL PRIVILEGES ON *.*"+account])[1]
    assert assess([usage, exact, "REVOKE TRIGGER ON " + '"solqaryn_qa".* FROM "solqaryn_qa_user"@"%"'])[1]
    assert assess([usage, exact, 'GRANT "role_qa"@"%"'+account])[1]
    assert assess([usage, 'GRANT SELECT, INSERT, UPDATE, CREATE, REFERENCES ON "solqaryn_qa".*'+account]) == (["TRIGGER"], [])
    assert assess([usage, exact, 'GRANT ALL PRIVILEGES ON "solqaryn_prod".*'+account])[1]
    print("QA_V9_GRANT_PARSER_SELF_TEST=PASS including_double_quoted_Aiven_scope", flush=True)

if __name__ == "__main__":
    if sys.argv[1:] == ["self-test"]:
        self_test()
    elif sys.argv[1:] == ["verify-stdin"]:
        require_grants(sys.stdin.read().splitlines())
    else:
        raise SystemExit("Explicit self-test or read-only grant validation required")
