# 01 – Overview

## What it is
A web app for DD Classroom admissions. It takes applications from a Google Form and carries each applicant through review, the Entry Exam, interview selection, the interview and the final enrollment decision (seat, Code of Conduct, acceptance). It does not create Moodle accounts or enroll students in courses: it exports a Moodle CSV file, which staff import into Moodle. Staff work in the app; applicants only see the Google Form, emails and quizzes.

It is built on Google Apps Script with one Google Sheet as the database. There is no other server.

## Links and IDs

| What | Where |
|---|---|
| Staff link | https://darakhtdanesh.org/enrollment (opens the `/exec` deployment) |
| Live deployment | Version 165 (the latest code) |
| Apps Script project | https://script.google.com/home/projects/1sKkKiK6j-s5YhT11_EOgBakUv572TWzIIDYk3YXwDuRM2s7pMsuhTDPU/edit |
| Database spreadsheet | https://docs.google.com/spreadsheets/d/1b9xju8Bxl7M6pckREG-5L4cU_gt8Jom9rbHsJbqOldM/edit |
| Test link (`/dev`, script editors only) | https://script.google.com/a/macros/righttolearn.ca/s/AKfycbx-8pur3HBJlzVN00Vwd0juNZPP7Vrm-2BYf1oPs_UF/dev |

"Head" is the saved code in the Apps Script editor; `/dev` always runs it. Staff use `/exec`, which runs a fixed version, so saving code does not change what staff see until a new version is deployed.

## Accounts

| Account | Role |
|---|---|
| ddclassroom-admissions@righttolearn.ca | Runs the system: owns every trigger, sends all emails, manages the `/exec` deployment |
| masood@righttolearn.ca | Owns the Drive folders, which are shared with the admissions account |

All staff must use @righttolearn.ca Google accounts: the app identifies users through Google sign-in, which only works inside the same domain.

## Version label
Settings shows `SYSTEM_VERSION = 2026.11-golive-v1`.
