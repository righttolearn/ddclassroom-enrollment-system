# 03 – Applicant workflow

Each applicant has one **Current Stage**. Every change is written to History.

| Stage | Meaning |
|---|---|
| PRE_APPLICATION_REVIEW | Form received, waiting for a reviewer |
| INVITED | Invited to complete the Gibbon application; reviewer checks it |
| ENTRY_EXAM | Approved; takes the online Entry Exam |
| INTERVIEW_SELECTION | Passed the exam; waiting for the selection draw |
| INTERVIEW | Selected for an interview |
| FINAL_DECISION | Outcome decided (seat, waiting list, not selected, failed, closed) |
| COMPLETED | Enrollment completed |

## 1. Intake
The applicant fills in the Google Form. The app creates an Applicants row with an **Applicant ID** and a **Unique Code**, and saves a copy of the answers.

## 2. Pre-Application Review (Reviewer)
- Admins assign applicants to reviewers: either selected applicants, or in bulk with **Assign Next Oldest** (the next 1–1,000 oldest unassigned applications, optionally for one grade).
- The reviewer approves, marks ineligible, or escalates to an Admin (**Needs Review**).
- Approved applicants are invited to the Gibbon application (stage INVITED).

## 3. Gibbon application check (Reviewer)
- The reviewer types the code shown in Gibbon. It must match the applicant's Unique Code (case and spaces are ignored).
- Outcomes: **Verified** (moves to ENTRY_EXAM), **Action Required** (email to the applicant with a reason from Settings and the reviewer's note), **Needs Review** (Admin decides), **Ineligible** (only an Admin can reverse it).
- When an Admin returns a case or reverses an Ineligible decision, the assigned reviewer gets a notification.

## 4. Entry Exam (Admin and the group's exam reviewer)
1. Admin: create an exam group (grade, date, time, capacity, pass mark, assigned exam reviewer) and its Google Meet and quiz.
2. Admin: assign applicants and send invitations (allowed only while the exam has not ended).
3. Exam reviewer or Admin: open the quiz at exam time. Applicants sign in with the Google account the invitation went to. That account identifies them; there is no code to type.
4. Exam reviewer or Admin: close the quiz (status Manual Review), sync grades, then **Finalize Results**. Anything flagged (an ungraded answer, an account outside the group) blocks Finalize until it is resolved; recording a result by hand is Admin-only.

After Finalize:
- **Passed** → INTERVIEW_SELECTION
- **Did Not Pass** → FINAL_DECISION
- **Absent** → stays in ENTRY_EXAM so they can be assigned to a new group to re-sit, or closed with **Close as Absent** (→ FINAL_DECISION)
- A finalized Did Not Pass or Absent result can be fixed with **Correct result** (a reason is required; a passing score moves the applicant to Interview Selection).

## 5. Interview Selection (Admin)
Per grade, using the grade's settings (Enrollment Target, Direct %, Interview Invite Buffer %):
1. Applicants are ranked by exam score.
2. The top **Direct %** of the target are selected directly.
3. More are drawn by lottery until the invite target is reached (target × (100 + buffer) %).
4. The rest become **reserves**, who can be promoted later in lottery order.

The draw is recorded with its seed, so it can be checked and recovered if interrupted.

## 6. Interview (Admin and Reviewer)
- Admin: creates interview groups (Meet link, assigned reviewer), assigns selected applicants and sends invitations.
- Reviewer: conducts the interview. On the Reviewer page they press **Start Interview**, then record attendance, notes and the result for each applicant.
- Results: Passed, Did Not Pass, Absent, Rescheduled. An Admin can reopen a result for correction.

## 7. Final decision and enrollment (Admin)
- Passed interviewees are placed in an **Enrollment Cohort** (seat) or on the **enrollment waiting list**.
- Code of Conduct email and Form; acceptances are recorded automatically.
- Acceptance emails, then **Complete Enrollment** (stage COMPLETED).
- **Export Moodle CSV.** Creating Moodle accounts and enrolling students in courses is done in Moodle by staff, by importing this file. The system does not connect to Moodle.
- Seats can be released (withdrawal) and filled from the waiting list.
