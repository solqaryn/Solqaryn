"""Verifica evidencia historica autenticada sin imprimir registros crudos."""
import pathlib
import re
import sys

MARKERS = (
    "QA10_RENDER_READY=PASS",
    "QA10_PROXY_READY=PASS",
    "QA10_ANONYMOUS_DENIED=PASS",
    "QA10_LOGIN_A=PASS",
    "QA10_LOGIN_B=PASS",
    "QA10_CATEGORY=PASS",
    "QA10_METHOD=PASS",
    "QA10_QUOTE=PASS",
    "QA10_QUOTE_SEND=PASS",
    "QA10_QUOTE_ACCEPT=PASS",
    "QA10_QUOTE_TO_ORDER=PASS",
    "QA10_ORDER_READ=PASS",
    "QA10_DRAFT_REJECTED=PASS",
    "QA10_FOREIGN_REJECTED=PASS",
    "QA10_CONFIRM_RESERVE=PASS",
    "QA10_WRONG_TOTAL_REJECTED=PASS",
    "QA10_AUTHENTIC_BROWSER_CONVERSION=PASS",
    "QA10_ORDER_FACTURADO=PASS",
    "QA10_REPLAY=PASS",
    "QA10_FOREIGN_CONFIRMED_DENIED=PASS",
    "QA10_TENANT_SPOOF_DENIED=PASS",
    "QA10_INVOICE_READ=PASS",
    "QA10_FOREIGN_INVOICE_DENIED=PASS",
    "QA10_FIXTURE_IAM_REVOKED_AUDIT_RETAINED=PASS",
    "RuntimeError: SQL stage failed: confirmed order; MySQL code=1054; SQLSTATE=42S22",
)

def verify(raw):
    rows=[]
    for line in raw.splitlines():
        match=re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]+)?Z (.*)",line)
        if match:
            rows.append(match.group(1))
    prev=-1
    for marker in MARKERS:
        hits=[i for i,line in enumerate(rows) if line==marker]
        if len(hits)!=1 or hits[0]<=prev:
            raise RuntimeError("Missing, duplicated or unordered historical marker: "+marker)
        prev=hits[0]
    return len(MARKERS)

def self_test():
    stamp="2026-11-28T20:53:00.0000000Z "
    valid="\n".join(stamp+m for m in MARKERS)
    if verify(stamp+"\x1b[36;1mcommand\x1b[0m\n"+valid)!=len(MARKERS):
        raise RuntimeError("Valid evidence rejected")
    for invalid in (valid.replace(stamp+MARKERS[0]+"\n","",1),
                    valid+"\n"+stamp+MARKERS[0],
                    "\n".join(stamp+m for m in reversed(MARKERS)),
                    valid.replace(stamp+MARKERS[0],stamp+"echo "+MARKERS[0],1)):
        try:
            verify(invalid)
        except RuntimeError:
            continue
        raise RuntimeError("Invalid evidence accepted")
    print("QA10_LOG_PARSER_SELF_TEST=PASS",flush=True)

if __name__=="__main__":
    self_test()
    if len(sys.argv)!=2:
        raise RuntimeError("Exact historical log file required")
    count=verify(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    print(f"QA10_PREVIOUS_FUNCTIONAL_EVIDENCE=PASS markers={count}",flush=True)
