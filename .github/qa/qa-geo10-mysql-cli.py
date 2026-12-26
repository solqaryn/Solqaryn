"""Adapt only CLI delimiters; the SQL migration statements remain byte-identical."""
from pathlib import Path
import re
import sys
raw=Path(sys.argv[1]).read_text()
if re.search(r"(?im)^\s*(?:USE\s+|(?:CREATE|DROP)\s+DATABASE\b|(?:CREATE|ALTER|DROP)\s+USER\b|GRANT\b|REVOKE\b|DELIMITER\b)",raw):
    raise SystemExit("Unexpected schema/privilege control in migration")
if "solqaryn_qa" in raw.lower() or "$GEO10$" in raw:
    raise SystemExit("Unexpected qualified schema or delimiter")
header = re.compile(r"(?im)^[ \t]*CREATE\s+TRIGGER\b[^;]*?FOR\s+EACH\s+ROW\s+")
starts=list(header.finditer(raw))
required=re.findall(r"(?im)^[ \t]*CREATE\s+TRIGGER\b",raw)
if len(starts)!=len(required) or not starts:
    raise SystemExit("Unknown CREATE TRIGGER syntax")
# All nine canonical migration trigger forms use BEGIN ... END or a single SIGNAL.
# Quoted SQL text is ignored when finding the final END; other forms fail closed.
pattern=re.compile(r"'(?:''|[^'])*'|\"(?:\"\"|[^\"])*\"|\bBEGIN\b|\bEND(?:[ \t]+(?:IF|CASE|LOOP|WHILE|REPEAT))?\b|;",re.I)
pieces=[]; cursor=0; n=0
for start in starts:
    if start.start()<cursor:
        raise SystemExit("Overlapping trigger statements")
    body=raw[start.end():]
    beginning=re.match(r"(BEGIN|SIGNAL)\b",body,re.I)
    if not beginning:
        raise SystemExit("Unknown trigger body")
    compound=beginning[1].upper()=="BEGIN"
    depth=0; terminal=None; ended=False
    for token in pattern.finditer(body):
        value=token[0].upper()
        if value.startswith(("'",'"')): continue
        if value=="BEGIN": depth+=1
        elif value=="END":
            depth-=1
            if depth==0: ended=True
        elif value==";" and (not compound or ended and depth==0):
            terminal=start.end()+token.start();break
    if terminal is None or depth!=0:
        raise SystemExit("Unterminated trigger")
    # The only delimiter is a client command; bytes of each statement preserved.
    pieces.extend([raw[cursor:start.start()],"DELIMITER $GEO10$\n",
                   raw[start.start():terminal],"$GEO10$\nDELIMITER ;"])
    cursor=terminal+1;n+=1
pieces.append(raw[cursor:])
adapted="".join(pieces)
restored=re.sub(r"(?m)^DELIMITER \$GEO10\$\n","",adapted)
restored=re.sub(r"\$GEO10\$\nDELIMITER ;",";",restored)
if restored!=raw:
    raise SystemExit("CLI adaptation changed SQL")
Path(sys.argv[2]).write_text(adapted)
print(f"QA_GEO10_CLI_SQL=PASS triggers={n}")
