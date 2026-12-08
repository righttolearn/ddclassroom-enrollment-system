// ============================================================================
// PRE-TEST IMPORT (last year's Grade 7 waiting list)
// One-time import of last year's shortlisted students straight to the Entry Exam
// stage (they passed the Gibbon review last year and retake the pre-test).
// A Super Admin pastes the list into the "Pre-Test Import" sheet, runs Check
// (reads only), then Import (two clicks, no email). Import runs only when every
// row is ready: nothing is imported while any row has a problem.
// ============================================================================

const PRETEST_IMPORT_SHEET = "Pre-Test Import";
const PRETEST_IMPORT_MAX_ROWS = 300;
const PRETEST_CODE_PREFIX = "PY";
const PRETEST_GRADE = "Grade 7";

// The first seven columns are the staff list as it is; the last two are optional.
const PRETEST_COLUMNS = Object.freeze([
  "Email", "Full Name", "Date of Birth", "Last Grade", "Parents Email Address", "Contact Number", "Province",
  "Last Year Unique Code", "Notes"
]);
// Filled in by staff after checking a possible match (for example "OK - different student").
const PRETEST_MATCH_COLUMN = "Match Checked";
const PRETEST_STATUS_COLUMNS = Object.freeze(["Import Status", "Import Message", "New Applicant ID"]);
// Headers people may already use in their list (compared without case or spaces).
const PRETEST_HEADER_ALIASES = Object.freeze({
  "lasstgrade":"Last Grade", "parentsemail":"Parents Email Address", "parentemail":"Parents Email Address",
  "parentemailaddress":"Parents Email Address", "phone":"Contact Number", "phonenumber":"Contact Number",
  "dateofbirthorage":"Date of Birth", "dob":"Date of Birth", "name":"Full Name", "emailaddress":"Email",
  "uniquecode":"Last Year Unique Code", "code":"Last Year Unique Code", "gibboncode":"Last Year Unique Code",
  "matchchecked":"Match Checked", "checked":"Match Checked"
});

const PRETEST_APPLICANT_HEADERS = Object.freeze([
  "Admissions Cycle", "Prior Year", "Prior Year Stage", "Migration Batch ID", "Prior Year Details",
  "Gibbon Application Status", "Entry Exam Grade"
]);

// Saved answers: which live Form field keys a list column fills, so the usual answer screens show them.
const PRETEST_ANSWER_RULES = Object.freeze([
  { column:"Full Name", test:/FULL_?NAME|^NAME$|STUDENT_?NAME/ },
  { column:"Email", test:/^EMAIL$|STUDENT_?EMAIL/ },
  { column:"Grade", test:/^(APPLIED_?)?GRADE$/ },
  { column:"Date of Birth", test:/BIRTH|DOB/ },
  { column:"Last Grade", test:/LAST_?GRADE|COMPLETED_?GRADE|PREVIOUS_?GRADE/ },
  { column:"Contact Number", test:/PHONE|WHATSAPP|MOBILE|CONTACT_?NUMBER/ },
  { column:"Province", test:/PROVINCE|RESIDENCE|ADDRESS|LOCATION/ }
]);

const pretestText_ = value => (value == null ? "" : value).toString().trim();
const pretestHeaderKey_ = value => pretestText_(value).replace(/\s*\*$/, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const pretestPriorYear_ = () => String((Number(getAdmissionsConfiguration_().year) || Number(DEFAULT_ADMISSIONS_YEAR)) - 1);

// A date stays a date (shown as yyyy-mm-dd); anything else (for example "Age 12") is kept as written.
function pretestDobText_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    let zone = "";
    try { const ss = SpreadsheetApp.getActiveSpreadsheet(); zone = ss.getSpreadsheetTimeZone ? ss.getSpreadsheetTimeZone() : ""; } catch (_) {}
    return Utilities.formatDate(value, zone || Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return pretestText_(value);
}

// ---------------------------------------------------------------------------
// Staging sheet
// ---------------------------------------------------------------------------

function setupPreTestImportSheet() {
  requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const wanted = PRETEST_COLUMNS.concat([PRETEST_MATCH_COLUMN], PRETEST_STATUS_COLUMNS);
  const existing = ss.getSheetByName(PRETEST_IMPORT_SHEET);
  let sheet;
  if (existing && existing.getLastColumn() > 0 && existing.getLastRow() > 0) {
    // A sheet that already has headers (possibly the staff list's own spellings): add only the columns it lacks.
    const known = pretestKnownHeaders_(), have = new Set(existing.getRange(1, 1, 1, existing.getLastColumn()).getValues()[0]
      .map(header => known[pretestHeaderKey_(header)]).filter(Boolean));
    const missing = wanted.filter(name => !have.has(name));
    if (missing.length) ensureHeadersOnSheet_(existing, existing.getRange(1, 1, 1, existing.getLastColumn()).getValues()[0].map(pretestText_).filter(Boolean).concat(missing));
    sheet = existing;
  } else {
    sheet = ensureSheetWithHeaders_(ss, PRETEST_IMPORT_SHEET, wanted);
  }
  return { sheetName:sheet.getName(), url:ss.getUrl ? ss.getUrl() + "#gid=" + sheet.getSheetId() : "" };
}

// Header key (no case, spaces or punctuation) -> column name, including the staff list's own spellings.
function pretestKnownHeaders_() {
  const known = {};
  PRETEST_COLUMNS.concat([PRETEST_MATCH_COLUMN], PRETEST_STATUS_COLUMNS).forEach(name => { known[pretestHeaderKey_(name)] = name; });
  Object.keys(PRETEST_HEADER_ALIASES).forEach(alias => { known[alias] = PRETEST_HEADER_ALIASES[alias]; });
  return known;
}

function readPreTestStaging_(ss) {
  const sheet = ss.getSheetByName(PRETEST_IMPORT_SHEET);
  if (!sheet) throw new Error(`Create the "${PRETEST_IMPORT_SHEET}" sheet first (Prepare Import Sheet), then paste the list into it.`);
  const lastRow = sheet.getLastRow(), lastColumn = sheet.getLastColumn();
  if (lastRow < 1 || lastColumn < 1) throw new Error(`The "${PRETEST_IMPORT_SHEET}" sheet has no header row. Press Prepare Import Sheet again.`);
  const values = sheet.getRange(1, 1, lastRow, lastColumn).getValues();
  const known = pretestKnownHeaders_();
  const index = {};
  values[0].forEach((header, i) => { const name = known[pretestHeaderKey_(header)]; if (name && !(name in index)) index[name] = i; });
  const missing = ["Email", "Full Name"].concat(PRETEST_STATUS_COLUMNS).filter(name => !(name in index));
  if (missing.length) throw new Error(`The import sheet is missing these columns: ${missing.join(", ")}. Press Prepare Import Sheet to add them.`);
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const record = {};
    PRETEST_COLUMNS.concat([PRETEST_MATCH_COLUMN], PRETEST_STATUS_COLUMNS).forEach(name => { record[name] = name in index ? values[r][index[name]] : ""; });
    rows.push({ row:r + 1, record });
  }
  return { sheet, index, rows };
}

// ---------------------------------------------------------------------------
// Validation (shared by Check and Import)
// ---------------------------------------------------------------------------

// Same person, written differently: name words in any order, spacing and case ignored; phone by its last 9 digits.
const pretestNameKey_ = value => pretestText_(value).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort().join(" ");
const pretestPhoneKey_ = value => { const d = pretestText_(value).replace(/\D/g, ""); return d.length >= 7 ? d.slice(-9) : ""; };

// This year's phone answers (saved answers), by applicant ID. One read of the answers sheet.
function pretestExistingPhones_(ss) {
  const out = {}, sheet = ss.getSheetByName(ANSWER_SHEETS.ANSWERS);
  if (!sheet || sheet.getLastRow() < 2) return out;
  const h = getSheetHeaderMap_(sheet), rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const idCol = requireHeaderIndex_(h, "Applicant ID"), setCol = requireHeaderIndex_(h, "Question Set ID"), jsonCol = requireHeaderIndex_(h, "Answers JSON");
  const phoneColumn = {};
  rows.forEach(row => {
    const setId = pretestText_(row[setCol]);
    if (!(setId in phoneColumn)) {
      const set = setId ? readQuestionSet_(ss, setId) : null;
      const key = set ? Object.keys(set.map || {}).find(k => /PHONE|WHATSAPP|MOBILE|CONTACT_?NUMBER/.test(normalizeUpper_(k))) : null;
      phoneColumn[setId] = key ? set.map[key] : null;
    }
    if (phoneColumn[setId] == null) return;
    try { out[pretestText_(row[idCol]).toUpperCase()] = pretestText_(JSON.parse(row[jsonCol] || "{}")[String(phoneColumn[setId])]); } catch (_) {}
  });
  return out;
}

function validatePreTestRows_(ss, staging) {
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  ensureHeadersOnSheet_(applicantsSheet, PRETEST_APPLICANT_HEADERS.slice());
  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const lastRow = applicantsSheet.getLastRow();
  const column = name => lastRow < 2 ? [] : applicantsSheet.getRange(2, requireHeaderIndex_(headerInfo, name) + 1, lastRow - 1, 1).getValues().flat();
  const ids = column("Applicant ID"), emails = column("Email"), names = column("Full Name"), batches = column("Migration Batch ID"), codes = column("Unique Code");
  const phones = pretestExistingPhones_(ss);
  const byEmail = new Map(), importedByEmail = new Map(), byName = new Map(), byPhone = new Map(), usedCodes = new Set();
  const addTo = (map, key, id) => { if (!key) return; if (!map.has(key)) map.set(key, []); map.get(key).push(id); };
  ids.forEach((rawId, i) => {
    const id = pretestText_(rawId), email = normalizeEmail_(emails[i]), code = normalizeUniqueCode_(codes[i]);
    if (!id) return;
    const imported = /^PRE-/.test(pretestText_(batches[i]));
    if (email && !byEmail.has(email)) byEmail.set(email, id);
    if (email && imported && !importedByEmail.has(email)) importedByEmail.set(email, id);
    if (code) usedCodes.add(code);
    if (imported) return; // this tool's own students are not "this year's applications"
    const nameKey = pretestNameKey_(names[i]);
    if (nameKey.split(" ").length >= 2) addTo(byName, nameKey, id);
    addTo(byPhone, pretestPhoneKey_(phones[id.toUpperCase()]), id);
  });

  const seenEmail = new Map(), seenCode = new Map(), results = [];
  staging.rows.forEach(({ row, record }) => {
    if (!PRETEST_COLUMNS.some(name => pretestText_(record[name]))) return;
    if (/^EXAMPLE ROW/i.test(pretestText_(record["Notes"]))) return; // the template's example row
    const out = { row, record, status:"READY", problems:[], warnings:[], matches:[] }, p = out.problems;
    out.name = pretestText_(record["Full Name"]).replace(/\s+/g, " ");
    out.email = normalizeEmail_(record["Email"]);
    out.code = normalizeUniqueCode_(record["Last Year Unique Code"]);
    out.dob = pretestDobText_(record["Date of Birth"]);
    out.dobIsDate = record["Date of Birth"] instanceof Date || /^\d{4}-\d{1,2}-\d{1,2}$/.test(out.dob);
    if (!out.name) p.push("Full name is missing");
    if (!out.email) p.push("Email is missing");
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(out.email)) p.push("Email looks wrong");
    const parentEmail = normalizeEmail_(record["Parents Email Address"]);
    if (parentEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(parentEmail)) p.push("Parents email looks wrong");
    if (out.code && usedCodes.has(out.code)) p.push("This unique code is already used by another applicant");

    if (out.email && seenEmail.has(out.email)) p.push(`Same email as sheet row ${seenEmail.get(out.email)}`);
    if (out.code && seenCode.has(out.code)) p.push(`Same unique code as sheet row ${seenCode.get(out.code)}`);
    if (out.email) seenEmail.set(out.email, row);
    if (out.code) seenCode.set(out.code, row);

    if (out.email && importedByEmail.has(out.email)) {
      out.status = "IMPORTED"; out.applicantId = importedByEmail.get(out.email); out.problems = [];
    } else if (out.email && byEmail.has(out.email)) {
      p.push(`This email already belongs to ${byEmail.get(out.email)} (the student may have applied again this year)`);
    }
    // Possible matches with this year's applications (same name or same phone) block the row until staff
    // check them and write something in Match Checked. A row that is the same student should be removed instead.
    if (out.status !== "IMPORTED") {
      (byName.get(pretestNameKey_(out.name)) || []).forEach(id => { out.matches.push(id); out.warnings.push(`Possible match: same name as ${id}`); });
      (byPhone.get(pretestPhoneKey_(record["Contact Number"])) || []).forEach(id => { if (!out.matches.includes(id)) out.matches.push(id); out.warnings.push(`Possible match: same phone as ${id}`); });
      out.matchChecked = pretestText_(record[PRETEST_MATCH_COLUMN]);
      if (out.matches.length && !out.matchChecked) {
        p.push(out.warnings.join("; ") + `. Open ${out.matches.join(", ")} and compare. If it is a different student, write OK in the Match Checked column. If it is the same student, delete this row.`);
      }
    }
    if (out.status !== "IMPORTED" && p.length) out.status = "ERROR";
    results.push(out);
  });
  return { results, usedCodes, headerInfo, applicantsSheet };
}

function summarizePreTestCheck_(results) {
  const count = status => results.filter(item => item.status === status).length;
  return {
    total:results.length, ready:count("READY"), errors:count("ERROR"), imported:count("IMPORTED"),
    ages:results.filter(item => item.status === "READY" && item.dob && !item.dobIsDate).length,
    missingDob:results.filter(item => item.status === "READY" && !item.dob).length,
    matches:results.filter(item => item.status !== "IMPORTED" && item.matches && item.matches.length).length,
    matchesToCheck:results.filter(item => item.status === "ERROR" && item.matches && item.matches.length && !item.matchChecked).length,
    rows:results.map(item => ({ row:item.row, email:item.email, name:item.name, status:item.status,
      possibleMatch:Boolean(item.status !== "IMPORTED" && item.matches && item.matches.length), matchChecked:item.matchChecked || "",
      message:item.status === "IMPORTED" ? `Already imported as ${item.applicantId}` : (item.status === "ERROR" ? item.problems : (item.warnings || []).map(w => w + (item.matchChecked ? ` (checked: ${item.matchChecked})` : ""))).join("; ") }))
  };
}

// Reads only. Nothing is written, including the import sheet's status columns.
function checkPreTestImport() {
  requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return summarizePreTestCheck_(validatePreTestRows_(ss, readPreTestStaging_(ss)).results);
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

function generatePreTestCode_(usedCodes) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", length = Number(getSetting_("UNIQUE_CODE_LENGTH")) || 6;
  for (let attempt = 0; attempt < 1000; attempt++) {
    let code = PRETEST_CODE_PREFIX;
    for (let i = 0; i < length; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    if (!usedCodes.has(code)) { usedCodes.add(code); return code; }
  }
  throw new Error("Could not make a new unique code. Please try again.");
}

function preTestDetailsText_(item, priorYear) {
  const r = item.record, parts = [`Last year's Grade 7 waiting list (${priorYear}); passed the Gibbon review; retakes the pre-test.`];
  const add = (label, value) => { const text = pretestText_(value); if (text) parts.push(`${label}: ${text}`); };
  if (item.matches && item.matches.length) parts.push(`Possible match with this year's application: ${item.matches.join(", ")} (${item.warnings.join("; ")}; checked: ${item.matchChecked})`);
  add("Date of birth / age", item.dob); add("Last grade", r["Last Grade"]);
  add("Parents email", normalizeEmail_(r["Parents Email Address"])); add("Contact number", r["Contact Number"]);
  add("Province", r["Province"]); add("Notes", r["Notes"]);
  return parts.join("\n");
}

// One question set for all imported answers: labels are the list columns, the map uses the live Form keys.
function ensurePreTestQuestionSet_(ss) {
  const labels = ["Full Name", "Email", "Grade", "Date of Birth", "Last Grade", "Contact Number", "Province"];
  const map = {};
  getFormFieldMap_().forEach(field => {
    const key = normalizeUpper_(field.key), rule = PRETEST_ANSWER_RULES.find(item => item.test.test(key));
    if (rule && !(field.key in map)) map[field.key] = labels.indexOf(rule.column);
  });
  const id = "QS-PRETEST-" + answerDigest_(JSON.stringify([labels, map]));
  const sheet = ensureSheetWithHeaders_(ss, ANSWER_SHEETS.QUESTIONS, ANSWER_QUESTION_HEADERS.slice());
  if (!findAnswerSheetRow_(sheet, "Question Set ID", id)) {
    appendRecordByHeaders_(sheet, { "Question Set ID":id, "Headers JSON":JSON.stringify(labels), "Map JSON":JSON.stringify(map), "Created At":new Date() });
  }
  return { id, labels };
}

function preTestAnswers_(labels, item) {
  const values = { "Full Name":item.name, "Email":item.email, "Grade":PRETEST_GRADE, "Date of Birth":item.dob,
    "Last Grade":pretestText_(item.record["Last Grade"]), "Contact Number":pretestText_(item.record["Contact Number"]), "Province":pretestText_(item.record["Province"]) };
  const answers = {};
  labels.forEach((label, i) => { answers[String(i)] = values[label] || ""; });
  return answers;
}

// Imports every ready row at the Entry Exam stage, Grade 7. Refused while any row has a problem. Sends no email.
function importPreTestStudents() {
  const admin = requireRole_("SUPER_ADMIN");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The system is busy. Please try again in a minute.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const staging = readPreTestStaging_(ss);
    const checked = validatePreTestRows_(ss, staging);
    const errors = checked.results.filter(item => item.status === "ERROR");
    if (errors.length) {
      writePreTestStagingStatus_(staging, checked.results.map(item => ({ row:item.row, status:item.status === "READY" ? "" : item.status,
        message:item.status === "IMPORTED" ? "Already imported" : item.problems.join("; "), applicantId:item.applicantId || "" })));
      throw new Error(`Nothing was imported: ${errors.length} row(s) have problems (see the Import Message column or press Check). Fix them and press Import again.`);
    }
    const batch = checked.results.filter(item => item.status === "READY");
    if (batch.length > PRETEST_IMPORT_MAX_ROWS) throw new Error(`Import up to ${PRETEST_IMPORT_MAX_ROWS} students at a time. Nothing was imported.`);
    if (!batch.length) return Object.assign(summarizePreTestCheck_(checked.results), { importedNow:0, batchId:"" });
    if (!isActiveAdmissionsGrade_(PRETEST_GRADE)) throw new Error(`${PRETEST_GRADE} is not an active grade in Settings. Nothing was imported.`);

    selectionFenceGuard_(ss);
    const applicantsSheet = checked.applicantsSheet, auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const now = new Date(), cycleId = getAdmissionsConfiguration_().cycleId, priorYear = pretestPriorYear_();
    const batchId = `PRE-${Utilities.formatDate(now, ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyyMMdd-HHmmss")}`;
    const prefix = getSetting_("APPLICANT_ID_PREFIX") || "DD27";
    let next = 0;
    if (applicantsSheet.getLastRow() >= 2) {
      applicantsSheet.getRange(2, requireHeaderIndex_(checked.headerInfo, "Applicant ID") + 1, applicantsSheet.getLastRow() - 1, 1).getValues().flat()
        .forEach(id => { const m = pretestText_(id).match(/-(\d+)$/); if (m) next = Math.max(next, parseInt(m[1], 10)); });
    }

    const records = batch.map(item => {
      item.applicantId = `${prefix}-${String(++next).padStart(5, "0")}`;
      const code = item.code || generatePreTestCode_(checked.usedCodes);
      checked.usedCodes.add(code);
      return {
        "Applicant ID":item.applicantId, "Full Name":item.name, "Email":item.email, "Applied Grade":PRETEST_GRADE, "Entry Exam Grade":PRETEST_GRADE,
        "Current Stage":STAGES.ENTRY_EXAM, "Pre-Application Decision":PREAPP_DECISIONS.APPROVED, "Gibbon Application Status":GIBBON_STATUSES.VERIFIED,
        "Unique Code":code, "Submitted At":now, "Created At":now, "Updated At":now, "Admissions Cycle":cycleId,
        "Prior Year":priorYear, "Prior Year Stage":"PRE_TEST", "Migration Batch ID":batchId,
        "Prior Year Details":preTestDetailsText_(item, priorYear)
      };
    });

    // History first, then the applicants, then their saved answers.
    appendAuditLogsBatch_(auditSheet, batch.map(item => ({ applicantId:item.applicantId, userEmail:admin.email, action:"PRIOR_YEAR_IMPORTED",
      previousValue:"Last year's waiting list", newValue:STAGES.ENTRY_EXAM,
      details:`Batch ${batchId}. Imported to the Entry Exam stage (${PRETEST_GRADE}); no email sent.${item.matches.length ? ` Possible match with ${item.matches.join(", ")}.` : ""}` })));
    writeApplicantsAfterHistory_(auditSheet, batch, admin.email, "PRIOR_YEAR_IMPORTED", () => appendRecordsByHeaders_(applicantsSheet, records));

    const questionSet = ensurePreTestQuestionSet_(ss);
    appendRecordsByHeaders_(ensureSheetWithHeaders_(ss, ANSWER_SHEETS.ANSWERS, ANSWER_HEADERS.slice()), batch.map(item => ({
      "Applicant ID":item.applicantId, "Source Row":"", "Question Set ID":questionSet.id,
      "Answers JSON":JSON.stringify(preTestAnswers_(questionSet.labels, item)), "Saved By":"PRETEST_IMPORT", "Saved At":now, "Updated At":now
    })));

    clearAdminPageOrder_();
    writePreTestStagingStatus_(staging, checked.results.map(item => ({ row:item.row, status:"IMPORTED",
      message:batch.includes(item) ? `Imported in ${batchId}${item.matches.length ? `; ${item.warnings.join("; ")}` : ""}` : "Already imported", applicantId:item.applicantId || "" })));
    appendAuditLog_(auditSheet, "", admin.email, "PRIOR_YEAR_IMPORT_BATCH", "", batchId, `${batch.length} imported to the Entry Exam stage (${PRETEST_GRADE}).`);

    const summary = summarizePreTestCheck_(checked.results.map(item => batch.includes(item) ? Object.assign({}, item, { status:"IMPORTED" }) : item));
    return Object.assign(summary, { importedNow:batch.length, batchId });
  } finally {
    lock.releaseLock();
  }
}

// One write per status column: rows without an update keep what they had.
function writePreTestStagingStatus_(staging, updates) {
  if (!updates.length || !staging.rows.length) return;
  const byRow = new Map(updates.map(update => [update.row, update]));
  [["Import Status", u => u.status], ["Import Message", u => String(u.message || "").slice(0, 500)], ["New Applicant ID", u => u.applicantId || ""]].forEach(([name, pick]) => {
    const values = staging.rows.map(({ row, record }) => [byRow.has(row) ? pick(byRow.get(row)) : (record[name] == null ? "" : record[name])]);
    staging.sheet.getRange(2, staging.index[name] + 1, values.length, 1).setValues(values);
  });
}
