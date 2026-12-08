

// ============================================================================
// AUTHORIZATION HELPER
// ============================================================================

function authorizeAdmissionsSystem() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  Logger.log("All required admissions system permissions are authorized.");
}


// ============================================================================
// TRIGGERS
// ============================================================================

/**
 * Installable trigger: From spreadsheet -> On form submit.
 * Creates the central Applicants record for each new Google Form submission.
 */
function onPreApplicationSubmit(e) {
  if (!e || !e.range) return;

  const responseSheet = e.range.getSheet();
  const sourceRow = e.range.getRow();
  if (sourceRow <= 1) return;

  // The source is found by sheet ID (Form Sources). Any other sheet is logged, never dropped silently.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const source = findFormSourceForSheet_(ss, responseSheet);
  if (!source || source.status !== "ACTIVE") {
    if (!source || source.status !== "IGNORED") logUnknownFormSubmission_(ss, responseSheet, sourceRow, source);
    return;
  }

  // Maintenance: the response stays in the sheet and the repair job adds it afterwards.
  if (isMaintenanceMode_()) {
    markSubmissionPending_(sourceRow);
    return;
  }

  // Looked up before taking the lock: the form's own response ID, for duplicate checks.
  const formLookup = findFormResponseIdForRow_(responseSheet, sourceRow);

  // Share the same lock as web-app mutations; DocumentLock is not available
  // in web-app executions and would not serialize those calls with ingestion.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(SUBMISSION_LOCK_WAIT_MS)) {
    markSubmissionPending_(sourceRow);
    throw new Error("Could not obtain lock for applicant creation. The submission is queued for repair.");
  }

  try {
    createApplicantFromResponseRow_(ss, responseSheet, sourceRow, { source, formLookup });
  } catch (err) {
    // A map that does not fit the Form: held (already reported once), imported after the map is fixed.
    if (err && err.formMappingHold) { markSubmissionPending_(sourceRow, true); return; }
    markSubmissionPending_(sourceRow);
    logSubmissionImportFailure_(ss, sourceRow, err);
    throw err;
  } finally {
    lock.releaseLock();
  }
}

const INTAKE_HEADERS = Object.freeze(["Intake ID", "Intake Name", "Grades", "Class Start Date", "Applications Open Date", "Applications Close Date", "Status", "Notes", "Created By", "Created At", "Updated At"]);
const INTAKE_STATUSES = Object.freeze(["OPEN", "REVIEWING", "FINISHED", "ARCHIVED"]);

function readIntakeRecords_(ss) {
  const sheet = ensureSheetWithHeaders_(ss, SHEETS.INTAKES, INTAKE_HEADERS);
  if (sheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(sheet);
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues().map((row, index) => {
    const cell = name => row[requireHeaderIndex_(h, name)];
    const dateText = name => cell(name) instanceof Date ? Utilities.formatDate(cell(name), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM-dd") : (cell(name) || "").toString().trim();
    return {
      row:index + 2,
      intakeId:(cell("Intake ID") || "").toString().trim(),
      intakeName:(cell("Intake Name") || "").toString().trim(),
      grades:(cell("Grades") || "").toString().split(",").map(grade => grade.trim()).filter(Boolean),
      classStartDate:dateText("Class Start Date"),
      applicationsOpenDate:dateText("Applications Open Date"),
      applicationsCloseDate:dateText("Applications Close Date"),
      status:normalizeUpper_(cell("Status")),
      notes:(cell("Notes") || "").toString().trim()
    };
  }).filter(item => item.intakeId);
}

function findOpenIntakeIdForGrade_(ss, gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  const match = importRunMemo_("intakes", () => readIntakeRecords_(ss)).find(item => item.status === "OPEN" && item.grades.includes(grade));
  return match ? match.intakeId : "";
}

function getIntakeManagerData() {
  requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const intakes = readIntakeRecords_(ss);
  const counts = {};
  let unmatched = 0;
  const sheet = requireSheet_(ss, SHEETS.APPLICANTS);
  if (getSheetHeaderMap_(sheet).map["Intake ID"] != null) {
    const reader = getSheetProjectionReader_(sheet, ["Intake ID"], true);
    for (let offset = 0; offset < reader.count; offset++) {
      const id = (reader.valueAt("Intake ID", offset) || "").toString().trim();
      if (id) counts[id] = (counts[id] || 0) + 1; else unmatched++;
    }
  } else {
    unmatched = Math.max(0, sheet.getLastRow() - 1);
  }
  return { intakes:intakes.map(item => Object.assign({}, item, { applicants:counts[item.intakeId] || 0 })), unmatched, activeGrades:getActiveGrades_(), statuses:INTAKE_STATUSES.slice() };
}

function saveIntake(data) {
  const admin = requireRole_("SUPER_ADMIN");
  const request = data || {};
  const name = (request.intakeName || "").toString().trim();
  const status = normalizeUpper_(request.status) || "OPEN";
  const grades = canonicalGradeList_(Array.isArray(request.grades) ? request.grades : []);
  const dates = ["classStartDate", "applicationsOpenDate", "applicationsCloseDate"].map(key => (request[key] || "").toString().trim());
  if (!name) throw new Error("Enter an intake name.");
  if (!grades.length) throw new Error("Select at least one grade.");
  if (!INTAKE_STATUSES.includes(status)) throw new Error("Select a valid intake status.");
  if (status === "ARCHIVED") throw new Error("An intake is archived by the close step, not by hand.");
  if (dates.some(value => value && !/^\d{4}-\d{2}-\d{2}$/.test(value))) throw new Error("Enter dates as YYYY-MM-DD.");
  if (dates[1] && dates[2] && dates[2] < dates[1]) throw new Error("Applications cannot close before they open.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The system is being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ensureSheetWithHeaders_(ss, SHEETS.INTAKES, INTAKE_HEADERS);
    const intakes = readIntakeRecords_(ss);
    const givenId = (request.intakeId || "").toString().trim();
    const existing = givenId ? intakes.find(item => item.intakeId === givenId) : null;
    if (givenId && !existing) throw new Error("Intake was not found.");
    if (existing && existing.status === "ARCHIVED") throw new Error("An archived intake cannot be changed.");
    if (intakes.some(item => item.intakeId !== givenId && item.intakeName.toLowerCase() === name.toLowerCase())) throw new Error("An intake with this name already exists.");
    if (status === "OPEN") {
      const clash = intakes.find(item => item.intakeId !== givenId && item.status === "OPEN" && item.grades.some(grade => grades.includes(grade)));
      if (clash) throw new Error(`${clash.intakeName} is already open for one of these grades. Only one intake can be open for a grade.`);
    }

    const now = new Date();
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const fields = { "Intake Name":name, "Grades":grades.join(", "), "Class Start Date":dates[0], "Applications Open Date":dates[1], "Applications Close Date":dates[2], "Status":status, "Notes":(request.notes || "").toString().trim(), "Updated At":now };
    if (existing) {
      appendAuditLog_(auditSheet, "", admin.email, "INTAKE_UPDATED", `${existing.intakeName} (${existing.status})`, `${name} (${status})`, `${givenId}: ${grades.join(", ")}`);
      updateRowFields_(sheet, existing.row, fields);
      return { success:true, intakeId:givenId };
    }
    const intakeId = getNextSequenceId_(sheet, "Intake ID", "INT-");
    appendAuditLog_(auditSheet, "", admin.email, "INTAKE_CREATED", "", `${name} (${status})`, `${intakeId}: ${grades.join(", ")}`);
    appendRecordByHeaders_(sheet, Object.assign({ "Intake ID":intakeId, "Created By":admin.email, "Created At":now }, fields));
    return { success:true, intakeId };
  } finally {
    lock.releaseLock();
  }
}


function createApplicantFromResponseRow_(ss, responseSheet, sourceRow, intake) {
    const source = intake && intake.source ? intake.source : getActiveFormSource_(ss);
    // Re-checked under the lock: the source may have been archived while this run waited.
    if (intake && intake.source) {
      const current = importRunMemo_("source:" + responseSheet.getSheetId(), () => findFormSourceForSheet_(ss, responseSheet));
      if (!current || current.status !== "ACTIVE" || current.sourceId !== source.sourceId) {
        logUnknownFormSubmission_(ss, responseSheet, sourceRow, current);
        return "";
      }
    }
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);

    const responseLastColumn = responseSheet.getLastColumn();
    const responseHeaders = importRunMemo_("headers:" + responseSheet.getSheetId() + ":" + responseLastColumn,
      () => responseSheet.getRange(1, 1, 1, responseLastColumn).getDisplayValues()[0]);

    const responseValues = responseSheet
      .getRange(sourceRow, 1, 1, responseLastColumn)
      .getValues()[0];

    const fieldMap = getFormFieldMap_();
    // Field Map v2: never import with a map that does not fit the current Form questions.
    const mappingProblems = checkFormMappingForSheet_(ss, responseSheet, responseHeaders);
    if (mappingProblems.length) throw formMappingHoldError_(mappingProblems);

    ensureHeadersOnSheet_(applicantsSheet, ["Admissions Cycle", "Intake ID", "Response Key", "Source ID", "Form Response ID"]);
    // Duplicate checks, strongest first: the form's response ID, the stable key, the
    // older whole-row key, then the same row number with the same submission time.
    const legacyKey = submissionResponseKey_(responseValues);
    const responseKey = stableSubmissionKey_(source.sourceId, responseHeaders, responseValues, fieldMap);
    const submittedTime = toTimestamp_(getMappedFormValue_(responseHeaders, responseValues, fieldMap, "TIMESTAMP"));
    const email = normalizeEmail_(getMappedFormValue_(responseHeaders, responseValues, fieldMap, "EMAIL"));
    // The ID looked up before the lock is kept only if the row still has the same time and email.
    const lookup = intake && intake.formLookup;
    let formResponseId = lookup ? (lookup.id && lookup.time === submittedTime && lookup.email === email ? lookup.id : "")
      : findFormResponseId_(responseSheet, submittedTime, email);
    const sameRow = findRowByValue_(applicantsSheet, "Source Row", sourceRow);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const idRow = formResponseId ? findRowByValue_(applicantsSheet, "Form Response ID", formResponseId) : null;
    const idHolder = idRow ? compareFormResponseIdHolder_(applicantsSheet, idRow, sourceRow, submittedTime, email) : null;
    if ((idHolder && idHolder.status === "proven") ||
        findRowMatchingAny_(applicantsSheet, "Response Key", [responseKey, legacyKey]) ||
        sameRowHasSubmission_(applicantsSheet, sameRow, submittedTime)) {
      appendAuditLog_(auditSheet, "", "SYSTEM", "SUBMISSION_SKIPPED_DUPLICATE", "", `Response row ${sourceRow}`, "This response is already saved as an applicant.");
      return "";
    }
    const mismatchId = idHolder ? formResponseId : "";
    if (idHolder) formResponseId = "";

    const applicantHeaderInfo = getSheetHeaderMap_(applicantsSheet);
    const applicantId = generateApplicantId_(applicantsSheet);
    const now = new Date();
    const newRow = buildApplicantRowFromResponse_(
      applicantHeaderInfo,
      responseHeaders,
      responseValues,
      sourceRow,
      applicantId,
      fieldMap,
      now,
      importRunMemo_("cycleId", () => getAdmissionsConfiguration_().cycleId)
    );

    // A missing intake never loses an application. It shows as unmatched on the Intakes page.
    try { newRow[requireHeaderIndex_(applicantHeaderInfo, "Intake ID")] = findOpenIntakeIdForGrade_(ss, newRow[requireHeaderIndex_(applicantHeaderInfo, "Applied Grade")]); } catch (err) { console.error(err); }
    newRow[requireHeaderIndex_(applicantHeaderInfo, "Response Key")] = responseKey || legacyKey;
    newRow[requireHeaderIndex_(applicantHeaderInfo, "Source ID")] = source.sourceId;
    newRow[requireHeaderIndex_(applicantHeaderInfo, "Form Response ID")] = formResponseId || "";

    applicantsSheet.appendRow(newRow);
    captureApplicantAnswers_(ss, applicantId, responseSheet, sourceRow, "IMPORT"); // never throws
    if (idHolder) reportFormResponseIdMismatch_(ss, auditSheet, idHolder, mismatchId, sourceRow, applicantId);
    if (sameRow) appendAuditLog_(auditSheet, applicantId, "SYSTEM", "SUBMISSION_ROW_REUSED", "", `Response row ${sourceRow}`, "Another applicant already held this row number, so this response was saved as a new applicant.");
    return applicantId;
}

// One property per row, so simultaneous submissions cannot overwrite each other.
function markSubmissionPending_(sourceRow, heldForMapping) {
  const properties = PropertiesService.getScriptProperties();
  const key = SUBMISSION_PENDING_PREFIX + sourceRow;
  if (!properties.getProperty(key)) properties.setProperty(key, "0");
  if (!heldForMapping) ensureSubmissionRepairScheduled_(); // held rows are scheduled when the map is fixed
}

function ensureSubmissionRepairScheduled_(delayMs) {
  const exists = ScriptApp.getProjectTriggers().some(trigger =>
    trigger.getHandlerFunction && trigger.getHandlerFunction() === SUBMISSION_REPAIR_HANDLER
  );
  if (exists) return;
  ScriptApp.newTrigger(SUBMISSION_REPAIR_HANDLER)
    .timeBased()
    .after(delayMs || SUBMISSION_REPAIR_DELAY_MS)
    .create();
}

function clearSubmissionRepairTriggers_() {
  ScriptApp.getProjectTriggers().forEach(trigger => {
    if (trigger.getHandlerFunction && trigger.getHandlerFunction() === SUBMISSION_REPAIR_HANDLER) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}

// Values that do not change during one repair run (settings, intakes, the Form source, response headers, the question set)
// are read once per run. Outside a repair run every call reads fresh.
let IMPORT_RUN_MEMO_ = null;
function importRunMemo_(key, load) {
  if (!IMPORT_RUN_MEMO_) return load();
  if (!Object.prototype.hasOwnProperty.call(IMPORT_RUN_MEMO_, key)) IMPORT_RUN_MEMO_[key] = load();
  return IMPORT_RUN_MEMO_[key];
}

function processMissedSubmissions_() {
  clearSubmissionRepairTriggers_();
  if (isMaintenanceMode_()) return; // Rescheduled when maintenance is turned off.
  const properties = PropertiesService.getScriptProperties();
  const keys = Object.keys(properties.getProperties())
    .filter(key => key.startsWith(SUBMISSION_PENDING_PREFIX))
    .sort((a, b) => Number(a.slice(SUBMISSION_PENDING_PREFIX.length)) - Number(b.slice(SUBMISSION_PENDING_PREFIX.length)));
  if (!keys.length) return;

  // One short lock per row (the form ID is looked up before it), within the time budget,
  // so other users can save between rows. The rest wait for the next run a minute later.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const source = getActiveFormSource_(ss);
  const responseSheet = getFormSourceSheet_(ss, source);
  // Map does not fit the Form: wait without using retries; a fixed map schedules this job again.
  if (checkFormMappingForSheet_(ss, responseSheet).length) return;
  ensureSubmissionRepairScheduled_(SUBMISSION_REPAIR_SAFETY_DELAY_MS); // picks the rows up again if Google stops this run
  IMPORT_RUN_MEMO_ = {};
  const startedAt = Date.now();
  let runAgain = false;
  const note = "Created by the repair job after the form trigger could not save it.";
  try {
    // A large backlog goes in batches first; rows that need a closer look stay for the one-by-one loop below.
    const left = keys.length >= SUBMISSION_BULK_MIN_ROWS ? bulkImportPending_(ss, responseSheet, source, keys, startedAt, note) : keys;
    for (const key of left) {
      if (Date.now() - startedAt > SUBMISSION_REPAIR_BUDGET_MS) { runAgain = true; break; }
      const sourceRow = Number(key.slice(SUBMISSION_PENDING_PREFIX.length));
      try {
        const result = importResponseRowWithLock_(ss, responseSheet, sourceRow, source, note);
        if (result.busy) { runAgain = true; break; }
        properties.deleteProperty(key);
      } catch (err) {
        console.error(err);
        if (err && err.formMappingHold) { runAgain = false; break; }
        const attempts = (Number(properties.getProperty(key)) || 0) + 1;
        if (attempts < SUBMISSION_REPAIR_MAX_ATTEMPTS) {
          properties.setProperty(key, String(attempts));
          runAgain = true;
        } else {
          properties.deleteProperty(key);
          logSubmissionRepairFailed_(ss, sourceRow, attempts);
        }
      }
    }
  } finally {
    IMPORT_RUN_MEMO_ = null;
    clearSubmissionRepairTriggers_(); // the safety run is not needed once this run ends normally
    if (runAgain) ensureSubmissionRepairScheduled_();
  }
}


/**
 * Simple spreadsheet edit trigger.
 * Clears cached configuration when admins edit configuration sheets.
 */
function onEdit(e) {
  if (!e || !e.range) return;

  const editedSheet = e.range.getSheet();
  const sheetName = editedSheet.getName();

  // Header maps are cached for performance. Any manual edit that starts on
  // row 1 invalidates that sheet's cached header definition immediately.
  if (e.range.getRow() === 1) {
    try {
      CacheService.getScriptCache().remove(getSheetHeaderCacheKey_(editedSheet));
    } catch (_) {}
  }

  switch (sheetName) {
    case SHEETS.USERS:
      CacheService.getScriptCache().remove(CACHE.USERS);
      break;

    case SHEETS.SETTINGS:
      CacheService.getScriptCache().remove(CACHE.SETTINGS);
      break;

    case SHEETS.EMAIL_TEMPLATES:
      CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
      break;

    case SHEETS.FORM_FIELD_MAP:
      CacheService.getScriptCache().remove(CACHE.FORM_FIELD_MAP);
      break;

    case SHEETS.REVIEW_BATCHES:
      CacheService.getScriptCache().remove(CACHE.REVIEW_BATCHES);
      break;
  }
}
