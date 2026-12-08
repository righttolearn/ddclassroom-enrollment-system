# DD Classroom Enrollment System

A Google Apps Script web app for DD Classroom admissions. It runs on a Google spreadsheet and covers the whole process: pre-application intake from a Google Form, reviewer decisions, the Entry Exam, Interview Selection, interviews, the Code of Conduct and final enrollment.

**Live version:** Apps Script deployment Version 166 (Head saved 25 Nov 2026). The code in `src/` is identical to it.

## Layout

| Folder | Contents |
|---|---|
| `src/` | The Apps Script project: the `.gs` files, `Index.html` (admin dashboard), `Reviewer.html` (reviewer dashboard) and `appsscript.json`. `MODULES.md` describes each file. |
| `tests/` | Automated tests that run in Node.js against a mock of the Google services (`harness.js`). `reference/baseline_v158/` is an older version that some tests compare against. |
| `docs/` | System documentation: overview, architecture, workflows, roles, settings, maintenance, updating the code, testing and go-live steps. Start with `docs/README.md`. |

## Load order
Apps Script loads files in the order listed in `src/FILE_ORDER.txt`. `99_AdminAlerts.gs` must load last.

## Running the tests
You need Node.js 18 or later. From the repo root:

```sh
sh tests/run_tests.sh
```

This prints `PASS` and `FAIL` totals and writes the details to `test_results.txt`. Every test must pass before a change goes live.

## How changes go live
This repo does **not** update the live system on its own.
1. Make the change on a branch and open a pull request.
2. Run the tests.
3. Test the change in the **rehearsal (test) copy** of the system, never in the live one.
4. With approval, copy the changed files into the live Apps Script project (Head), check them, and publish a new deployment version.
5. Merge the pull request once the change is live, so `main` always matches the live system.

See `docs/08_Updating_the_Code.md` for the details.
