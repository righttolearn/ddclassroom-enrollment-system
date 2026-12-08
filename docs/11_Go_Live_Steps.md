# 11 – Remaining go-live steps

Steps should be followed in order. Keep **Email Delivery PAUSED** until the setup is complete (step 8).

1. **Update the Entry Exam Invitation template** (exact text in 06).
2. **Final Reset Test Data** on Head (Maintenance ON). Then check that no `SUBMISSION_PENDING_` script properties remain.
3. **Settings:** active grades and selection rules, the "2027 Grade 7" intake, and confirm PHONE is not in the question map.
4. **Smoke test on `/dev`:** Super Admin, Admin and Reviewer pages load; the integrity audit is clean.
5. **Deploy:** done. Version 165 is live on `/exec`, and darakhtdanesh.org/enrollment points to it.
6. **Connect the real Form** (Maintenance ON):
   - In Google Forms, turn off Accepting responses on the original Form, then Responses → Unlink it from its old spreadsheet.
   - Settings → Application Form → Form Sources → **Connect Form**.
   - Check that the questions match the question map.
7. **Import:** turn Maintenance OFF. The backlog (about 3,800 responses) imports in bulk in about 20–25 minutes. Then:
   - check that the applicant count equals the Form's response count;
   - run the integrity audit;
   - confirm there is no `SUBMISSION_GAP_FOUND` in the **Audit Log** tab of the spreadsheet (Ctrl+F; read only).
8. **Email ON;** turn Accepting responses back on if the Form should stay open.
9. **Run `enableSubmissionCatchUp()` once** (hourly safety scan).
10. **Add staff users** (they get the welcome email). Watch the first real submissions.

## Clean-up
The rehearsal copy (spreadsheet `12B7dUEV5KSyj8dL6shCnJHVHnWW7U-09BF2gtmFav_I`) is out of date and can be deleted.
