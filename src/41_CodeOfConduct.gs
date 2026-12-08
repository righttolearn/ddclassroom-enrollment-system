
function saveCodeOfConductVideo(urlValue) {
  const admin = requireRole_("SUPER_ADMIN");
  const url = (urlValue || "").toString().trim();
  if (url && (url.indexOf("https://") !== 0 || ['"', "<", ">", " "].some(mark => url.indexOf(mark) !== -1))) throw new Error("Enter a full video link starting with https://.");
  setSettingValue_("CODE_OF_CONDUCT_VIDEO_URL", url);
  appendAuditLog_(requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.AUDIT_LOG), "", admin.email, "CODE_OF_CONDUCT_VIDEO_UPDATED", "", url, "Code of Conduct video link saved.");
  return { success:true, url };
}

// A video is too large to attach, so the email carries a link to it.
function codeOfConductVideoHtml_() {
  const url = (getSetting_("CODE_OF_CONDUCT_VIDEO_URL") || "").toString().trim();
  if (!url) return "";
  const link = '<a href="' + url.replace(/&/g, "&amp;") + '">';
  return '<p>Please also watch this video: ' + link + 'Code of Conduct video</a></p><p dir="rtl">لطفاً این ویدیو را نیز تماشا کنید: ' + link + 'ویدیوی ضوابط سلوک</a></p>';
}

function getCodeOfConductFileInfo_() {
  const fileId = (getSetting_("CODE_OF_CONDUCT_FILE_ID") || "").toString().trim();
  if (!fileId) return { fileId:"", fileName:"", driveUrl:"" };
  try {
    const file = DriveApp.getFileById(fileId);
    return { fileId, fileName:file.getName(), driveUrl:file.getUrl() };
  } catch (_) {
    return { fileId, fileName:"File unavailable", driveUrl:"" };
  }
}

function setSettingValues_(settings) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = requireSheet_(ss, SHEETS.SETTINGS);
  const h = getSheetHeaderMap_(sheet);
  const ki = requireHeaderIndex_(h, "Setting Key"), vi = requireHeaderIndex_(h, "Setting Value");
  const count = Math.max(0, sheet.getLastRow() - 1);
  const keys = count ? sheet.getRange(2, ki + 1, count, 1).getDisplayValues().flat().map(v => (v || "").toString().trim()) : [];
  const current = count ? sheet.getRange(2, vi + 1, count, 1).getValues().flat() : [];
  Object.keys(settings).forEach(key => {
    const offset = keys.indexOf(key);
    if (offset === -1) appendRecordByHeaders_(sheet, { "Setting Key":key, "Setting Value":settings[key] });
    else if (String(current[offset]) !== String(settings[key])) sheet.getRange(offset + 2, vi + 1).setValues([[settings[key]]]);
  });
  CacheService.getScriptCache().remove(CACHE.SETTINGS);
}

function setSettingValue_(key, value) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = requireSheet_(ss, SHEETS.SETTINGS);
  const h = getSheetHeaderMap_(sheet);
  const ki = requireHeaderIndex_(h, "Setting Key");
  let row = null;
  if (sheet.getLastRow() >= 2) {
    const keys = sheet.getRange(2, ki+1, sheet.getLastRow()-1, 1).getDisplayValues().flat();
    const offset = keys.findIndex(v => (v || "").toString().trim() === key);
    if (offset >= 0) row = offset + 2;
  }
  if (row) updateRowFields_(sheet, row, { "Setting Value":value });
  else appendRecordByHeaders_(sheet, { "Setting Key":key, "Setting Value":value });
  CacheService.getScriptCache().remove(CACHE.SETTINGS);
}
function queueCodeOfConductEmails(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one applicant.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");

  try {
    const fileId = (getSetting_("CODE_OF_CONDUCT_FILE_ID") || "").toString().trim();
    if (!fileId) throw new Error("Save the Code of Conduct Drive file before sending emails.");

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,applicantIds);
    const schema = getInterviewSchemaFast_(ss);
    const queue = ensureEmailQueueSchema_(ss);
    const pending = getPendingEmailQueueKeyMap_(queue);
    const rows = [], queued = [], skipped = [], failed = [];

    ids.forEach(id => {
      try {
        const row = findApplicantRow_(schema.applicantsSheet, id);
        if (!row) throw new Error("Applicant could not be found.");

        const a = getRowObject_(schema.applicantsSheet, row);
        if (
          normalizeUpper_(a["Interview Result"]) !== INTERVIEW_RESULTS.PASSED ||
          normalizeWorkflowStage_(a["Current Stage"]) !== STAGES.FINAL_DECISION
        ) {
          throw new Error("Applicant is not ready for final enrollment.");
        }
        if (
          normalizeUpper_(a["Final Decision"]) === FINAL_DECISIONS.WAITLISTED ||
          normalizeUpper_(a["Enrollment Seat Status"]) === ENROLLMENT_SEAT_STATUSES.WAITLISTED
        ) {
          throw new Error("Applicant is on the Enrollment Waiting List and must be promoted before receiving final-enrollment materials.");
        }
        if (
          normalizeUpper_(a["Final Decision"]) !== FINAL_DECISIONS.PENDING_ENROLLMENT &&
          normalizeUpper_(a["Enrollment Seat Status"]) !== ENROLLMENT_SEAT_STATUSES.OCCUPIED
        ) {
          throw new Error("Applicant is not currently occupying an enrollment seat.");
        }

        const cohortId = (a["Enrollment Cohort ID"] || "").toString().trim();
        if (!cohortId) throw new Error("Assign a cohort before sending the Code of Conduct.");

        const sentFileId = (a["Code of Conduct File ID Sent"] || "").toString().trim();
        if (a["Code of Conduct Sent At"] && (!sentFileId || sentFileId === fileId)) {
          skipped.push({ applicantId:id, message:"Current Code of Conduct already sent." });
          return;
        }

        const key = id + "|CODE_OF_CONDUCT|" + cohortId;
        if (pending[key]) {
          skipped.push({ applicantId:id, message:"Code of Conduct email already queued." });
          return;
        }

        rows.push({
          "Queue ID":makeEmailQueueId_(),
          "Applicant ID":id,
          "Email Type":"CODE_OF_CONDUCT",
          "Exam Group ID":cohortId,
          "Resend":"NO",
          "Requested By":admin.email,
          "Requested At":new Date(),
          "Status":EMAIL_QUEUE_STATUSES.QUEUED,
          "Attempts":0,
          "Last Attempt At":"",
          "Sent At":"",
          "Error Message":""
        });
        queued.push(id);
        pending[key] = true;
      } catch (err) {
        failed.push({ applicantId:id, message:err.message || String(err) });
      }
    });

    if (rows.length) appendEmailQueueRecords_(queue, rows);
    const workerScheduled = rows.length
      ? ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS)
      : false;

    return { success:failed.length === 0, queued, skipped, failed, workerScheduled };
  } finally {
    lock.releaseLock();
  }
}

function getCodeOfConductAcceptanceForm_() {
  const properties = PropertiesService.getScriptProperties();
  const existingId = properties.getProperty(COC_FORM_PROPERTY);
  if (existingId) {
    try {return FormApp.openById(existingId);} catch (_) {}
  }
  const form = FormApp.create("DD Classroom Code of Conduct Acceptance");
  placeInSystemFolder_(form.getId(), "FORMS");
  form.setDescription("Please read the Code of Conduct attached to the email, then complete this form.\n\nلطفاً اصول رفتاری ضمیمه ایمیل را مطالعه نموده و سپس این فورم را تکمیل کنید.");
  form.setCollectEmail(false);
  form.setRequireLogin(false);
  form.setConfirmationMessage("Thank you. Your acceptance has been recorded.\n\nتشکر. تأیید شما ثبت شد.");
  form.addTextItem().setTitle(COC_FORM_TITLES.CODE).setRequired(true);
  form.addTextItem().setTitle(COC_FORM_TITLES.PARENT_NAME).setRequired(true);
  form.addTextItem().setTitle(COC_FORM_TITLES.RELATIONSHIP).setRequired(true);
  const agree = form.addCheckboxItem().setTitle(COC_FORM_TITLES.AGREE).setRequired(true);
  agree.setChoices([agree.createChoice(COC_FORM_AGREE_CHOICE)]);
  ScriptApp.newTrigger("onCodeOfConductFormSubmit_").forForm(form).onFormSubmit().create();
  properties.setProperty(COC_FORM_PROPERTY, form.getId());
  return form;
}


function getCodeOfConductAcceptanceLink_(uniqueCode) {
  const code = normalizeUniqueCode_(uniqueCode);
  if (!code) throw new Error("Applicant does not have a unique code for the acceptance form.");
  const form = getCodeOfConductAcceptanceForm_();
  const item = form.getItems().find(entry => entry.getTitle() === COC_FORM_TITLES.CODE);
  return form.createResponse().withItemResponse(item.asTextItem().createResponse(code)).toPrefilledUrl();
}


function cleanCodeOfConductFormText_(value) {
  const text = (value || "").toString().trim().slice(0, 120);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}


function readCodeOfConductFormResponse_(response) {
  const answers = {};
  response.getItemResponses().forEach(answer => { answers[answer.getItem().getTitle()] = answer.getResponse(); });
  return {
    code: normalizeUniqueCode_(answers[COC_FORM_TITLES.CODE]),
    parentName: cleanCodeOfConductFormText_(answers[COC_FORM_TITLES.PARENT_NAME]),
    relationship: cleanCodeOfConductFormText_(answers[COC_FORM_TITLES.RELATIONSHIP]),
    submittedAt: response.getTimestamp()
  };
}


function buildCodeOfConductIndex_(sheet) {
  const index = {};
  const count = sheet.getLastRow() - 1;
  if (count < 1) return index;
  const headers = getSheetHeaderMap_(sheet);
  const read = name => sheet.getRange(2, requireHeaderIndex_(headers, name) + 1, count, 1).getValues();
  const sent = read("Code of Conduct Sent At"), codes = read("Unique Code"), accepted = read("Code of Conduct Accepted At");
  for (let offset = 0; offset < count; offset++) {
    const code = normalizeUniqueCode_(codes[offset][0]);
    if (!code || !sent[offset][0] || index[code]) continue;
    index[code] = { row:offset + 2, accepted:Boolean(accepted[offset][0]) };
  }
  return index;
}


function recordCodeOfConductAcceptanceUnlocked_(ss, answer, index, quiet) {
  const sheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
  ensureHeadersOnSheet_(sheet, ["Code of Conduct Parent Name", "Code of Conduct Parent Relationship"]);
  const match = answer.code ? (index || buildCodeOfConductIndex_(sheet))[answer.code] : null;
  if (!match) {
    if (!quiet) appendAuditLog_(auditSheet, "", "ACCEPTANCE_FORM", "CODE_OF_CONDUCT_FORM_UNMATCHED", "", answer.code, "A form response did not match an applicant who was sent the Code of Conduct.");
    return "UNMATCHED";
  }
  if (match.accepted) return "ALREADY_RECORDED";
  const applicantId = getRowObject_(sheet, match.row)["Applicant ID"];
  selectionFenceApplicants_(ss,[applicantId]);
  updateRowFields_(sheet, match.row, {
    "Code of Conduct Accepted At":answer.submittedAt,
    "Code of Conduct Parent Name":answer.parentName,
    "Code of Conduct Parent Relationship":answer.relationship,
    "Updated At":new Date()
  });
  match.accepted = true;
  appendAuditLog_(auditSheet, applicantId, "ACCEPTANCE_FORM", "CODE_OF_CONDUCT_ACCEPTED", "", "YES", "Accepted by parent or guardian on the form.");
  return "RECORDED";
}


function onCodeOfConductFormSubmit_(e) {
  if (isMaintenanceMode_()) return; // The response stays in the form; Sync Form Responses records it later.
  const lock = LockService.getScriptLock();
  // A response missed here stays in the form, and Sync Form Responses records it.
  if (!lock.tryLock(30000)) return;
  try {
    recordCodeOfConductAcceptanceUnlocked_(SpreadsheetApp.getActiveSpreadsheet(), readCodeOfConductFormResponse_(e.response));
  } finally {
    lock.releaseLock();
  }
}


function getApplicantViewer_() {
  const user = getCurrentUserRecord_();
  if (user && normalizeUpper_(user.role) === "REVIEWER") return { reviewerEmail:normalizeEmail_(user.email) };
  requireRole_("ADMIN");
  return { reviewerEmail:"" };
}


function searchApplicantsEverywhere(term) {
  const viewer = getApplicantViewer_();
  const text = (term || "").toString().trim().toLowerCase();
  if (text.length < 2) return { rows:[], total:0 };
  const sheet = requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.APPLICANTS);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { rows:[], total:0 };
  const headers = getSheetHeaderMap_(sheet);
  const column = name => requireHeaderIndex_(headers, name) + 1;
  const found = {};
  ["Applicant ID", "Full Name", "Email", "Unique Code"].forEach(name => {
    sheet.getRange(2, column(name), lastRow - 1, 1).createTextFinder(text).matchCase(false).findAll().forEach(cell => { found[cell.getRow()] = true; });
  });
  let matches = Object.keys(found).map(Number).sort((x, y) => x - y);
  if (viewer.reviewerEmail) {
    const assigned = sheet.getRange(2, column("Assigned Reviewer"), lastRow - 1, 1).getValues();
    matches = matches.filter(row => normalizeEmail_(assigned[row - 2][0]) === viewer.reviewerEmail);
  }
  const total = matches.length;
  const rows = matches.slice(0, 20).map(row => {
    const values = sheet.getRange(row, 1, 1, headers.headers.length).getValues()[0];
    const read = name => (values[column(name) - 1] || "").toString().trim();
    return { applicantId:read("Applicant ID"), fullName:read("Full Name"), grade:read("Applied Grade"), stage:normalizeWorkflowStage_(read("Current Stage")) };
  });
  return { rows, total };
}


function syncCodeOfConductAcceptances() {
  requireRole_("ADMIN");
  const formId = PropertiesService.getScriptProperties().getProperty(COC_FORM_PROPERTY);
  if (!formId) return { recorded:0, unmatched:0 };
  const responses = FormApp.openById(formId).getResponses();
  if (!responses.length) return { recorded:0, unmatched:0, unmatchedCodes:[] };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const answers = responses.map(readCodeOfConductFormResponse_);
  const seen = buildCodeOfConductIndex_(sheet);
  const missing = answers.filter(answer => !seen[answer.code]).map(answer => answer.code || "(blank)");
  const waiting = answers.filter(answer => seen[answer.code] && !seen[answer.code].accepted);
  const summary = { recorded:0, unmatched:missing.length, unmatchedCodes:missing.slice(0, 5) };
  if (!waiting.length) return summary;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("Final Enrollment is currently being updated. Please try again.");
  try {
    const index = buildCodeOfConductIndex_(sheet);
    waiting.forEach(answer => {
      if (recordCodeOfConductAcceptanceUnlocked_(ss, answer, index, true) === "RECORDED") summary.recorded++;
    });
    return summary;
  } finally {
    lock.releaseLock();
  }
}


function sendCodeOfConductEmailUnlocked_(ss, applicantId, actorEmail) {
  const schema = getInterviewSchemaFast_(ss);
  const row = findApplicantRow_(schema.applicantsSheet, applicantId);
  if (!row) throw new Error("Applicant could not be found.");
  const a = getRowObject_(schema.applicantsSheet, row);
  selectionFenceApplicants_(ss,[a]);
  if (normalizeUpper_(a["Interview Result"]) !== INTERVIEW_RESULTS.PASSED || normalizeWorkflowStage_(a["Current Stage"]) !== STAGES.FINAL_DECISION) throw new Error("Applicant is not ready for final enrollment.");
  const cohortId = (a["Enrollment Cohort ID"] || "").toString().trim();
  const cohort = getCohortMap_(schema.cohortsSheet)[cohortId];
  if (!cohort) throw new Error("Applicant does not have a valid cohort assignment.");
  const fileId = (getSetting_("CODE_OF_CONDUCT_FILE_ID") || "").toString().trim();
  if (!fileId) throw new Error("Code of Conduct file is not configured.");
  let conductFile;
  let conductBlob;
  try {
    conductFile = DriveApp.getFileById(fileId);
    conductBlob = conductFile.getBlob().setName(conductFile.getName());
  } catch (err) {
    throw new Error("The Code of Conduct file could not be opened for attachment. " + (err && err.message ? err.message : err));
  }
  const recipient = normalizeEmail_(a["Email"]);
  if (!recipient) throw new Error("Applicant does not have an email address.");
  // Self-heal the Final Enrollment email template as well.
  ensureInterviewEmailTemplates_(ss);
  const template = getEmailTemplate_("TPL-CODE-OF-CONDUCT");
  const variables = { name:a["Full Name"] || "", cohortName:cohort.cohortName, codeOfConductFileName:conductFile.getName(), acceptanceFormLink:getCodeOfConductAcceptanceLink_(a["Unique Code"]) };
  const renderedEmail = renderBilingualEmailTemplate_(template, variables);
  const subject = renderedEmail.subject;
  const htmlBody = renderedEmail.htmlBody + codeOfConductVideoHtml_();
  const logSheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
  const attempt = createEmailAttempt_(logSheet, applicantId, "CODE_OF_CONDUCT", template.templateId, recipient, subject, actorEmail, JSON.stringify(["CODE_OF_CONDUCT",cohortId,fileId,emailContentFingerprint_(recipient,subject,htmlBody)]));
  deliverEmailAttempt_(logSheet,attempt,recipient,subject,htmlToPlainText_(htmlBody),{htmlBody,attachments:[conductBlob],name:getSetting_("SYSTEM_NAME") || "DD Classroom Admissions"});
  const now = attempt.reconciled ? new Date(attempt.sentAt) : new Date();
  updateRowFields_(schema.applicantsSheet, row, {
    "Code of Conduct Sent At":now,
    "Code of Conduct File ID Sent":fileId,
    "Updated At":now
  });
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), applicantId, actorEmail, "CODE_OF_CONDUCT_SENT", "", cohortId, `Sent to ${recipient}.`);
  return { success:true };
}
function markCodeOfConductAccepted(applicantId, accepted) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const schema = getInterviewSchemaFast_(ss);
    const row = findApplicantRow_(schema.applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");

    const applicant = getRowObject_(schema.applicantsSheet, row);
    if (accepted && !applicant["Code of Conduct Sent At"]) {
      throw new Error("The Code of Conduct must be sent before it can be marked accepted.");
    }

    const now = new Date();
    updateRowFields_(schema.applicantsSheet, row, {
      "Code of Conduct Accepted At":accepted ? now : "",
      "Updated At":now
    });
    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      id,
      admin.email,
      accepted ? "CODE_OF_CONDUCT_ACCEPTED" : "CODE_OF_CONDUCT_ACCEPTANCE_CLEARED",
      "",
      accepted ? "YES" : "NO",
      "Manual enrollment tracking update."
    );
    return { success:true };
  } finally {
    lock.releaseLock();
  }
}
function getMoodleEnrollmentCsv(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one applicant to export.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss);
    const schema = getInterviewSchemaFast_(ss);
    const cohorts = getCohortMap_(schema.cohortsSheet);
    const csvRows = [["username","firstname","lastname","email","cohort1"]];
    const exported = [];
    const selectedEmails = {};

    const allApplicants = [];
    if (schema.applicantsSheet.getLastRow() >= 2) {
      const h = getSheetHeaderMap_(schema.applicantsSheet);
      const rows = schema.applicantsSheet
        .getRange(2, 1, schema.applicantsSheet.getLastRow() - 1, h.headers.length)
        .getValues();
      const idIndex = requireHeaderIndex_(h, "Applicant ID");
      const emailIndex = requireHeaderIndex_(h, "Email");
      const exportedIndex = requireHeaderIndex_(h, "Moodle Exported At");
      rows.forEach((row, i) => {
        allApplicants.push({
          row:i + 2,
          applicantId:(row[idIndex] || "").toString().trim(),
          email:normalizeEmail_(row[emailIndex]),
          exportedAt:row[exportedIndex]
        });
      });
    }

    ids.forEach(id => {
      const row = findApplicantRow_(schema.applicantsSheet, id);
      if (!row) throw new Error(`Applicant ${id} could not be found.`);

      const a = getRowObject_(schema.applicantsSheet, row);
      const exportStage = normalizeWorkflowStage_(a["Current Stage"]);
      if (
        normalizeUpper_(a["Interview Result"]) !== INTERVIEW_RESULTS.PASSED ||
        (exportStage !== STAGES.FINAL_DECISION && exportStage !== STAGES.COMPLETED)
      ) {
        throw new Error(`${id} is not ready for Moodle export.`);
      }
      if (
        normalizeUpper_(a["Final Decision"]) === FINAL_DECISIONS.WAITLISTED ||
        normalizeUpper_(a["Enrollment Seat Status"]) === ENROLLMENT_SEAT_STATUSES.WAITLISTED
      ) {
        throw new Error(`${id} is on the Enrollment Waiting List and cannot be exported until promoted.`);
      }
      if (
        exportStage !== STAGES.COMPLETED &&
        normalizeUpper_(a["Final Decision"]) !== FINAL_DECISIONS.PENDING_ENROLLMENT &&
        normalizeUpper_(a["Enrollment Seat Status"]) !== ENROLLMENT_SEAT_STATUSES.OCCUPIED
      ) {
        throw new Error(`${id} is not currently occupying an enrollment seat.`);
      }

      const cohortId = (a["Enrollment Cohort ID"] || "").toString().trim();
      const cohort = cohorts[cohortId];
      if (!cohort) throw new Error(`${id} does not have a valid cohort assignment.`);

      const email = normalizeEmail_(a["Email"]);
      if (!email) throw new Error(`${id} does not have an email address.`);

      if (selectedEmails[email] && selectedEmails[email] !== id) {
        throw new Error(
          `${id} and ${selectedEmails[email]} use the same email (${email}). Moodle usernames must be unique before CSV export.`
        );
      }
      selectedEmails[email] = id;

      const previouslyExportedOther = allApplicants.find(item =>
        item.applicantId &&
        item.applicantId !== id &&
        item.email === email &&
        !!item.exportedAt
      );
      if (previouslyExportedOther) {
        throw new Error(
          `${id} uses ${email}, which was already exported for ${previouslyExportedOther.applicantId}. Resolve the duplicate email before Moodle export.`
        );
      }

      const nameParts = splitPersonName_(a["Full Name"] || "");
      csvRows.push([
        email,
        nameParts.firstName,
        nameParts.lastName,
        email,
        cohort.moodleCohortId || cohort.cohortName
      ]);
      exported.push({ id, row, cohortId });
    });

    const csv = csvRows.map(row => row.map(csvEscape_).join(",")).join("\r\n");
    const now = new Date();

    batchUpdateRowsByFields_(
      schema.applicantsSheet,
      exported.map(item => ({
        row:item.row,
        updates:{
          "Moodle Exported At":now,
          "Moodle Exported Cohort ID":item.cohortId,
          "Updated At":now
        }
      }))
    );

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "MOODLE_CSV_EXPORTED",
      "",
      String(exported.length),
      `Exported ${exported.length} applicant(s).`
    );

    const filename =
      `DD-Classroom-Moodle-Users-${Utilities.formatDate(now, ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyyMMdd-HHmm")}.csv`;

    return { success:true, filename, csv, count:exported.length };
  } finally {
    lock.releaseLock();
  }
}
