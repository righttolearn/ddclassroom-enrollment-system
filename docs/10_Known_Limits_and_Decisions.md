# 10 – Known limits and decisions

## Decisions
- **One Google Sheet is the database.** Simple to inspect and back up; slower than a real database, but enough for about 4,000 applicants a year.
- **Applicants are identified in the quiz by their signed-in Google account only.** The Unique Code question was removed from new quizzes (an old quiz that already has answers keeps it as optional, and it is ignored).
- **The lottery and admissions rules are fixed in code** and were not changed during the go-live work.
- **Form response editing is off;** the first submission is final. Admin corrections change only the app's saved copy.
- **Absent applicants stay in Entry Exam after Finalize** so they can re-sit; Admins close them with Close as Absent if not.
- **Read notifications are kept 7 days.**
- **Staff accounts must be on righttolearn.ca** (Google sign-in only identifies users in the same domain).

## Limits
- No Moodle connection: the system exports a Moodle CSV; accounts and course enrollment are done in Moodle.
- Quiz access needs a real Google account. "+" Gmail aliases and non-Google emails (for example Yahoo or Hotmail) cannot get access.
- Email quota is about 1,500 recipients a day.
- Entry Exam templates cannot be deleted, only made inactive.
- Reset Test Data and the test generator use only the original response sheet.
- The answers backfill covers the active Form only.
- A response sent to an archived Form is logged, not imported. Close old Forms in Google Forms.
- Saved email templates are not changed by code updates (see 06 for the Entry Exam template change).
- `/dev` only opens for script editors; staff use the `/exec` deployment.
