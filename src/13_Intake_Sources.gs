// ============================================================================
// INTAKE SOURCES (Phase 2)
// Which response sheet a submission came from, stable duplicate keys, the
// Google Form response ID, and the catch-up scan for missed responses.
// Only the ACTIVE source is imported. Screens read saved answers (Phase 4), or
// the applicant's own source sheet (Phase 5). Super Admins switch Forms in Settings.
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
const FORM_SOURCE_LINKED_PREFIX = "FORM_SOURCE_LINKED_";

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
// One read of the Form's responses per run (Apps Script resets this between runs). Reused only while it covers
// [from, to]: a bulk import goes oldest first, so the first read covers every later row.
let FORM_RESPONSE_LIST_ = null;
function formResponseList_(url, from, to, fresh) {
  const memo = FORM_RESPONSE_LIST_;
  if (!fresh && memo && memo.url === url && from >= memo.from && to <= memo.readAt) return Object.assign({}, memo, { reused:true });
  const readAt = Date.now(), byEmail = {};
  FormApp.openByUrl(url).getResponses(new Date(from)).forEach(response => {
    const key = normalizeEmail_(response.getRespondentEmail());
    (byEmail[key] = byEmail[key] || []).push({ time:response.getTimestamp().getTime(), id:String(response.getId()) });
  });
  FORM_RESPONSE_LIST_ = { url, from, readAt, byEmail };
  return { url, from, readAt, byEmail, reused:false };
}

function findFormResponseId_(responseSheet, submittedTime, email) {
  if (!submittedTime || !email) return "";
  try {
    const url = typeof responseSheet.getFormUrl === "function" ? responseSheet.getFormUrl() : "";
    if (!url) return "";
    // The list is read once per run and reused while it covers this time; a miss reads it again (a newer response).
    const find = list => (list.byEmail[email] || []).filter(item => Math.abs(item.time - submittedTime) <= 2000);
    let list = formResponseList_(url, submittedTime - 5000, submittedTime + 5000, false), matches = find(list);
    // In the repair run, re-read only for a response that may be newer than the list (an older one would already be in it).
    // Elsewhere a miss always re-reads (for example an edited response).
    if (!matches.length && list.reused && (!IMPORT_RUN_MEMO_ || submittedTime > list.readAt - 60000)) matches = find(formResponseList_(url, submittedTime - 5000, submittedTime + 5000, true));
    return matches.length === 1 ? matches[0].id : "";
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
    // Always checked against the saved keys: an Admin may have corrected the applicant's email (Phase 4 keeps the response as submitted).
    const missing = group.rows.filter(row => !isImported(row, group.time));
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
    return { success:true, created:ensureFormSourcesSheet_(SpreadsheetApp.getActiveSpreadsheet(), superAdmin.email) };
  } finally {
    lock.releaseLock();
  }
}

// Writes the Form Sources sheet with SRC-1 (the original response sheet) if it has no rows. The caller holds the lock.
function ensureFormSourcesSheet_(ss, userEmail) {
  const existing = ss.getSheetByName(FORM_SOURCES_SHEET);
  if (existing && existing.getLastRow() >= 2) return false;
  const responses = requireSheet_(ss, SHEETS.RESPONSES);
  const sheet = ensureSheetWithHeaders_(ss, FORM_SOURCES_SHEET, FORM_SOURCE_HEADERS.slice());
  let formUrl = "";
  try { formUrl = responses.getFormUrl() || ""; } catch (_) {}
  appendRecordByHeaders_(sheet, { "Source ID":PRIMARY_FORM_SOURCE_ID, "Spreadsheet ID":ss.getId(), "Sheet ID":String(responses.getSheetId()),
    "Sheet Name":responses.getName(), "Form URL":formUrl, "Status":"ACTIVE", "Added At":new Date(), "Notes":"Original Pre-Application form." });
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", userEmail, "FORM_SOURCES_CREATED", "", PRIMARY_FORM_SOURCE_ID, responses.getName());
  return true;
}

// ---------------------------------------------------------------------------
// Form Sources management (Phase 5, Settings > Form Sources, Super Admin).
// Connect a new Form or make an archived one active again: the active source
// becomes ARCHIVED (its response sheet and applicants are kept) and exactly one
// source stays ACTIVE. Old Forms are closed by hand in Google Forms; the only
// change made to a Form is pointing one with no response destination here.
// Intake, the question-map check, repair, catch-up and saved answers are reused.
// ---------------------------------------------------------------------------

function getFormSourcesData() {
  requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return {
    sources:getFormSources_(ss).map(source => {
      let sheetName = source.sheetName, responses = null;
      try { const sheet = getFormSourceSheet_(ss, source); sheetName = sheet.getName(); responses = Math.max(0, sheet.getLastRow() - 1); } catch (_) {}
      return { sourceId:source.sourceId, status:source.status, sheetName, formUrl:source.formUrl, responses };
    })
  };
}

// formUrl: the Form's edit link.
function connectFormSource(formUrl) {
  const superAdmin = requireRole_("SUPER_ADMIN");
  const url = (formUrl || "").toString().trim();
  let form = null;
  try { form = url ? FormApp.openByUrl(url) : null; } catch (_) {}
  if (!form) throw new Error("The Form could not be opened. Paste the Form's edit link (the address shown while editing the Form) and check that the Google account that runs this system can edit it.");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let destination = "";
  try { destination = form.getDestinationId() || ""; } catch (_) {} // no response destination yet
  if (destination && destination !== ss.getId()) {
    throw new Error("This Form sends its responses to another spreadsheet. In Google Forms, open Responses > Link to Sheets and choose this spreadsheet, or remove the link, then connect it again.");
  }
  const blocked = formSourceSwitchBlocker_();
  if (blocked) throw new Error(blocked);

  const formId = form.getId();
  const responseSheetOf = () => ss.getSheets().find(sheet => {
    let linked = "";
    try { linked = sheet.getFormUrl() || ""; } catch (_) {}
    if (!linked) return false;
    try { return FormApp.openByUrl(linked).getId() === formId; } catch (_) { return false; }
  }) || null;
  let sheet = destination ? responseSheetOf() : null;
  if (!sheet) {
    if (!destination) {
      // Remembered until the switch: responses sent before it are queued for the repair job then.
      PropertiesService.getScriptProperties().setProperty(FORM_SOURCE_LINKED_PREFIX + formId, String(Date.now()));
      form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
      SpreadsheetApp.flush();
    }
    sheet = responseSheetOf();
    if (!sheet) throw new Error("The Form now sends its responses to this spreadsheet, but its response sheet was not found yet. Wait a minute, then connect it again.");
  }
  catchUpBeforeFormSwitch_();
  return switchFormSource_(ss, superAdmin.email, { sheet, formUrl:url, linkedKey:FORM_SOURCE_LINKED_PREFIX + formId });
}

function activateFormSource(sourceId) {
  const superAdmin = requireRole_("SUPER_ADMIN");
  const blocked = formSourceSwitchBlocker_();
  if (blocked) throw new Error(blocked);
  catchUpBeforeFormSwitch_();
  return switchFormSource_(SpreadsheetApp.getActiveSpreadsheet(), superAdmin.email, { sourceId:normalizeUpper_(sourceId) });
}

// Submissions waiting for the repair job are stored by row number of the ACTIVE Form, and the answers
// backfill matches against it, so the active Form must not change until both are finished.
function formSourceSwitchBlocker_() {
  const properties = PropertiesService.getScriptProperties().getProperties();
  const pending = Object.keys(properties).filter(key => key.startsWith(SUBMISSION_PENDING_PREFIX)).length;
  if (pending) return `${pending} submission(s) from the active Form are still waiting to be added (the repair job retries them, or they are held until the Form questions match the map). Fix the Form questions or wait for the repair to finish, then try again.`;
  if (properties[ANSWER_BACKFILL_STATE_PROPERTY]) return "The answers backfill is still running. Wait until History shows ANSWER_BACKFILL_FINISHED, then try again.";
  return "";
}

// Responses the active Form's trigger missed are imported first. Called before the switch takes the lock
// (the catch-up takes its own short locks).
function catchUpBeforeFormSwitch_() {
  try { runSubmissionCatchUp_(); } catch (err) { console.error(err); }
}

// The caller runs catchUpBeforeFormSwitch_ first, without the lock.
// target: { sourceId } for a known source, or { sheet, formUrl, linkedKey } for a response sheet (added if new).
// A Form linked by connectFormSource may have responses from before the switch (logged, not imported):
// they are queued for the repair job, which imports each once (held while the questions do not match the map).
function switchFormSource_(ss, userEmail, target) {
  const properties = PropertiesService.getScriptProperties();
  const linkedByUs = Boolean(target.linkedKey && properties.getProperty(target.linkedKey));
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(SUBMISSION_LOCK_WAIT_MS)) throw new Error("The system is busy. Please try again.");
  let previous = null, next = null, waitingRows = 0, earlierResponses = 0;
  try {
    const blocked = formSourceSwitchBlocker_(); // the catch-up may have queued rows
    if (blocked) throw new Error(blocked);
    ensureFormSourcesSheet_(ss, userEmail);
    const sheet = requireSheet_(ss, FORM_SOURCES_SHEET), sources = getFormSources_(ss);
    previous = sources.find(source => source.status === "ACTIVE") || null;
    next = target.sourceId
      ? sources.find(source => source.sourceId === target.sourceId)
      : sources.find(source => source.spreadsheetId === ss.getId() && source.sheetId === String(target.sheet.getSheetId()));
    if (!next && target.sourceId) throw new Error(`Form source ${target.sourceId} was not found.`);
    if (next && previous && next.sourceId === previous.sourceId) throw new Error(`${next.sourceId} is already the active Form.`);
    if (next && next.status === "IGNORED") throw new Error(`${next.sourceId} is marked IGNORED (not a pre-application Form) and cannot be made active.`);
    if (next) {
      if (next.spreadsheetId !== ss.getId()) throw new Error("A response spreadsheet outside this file is not supported.");
      getFormSourceSheet_(ss, next); // its response sheet must still exist
    } else {
      const number = sources.reduce((max, source) => Math.max(max, Number((/^SRC-(\d+)$/.exec(source.sourceId) || [])[1]) || 0), 0) + 1;
      next = { sourceId:`SRC-${number}` };
      if (!linkedByUs) earlierResponses = Math.max(0, target.sheet.getLastRow() - 1); // linked by hand before: left in the sheet, reported
      appendRecordByHeaders_(sheet, { "Source ID":next.sourceId, "Spreadsheet ID":ss.getId(), "Sheet ID":String(target.sheet.getSheetId()), "Sheet Name":target.sheet.getName(),
        "Form URL":target.formUrl || "", "Status":"ARCHIVED", "Added At":new Date(), "Notes":`Connected by ${userEmail}.` });
    }
    clearFormResponseHeaderCache_(ss);
    // One write for both statuses, so there is never a moment with no ACTIVE source.
    const h = getSheetHeaderMap_(sheet), count = sheet.getLastRow() - 1;
    const ids = sheet.getRange(2, requireHeaderIndex_(h, "Source ID") + 1, count, 1).getDisplayValues();
    const statusRange = sheet.getRange(2, requireHeaderIndex_(h, "Status") + 1, count, 1), statuses = statusRange.getValues();
    ids.forEach((row, i) => {
      const id = (row[0] || "").toString().trim();
      if (id === next.sourceId) statuses[i][0] = "ACTIVE";
      else if (normalizeUpper_(statuses[i][0]) === "ACTIVE") statuses[i][0] = "ARCHIVED";
    });
    statusRange.setValues(statuses);
    clearFormResponseHeaderCache_(ss);
    if (linkedByUs) waitingRows = Math.max(0, target.sheet.getLastRow() - 1); // rows that arrive from now on are imported by the trigger
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", userEmail, "FORM_SOURCE_ACTIVATED", previous ? previous.sourceId : "", next.sourceId,
      `${previous ? previous.sourceId + " archived (its responses and applicants are kept). " : ""}New pre-application responses are imported from ${next.sourceId}.` +
      (waitingRows ? ` ${waitingRows} response(s) sent before the switch are queued for import.` : "") +
      (earlierResponses ? ` ${earlierResponses} response(s) already in its sheet before it was connected were not imported.` : ""));
  } finally {
    lock.releaseLock();
  }
  // The question map is checked against the new Form (Phase 3): a mismatch holds new responses and alerts Admins.
  const problems = checkFormMappingForSheet_(ss, getFormSourceSheet_(ss, getActiveFormSource_(ss)));
  // One bulk write and one trigger check: thousands of per-row property calls would pass the 6-minute limit
  // and leave the rest of the rows unqueued (they are older than the catch-up start, so never imported).
  if (waitingRows) {
    const stored = properties.getProperties(), queued = {};
    for (let row = 2; row <= waitingRows + 1; row++) if (!stored[SUBMISSION_PENDING_PREFIX + row]) queued[SUBMISSION_PENDING_PREFIX + row] = "0";
    if (typeof properties.setProperties === "function") properties.setProperties(queued, false);
    else Object.keys(queued).forEach(key => properties.setProperty(key, queued[key]));
    if (!problems.length) ensureSubmissionRepairScheduled_(); // held rows are scheduled when the map is fixed
  }
  if (target.linkedKey) properties.deleteProperty(target.linkedKey);
  return { success:true, sourceId:next.sourceId, previousSourceId:previous ? previous.sourceId : "", problems, problemText:problems.length ? formMappingProblemText_(problems) : "",
    queuedResponses:waitingRows, earlierResponses };
}

// The active Form's response sheet for read-only checks; the original sheet if the sources cannot be read.
function getActiveResponseSheet_(ss) {
  try {
    const source = getActiveFormSource_(ss);
    return { sourceId:source.sourceId, sheet:getFormSourceSheet_(ss, source) };
  } catch (err) {
    console.error(err);
    return { sourceId:PRIMARY_FORM_SOURCE_ID, sheet:ss.getSheetByName(SHEETS.RESPONSES) };
  }
}

// The response sheet of the applicant's own Form (Source ID; empty means the original Form), or null.
function getApplicantResponseSheet_(ss, applicant) {
  const sourceId = normalizeUpper_((applicant && applicant["Source ID"]) || "") || PRIMARY_FORM_SOURCE_ID;
  const source = getFormSources_(ss).find(item => item.sourceId === sourceId);
  if (source && source.spreadsheetId === ss.getId()) {
    try { return getFormSourceSheet_(ss, source); } catch (_) {}
  }
  return sourceId === PRIMARY_FORM_SOURCE_ID ? ss.getSheetByName(SHEETS.RESPONSES) : null;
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

// ---------------------------------------------------------------------------
// Bulk import of a queued backlog (for example the earlier responses of a Form
// just connected). Rows that are plainly new go in batches: one read of the
// rows, one read of the Applicants columns used by the duplicate checks, and
// one write each for Applicants, saved answers and History. A row that needs a
// closer look (its row number, response key or Form response ID is already
// used, or it cannot be built) is left to the one-by-one import, which then
// handles it exactly as before. Returns the keys still waiting, in order.
// ---------------------------------------------------------------------------
function bulkImportPending_(ss, responseSheet, source, keys, startedAt, note) {
  const properties = PropertiesService.getScriptProperties();
  const rowOf = key => Number(key.slice(SUBMISSION_PENDING_PREFIX.length));
  const left = [];
  let next = 0;
  while (next < keys.length && Date.now() - startedAt <= SUBMISSION_REPAIR_BUDGET_MS) {
    const batch = keys.slice(next, next + SUBMISSION_BULK_BATCH);
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(SUBMISSION_LOCK_WAIT_MS)) break; // busy: the one-by-one loop reports it and the job runs again
    let done = [];
    try {
      done = bulkImportResponseRows_(ss, responseSheet, source, batch.map(rowOf), note);
    } catch (err) {
      console.error(err); // nothing written for this batch: its rows go through the one-by-one import
    } finally {
      lock.releaseLock();
    }
    const imported = new Set(done);
    batch.forEach(key => { if (imported.has(rowOf(key))) properties.deleteProperty(key); else left.push(key); });
    next += batch.length;
  }
  return left.concat(keys.slice(next));
}

// The caller holds the script lock. Returns the row numbers it imported.
function bulkImportResponseRows_(ss, responseSheet, source, rows, note) {
  if (!rows.length) return [];
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  ensureHeadersOnSheet_(applicantsSheet, ["Admissions Cycle", "Intake ID", "Response Key", "Source ID", "Form Response ID"]);
  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const fieldMap = getFormFieldMap_();
  const lastColumn = responseSheet.getLastColumn();
  const headers = importRunMemo_("headers:" + responseSheet.getSheetId() + ":" + lastColumn,
    () => responseSheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0]);
  const first = Math.min.apply(null, rows), height = Math.max.apply(null, rows) - first + 1;
  const block = responseSheet.getRange(first, 1, height, lastColumn);
  const values = block.getValues(), shown = block.getDisplayValues();

  // What the one-by-one duplicate checks look at, read once.
  const count = applicantsSheet.getLastRow() - 1;
  const column = name => count > 0 && headerInfo.map[name] != null
    ? applicantsSheet.getRange(2, headerInfo.map[name] + 1, count, 1).getValues().map(r => (r[0] == null ? "" : String(r[0])).trim()) : [];
  const usedIds = column("Applicant ID"), usedKeys = new Set(column("Response Key").filter(Boolean));
  const usedFormIds = new Set(column("Form Response ID").filter(Boolean)), usedRows = new Set(column("Source Row").filter(Boolean));
  const prefix = getSetting_("APPLICANT_ID_PREFIX") || "DD27";
  let highest = 0;
  usedIds.forEach(id => { const m = id.match(/-(\d+)$/); if (m) highest = Math.max(highest, parseInt(m[1], 10)); });
  const cycleId = importRunMemo_("cycleId", () => getAdmissionsConfiguration_().cycleId), now = new Date();

  const applicants = [], answers = [], history = [], imported = [];
  rows.forEach(row => {
    const rowValues = values[row - first];
    if (!rowValues || !rowValues[0]) return;
    const legacyKey = submissionResponseKey_(rowValues);
    const responseKey = stableSubmissionKey_(source.sourceId, headers, rowValues, fieldMap);
    const submittedTime = toTimestamp_(getMappedFormValue_(headers, rowValues, fieldMap, "TIMESTAMP"));
    const email = normalizeEmail_(getMappedFormValue_(headers, rowValues, fieldMap, "EMAIL"));
    const formResponseId = findFormResponseId_(responseSheet, submittedTime, email);
    if (usedRows.has(String(row)) || (formResponseId && usedFormIds.has(formResponseId)) ||
        (responseKey && usedKeys.has(responseKey)) || (legacyKey && usedKeys.has(legacyKey))) return; // one-by-one decides
    const applicantId = `${prefix}-${String(highest + 1).padStart(5, "0")}`;
    let record;
    try {
      record = buildApplicantRowFromResponse_(headerInfo, headers, rowValues, row, applicantId, fieldMap, now, cycleId);
    } catch (_) {
      return; // for example a blank required answer: the one-by-one import logs and retries it
    }
    try { record[requireHeaderIndex_(headerInfo, "Intake ID")] = findOpenIntakeIdForGrade_(ss, record[requireHeaderIndex_(headerInfo, "Applied Grade")]); } catch (err) { console.error(err); }
    record[requireHeaderIndex_(headerInfo, "Response Key")] = responseKey || legacyKey;
    record[requireHeaderIndex_(headerInfo, "Source ID")] = source.sourceId;
    record[requireHeaderIndex_(headerInfo, "Form Response ID")] = formResponseId || "";
    highest++;
    usedRows.add(String(row)); if (responseKey) usedKeys.add(responseKey); if (legacyKey) usedKeys.add(legacyKey); if (formResponseId) usedFormIds.add(formResponseId);
    applicants.push(rowToObject_(headerInfo.headers, record));
    const built = buildAnswerMap_(shown[row - first]);
    answers.push({ applicantId, row, built });
    history.push({ applicantId, userEmail:"SYSTEM", action:"SUBMISSION_RECOVERED", newValue:`Response row ${row}`, details:note });
    imported.push(row);
  });
  if (!imported.length) return [];

  appendRecordsByHeaders_(applicantsSheet, applicants);
  const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
  try {
    const questionSetId = importRunMemo_("questionSet:" + JSON.stringify(headers), () => ensureQuestionSet_(ss, headers, fieldMap));
    const answerSheet = importRunMemo_("answersSheet", () => ensureSheetWithHeaders_(ss, ANSWER_SHEETS.ANSWERS, ANSWER_HEADERS.slice()));
    appendRecordsByHeaders_(answerSheet, answers.map(item => ({ "Applicant ID":item.applicantId, "Source Row":item.row, "Question Set ID":questionSetId,
      "Answers JSON":JSON.stringify(item.built.answers), "Saved By":"IMPORT", "Saved At":now, "Updated At":now })));
    answers.filter(item => item.built.truncated).forEach(item => history.push({ applicantId:item.applicantId, userEmail:"SYSTEM", action:"ANSWER_TRUNCATED",
      newValue:`Response row ${item.row}`, details:"An answer was longer than one cell allows and was cut in the saved answers. The response sheet keeps the full text." }));
  } catch (err) {
    console.error(err); // the applicants are saved; the answers backfill can save their answers later
    history.push({ applicantId:"", userEmail:"SYSTEM", action:"ANSWER_SAVE_FAILED", newValue:`${imported.length} applicant(s)`,
      details:`${(err && err.message ? err.message : String(err)).slice(0, 300)} The answers backfill can save them later.` });
  }
  appendAuditLogsBatch_(auditSheet, history);
  return imported;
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
