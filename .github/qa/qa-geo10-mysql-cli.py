"""Frame the exact EF migration statements for the MySQL client, preserving original bytes."""
from collections import Counter
from pathlib import Path
import re
import sys

raw = Path(sys.argv[1]).read_bytes().decode("utf-8")
if re.search(r"(?im)^\s*(?:USE\s+|(?:CREATE|DROP)\s+DATABASE\b|(?:CREATE|ALTER|DROP)\s+USER\b|GRANT\b|REVOKE\b|DELIMITER\b)",raw):
    raise SystemExit("Unexpected schema/privilege control in migration")
if "solqaryn_qa" in raw.lower() or "$GEO10$" in raw:
    raise SystemExit("Unexpected qualified schema or delimiter")
# Exactly the four statement families emitted by the nine pinned migrations.
# EF's raw SqlOperation often omits a client terminator, including CREATE/ALTER TABLE.
frame=re.compile(r"(?m)^(?:\ufeff)?(?P<kind>CREATE TABLE|ALTER TABLE|CREATE TRIGGER|INSERT INTO `__EFMigrationsHistory`)(?=\s)")
starts=list(frame.finditer(raw))
expected={"CREATE TABLE":25,"ALTER TABLE":39,"CREATE TRIGGER":76,"INSERT INTO `__EFMigrationsHistory`":9}
if Counter(m["kind"] for m in starts)!=expected:
    raise SystemExit(f"Unexpected statement families: {dict(Counter(m['kind'] for m in starts))}")
literal=r"'(?:''|\\.|[^'\\])*'"
quoted=literal+r'|"(?:""|\\.|[^"\\])*"|`(?:``|[^`])*`'
tokens=re.compile(quoted+r"|\bBEGIN\b|\bEND(?:[ \t]+(?:IF|CASE|LOOP|WHILE|REPEAT))?\b|[();]",re.I)
header=re.compile(r"CREATE\s+TRIGGER\s+(?P<name>`?[A-Za-z0-9_]+`?)[^;]*?FOR\s+EACH\s+ROW\s+",re.I)
signal=re.compile(r"SIGNAL\s+SQLSTATE\s+"+literal+r"\s+SET\s+MESSAGE_TEXT\s*=\s*"+literal,re.I)
edits=[]
missing_ddl=0
missing_trigger=0
history=[]
for i,m in enumerate(starts):
    a=m.start("kind")
    b=starts[i+1].start("kind") if i+1<len(starts) else len(raw)
    segment=raw[a:b]
    stripped=segment.rstrip()
    terminal=a+len(stripped)
    old=";" if stripped.endswith(";") else ""
    command=stripped[:-1] if old else stripped
    kind=m["kind"]
    if kind=="CREATE TRIGGER":
        h=header.match(command)
        if not h:raise SystemExit(f"Invalid trigger header at {i}")
        body=command[h.end():]
        if re.match(r"BEGIN\b",body,re.I):
            depth=0;end=None
            for t in tokens.finditer(body):
                value=t[0].upper()
                if value=="BEGIN":depth+=1
                elif value=="END":
                    depth-=1
                    if depth==0:end=t.end();break
                    if depth<0:raise SystemExit(f"Invalid END: {h['name']}")
            if end is None or depth or body[end:].strip():
                raise SystemExit(f"Incomplete or trailing compound body: {h['name']}")
        elif not signal.fullmatch(body):
            raise SystemExit(f"Unrecognized single-statement trigger: {h['name']}")
        edits.append((a,"","DELIMITER $GEO10$\n"))
        if not old:missing_trigger+=1
        edits.append((terminal-len(old),old,"$GEO10$\nDELIMITER ;\n"))
    else:
        # Parentheses and semicolons inside quoted text are not command boundaries.
        depth=0
        for t in tokens.finditer(command):
            if t[0]=="(":depth+=1
            elif t[0]==")":
                depth-=1
                if depth<0:raise SystemExit(f"Unbalanced DDL at {i}")
            elif t[0]==";":raise SystemExit(f"Unexpected embedded SQL terminator at {i}")
        if depth:raise SystemExit(f"Unbalanced statement at {i}")
        if kind.startswith("INSERT"):
            check=re.fullmatch(r"INSERT INTO `__EFMigrationsHistory`\s*\(`MigrationId`, `ProductVersion`\)\s*VALUES\s*\('([A-Za-z0-9_]+)', '10\.0\.12'\)",command)
            if not check:raise SystemExit(f"Unexpected insert at {i}")
            history.append(check[1])
        if not old:
            missing_ddl+=1
            edits.append((terminal,"",";"))
if len(history)!=9 or len(set(history))!=9 or history[-1]!="20261226085500_QaPerfilesFiscalesRegionales":
    raise SystemExit("Migration history differs")
# Apply exact reversible insertions/replacements, without reformatting any statement.
adapted=raw
delta=0
reverse=[]
for pos,old,new in sorted(edits,key=lambda x:x[0]):
    dest=pos+delta
    if adapted[dest:dest+len(old)]!=old:raise SystemExit("Invalid delimiter offset")
    adapted=adapted[:dest]+new+adapted[dest+len(old):]
    reverse.append((dest,new,old))
    delta+=len(new)-len(old)
restored=adapted
for pos,new,old in reversed(reverse):
    if restored[pos:pos+len(new)]!=new:raise SystemExit("Invalid reverse offset")
    restored=restored[:pos]+old+restored[pos+len(new):]
if restored.encode("utf-8")!=raw.encode("utf-8"):
    raise SystemExit("CLI adaptation changed SQL bytes")
Path(sys.argv[2]).write_bytes(adapted.encode("utf-8"))
print(f"QA_GEO10_CLI_SQL=PASS triggers={expected['CREATE TRIGGER']} absent_terminal={missing_trigger} ddl_terminators={missing_ddl} statements={len(starts)}")
