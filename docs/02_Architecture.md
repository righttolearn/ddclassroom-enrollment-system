# 02 – Architecture

## Code files (25)
Apps Script loads every `.gs` file top to bottom in the project's file order. **`99_AdminAlerts.gs` must be the last file.** If it is not, Admin alerts stop with no error. The order is in `sendbtn_fix/FILE_ORDER.txt`.

| File | What it does |
|---|---|
| `00_Config.gs` | Sheet names, stages, statuses, defaults |
| `01_Triggers_Intake.gs` | Form-submit trigger, creating applicants, repair job, intakes |
| `02_WebApp.gs` | Opens the app, works out the user and role, Maintenance and Email Delivery switches |
| `03_Core_Readers.gs` | Fast readers for large sheets |
| `04_Admin_Dashboard.gs` | Admin overview, applicant pages, reports, assignments, notifications |
| `05_Review.gs` | Reviewer dashboard, pre-application review, Gibbon checks, Action-Required reasons, Admin Needs Review |
| `06_Invitations.gs` | Gibbon application invitations |
| `07_Email.gs` | Email templates, Email Log, Email Queue and its worker |
| `08_Audit_History.gs` | History (Audit Log) |
| `09_Settings_FieldMap.gs` | Settings, users, question map, backups, Drive folders, Reset Test Data |
| `10_TestData.gs` | Test applicant generator (testing only) |
| `11_Applicant_Lookup.gs` | Applicant lookup, duplicate checks |
| `12_Core_Sheets.gs` | Shared sheet helpers |
| `13_Intake_Sources.gs` | Form Sources, bulk import, hourly catch-up scan |
| `14_Answer_Snapshots.gs` | Saved copy of each applicant's answers |
| `20_EntryExam.gs` | Exam groups, quizzes, access, results, corrections, simulations |
| `30_Interview.gs` | Interview groups, invitations, records |
| `31_Selection.gs` | Interview Selection (direct + lottery) |
| `40_Enrollment.gs` | Cohorts, seats, waiting lists, final enrollment, acceptance, withdrawal |
| `41_CodeOfConduct.gs` | Code of Conduct Form and emails, Moodle CSV, search |
| `SelectionRecovery.gs` | Recovery journal for interrupted selection draws |
| `99_AdminAlerts.gs` | Wraps key actions so Admins get alerts (must load last) |
| `Index.html` | Super Admin / Admin pages |
| `Reviewer.html` | Reviewer pages |
| `appsscript.json` | Project manifest |

## Spreadsheet tabs
Pre-application Responses, Applicants, Assignments, Reviews, Review Batches, Email Templates, Email Log, Email Queue, Audit Log, Users, Settings, Form Field Map, Form Sources, Applicant Answers, Answer Questions, Intakes, Exam Groups, Exam Results, Exam Simulation Responses, Entry Exam Templates, Interview Groups, Interview Records, Interview Selection Draws, Interview Selection Results, Enrollment Cohorts, Waiting List, Notifications.

`Applicants` is the main table (one row per applicant). `Audit Log` is the History. **Do not edit, sort, insert or delete rows by hand**, especially in the response sheet: the app relies on row positions and IDs.

## Triggers (owned by the admissions account)

| Trigger | When | Purpose |
|---|---|---|
| `onPreApplicationSubmit` | Form submit | Imports each new response |
| `runScheduledBackup_` | Daily | Spreadsheet backup (keeps 14), removes read notifications older than 7 days |
| `onCodeOfConductFormSubmit_` | Code of Conduct Form submit | Records acceptances |
| `runSubmissionCatchUp_` | Hourly (after `enableSubmissionCatchUp()` is run once) | Finds and imports any missed response |
| Repair job, email worker, answers backfill | Created and removed by the app as needed | Retries, sending queued email, filling saved answers |

## Intake
1. A Form response arrives; the trigger imports it once (duplicates are detected by Form Response ID and a stable key).
2. If the Form's questions do not match the question map, the response is held and Admins are alerted.
3. Failures are retried by the repair job (up to 5 times; a safety run follows 8 minutes later).
4. A backlog of 20 or more rows is imported in bulk (200 rows per batch, about 200 rows a minute).

## Email
- All email goes through the **Email Queue** and is sent by the queue worker (15 per run, up to 3 attempts), then logged in the **Email Log**.
- **Email Delivery** in Settings must be ON for anything to send. **Maintenance Mode** blocks staff actions.
- Daily quota: about 1,500 recipients on Google Workspace. The Settings page shows the remaining quota.
- Emails are bilingual (English and Dari) and use editable templates (see 06).

## Drive folders
Set in Settings → System → Google Drive Folders: Entry Exam quizzes, Entry Exam templates, Backups, Forms. New files go into these folders; **Organize Files Now** moves existing system files there. Admins need Editor access to these folders (a Google Group is easiest) to edit quizzes.
