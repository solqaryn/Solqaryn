"""Adapt only MySQL CLI delimiters; generated migration commands remain unchanged."""
from pathlib import Path
import re
import sys

raw = Path(sys.argv[1]).read_bytes().decode("utf-8")
if re.search(r"(?im)^\s*(?:USE\s+|(?:CREATE|DROP)\s+DATABASE\b|(?:CREATE|ALTER|DROP)\s+USER\b|GRANT\b|REVOKE\b|DELIMITER\b)",raw):
    raise SystemExit("Unexpected schema/privilege control in migration")
if "solqaryn_qa" in raw.lower() or "$GEO10$" in raw:
    raise SystemExit("Unexpected qualified schema or delimiter")

header = re.compile(r"(?im)^[ \t]*CREATE\s+TRIGGER\s+(?P<name>`?[A-Za-z0-9_]+`?)[^;]*?FOR\s+EACH\s+ROW\s+")
starts = list(header.finditer(raw))
required = re.findall(r"(?im)^[ \t]*CREATE\s+TRIGGER\b",raw)
if len(starts) != len(required) or not starts:
    raise SystemExit("Unknown CREATE TRIGGER syntax")
# Bound every body at the next trigger/EOF. Recognize quoted literals and
# closed IF/WHILE/etc blocks without mistaking them for the enclosing END.
literal = r"'(?:''|\\.|[^'\\])*'"
tokenizer = re.compile(literal+r'|"(?:""|\\.|[^"\\])*"|`(?:``|[^`])*`|\bBEGIN\b|\bEND(?:[ \t]+(?:IF|CASE|LOOP|WHILE|REPEAT))?\b',re.I)
signal = re.compile(r"SIGNAL\s+SQLSTATE\s+"+literal+r"\s+SET\s+MESSAGE_TEXT\s*=\s*"+literal,re.I)
parts = []
insertions = []
cursor = 0
for i,start in enumerate(starts):
    name = start["name"]
    limit = starts[i+1].start() if i+1 < len(starts) else len(raw)
    if start.start() < cursor:
        raise SystemExit(f"Overlapping trigger: {name}")
    body = raw[start.end():limit]
    if re.match(r"BEGIN\b",body,re.I):
        depth = 0
        end = None
        for token in tokenizer.finditer(body):
            value = token[0].upper()
            if value == "BEGIN":
                depth += 1
            elif value == "END":
                depth -= 1
                if depth == 0:
                    end = token.end()
                    break
                if depth < 0:
                    raise SystemExit(f"Unexpected END: {name}")
        if end is None or depth:
            raise SystemExit(f"Unterminated compound trigger: {name}")
    else:
        match = signal.match(body)
        if match is None:
            raise SystemExit(f"Unrecognized single statement trigger: {name}")
        end = match.end()
    command_end = start.end()+end
    # EF can emit a raw CREATE TRIGGER command with or without a terminal semicolon.
    # A semicolon (if present) is outside the command, not its body. Preserve all
    # original whitespace, and record exact positions for byte-for-byte reversal.
    after = raw[command_end:limit]
    delimiter = re.match(r"[ \t\r\n]*;",after)
    if delimiter:
        terminal = command_end+delimiter.end()-1
        old = ";"
    else:
        terminal = command_end
        old = ""
        # A missing terminal separator can only occur at an EF statement boundary.
        if not re.match(r"\s*(?:$|--|/\*|(?:CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|SET|START|COMMIT|SELECT)\b)",after,re.I):
            raise SystemExit(f"Unknown command boundary after {name}")
    prefix = "DELIMITER $GEO10$\n"
    suffix = "$GEO10$\nDELIMITER ;\n"
    parts.extend((raw[cursor:start.start()], prefix, raw[start.start():terminal], suffix))
    insertions.append((start.start(),terminal,old,prefix,suffix))
    cursor=terminal+len(old)
parts.append(raw[cursor:])
adapted="".join(parts)
# Reconstruct precisely, using recorded offsets rather than a global substitution.
reconstructed=adapted
offset=0
ranges=[]
for begin,terminal,old,prefix,suffix in insertions:
    a=begin+offset
    b=terminal+offset+len(prefix)
    assert reconstructed[a:a+len(prefix)]==prefix
    assert reconstructed[b:b+len(suffix)]==suffix
    ranges.append((a,b,old,prefix,suffix))
    offset += len(prefix)+len(suffix)-len(old)
for a,b,old,prefix,suffix in reversed(ranges):
    reconstructed=reconstructed[:b]+old+reconstructed[b+len(suffix):]
    reconstructed=reconstructed[:a]+reconstructed[a+len(prefix):]
if reconstructed!=raw:
    raise SystemExit("CLI adaptation changed generated SQL")
Path(sys.argv[2]).write_bytes(adapted.encode("utf-8"))
print(f"QA_GEO10_CLI_SQL=PASS triggers={len(starts)} absent_terminal={sum(not x[2] for x in insertions)}")
