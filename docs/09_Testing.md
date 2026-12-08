# 09 – Testing

## What exists
- `audit-tools/harness.js`: a mock of Google Sheets, Forms, Mail and Drive that runs the real `.gs` code in Node.js. It has no real data and sends nothing.
- 78 test files (`audit-tools/test_*.js`), each checking one feature, plus integrity and fault tests.
- The full suite has about 820 checks.

## How to run
Requires Node.js. From the project folder:

```bash
sh audit-tools/run_suite.sh sendbtn_fix out.txt
```

The last line must show `FAIL=0`. Run one test file:

```bash
node audit-tools/test_absent_close.js sendbtn_fix
```

Lock safety check (must report 0 "holder-to-unguarded paths"):

```bash
node --expose-internals audit-tools/scan_nested_locks_split.js sendbtn_fix
```

## Rules used so far
- Write the test first and watch it fail on the old code.
- Anything that could damage data is tested in the mock, or in an isolated copy of the spreadsheet and script, never on Head.
- Checks on the live system are read-only unless approved.

## Mock limits
No `deleteRows` or `clearContent` (the code blanks rows instead), and blank rows stay in the mock's results. Real Google timing is not modelled, so speed must be checked in a copy.
