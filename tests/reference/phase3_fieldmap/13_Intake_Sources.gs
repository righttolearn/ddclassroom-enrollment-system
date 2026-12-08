// ============================================================================
// INTAKE SOURCES (Phase 2)
// Which response sheet a submission came from, stable duplicate keys, the
// Google Form response ID, and the catch-up scan for missed responses.
// Only the ACTIVE source is imported. Reviewer and Admin answer screens still
// read SHEETS.RESPONSES, so a second source needs the answer snapshot first.
// ============================================================================

const FORM_SOURCES_SHEET = "Form Sources";
const FORM_SOURCE_HEADERS = Object.freeze(["Source ID", "Spreadsheet ID", "Sheet ID", "Sheet Name", "Form URL", "Status", "Added At", "Notes"]);
const FORM_SOURCE_STATUSES = Object.freeze(["ACTIVE", "ARCHIVED", "IGNORED"]);
const PRIMARY_FORM_SOURCE_ID = "SRC-1";
const SUBMISSION_CATCH_UP_HANDLER = "runSubmissionCatchUp_";
const SUBMISSION_CATCH_UP_SINCE_PROPERTY = "SUBMISSION_CATCH_UP_SINCE";
const SUBMISSION_CATCH_UP_OLD_GAPS_PROPERTY = "SUBMISSION_CATCH_UP_OLD_GAPS";
const SUBMISSION_CATCH_UP_MAX_PER_RUN = 50;
const SUBMISSION_KEY_VERSION = "K2-";

// Form Sources rows. Before the sheet is set up, the sheet named SHEETS.RESPONSES is SRC-1,
// so behaviour is the same as before and nothing is written on a submission.
function getFormSources_(ss) {
  const sheet = ss.getSheetByName(FORM_SOURCES_SHEET);
  if (sheet && sheet.getLastRow() >= 2) {
    const h = getSheetHeaderMap_(sheet);
    return sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getDisplayValues()
      .map(row => {
        const cell = name => (h.map[name] == null ? "" : row[h.map[name]] || "").toString().trim();
        return { sourceId:cell("Source ID"), spreadsheetId:cell("Spreadsheet ID") || ss.getId(), sheetId:cell("Sheet ID"),
          sheetName:cell("Sheet Name"), formUrl:cell("Form URL"), status:normalizeUpper_(cell("Status")) };
      })
      .filter(source => source.sourceId);
  }
  const responses = ss.getSheetByName(SHEETS.RESPONSES);
  return responses ? [{ sourceId:PRIMARY_FORM_SOURCE_ID, spreadsheetId:ss.getId(), sheetId:String(responses.getSheetId()),
    sheetName:SHEETS.RESPONSES, formUrl:"", status:"ACTIVE", implicit:true }] : [];
}

function findFormSourceForSheet_(ss, sheet) {
  const spreadsheetId = sheet.getParent().getId(), sheetId = String(sheet.getSheetId());
  return getFormSources_(ss).find(source => source.spreadsheetId === spreadsheetId && source.sheetId === sheetId) || null;
}

function getActiveFormSource_(ss) {
  const active = getFormSources_(ss).filter(source => source.status === "ACTIVE");
  if (active.length !== 1) throw new Error(`Form Sources must have exactly one ACTIVE source (found ${active.length}).`);
  if (active[0].spreadsheetId !== ss.getId()) throw new Error("A response spreadsheet outside this file is not supported yet.");
  return active[0];
}

// Found by sheet ID, so renaming the response sheet does not break the import.
function getFormSourceSheet_(ss, source) {
  const byName = source.sheetName ? ss.getSheetByName(source.sheetName) : null;
  if (byName && String(byName.getSheetId()) === source.sheetId) return byName;
  const match = ss.getSheets().find(sheet => String(sheet.getSheetId()) === source.sheetId);
  if (!match) throw new Error(`The response sheet for ${source.sourceId} was not found.`);
  return match;
}

// A submission to a sheet that is not the ACTIVE source is recorded, never dropped silently.
function logUnknownFormSubmission_(ss, sheet, sourceRow, source) {
  const where = `${sheet.getName()} (sheet ID ${sheet.getSheetId()}), row ${sourceRow}`;
  const why = source ? `Source ${source.sourceId} is ${source.status}. The response stays in its sheet and was not imported.`
    : "This sheet is not in Form Sources. The response stays in its sheet and was not imported.";
  console.error(`SUBMISSION_UNKNOWN_SOURCE: ${where}. ${why}`);
  const lock = LockService.getScriptLock(), held = lock.hasLock();
  if (!held && !lock.tryLock(30000)) throw new Error(`Unknown form source ${where} could not be logged: the system is busy.`);
  try {
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", "SYSTEM", "SUBMISSION_UNKNOWN_SOURCE", "", where, why);
  } finally {
    if (!held) lock.releaseLock();
  }
}

// Same response, same key, even after form columns are added, removed or reordered.
function stableSubmissionKey_(sourceId, headers, values, fieldMap) {
  const get = key => getMappedFormValue_(headers, values, fieldMap, key);
  const parts = [sourceId, toTimestamp_(get("TIMESTAMP")), normalizeEmail_(get("EMAIL")), normalizeText_(get("FULL_NAME")), normalizeUpper_(get("APPLIED_GRADE"))];
  // Blank when the time or email cannot be read (a broken map): never a shared key that would skip new responses.
  if (parts[1] == null || !parts[2]) return "";
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(parts));
  return SUBMISSION_KEY_VERSION + digest.map(b => ((b + 256) % 256).toString(16).padStart(2, "0")).join("").slice(0, 24);
}

// The Google Form's own response ID, when exactly one form response has the same respondent
// email and a time within 2 seconds. Never from the time alone: a form that does not collect
// emails gives no ID, and the stable key is used. Blank when unsure; never throws.
function findFormResponseId_(responseSheet, submittedTime, email) {
  if (!submittedTime || !email) return "";
  try {
    const url = typeof responseSheet.getFormUrl === "function" ? responseSheet.getFormUrl() : "";
    if (!url) return "";
    const matches = FormApp.openByUrl(url).getResponses(new Date(submittedTime - 5000)).filter(response =>
      Math.abs(response.getTimestamp().getTime() - submittedTime) <= 2000 && normalizeEmail_(response.getRespondentEmail()) === email);
    return matches.length === 1 ? String(matches[0].getId()) : "";
  } catch (err) {
    console.error(err);
    return "";
  }
}

function findRowMatchingAny_(sheet, headerName, values) {
  const wanted = values.map(value => (value == null ? "" : String(value)).trim()).filter(Boolean);
  if (!wanted.length || sheet.getLastRow() < 2) return null;
  const column = requireHeaderIndex_(getSheetHeaderMap_(sheet), headerName) + 1;
  const match = sheet.getRange(2, column, sheet.getLastRow() - 1, 1)
    .createTextFinder("^(?:" + wanted.map(escapeRegExp_).join("|") + ")$")
    .useRegularExpression(true).matchCase(true).findNext();
  return match ? match.getRow() : null;
}

// ---------------------------------------------------------------------------
// Catch-up scan: every response row of the ACTIVE source is checked against
// Applicants, so gaps inside earlier rows are found too. Responses submitted
// before the scan was first enabled are only reported (they may have been
// removed on purpose); later ones are imported.
// ---------------------------------------------------------------------------

function findMissedResponseRows_(ss, responseSheet, sinceTime, sourceId) {
  const fieldMap = getFormFieldMap_();
  const lastRow = responseSheet.getLastRow();
  if (lastRow < 2) return { recent:[], older:[] };
  const headers = responseSheet.getRange(1, 1, 1, responseSheet.getLastColumn()).getDisplayValues()[0];
  const column = key => {
    const mapping = fieldMap.find(field => field.key === key);
    const index = mapping ? findFormFieldIndex_(headers, mapping.questionPrefix, mapping.match) : -1;
    if (index < 0) throw new Error(`Form mapping error: ${key} could not be matched.`);
    return responseSheet.getRange(2, index + 1, lastRow - 1, 1).getValues();
  };
  const times = column("TIMESTAMP"), emails = column("EMAIL");

  const applicants = requireSheet_(ss, SHEETS.APPLICANTS), h = getSheetHeaderMap_(applicants), count = applicants.getLastRow() - 1;
  const applicantColumn = (key, fallback) => {
    const mapping = fieldMap.find(field => field.key === key);
    const name = mapping && mapping.applicantField && h.map[mapping.applicantField] != null ? mapping.applicantField : fallback;
    return count > 0 ? applicants.getRange(2, requireHeaderIndex_(h, name) + 1, count, 1).getValues() : [];
  };
  const seen = new Map(), appTimes = applicantColumn("TIMESTAMP", "Submitted At"), appEmails = applicantColumn("EMAIL", "Email");
  for (let i = 0; i < count; i++) { const k = toTimestamp_(appTimes[i][0]) + "|" + normalizeEmail_(appEmails[i][0]); seen.set(k, (seen.get(k) || 0) + 1); }

  // Rows by time and email. When a group has more response rows than applicants (siblings sent
  // by one parent in the same second), each row is checked as the import would check it.
  const groups = new Map();
  for (let i = 0; i < times.length; i++) {
    const time = toTimestamp_(times[i][0]);
    if (time == null || times[i][0] === "") continue;
    const k = time + "|" + normalizeEmail_(emails[i][0]);
    if (!groups.has(k)) groups.set(k, { time, rows:[] });
    groups.get(k).rows.push(i + 2);
  }
  let identity = null;
  const isImported = (row, time) => {
    if (!identity) {
      const optional = name => (h.map[name] != null ? applicantColumn("", name) : []);
      const keys = optional("Response Key"), rows = optional("Source Row");
      identity = { keys:new Set(keys.map(r => String(r[0]).trim()).filter(Boolean)), rowTimes:new Set() };
      for (let i = 0; i < rows.length; i++) identity.rowTimes.add(Number(rows[i][0]) + "|" + toTimestamp_(appTimes[i][0]));
    }
    const values = responseSheet.getRange(row, 1, 1, headers.length).getValues()[0];
    return identity.keys.has(stableSubmissionKey_(sourceId || PRIMARY_FORM_SOURCE_ID, headers, values, fieldMap)) ||
      identity.keys.has(submissionResponseKey_(values)) || identity.rowTimes.has(row + "|" + time);
  };

  const recent = [], older = [];
  groups.forEach((group, k) => {
    const applicants = seen.get(k) || 0;
    if (group.rows.length <= applicants) return;
    const missing = applicants ? group.rows.filter(row => !isImported(row, group.time)) : group.rows;
    missing.forEach(row => (group.time >= sinceTime ? recent : older).push(row));
  });
  recent.sort((a, b) => a - b); older.sort((a, b) => a - b);
  return { recent, older };
}

function runSubmissionCatchUp_() {
  if (isMaintenanceMode_()) return { skipped:"maintenance" };
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const properties = PropertiesService.getScriptProperties();
  let since = Number(properties.getProperty(SUBMISSION_CATCH_UP_SINCE_PROPERTY));
  if (!since) { since = Date.now(); properties.setProperty(SUBMISSION_CATCH_UP_SINCE_PROPERTY, String(since)); }
  const source = getActiveFormSource_(ss);
  const responseSheet = getFormSourceSheet_(ss, source);
  if (checkFormMappingForSheet_(ss, responseSheet).length) return { skipped:"mapping" };

  // The scan only reads, so it runs without the lock: at 20,000 rows it takes seconds, and saves
  // must not wait behind it. The lock is taken only to import or report; the import re-checks duplicates.
  const found = findMissedResponseRows_(ss, responseSheet, since, source.sourceId);
  const olderChanged = String(found.older.length) !== (properties.getProperty(SUBMISSION_CATCH_UP_OLD_GAPS_PROPERTY) || "0");
  if (!found.recent.length && !olderChanged) return { checked:true, imported:0, failed:0, remaining:0, older:found.older.length };
  const startedAt = Date.now();

  if (olderChanged) {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(SUBMISSION_LOCK_WAIT_MS)) return { skipped:"busy" };
    try {
      properties.setProperty(SUBMISSION_CATCH_UP_OLD_GAPS_PROPERTY, String(found.older.length));
      if (found.older.length) appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", "SYSTEM", "SUBMISSION_GAP_FOUND", "", `${found.older.length} response row(s)`,
        `Older responses with no applicant were not imported (they may have been removed on purpose). First rows: ${found.older.slice(0, 10).join(", ")}.`);
    } finally {
      lock.releaseLock();
    }
  }

  // One short lock per row, within the repair time budget. Rows not reached in time go to the
  // repair job (it runs a minute later and continues in budgeted runs), so none is lost.
  const batch = found.recent.slice(0, SUBMISSION_CATCH_UP_MAX_PER_RUN);
  const imported = [], failed = [], queued = [];
  for (let i = 0; i < batch.length; i++) {
    const sourceRow = batch[i];
    if (Date.now() - startedAt > SUBMISSION_REPAIR_BUDGET_MS) { batch.slice(i).forEach(row => { queued.push(row); markSubmissionPending_(row); }); break; }
    try {
      const result = importResponseRowWithLock_(ss, responseSheet, sourceRow, source, "Found by the catch-up scan: the form trigger had not saved it.");
      if (result.busy) {
        if (!imported.length && !failed.length) return { skipped:"busy" };
        break; // The rest are found again by the next scan.
      }
      if (result.applicantId) imported.push(result.applicantId);
    } catch (err) {
      console.error(err);
      if (err && err.formMappingHold) { markSubmissionPending_(sourceRow, true); break; }
      failed.push(sourceRow);
      markSubmissionPending_(sourceRow);
    }
  }
  return { checked:true, imported:imported.length, failed:failed.length, queued:queued.length, remaining:Math.max(0, found.recent.length - SUBMISSION_CATCH_UP_MAX_PER_RUN), older:found.older.length };
}

function deleteSubmissionCatchUpTriggers_() {
  ScriptApp.getProjectTriggers().forEach(trigger => {
    if (trigger.getHandlerFunction && trigger.getHandlerFunction() === SUBMISSION_CATCH_UP_HANDLER) ScriptApp.deleteTrigger(trigger);
  });
}

// Run once from the editor by a Super Admin: hourly catch-up scan, plus one scan now.
function enableSubmissionCatchUp() {
  const superAdmin = requireRole_("SUPER_ADMIN");
  deleteSubmissionCatchUpTriggers_();
  ScriptApp.newTrigger(SUBMISSION_CATCH_UP_HANDLER).timeBased().everyHours(1).create();
  appendAuditLog_(requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.AUDIT_LOG), "", superAdmin.email, "SUBMISSION_CATCH_UP_ENABLED", "", "Hourly", "");
  return runSubmissionCatchUp_();
}

function disableSubmissionCatchUp() {
  const superAdmin = requireRole_("SUPER_ADMIN");
  deleteSubmissionCatchUpTriggers_();
  appendAuditLog_(requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.AUDIT_LOG), "", superAdmin.email, "SUBMISSION_CATCH_UP_DISABLED", "", "", "");
  return { success:true };
}

// Run once from the editor by a Super Admin: writes the Form Sources sheet with SRC-1.
function setupFormSources() {
  const superAdmin = requireRole_("SUPER_ADMIN");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The system is being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const existing = ss.getSheetByName(FORM_SOURCES_SHEET);
    if (existing && existing.getLastRow() >= 2) return { success:true, created:false };
    const responses = requireSheet_(ss, SHEETS.RESPONSES);
    const sheet = ensureSheetWithHeaders_(ss, FORM_SOURCES_SHEET, FORM_SOURCE_HEADERS.slice());
    let formUrl = "";
    try { formUrl = responses.getFormUrl() || ""; } catch (_) {}
    appendRecordByHeaders_(sheet, { "Source ID":PRIMARY_FORM_SOURCE_ID, "Spreadsheet ID":ss.getId(), "Sheet ID":String(responses.getSheetId()),
      "Sheet Name":responses.getName(), "Form URL":formUrl, "Status":"ACTIVE", "Added At":new Date(), "Notes":"Original Pre-Application form." });
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", superAdmin.email, "FORM_SOURCES_CREATED", "", PRIMARY_FORM_SOURCE_ID, responses.getName());
    return { success:true, created:true };
  } finally {
    lock.releaseLock();
  }
}

// Reads the submitted row once (outside the lock) to find the form's response ID. Returns the time
// and email it was found for, so the import drops the ID if the row changed before the lock.
function findFormResponseIdForRow_(responseSheet, sourceRow) {
  try {
    const lastColumn = responseSheet.getLastColumn();
    const headers = responseSheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
    const values = responseSheet.getRange(sourceRow, 1, 1, lastColumn).getValues()[0];
    const fieldMap = getFormFieldMap_();
    const time = toTimestamp_(getMappedFormValue_(headers, values, fieldMap, "TIMESTAMP"));
    const email = normalizeEmail_(getMappedFormValue_(headers, values, fieldMap, "EMAIL"));
    return { id:findFormResponseId_(responseSheet, time, email), time, email };
  } catch (err) {
    console.error(err);
    return { id:"", time:null, email:"" };
  }
}

// How an existing applicant holding the same form response ID relates to this row.
//   proven: same response row, so this is the same response (a duplicate). An edited form
//     response keeps its ID and row but gets a new time, so the time is not compared here.
//   ambiguous: same email on another row (a copied row, a copy of an edited response, or a
//     sibling whose own form response is gone). Saved, never dropped; Admins alerted in the app.
//   borrowed: a different email, so the ID belongs to another respondent's response.
function compareFormResponseIdHolder_(sheet, row, sourceRow, submittedTime, email) {
  const h = getSheetHeaderMap_(sheet), values = sheet.getRange(row, 1, 1, h.headers.length).getValues()[0];
  const cell = name => (h.map[name] == null ? "" : values[h.map[name]]);
  const sameEmail = normalizeEmail_(cell("Email")) === email;
  const status = Number(cell("Source Row")) === Number(sourceRow) ? "proven" : sameEmail ? "ambiguous" : "borrowed";
  return { status, applicantId:String(cell("Applicant ID") || ""), applicantSourceRow:cell("Source Row") };
}

// Called after the new applicant is saved. Ambiguous cases also alert Admins in the app (no email),
// so a possible copy is never a silent duplicate.
function reportFormResponseIdMismatch_(ss, auditSheet, idHolder, formResponseId, sourceRow, applicantId) {
  const ambiguous = idHolder.status === "ambiguous";
  appendAuditLog_(auditSheet, applicantId, "SYSTEM", "SUBMISSION_ID_MISMATCH", formResponseId, `Response row ${sourceRow}`,
    ambiguous ? `Same form response ID and email as ${idHolder.applicantId} (response row ${idHolder.applicantSourceRow}). Saved as a new applicant without the ID; check whether it is a copy.`
      : `Form response ID ${formResponseId} belongs to ${idHolder.applicantId}, which has a different email. Saved as a new applicant without the ID.`);
  if (ambiguous) notifyAdmins_(`Possible duplicate: ${applicantId} (response row ${sourceRow}) has the same form response and email as ${idHolder.applicantId} (response row ${idHolder.applicantSourceRow}). Check whether one should be withdrawn.`, "");
}

function logSubmissionRepairFailed_(ss, sourceRow, attempts) {
  const lock = LockService.getScriptLock(), held = lock.hasLock();
  if (!held && !lock.tryLock(30000)) { console.error(`SUBMISSION_REPAIR_FAILED: response row ${sourceRow} (not logged: busy)`); return; }
  try {
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", "SYSTEM", "SUBMISSION_REPAIR_FAILED", "", `Response row ${sourceRow}`, `No applicant was created after ${attempts} attempts. Check this response row.`);
  } finally {
    if (!held) lock.releaseLock();
  }
}

// Imports one response row under its own short lock (form ID looked up first, outside it), so
// other users can save between rows. Returns { applicantId } or { busy:true }; throws on failure.
function importResponseRowWithLock_(ss, responseSheet, sourceRow, source, recoveredNote) {
  const formLookup = findFormResponseIdForRow_(responseSheet, sourceRow);
  const lock = LockService.getScriptLock(), held = lock.hasLock();
  if (!held && !lock.tryLock(SUBMISSION_LOCK_WAIT_MS)) return { busy:true };
  try {
    if (!responseSheet.getRange(sourceRow, 1).getValue()) throw new Error("The response row is empty.");
    const applicantId = createApplicantFromResponseRow_(ss, responseSheet, sourceRow, { source, formLookup });
    if (applicantId) appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), applicantId, "SYSTEM", "SUBMISSION_RECOVERED", "", `Response row ${sourceRow}`, recoveredNote);
    return { applicantId };
  } finally {
    if (!held) lock.releaseLock();
  }
}

// Logged on the first failure; the repair job retries and logs the final outcome.
function logSubmissionImportFailure_(ss, sourceRow, err) {
  try {
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", "SYSTEM", "SUBMISSION_IMPORT_FAILED", "", `Response row ${sourceRow}`,
      `${(err && err.message ? err.message : String(err)).slice(0, 300)} The repair job will retry.`);
  } catch (logErr) {
    console.error(logErr);
  }
}

// An older applicant without keys is still recognised by its row number and submission time.
function sameRowHasSubmission_(sheet, sameRow, submittedTime) {
  if (!sameRow) return false;
  const column = requireHeaderIndex_(getSheetHeaderMap_(sheet), "Submitted At") + 1;
  return toTimestamp_(sheet.getRange(sameRow, column).getValue()) === submittedTime;
}
