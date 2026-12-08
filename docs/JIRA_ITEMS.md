# Jira items (copy by hand)

Add the label `ddc-enrollment` to every item.

## Epic: DDC Enrollment System

**Description:**

The DD Classroom Enrollment System (DDC-EMS) runs DD Classroom admissions from application to the final enrollment decision. Applicants apply through a Google Form; staff review, test, interview and admit them in one web app. Moodle accounts and course enrollment are done in Moodle, using the CSV file the system exports.

**What it covers**
- Intake of Google Form applications (about 4,000 a year), with duplicate checks and bulk import.
- Pre-application review and Gibbon application checks by reviewers.
- Online Entry Exam: groups, Google Meet, Google Forms quizzes, grading and results.
- Interview Selection (direct by score plus lottery), interviews and results.
- Final decisions, enrollment cohorts (seats), waiting lists, Code of Conduct and a Moodle CSV export (no direct Moodle connection).
- Bilingual emails (English and Dari), roles (Super Admin, Admin, Reviewer) and a full History of every action.

**How it is built**
Google Apps Script web app with one Google Sheet as the database. Runs under ddclassroom-admissions@righttolearn.ca. Staff link: https://darakhtdanesh.org/enrollment.

**Where to start**
Open the "System documentation" story. Each sub-task holds one document; start with 01 – Overview.

**Status**
Built and tested; go-live steps in progress (see the "Go-live" story).

---

## Story: System documentation
**Description:** paste README.md (the index). How the system works, for anyone who uses, runs or changes it.
**Sub-tasks:** one per document, "01 – Overview" … "12 – Change requests". Paste each document's text into its sub-task's description (Jira formats it), and mark the sub-tasks Done. No attachments: the source files stay in `docs/system/`.
**When the system changes:** edit the matching sub-task (and the file in `docs/system/`).
**Status:** keep open (living documentation).

---

## Area stories (what was built, mark Done)
For each: set the description below, link the document, and mark it Done. New work in an area goes into a new story or task under the Epic.

### Story: Intake and Form import
The Google Form feeds the system. Each response is imported once (duplicates detected); a question map checks the Form still matches; failed imports retry automatically; a backlog imports in bulk (about 200 rows a minute); an hourly scan catches anything missed. A copy of every applicant's answers is saved.
**Docs:** 02 Architecture, 03 Applicant workflow (step 1), 06 (question map).

### Story: Pre-application and Gibbon review
Admins assign applicants to reviewers (selected, or in bulk with Assign Next Oldest). Reviewers approve, mark ineligible or escalate to an Admin. Approved applicants are invited to the Gibbon application; the reviewer checks it with the applicant's code and marks it Verified, Action Required (reasons editable in Settings), Needs Review or Ineligible. Admins handle escalations and can return cases (the reviewer is notified).
**Docs:** 03 (steps 2–3), 04, 05.

### Story: Entry Exam
Exam groups with Google Meet and a Google Forms quiz copied from a template. Applicants are identified by the Google account they sign in with. The Admin or the group's assigned exam reviewer opens, closes, syncs grades and finalizes. After finalizing: Correct result for a wrong Did Not Pass or Absent, Close as Absent, or re-sit in a new group. No invitations once an exam has closed.
**Docs:** 03 (step 4), 05 (Entry Exam).

### Story: Interview Selection and Interview
Per grade: the top Direct % of the enrollment target by exam score, then a recorded lottery up to the invite target; the rest become reserves. Admins create interview groups with Meet links; the assigned reviewer starts the interview and records attendance, notes and results; Admins can reopen a result.
**Docs:** 03 (steps 5–6), 05.

### Story: Enrollment and Code of Conduct
Cohorts (seats), enrollment waiting list, Code of Conduct email and Form, acceptance emails, Complete Enrollment, seat release and refill. Exports a Moodle CSV; Moodle accounts and course enrollment are done in Moodle by staff.
**Docs:** 03 (step 7), 05 (Enrollment).

### Story: Settings, users and email
Settings in 7 tabs (Super Admin): admissions setup, Form sources and question map, email templates and Action-Required reasons, enrollment documents, users and roles, maintenance and Drive folders, testing tools. All email goes through a queue (about 1,500 a day), bilingual templates.
**Docs:** 04, 06.

### Story: Maintenance, backups and testing
Daily backups (14 kept), notification cleanup (read ones after 7 days), integrity audit, Maintenance and Email switches, safe hash-checked code updates with checkpoints and rollback, and an automated test suite (about 820 checks).
**Docs:** 07, 08, 09, 10.

---

## Story: Go-live
**Description:** Steps to start using the system with real applicants. Keep Email PAUSED until step 8. Details in document 11.
**Steps (kept in document 11, not created as Jira sub-tasks):**
1. Update the Entry Exam Invitation email template. *Done when:* the preview shows the new paragraph (text in document 06).
2. Final Reset Test Data on Head (Maintenance ON). *Done when:* Applicants is empty; settings, users and templates remain.
3. Set admissions configuration: grades, selection rules, "2027 Grade 7" intake, no PHONE in the question map. *Done when:* Settings shows the agreed values.
4. Smoke test on /dev. *Done when:* the Super Admin, Admin and Reviewer pages open and the integrity audit is clean.
5. Create the /exec deployment and point darakhtdanesh.org/enrollment to it. *Done:* Version 165 is live.
6. Connect the real Google Form (Maintenance ON; turn off Accepting responses; unlink; Connect Form). *Done when:* the Form is active with no mapping alert.
7. Import existing responses (Maintenance OFF). *Done when:* counts match, the audit is clean, and there is no SUBMISSION_GAP_FOUND.
8. Turn Email ON and reopen the Form if needed. *Done when:* one test email arrives from the admissions account.
9. Run `enableSubmissionCatchUp()` once. *Done when:* the hourly trigger exists.
10. Add staff users and give Admins Editor access to the Drive folders. *Done when:* everyone can open their page and Admins can edit a quiz.
11. Delete the rehearsal copy. *Done when:* its spreadsheet and script are in Trash.

---

## Story: Migrate last year's applicants (Backlog)
**Description:** Bring last year's applicants (already in Gibbon, codes like 8B2NPJ) into the system with their old codes, using a one-time import tool. See document 12 (Change requests).
**Done when:** a plan is approved (building it is a separate story).
