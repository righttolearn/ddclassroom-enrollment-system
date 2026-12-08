# DDC-EMS modules (Version 160 split + Phase 2 intake + Phase 3 Field Map v2 + Phase 4 answer snapshots + Phase 5 Form Sources)

**Phase 5 development folder (2026-11-08).** Built from the native-verified Phase 4 code (`../phase4_answers/`, checkpoint `../checkpoints/pre_phase5_2026-11-08/`). Natively verified and finalized 2026-11-08 (checkpoint `../checkpoints/phase5_final_2026-11-08/`): the approved baseline.

- **Form Sources (Phase 5):** Settings > Form Sources (Super Admin) lists the sources and has two actions, Connect Form (paste the edit link) and Make Active (archived sources only). A switch archives the active source and activates the new one in one write under the script lock, after the catch-up scan has run on the old Form; it is refused while submissions wait for the repair job or the answers backfill is running. Responses that reach a newly linked Form before the switch (logged as unknown source) are queued for the repair job by the switch, so they are imported once even with the hourly catch-up off. A Form with no response destination is pointed at this spreadsheet; one linked to another spreadsheet is refused. Forms are never closed or edited otherwise. After a switch the question map is checked (Phase 3): a mismatch holds new responses and alerts Admins. Readers without saved answers, the column export and the integrity audit use each applicant's own source sheet; the linked-Form info and Applications Open use the active Form. History: FORM_SOURCE_ACTIVATED.

- **Answer snapshots (Phase 4):** new file `14_Answer_Snapshots.gs` and two sheets, `Applicant Answers` (one row per applicant, answers as JSON keyed by column number, `Original Answers` kept on the first Admin correction) and `Answer Questions` (question labels and field map once per Form version). Import saves answers in the same lock right after the Applicants row (a failure never stops the import). Reviewer/Admin answers, the Admin edit list and the column export read saved answers first and fall back to the response sheet. Admin corrections change saved answers only; the response sheet is never edited. Form response editing is off, so the first submission is final; a retried or duplicate submission never overwrites saved answers. `backfillApplicantAnswers()` (Super Admin, run from the editor) saves answers for existing applicants in time-limited, resumable runs. The catch-up scan always checks saved keys (an email correction no longer looks like a missing response). Integrity audit: duplicate answer rows (issue), applicants without answers (warning). Reset Test Data clears both sheets.

This folder is the verified Version 160 split (`../modular_v160/`) plus Phase 2 intake reliability: the new file `13_Intake_Sources.gs` and three changed functions in `01_Triggers_Intake.gs` (`onPreApplicationSubmit`, `createApplicantFromResponseRow_`, `processMissedSubmissions_`). Nothing else changed. Local only: not on Head, not deployed. The welcome email is **not** included. `SEGMENTS.json` describes the Version 160 split only.

## Phase 2: intake (2026-11-07)

- **Sources:** the form-submit trigger finds its source by sheet ID. The `Form Sources` sheet (made by `setupFormSources()`) lists sources with status ACTIVE, ARCHIVED or IGNORED. Before it exists, the sheet named "Pre-application Responses" is SRC-1. Only one ACTIVE source, in this spreadsheet, is imported for now: Review and Admin answers still read "Pre-application Responses" until the answer snapshot (later phase).
- **Unknown sheets** are logged as `SUBMISSION_UNKNOWN_SOURCE`, never dropped silently. IGNORED sources are skipped quietly.
- **Duplicates:** Form Response ID, then the stable `K2-` key in Response Key, then the old whole-row key, then same row and time. New Applicants columns: `Source ID`, `Form Response ID`.
- **Failures:** `SUBMISSION_IMPORT_FAILED` on the first failure; the repair job retries as before.
- **Catch-up scan:** `runSubmissionCatchUp_`, hourly once a Super Admin runs `enableSubmissionCatchUp()`. Reads without the lock; imports gaps newer than its first run; reports older gaps once (`SUBMISSION_GAP_FOUND`).
- **Fixes (2026-11-08):** the scan tells apart siblings with the same email and time (by stable key, old key, or row and time, as the import does). A form response ID is taken only when the respondent email matches, and proves a duplicate only when the applicant holding it has the same row, time and email; otherwise `SUBMISSION_ID_MISMATCH` is logged and the ID left blank. The repair job and the scan look IDs up before the lock (repair: 50 rows per run), and the import re-checks the ID and the source under the lock.
- **Verified natively (2026-11-08):** a form response ID found on another applicant counts as a duplicate only when it is the same response row (an edited response keeps its row and ID but gets a new time). The same ID and email on another row is saved without the ID, logged (`SUBMISSION_ID_MISMATCH`) and Admins are alerted in the app. The scan and the repair job import one row per lock within the 3-minute budget; rows the scan does not reach go to the repair job.
- **Welcome email (2026-11-08):** the existing Reviewer and Admin welcome (from the single-file Code.gs, applied with `audit-tools/fix_welcome.js`) is in 02, 07 and 09: a new active Reviewer or Admin queues one `REVIEWER_WELCOME` row; the Email Queue worker sends it through the Email Log with a fixed delivery key, using the editable template `TPL-REVIEWER-WELCOME` and the /exec dashboard link. Same code as the single-file version, line for line.
- **Field Map v2 (Phase 3, 2026-11-08):** Form Field Map gets an optional `Match` column (blank = PREFIX, so existing rows are unchanged; EXACT matches the whole header). A question that matches more than one column is never resolved to the first: it counts as no match. `validateFormFieldMap_` lists every problem; every import (trigger, repair job, catch-up) checks the map against the current headers first and holds the response if anything is wrong, with one history row and in-app Admin alert per problem set. Super Admins edit the map in Settings > Pre-Application Form Questions (`getFormFieldMapEditorData`, `checkFormFieldMap`, `saveFormFieldMap`). Callers in 04, 05, 10 and 13 pass the match type. Saving the map, or a change in whether the map fits the Form, clears the cached response headers (`clearFormResponseHeaderCache_`), so screens see Form changes at once (found in the native check). Spec: `docs/superpowers/specs/2026-11-08-field-map-v2-design.md`.
- Verified locally (25 new tests, full suite) and natively in an isolated copy (15/15). Details are in DEVELOPMENT_PROGRESS.md.

## Native verification (2026-11-07)

Verified in an isolated Apps Script copy with 20,004 test applicants: all 19 files load, 22/22 native checks pass, the function and constant fingerprints are identical to the single file, the six alert wrappers work, roles, Maintenance Mode and Email Delivery behave as before, and timings show no regression. Details are in DEVELOPMENT_PROGRESS.md.

In that copy, SelectionRecovery.gs loaded before 00_Config.gs. That is fine: only 99_AdminAlerts.gs has to be last.

## Load order (important)

Apps Script runs every .gs file top to bottom, in the project's file order. Each file's functions are only available once that file has loaded. `FILE_ORDER.txt` gives the order.

- `99_AdminAlerts.gs` **must load last.** At load time it wraps six actions (Gibbon escalation, Needs Review, exam open/close/finalize, interview start) so that Admins get alerts. If it loads earlier, the alerts stop **with no error**; `test_modular.js` shows 0 of 6 wrapped in that case.
- Nothing else depends on load order. Constants don't read other declarations when they load (checked by `audit-tools/modular_inventory.js`).
- In the Apps Script editor, new files are added at the end. Create them in `FILE_ORDER.txt` order, or push with clasp using `filePushOrder`. Then confirm `99_AdminAlerts.gs` is last.

## Files

| File | Lines | What it holds | Public functions |
|---|---:|---|---:|
| 00_Config.gs | 233 | Sheet names, stages, statuses, defaults, cache keys, intake required keys (61 constants) | 0 |
| 01_Triggers_Intake.gs | 352 | Form-submit trigger, applicant creation from a response (held when the Form does not match the map), repair job, onEdit, Intakes | 5 |
| 02_WebApp.gs | 369 | doGet, current user, roles, Maintenance / Email Delivery gates, reviewer users (queues the welcome) | 3 |
| 03_Core_Readers.gs | 390 | Large-data readers (projection reader, applicant index) | 0 |
| 04_Admin_Dashboard.gs | 2122 | Admin overview, applicant pages, reports, assignments, notifications | 12 |
| 05_Review.gs | 3184 | Reviewer dashboard, pre-application review, Gibbon checks, review helpers, Admin Needs Review | 23 |
| 06_Invitations.gs | 465 | Application invitations | 4 |
| 07_Email.gs | 1617 | Email templates, Email Log, Email Queue and worker, delivery, Reviewer and Admin welcome email (English and Dari) | 14 |
| 08_Audit_History.gs | 570 | Applicant history (read), audit log writers | 1 |
| 09_Settings_FieldMap.gs | 1532 | Form Field Map v2 (PREFIX/EXACT matching, map check, mapping alerts, Pre-Application Form Questions editor), Settings, users, backups, caches, data reset | 14 |
| 10_TestData.gs | 626 | Test applicant generator and migration (Super Admin) | 3 |
| 11_Applicant_Lookup.gs | 396 | Applicant and response lookup, duplicate checks | 0 |
| 12_Core_Sheets.gs | 637 | Generic sheet helpers, normalization, sheet and header setup | 0 |
| 13_Intake_Sources.gs | 523 | Form sources and their management, stable duplicate keys, form response ID, catch-up scan (Phases 2, 5) | 6 |
| 14_Answer_Snapshots.gs | 331 | Saved answers and question sets, readers, answers backfill (Phase 4) | 1 |
| 20_EntryExam.gs | 4248 | Entry Exam groups, quizzes, access, results, simulations | 27 |
| 30_Interview.gs | 3063 | Interview groups, invitations, records, reviewer interview pages | 22 |
| 31_Selection.gs | 1243 | Interview selection (lottery, untouched), selection fence and shared writers | 8 |
| 40_Enrollment.gs | 1894 | Waiting lists, cohorts, seats, final enrollment, acceptance, withdrawal | 13 |
| 41_CodeOfConduct.gs | 533 | Code of Conduct form and emails, Moodle CSV, applicant search | 6 |
| SelectionRecovery.gs | 1286 | Selection journal and recovery (unchanged) | 0 |
| 99_AdminAlerts.gs | 25 | Admin alert wrappers (must load last) | 0 |

Totals: 690 functions (162 public, 143 called from the pages), 119 constants, one top-level statement (the alert wrapper).

### Known misplacements, kept so that no code moves inside a block

- `41_CodeOfConduct.gs` also holds `setSettingValues_`, `searchApplicantsEverywhere` and `getMoodleEnrollmentCsv`.
- `40_Enrollment.gs` holds `skipPendingWorkflowQueue*_`, which is related to the email queue.
- `20_EntryExam.gs` holds date-formatting helpers.

They can be moved later, one function at a time, with the same checks.

## Shared core (what other files call)

These counts are calls from other files:

| File | Calls from other files |
|---|---:|
| 12_Core_Sheets | 1106 |
| 00_Config | 711 |
| 02_WebApp (auth) | 173 |
| 31_Selection (fence) | 131 |
| 08_Audit_History | 130 |
| 09_Settings_FieldMap | 110 |
| 07_Email | 89 |
| 03_Core_Readers | 79 |

Feature files depend on these core files, and rarely on each other.

## Triggers and entry points

- `doGet`: the web app.
- `onEdit`: a simple trigger that clears caches.
- `onPreApplicationSubmit`: installed by hand as "From spreadsheet → On form submit".
- Created by code:
  - `processMissedSubmissions_`;
  - `processEmailQueueWorker_`;
  - `runScheduledBackup_`;
  - `onCodeOfConductFormSubmit_` (a `forForm` trigger);
  - `runSubmissionCatchUp_` (hourly, from `enableSubmissionCatchUp`).
- Public functions that aren't called from the pages, run from the editor or by triggers:
  - `authorizeAdmissionsSystem`, `processEmailQueue`, `resumeEmailQueue`, `diagnoseEmailQueue`, `processEmailQueueWorker`;
  - `enableScheduledBackups`, `disableScheduledBackups`, `clearSystemCache`;
  - `migrateTestReviewerPrefixBToR`, `promoteNextEnrollmentWaitlist`;
  - `assignApplicantRangeFromWeb`, `getAdminEmailTemplatesData`;
  - `setupFormSources`, `enableSubmissionCatchUp`, `disableSubmissionCatchUp` (Super Admin, editor only).

## How to check a change to this folder

```
node audit-tools/test_intake_sources.js phase2_intake
node --expose-internals audit-tools/modular_inventory.js phase2_intake
node --expose-internals audit-tools/scan_nested_locks_split.js phase2_intake
node audit-tools/perf_intake_20k.js phase2_intake
sh audit-tools/run_suite.sh phase2_intake <out.txt>
```
