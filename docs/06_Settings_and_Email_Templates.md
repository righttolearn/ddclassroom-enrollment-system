# 06 – Settings and email templates

Settings is for Super Admins. It has 7 tabs plus **Show all**; the last tab used reopens next time.

| Tab | Contains |
|---|---|
| Admissions Setup | Year, cycle, Applications Open, system name, contact email, Applicant ID prefix, Unique Code length, Gibbon URL; active grades and selection rules (target, Direct %, buffer); workflow defaults (pass mark, group capacities); Intakes |
| Application Form | Form Sources (Connect Form, Make Active) and the question map (Pre-Application Form Questions) |
| Communication | Email settings, Email Templates, Action-Required Reasons |
| Final Enrollment | Code of Conduct file and video, enrollment documents |
| Users & Access | Users and roles |
| System & Maintenance | Maintenance Mode and Email Delivery; System Health and integrity audit; Backup and data management; Google Drive Folders |
| Testing Tools | Test data generator, Entry Exam simulation, Reset Test Data (testing only) |

## Question map
Each Form question that the app uses is mapped to a field (EMAIL, FULL_NAME, APPLIED_GRADE, …). Matching is by the start of the question text (PREFIX) or the whole text (EXACT). If the Form changes and the map no longer fits, new responses are **held** and Admins are alerted. Fix the map, then the held responses import.

The phone question was removed from the Form on purpose; PHONE must not be in the map.

## Intakes and grades
An intake (for example "2027 Grade 7") groups applicants by year and grade. Only the active grades are offered in review and exams.

## Email templates
Each template has English and Dari subject and body, and uses `{{variables}}`. Edit in Settings → Communication → Email Templates. **Saved templates are never overwritten by code updates.** A changed default only applies to a new or restored template.

| Template | Sent when |
|---|---|
| TPL-INVITATION | Applicant invited to the Gibbon application |
| TPL-GIBBON-ACTION | Gibbon application needs the applicant's action (`{{reason}}`, `{{reasonDari}}`, `{{notes}}`) |
| TPL-ENTRY-EXAM | Entry Exam invitation (`{{quizLink}}`, `{{meetLink}}`, `{{examAccessEmail}}`, dates) |
| TPL-INTERVIEW | Interview invitation |
| TPL-CODE-OF-CONDUCT | Code of Conduct request |
| TPL-WITHDRAWAL | Withdrawal confirmation |
| TPL-WAITLIST-INTERVIEW / TPL-WAITLIST-ENROLLMENT | Waiting-list notices |
| TPL-REVIEWER-WELCOME | New Reviewer or Admin |

**Action needed:** the saved TPL-ENTRY-EXAM on Head still asks applicants to enter a unique code. Replace its "Important" paragraph with:
- English: *Important: Open the quiz while signed in to the Google account this email was sent to ({{examAccessEmail}}). That account is used to identify your exam submission.*
- Dari: *مهم: امتحان را با همان حساب گوگل که این ایمیل به آن فرستاده شده است ({{examAccessEmail}}) باز کنید. همین حساب برای شناسایی پاسخ امتحان شما استفاده می‌شود.*

## Action-Required reasons
Settings → Communication. Edit the English and Dari text, add reasons, or untick Active. Reasons are never deleted, so old reviews keep their text.
