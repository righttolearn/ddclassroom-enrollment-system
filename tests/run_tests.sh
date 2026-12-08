#!/bin/sh
# Runs every automated test against the code in src/ and prints PASS/FAIL totals.
# usage (from the repo root): sh tests/run_tests.sh [code folder] [out file]
P="${1:-src}"; OUT="${2:-test_results.txt}"; : > "$OUT"
for t in tests/test_*.js; do
  case $t in *test_integrity.js|*test_faults.js) continue;; esac
  node "$t" "$P" tests/reference/baseline_v158 2>&1 | grep -E '^(PASS|FAIL)' | sed "s|^|$(basename $t): |" >> "$OUT"
done
node tests/test_integrity.js "$P" 2>&1 | grep -v '^\s*$' | sed 's|^|integrity: |' >> "$OUT"
node tests/test_faults.js "$P" 2>&1 | grep -v '^\s*$' | sed 's|^|faults: |' >> "$OUT"
echo "$P: PASS=$(grep -c ': PASS' "$OUT") FAIL=$(grep -c ': FAIL' "$OUT")"
