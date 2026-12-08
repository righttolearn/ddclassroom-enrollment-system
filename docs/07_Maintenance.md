# 07 – Maintenance

## Daily (automatic)
- **Backup:** a copy of the spreadsheet in the Backups folder. The newest 14 are kept.
- **Notification cleanup:** read notifications older than 7 days are removed.

## Hourly (automatic, once enabled)
**Catch-up scan:** finds Form responses that were not imported and imports them. Enable once, from the Apps Script editor, as the admissions account: run `enableSubmissionCatchUp()`.

## Where to look when something seems wrong
1. **Settings → System Health:** **Run Integrity Audit**. It lists duplicate applicants, missing saved answers and broken records.
2. **Audit Log tab in the spreadsheet** (read only; use Ctrl+F): look for `SUBMISSION_IMPORT_FAILED`, `SUBMISSION_GAP_FOUND`, `SUBMISSION_UNKNOWN_SOURCE` or mapping alerts. These system events have no applicant, so they do not appear on an applicant's History in the app.
3. **Apps Script → Executions:** errors from triggers.
4. **Email Log / Email Queue:** failed or waiting emails.

## Switches (Settings → System & Maintenance)
- **Maintenance Mode ON:** staff cannot make changes. Use it during updates or imports.
- **Email Delivery PAUSED:** nothing is sent; emails wait in the queue.

## Reset Test Data
Clears all applicant data:
- the response sheet (Pre-application Responses), Applicants, Assignments, Reviews and Review Batches;
- Exam Groups, Exam Results and simulations;
- Interview Groups, Interview Records and the selection draws and results;
- Enrollment Cohorts and the Waiting List;
- Email Log, Email Queue, the **whole History (Audit Log)**, saved answers and notifications.

It keeps Settings, Users, Email Templates, the question map, Intakes, Form Sources and the Entry Exam template list.

**Use only before go-live. Never after real applicants exist.** Never run the test data generator on the live system.

## Limits to keep in mind
- Email: about 1,500 recipients a day (Google Workspace). The queue spreads sending out.
- Apps Script: 6 minutes per run, about 30 runs at the same time per account, about 6 hours of trigger time a day. Long jobs (bulk import, backfill) split themselves into runs.
- Google Sheets can be slow (several seconds per write at times). Bulk import handles about 200 rows a minute.

## Entry Exam templates
They cannot be deleted, only made inactive. Reset Test Data keeps them.
