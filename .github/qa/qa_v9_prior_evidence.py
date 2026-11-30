"""Validate exact causal job log markers as data; never display or execute logs."""
import pathlib
import re
import sys
from collections import Counter

MARKERS = (
    "QA_V9_API_ALMACENES_AB=PASS",
    "QA_V9_API_FIXTURES_REVOKED=PASS",
    "QA_V9_API_FIXTURE_PREFIX=qag912bf2c7108",
    "ConnectionResetError: [Errno 104] Connection reset by peer",
)
STAMP = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z (.*)$")

def verify(lines):
    counts = Counter()
    for line in lines:
        match = STAMP.fullmatch(line.rstrip("\r\n"))
        if match and match.group(1) in MARKERS:
            counts[match.group(1)] += 1
    if any(counts[marker] != 1 for marker in MARKERS):
        raise RuntimeError("Causal log evidence missing or ambiguous; no live operations authorized")

def self_test():
    stamp = "2026-11-30T03:07:07.1428838Z "
    real = [stamp + marker for marker in MARKERS]
    fake = [stamp + "\x1b[36;1mecho '" + marker + "'\x1b[0m" for marker in MARKERS]
    verify(fake + real)
    for bad in (fake, real[:-1], real + real[:1], real[:-1] + [stamp + "echo " + MARKERS[-1]]):
        try:
            verify(bad)
        except RuntimeError:
            continue
        raise AssertionError("Missing, duplicate or echoed evidence was accepted")
    print("QA_V9_PRIOR_EVIDENCE_SELF_TEST=PASS", flush=True)

if __name__ == "__main__":
    if sys.argv[1:] == ["self-test"]:
        self_test()
    elif len(sys.argv) == 3 and sys.argv[1] == "verify":
        source = pathlib.Path(sys.argv[2])
        if not source.is_file() or not 0 < source.stat().st_size <= 32 * 1024 * 1024:
            raise RuntimeError("Causal log missing or invalid size")
        with source.open(encoding="utf-8", errors="replace") as lines:
            verify(lines)
        print("QA_V9_PRIOR_LOG_MARKERS=PASS", flush=True)
    else:
        raise SystemExit("Explicit self-test or private-file verification required")
