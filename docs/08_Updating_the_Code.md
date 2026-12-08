# 08 – Updating the code safely

## What staff see
Staff use darakhtdanesh.org/enrollment, which opens the `/exec` deployment (Version 165). Saving code in the Apps Script editor does not change what staff see until a new version is deployed.

Saved code is still used straight away by the automatic jobs (Form imports, emails, backups). So only save code that has been tested.

## How to make a change
1. **Start from a copy of the current code.** Never edit the live project directly.
2. **Write a test first** and check that it fails on the current code.
3. **Make the change** in the copy. Do not restructure the code or change the lottery or admissions rules without approval.
4. **Run the full test suite.** Every test must pass (see 09).
5. **Get approval** for the change.
6. **Update the Apps Script project:**
   - Check that the code in the editor is still the version you started from.
   - Replace only the changed files, save once and reload.
   - Check that every file now matches the tested copy.
7. **Keep a copy** of the new version and write down what changed and why.
8. **Deploy:** Deploy → Manage deployments → edit the `/exec` deployment → New version. Do this as ddclassroom-admissions@righttolearn.ca.

## Rollback
- **Staff page:** in Manage deployments, set the `/exec` deployment back to the previous version.
- **Code:** put back the saved copy of the previous version the same way (step 6).

Data written by newer code is ignored by older code.

## Rules
- `99_AdminAlerts.gs` must stay the last file in the project.
- Test anything that could change data in a copy of the spreadsheet and script first, never on the live system.
