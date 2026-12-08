// ============================================================================
// ANSWER SNAPSHOTS (Phase 4)
// Each applicant's Form answers are saved here when the response is imported,
// so later changes to the Google Form or the response sheet cannot change or
// break existing applicant records. The response sheet is never changed.
//   Applicant Answers: one row per applicant; answers keyed by column number.
//   Answer Questions:  the question labels and field map, once per Form version.
// Writers hold the script lock (the import, Admin corrections and the backfill
// already do). Readers fall back to the response sheet when an applicant has
// no saved answers yet.
// ============================================================================

const ANSWER_SHEETS = Object.freeze({ ANSWERS:"Applicant Answers", QUESTIONS:"Answer Questions" });
const ANSWER_HEADERS = Object.freeze(["Applicant ID", "Source Row", "Question Set ID", "Answers JSON", "Original Answers", "Saved By", "Saved At", "Updated At"]);
const ANSWER_QUESTION_HEADERS = Object.freeze(["Question Set ID", "Headers JSON", "Map JSON", "Created At"]);
const ANSWER_CELL_MAX = 45000; // a Sheets cell holds 50,000 characters
const ANSWER_QUESTION_CACHE_PREFIX = "DD_ANSWER_QS_";

function answerDigest_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text)
    .map(b => ((b + 256) % 256).toString(16).padStart(2, "0")).join("").slice(0, 12);
}

// The labels and field map of one Form version, saved once. Returns its ID. The caller holds the script lock.
// The sheet is always checked (it is tiny): Reset Test Data may have emptied it while the cache still holds the set.
function ensureQuestionSet_(ss, headers, fieldMap) {
  const labels = headers.map(header => (header == null ? "" : header).toString());
  const map = {};
  fieldMap.forEach(field => {
    const index = findFormFieldIndex_(labels, field.questionPrefix, field.match);
    if (index >= 0) map[field.key] = index;
  });
  const id = "QS-" + answerDigest_(JSON.stringify([labels, map]));
  const cache = CacheService.getScriptCache(), cacheKey = ANSWER_QUESTION_CACHE_PREFIX + id;
  const sheet = ensureSheetWithHeaders_(ss, ANSWER_SHEETS.QUESTIONS, ANSWER_QUESTION_HEADERS.slice());
  if (!findAnswerSheetRow_(sheet, "Question Set ID", id)) {
    appendRecordByHeaders_(sheet, { "Question Set ID":id, "Headers JSON":JSON.stringify(labels), "Map JSON":JSON.stringify(map), "Created At":new Date() });
  }
  try { cache.put(cacheKey, JSON.stringify({ headers:labels, map }), CONFIG_CACHE_TTL_SECONDS); } catch (_) {}
  return id;
}

function readQuestionSet_(ss, id) {
  const cache = CacheService.getScriptCache(), cacheKey = ANSWER_QUESTION_CACHE_PREFIX + id;
  const cached = cache.get(cacheKey);
  if (cached) { try { return JSON.parse(cached); } catch (_) {} }
  const sheet = ss.getSheetByName(ANSWER_SHEETS.QUESTIONS);
  const row = sheet ? findAnswerSheetRow_(sheet, "Question Set ID", id) : null;
  if (!row) return null;
  const record = getRowObject_(sheet, row);
  const set = { headers:JSON.parse(record["Headers JSON"] || "[]"), map:JSON.parse(record["Map JSON"] || "{}") };
  try { cache.put(cacheKey, JSON.stringify(set), CONFIG_CACHE_TTL_SECONDS); } catch (_) {}
  return set;
}

// Exact match in the ID column (Applicant ID or Question Set ID), found by its header.
function findAnswerSheetRow_(sheet, headerName, value) {
  const target = (value || "").toString().trim();
  if (!target || sheet.getLastRow() < 2) return null;
  const column = requireHeaderIndex_(getSheetHeaderMap_(sheet), headerName) + 1;
  const match = sheet.getRange(2, column, sheet.getLastRow() - 1, 1).createTextFinder(target).matchEntireCell(true).matchCase(false).findNext();
  return match ? match.getRow() : null;
}

// Display values of a response row keyed by column number. Over-long answers are cut so the JSON fits one cell.
function buildAnswerMap_(values) {
  const answers = {};
  values.forEach((value, index) => { answers[String(index)] = (value == null ? "" : value).toString(); });
  let truncated = false;
  if (JSON.stringify(answers).length > ANSWER_CELL_MAX) {
    const cap = Math.floor(ANSWER_CELL_MAX / Math.max(1, values.length)) - 40;
    Object.keys(answers).forEach(key => { if (answers[key].length > cap) { answers[key] = answers[key].slice(0, cap) + " [cut]"; truncated = true; } });
  }
  return { answers, truncated };
}

// One row per applicant: updates the existing row or appends one. The caller holds the script lock.
function saveAnswerRow_(ss, applicantId, fields) {
  const sheet = importRunMemo_("answersSheet", () => ensureSheetWithHeaders_(ss, ANSWER_SHEETS.ANSWERS, ANSWER_HEADERS.slice()));
  const now = new Date(), row = fields.knownNew ? null : findAnswerSheetRow_(sheet, "Applicant ID", applicantId);
  const values = { "Updated At":now };
  if (fields.sourceRow != null) values["Source Row"] = fields.sourceRow;
  if (fields.questionSetId) values["Question Set ID"] = fields.questionSetId;
  if (fields.answers) values["Answers JSON"] = JSON.stringify(fields.answers);
  if (fields.original) values["Original Answers"] = JSON.stringify(fields.original);
  if (fields.savedBy) values["Saved By"] = fields.savedBy;
  if (row) { updateRowFields_(sheet, row, values); return row; }
  values["Applicant ID"] = applicantId; values["Saved At"] = now;
  appendRecordByHeaders_(sheet, values);
  return sheet.getLastRow();
}

// Saves the applicant's answers from their response row. Never throws: an import must not fail because of this.
// Returns true when a row was written; an applicant who already has saved answers is left as is.
function captureApplicantAnswers_(ss, applicantId, responseSheet, sourceRow, savedBy) {
  try {
    const existing = ss.getSheetByName(ANSWER_SHEETS.ANSWERS);
    if (existing && findAnswerSheetRow_(existing, "Applicant ID", applicantId)) return false;
    const lastColumn = responseSheet.getLastColumn();
    const headers = importRunMemo_("headers:" + responseSheet.getSheetId() + ":" + lastColumn, () => responseSheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0]);
    const values = responseSheet.getRange(sourceRow, 1, 1, lastColumn).getDisplayValues()[0];
    const built = buildAnswerMap_(values);
    const questionSetId = importRunMemo_("questionSet:" + JSON.stringify(headers), () => ensureQuestionSet_(ss, headers, getFormFieldMap_()));
    saveAnswerRow_(ss, applicantId, { sourceRow, questionSetId, answers:built.answers, savedBy, knownNew:true }); // checked above: no saved answers yet
    if (built.truncated) appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), applicantId, "SYSTEM", "ANSWER_TRUNCATED", "", `Response row ${sourceRow}`, "An answer was longer than one cell allows and was cut in the saved answers. The response sheet keeps the full text.");
    return true;
  } catch (err) {
    console.error(err);
    try { appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), applicantId, "SYSTEM", "ANSWER_SAVE_FAILED", "", `Response row ${sourceRow}`, `${(err && err.message ? err.message : String(err)).slice(0, 300)} The answers backfill can save them later.`); } catch (_) {}
    return false;
  }
}

// The applicant's saved answers, or null (no sheet, no row, or an unreadable row: readers then use the response sheet).
function readApplicantAnswers_(ss, applicantId) {
  const sheet = ss.getSheetByName(ANSWER_SHEETS.ANSWERS);
  const row = sheet ? findAnswerSheetRow_(sheet, "Applicant ID", applicantId) : null;
  if (!row) return null;
  try {
    const record = getRowObject_(sheet, row);
    const questions = readQuestionSet_(ss, (record["Question Set ID"] || "").toString().trim());
    if (!questions) return null;
    const original = (record["Original Answers"] || "").toString().trim();
    return { row, applicantId:(record["Applicant ID"] || "").toString().trim(), sourceRow:Number(record["Source Row"]) || null, questionSetId:record["Question Set ID"],
      questions, answers:JSON.parse(record["Answers JSON"] || "{}"), original:original ? JSON.parse(original) : null };
  } catch (err) {
    console.error(err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Screens: saved answers first. The current map decides which questions are
// shown and in what order; values and labels come from what was saved.
// ---------------------------------------------------------------------------

const ANSWER_NOT_ASKED = "Not asked when this application was submitted";
const ANSWER_REMOVED_NOTE = " (No longer on the form)";

// fields: the current map entries to show, in order. allKeys: every key in the current map.
// labelMode "HEADER": the full question as it was on the Form; "QUESTION": its first line (the English question). Both as asked at submission.
// includeRemoved: also list saved questions that are no longer in the map, after the others.
function answerFieldsFromSaved_(saved, fields, allKeys, labelMode, includeRemoved) {
  const map = saved.questions.map || {}, headers = saved.questions.headers || [];
  const header = column => (headers[column] == null ? "" : headers[column]).toString().trim();
  const out = fields.map(field => {
    const column = map[field.key];
    if (column == null) return { key:field.key, label:field.questionPrefix, value:ANSWER_NOT_ASKED, column:-1 };
    return { key:field.key, label:labelMode === "HEADER" ? header(column) : header(column).split("\n")[0].trim(), value:(saved.answers[String(column)] || ""), column };
  });
  if (includeRemoved) {
    const current = new Set(allKeys || []);
    Object.keys(map).filter(key => !current.has(key)).sort((a, b) => map[a] - map[b])
      .forEach(key => out.push({ key, label:header(map[key]) + ANSWER_REMOVED_NOTE, value:(saved.answers[String(map[key])] || ""), column:map[key] }));
  }
  return out;
}

// Column export: one field for many applicants from saved answers. Applicants without saved answers are returned in "missing".
function readSavedAnswerColumn_(ss, ids, key) {
  const values = {}, sheet = ss.getSheetByName(ANSWER_SHEETS.ANSWERS);
  if (!sheet || sheet.getLastRow() < 2 || !ids.length) return { values, missing:ids.slice() };
  const h = getSheetHeaderMap_(sheet), count = sheet.getLastRow() - 1;
  const idCol = requireHeaderIndex_(h, "Applicant ID"), setCol = requireHeaderIndex_(h, "Question Set ID"), jsonCol = requireHeaderIndex_(h, "Answers JSON");
  const wanted = {}; ids.forEach(id => { wanted[id.toUpperCase()] = id; });
  const rows = {};
  sheet.getRange(2, idCol + 1, count, 1).getValues().forEach((cell, offset) => {
    const id = (cell[0] || "").toString().trim().toUpperCase();
    if (wanted[id] && !rows[id]) rows[id] = offset + 2;
  });
  const found = Object.keys(rows);
  if (found.length) {
    // Applicants on one page are usually saved next to each other: read one block when it is small.
    const numbers = found.map(id => rows[id]), first = Math.min(...numbers), last = Math.max(...numbers);
    const block = last - first < 1000 ? sheet.getRange(first, 1, last - first + 1, h.headers.length).getValues() : null;
    found.forEach(id => {
      const row = block ? block[rows[id] - first] : sheet.getRange(rows[id], 1, 1, h.headers.length).getValues()[0];
      try {
        const questions = readQuestionSet_(ss, (row[setCol] || "").toString().trim());
        if (!questions) { delete rows[id]; return; }
        const column = questions.map[key];
        if (column != null) values[wanted[id]] = (JSON.parse(row[jsonCol] || "{}")[String(column)] || "").toString().trim();
      } catch (err) {
        console.error(err);
        delete rows[id];
      }
    });
  }
  return { values, missing:ids.filter(id => !rows[id.toUpperCase()]) };
}

// ---------------------------------------------------------------------------
// Backfill: saves answers for applicants imported before Phase 4. Run once
// from the editor by a Super Admin (like setupFormSources). Each run reads
// the response sheet and the needed Applicants columns once, matches each
// applicant to its response (Source Row, else one exact identity match, else
// skipped and listed), and writes in batches under the script lock after
// re-checking who already has saved answers. Out of time: the next run
// continues from a saved position (one-off trigger, like the repair job).
// Safe to run again: applicants with saved answers are never touched.
// ---------------------------------------------------------------------------

const ANSWER_BACKFILL_HANDLER = "runAnswerBackfill_";
const ANSWER_BACKFILL_STATE_PROPERTY = "ANSWER_BACKFILL_STATE";

function answerBackfillLimits_() {
  return { budgetMs:270000, batch:500 };
}

function backfillApplicantAnswers() {
  const superAdmin = requireRole_("SUPER_ADMIN");
  PropertiesService.getScriptProperties().setProperty(ANSWER_BACKFILL_STATE_PROPERTY,
    JSON.stringify({ next:0, saved:0, existing:0, skippedCount:0, skipped:[], by:superAdmin.email }));
  return runAnswerBackfill_();
}

function scheduleAnswerBackfill_() {
  ScriptApp.newTrigger(ANSWER_BACKFILL_HANDLER).timeBased().after(SUBMISSION_REPAIR_DELAY_MS).create();
}

function logAnswerBackfill_(ss, action, newValue, details) {
  const lock = LockService.getScriptLock(), held = lock.hasLock();
  if (!held && !lock.tryLock(SUBMISSION_LOCK_WAIT_MS)) return;
  try { appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", "SYSTEM", action, "", newValue, details); }
  finally { if (!held) lock.releaseLock(); }
}

function runAnswerBackfill_() {
  ScriptApp.getProjectTriggers().forEach(trigger => {
    if (trigger.getHandlerFunction && trigger.getHandlerFunction() === ANSWER_BACKFILL_HANDLER) ScriptApp.deleteTrigger(trigger);
  });
  const properties = PropertiesService.getScriptProperties();
  const stored = properties.getProperty(ANSWER_BACKFILL_STATE_PROPERTY);
  if (!stored) return { done:true, processed:0, saved:0, existing:0, skipped:0 };
  const state = JSON.parse(stored), limits = answerBackfillLimits_(), startedAt = Date.now();
  const result = done => ({ done, processed:state.next, saved:state.saved, existing:state.existing, skipped:state.skippedCount });
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const responseSheet = getFormSourceSheet_(ss, getActiveFormSource_(ss));
  const fieldMap = getFormFieldMap_();
  const lastColumn = responseSheet.getLastColumn(), lastRow = responseSheet.getLastRow();
  const headers = responseSheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  if (validateFormFieldMap_(fieldMap, headers).length) {
    properties.deleteProperty(ANSWER_BACKFILL_STATE_PROPERTY);
    logAnswerBackfill_(ss, "ANSWER_BACKFILL_STOPPED", "", "The Form questions do not match the question map. Fix it in Settings > Pre-Application Form Questions, then run the backfill again.");
    return Object.assign(result(true), { stopped:true });
  }
  const values = lastRow >= 2 ? responseSheet.getRange(2, 1, lastRow - 1, lastColumn).getValues() : [];
  const display = lastRow >= 2 ? responseSheet.getRange(2, 1, lastRow - 1, lastColumn).getDisplayValues() : [];

  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS), ah = getSheetHeaderMap_(applicantsSheet, true), count = applicantsSheet.getLastRow() - 1;
  const column = name => (count > 0 && ah.map[name] != null ? applicantsSheet.getRange(2, ah.map[name] + 1, count, 1).getValues() : []);
  const ids = column("Applicant ID"), sourceRows = column("Source Row"), emails = column("Email"), names = column("Full Name"), grades = column("Applied Grade"), times = column("Submitted At");
  const cell = (list, i) => (list[i] ? list[i][0] : "");

  // Response rows by time and email, for applicants whose Source Row no longer points at their response.
  const byIdentity = new Map();
  values.forEach((row, offset) => {
    const key = toTimestamp_(getMappedFormValue_(headers, row, fieldMap, "TIMESTAMP")) + "|" + normalizeEmail_(getMappedFormValue_(headers, row, fieldMap, "EMAIL"));
    if (!byIdentity.has(key)) byIdentity.set(key, []);
    byIdentity.get(key).push(offset + 2);
  });
  const savedIds = () => {
    const sheet = ss.getSheetByName(ANSWER_SHEETS.ANSWERS);
    if (!sheet || sheet.getLastRow() < 2) return new Set();
    const idColumn = requireHeaderIndex_(getSheetHeaderMap_(sheet), "Applicant ID") + 1;
    return new Set(sheet.getRange(2, idColumn, sheet.getLastRow() - 1, 1).getValues().map(row => (row[0] || "").toString().trim().toUpperCase()));
  };
  const known = savedIds();
  let pending = [], questionSetId = "";

  // One write per batch, under the lock, after re-checking who already has saved answers (an import may have saved some).
  const flush = nextIndex => {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(SUBMISSION_LOCK_WAIT_MS)) throw new Error("The system is busy.");
    try {
      const fresh = savedIds(), todo = pending.filter(item => !fresh.has(item.id.toUpperCase()));
      if (todo.length) {
        if (!questionSetId) questionSetId = ensureQuestionSet_(ss, headers, fieldMap);
        const sheet = ensureSheetWithHeaders_(ss, ANSWER_SHEETS.ANSWERS, ANSWER_HEADERS.slice()), h = getSheetHeaderMap_(sheet), now = new Date(), truncated = [];
        const rows = todo.map(item => {
          const built = buildAnswerMap_(display[item.row - 2]), row = new Array(h.headers.length).fill("");
          if (built.truncated) truncated.push(item.id);
          const set = (name, value) => { row[requireHeaderIndex_(h, name)] = value; };
          set("Applicant ID", item.id); set("Source Row", item.row); set("Question Set ID", questionSetId); set("Answers JSON", JSON.stringify(built.answers));
          set("Saved By", "BACKFILL"); set("Saved At", now); set("Updated At", now);
          return row;
        });
        sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, h.headers.length).setValues(rows);
        truncated.forEach(id => appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), id, "SYSTEM", "ANSWER_TRUNCATED", "", "Backfill", "An answer was longer than one cell allows and was cut in the saved answers. The response sheet keeps the full text."));
      }
      state.saved += todo.length; state.existing += pending.length - todo.length; state.next = nextIndex;
      properties.setProperty(ANSWER_BACKFILL_STATE_PROPERTY, JSON.stringify(state));
    } finally {
      lock.releaseLock();
    }
    pending = [];
  };

  for (let i = state.next; i < count; i++) {
    const id = (cell(ids, i) || "").toString().trim();
    if (id && known.has(id.toUpperCase())) state.existing++;
    else if (id) {
      const applicant = { "Email":cell(emails, i), "Full Name":cell(names, i), "Applied Grade":cell(grades, i), "Submitted At":cell(times, i) };
      const matches = row => row >= 2 && row <= lastRow && responseMatchesApplicant_(values[row - 2], headers, applicant, fieldMap);
      const stored = Number(cell(sourceRows, i));
      let row = Number.isInteger(stored) && matches(stored) ? stored : null;
      if (!row) {
        const candidates = (byIdentity.get(toTimestamp_(applicant["Submitted At"]) + "|" + normalizeEmail_(applicant["Email"])) || []).filter(matches);
        if (candidates.length === 1) row = candidates[0];
      }
      if (row) pending.push({ id, row });
      else { state.skippedCount++; if (state.skipped.length < 50) state.skipped.push(id); }
    }
    const last = i === count - 1;
    if (pending.length >= limits.batch || last) {
      try { flush(i + 1); } catch (err) {
        console.error(err);
        logAnswerBackfill_(ss, "ANSWER_BACKFILL_RETRY", `${state.saved} saved so far`, `${(err && err.message ? err.message : String(err)).slice(0, 200)} The backfill continues in a minute from where it stopped.`);
        scheduleAnswerBackfill_();
        return result(false);
      }
      if (!last && Date.now() - startedAt >= limits.budgetMs) { scheduleAnswerBackfill_(); return result(false); }
    }
  }

  properties.deleteProperty(ANSWER_BACKFILL_STATE_PROPERTY);
  logAnswerBackfill_(ss, "ANSWER_BACKFILL_FINISHED", `${state.saved} saved, ${state.existing} already saved, ${state.skippedCount} skipped`,
    state.skippedCount ? `Skipped (no single matching response; screens keep reading the response sheet for them): ${state.skipped.join(", ")}${state.skippedCount > state.skipped.length ? " and more" : ""}.` : "Every applicant has saved answers.");
  return result(true);
}
