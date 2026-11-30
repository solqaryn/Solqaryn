"""Exact QA schema grants: parse direct grants only; never change IAM."""
import re
import sys

REQUIRED = frozenset(("SELECT", "INSERT", "UPDATE", "CREATE", "REFERENCES", "TRIGGER"))
SCOPES = frozenset(("*.*", "solqaryn_qa.*", r"solqaryn\_qa.*"))

def missing_privileges(rows):
    allowed = set()
    revoked = set()
    for line in rows:
        grant = re.fullmatch(r"(GRANT|REVOKE)\s+(.+?)\s+ON\s+(.+?)\s+(?:TO|FROM)\s+.+", line.strip(), re.IGNORECASE)
        if not grant:
            continue
        action, values, scope = grant.groups()
        # SHOW GRANTS can quote the schema and escape the literal underscore.
        # Do not unescape arbitrary patterns or accept grants for another DB.
        scope = scope.replace(chr(96), "")
        if scope not in SCOPES:
            continue
        privileges = {v.strip().upper() for v in values.split(",")}
        if "ALL PRIVILEGES" in privileges or "ALL" in privileges:
            privileges |= REQUIRED
        if action.upper() == "REVOKE":
            revoked |= privileges
        else:
            allowed |= privileges
    return sorted(REQUIRED - (allowed - revoked))

def self_test():
    account = " TO 'qa_user'@'%'"
    all_grants = "SELECT, INSERT, UPDATE, CREATE, REFERENCES, TRIGGER"
    for scope in ("`solqaryn_qa`.*", r"`solqaryn\_qa`.*", "*.*"):
        assert missing_privileges(["GRANT "+all_grants+" ON "+scope+account]) == []
        assert missing_privileges(["GRANT ALL PRIVILEGES ON "+scope+account]) == []
    for scope in ("`solqaryn_dev`.*", "`solqaryn_prod`.*", "`solqaryn%`.*", "`solqaryn_qa`.`Sucursales`"):
        assert missing_privileges(["GRANT ALL PRIVILEGES ON "+scope+account]) == sorted(REQUIRED)
    assert missing_privileges(["GRANT SELECT, INSERT, UPDATE, CREATE, REFERENCES ON " + r"`solqaryn\_qa`.*"+account]) == ["TRIGGER"]
    assert missing_privileges(["GRANT ALL PRIVILEGES ON *.*"+account, "REVOKE TRIGGER ON " + r"`solqaryn\_qa`.* FROM 'qa_user'@'%'"]) == ["TRIGGER"]
    assert missing_privileges(["GRANT SELECT, INSERT ON *.*"+account,"GRANT UPDATE, CREATE, REFERENCES, TRIGGER ON " + r"`solqaryn\_qa`.*"+account]) == []
    assert missing_privileges(["GRANT 'role_qa'@'%'"+account]) == sorted(REQUIRED)
    print("QA_V9_GRANT_PARSER_SELF_TEST=PASS", flush=True)

if __name__ == "__main__":
    if sys.argv[1:] != ["self-test"]:
        raise SystemExit("Only offline self-test allowed")
    self_test()
