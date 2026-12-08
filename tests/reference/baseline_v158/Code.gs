const SHEETS = Object.freeze({
  RESPONSES: "Pre-application Responses",
  APPLICANTS: "Applicants",
  ASSIGNMENTS: "Assignments",
  REVIEWS: "Reviews",
  EMAIL_TEMPLATES: "Email Templates",
  EMAIL_LOG: "Email Log",
  EMAIL_QUEUE: "Email Queue",
  AUDIT_LOG: "Audit Log",
  USERS: "Users",
  SETTINGS: "Settings",
  REVIEW_BATCHES: "Review Batches",
  FORM_FIELD_MAP: "Form Field Map",
  EXAM_GROUPS: "Exam Groups",
  EXAM_RESULTS: "Exam Results",
  EXAM_SIMULATIONS: "Exam Simulation Responses",
  ENTRY_EXAM_TEMPLATES: "Entry Exam Templates",
  INTERVIEW_GROUPS: "Interview Groups",
  INTERVIEW_RECORDS: "Interview Records",
  INTERVIEW_SELECTION_DRAWS: "Interview Selection Draws",
  INTERVIEW_SELECTION_RESULTS: "Interview Selection Results",
  COHORTS: "Enrollment Cohorts",
  WAITING_LIST: "Waiting List"
});

const CACHE = Object.freeze({
  USERS: "DD_ADMISSIONS_USERS_V1",
  SETTINGS: "DD_ADMISSIONS_SETTINGS_V1",
  EMAIL_TEMPLATES: "DD_ADMISSIONS_EMAIL_TEMPLATES_V2",
  FORM_FIELD_MAP: "DD_ADMISSIONS_FORM_FIELD_MAP_V1",
  REVIEW_BATCHES: "DD_ADMISSIONS_REVIEW_BATCHES_V1"
});

// Short-lived operational caches (for row/schema lookups).
const CACHE_TTL_SECONDS = 300;
// Configuration changes are explicitly invalidated by onEdit/admin save paths,
// so keeping them warm longer avoids cold-cache delays in reviewer actions.
const CONFIG_CACHE_TTL_SECONDS = 1800;
const HEADER_CACHE_TTL_SECONDS = 1800;
const HEADER_CACHE_PREFIX = "DD_SHEET_HEADERS_V1_";
const ADMISSIONS_SCHEDULING_TIME_ZONE = "America/Edmonton";
const SYSTEM_VERSION = "2026.09-interview-simple-close-settings-reorder-v1";
const DEFAULT_ADMISSIONS_YEAR = "2027";
const DEFAULT_ACTIVE_GRADES = Object.freeze(["Grade 7", "Grade 11"]);
const DEFAULT_GRADE_SETTINGS = Object.freeze({
  enrollmentTarget: 100,
  directPercent: 50,
  interviewInviteBufferPercent: 25
});

// Execution-local only. Never use CacheService for an authoritative fence.
let SELECTION_FENCE_MEMO_ = null;

const STAGES = Object.freeze({
  PRE_APPLICATION_REVIEW: "PRE_APPLICATION_REVIEW",
  INVITED: "INVITED",
  ENTRY_EXAM: "ENTRY_EXAM",
  INTERVIEW_SELECTION: "INTERVIEW_SELECTION",
  INTERVIEW: "INTERVIEW",
  FINAL_DECISION: "FINAL_DECISION",
  COMPLETED: "COMPLETED"
});

const PREAPP_DECISIONS = Object.freeze({
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  INELIGIBLE: "INELIGIBLE",
  NEEDS_REVIEW: "NEEDS_REVIEW"
});

const GIBBON_STATUSES = Object.freeze({
  VERIFIED: "VERIFIED",
  ACTION_REQUIRED: "ACTION_REQUIRED",
  NEEDS_REVIEW: "NEEDS_REVIEW"
});

const GIBBON_ACTION_REASONS = Object.freeze({
  INFORMATION_MISMATCH: "Information does not match",
  MISSING_DOCUMENTS: "Missing documents",
  INCORRECT_DOCUMENTS: "Incorrect / unreadable documents",
  INCOMPLETE_APPLICATION: "Incomplete application",
  OTHER: "Other correction required"
});

const EMAIL_STATUSES = Object.freeze({
  SENDING: "SENDING",
  SUCCESS: "SUCCESS",
  FAILED: "FAILED"
});

const EMAIL_QUEUE_STATUSES = Object.freeze({
  QUEUED: "QUEUED",
  PROCESSING: "PROCESSING",
  SENT: "SENT",
  SKIPPED: "SKIPPED",
  FAILED: "FAILED"
});

const EMAIL_QUEUE_BATCH_SIZE = 15;
const EMAIL_QUEUE_MAX_ATTEMPTS = 3;
const EMAIL_QUEUE_WORKER_HANDLER = "processEmailQueueWorker_";
const EMAIL_QUEUE_LEGACY_WORKER_HANDLER = "processEmailQueueWorker";
const EMAIL_QUEUE_RETRY_DELAY_MS = 60 * 1000;
const EMAIL_QUEUE_QUOTA_RECHECK_MS = 60 * 60 * 1000;

const ENTRY_EXAM_RESULTS = Object.freeze({
  PENDING: "PENDING",
  PASSED: "PASSED",
  DID_NOT_PASS: "DID_NOT_PASS",
  ABSENT: "ABSENT"
});

const ENTRY_EXAM_SIMULATION_OUTCOMES = Object.freeze({
  VALID_PASS: "VALID_PASS",
  VALID_FAIL: "VALID_FAIL",
  IDENTITY_MISMATCH: "IDENTITY_MISMATCH",
  PENDING_GRADING: "PENDING_GRADING"
});

const ENTRY_EXAM_SIMULATION_MODES = Object.freeze({
  INTERNAL_TEST: "INTERNAL_TEST",
  QUIZ_BACKED_TEST: "QUIZ_BACKED_TEST"
});

const INTERVIEW_RESULTS = Object.freeze({
  PENDING: "PENDING",
  PASSED: "PASSED",
  DID_NOT_PASS: "DID_NOT_PASS",
  ABSENT: "ABSENT",
  RESCHEDULED: "RESCHEDULED"
});

const INTERVIEW_SELECTION_STATUSES = Object.freeze({
  PENDING: "PENDING",
  DIRECT_SELECTED: "DIRECT_SELECTED",
  LOTTERY_SELECTED: "LOTTERY_SELECTED",
  RESERVE: "RESERVE",
  PROMOTED: "PROMOTED"
});

const INTERVIEW_SELECTION_METHODS = Object.freeze({
  DIRECT_SCORE: "DIRECT_SCORE",
  LOTTERY: "LOTTERY",
  LOTTERY_RESERVE: "LOTTERY_RESERVE",
  RESERVE_PROMOTION: "RESERVE_PROMOTION"
});

const INTERVIEW_ATTENDANCE = Object.freeze({
  PENDING: "PENDING",
  PRESENT: "PRESENT",
  ABSENT: "ABSENT",
  RESCHEDULED: "RESCHEDULED"
});

const INTERVIEW_PARTICIPATION = Object.freeze({
  ACTIVE: "ACTIVE",
  CLOSED: "CLOSED",
  // Legacy values are retained only so older test/history rows remain readable.
  DECLINED: "DECLINED",
  WITHDRAWN: "WITHDRAWN",
  NO_SHOW_CLOSED: "NO_SHOW_CLOSED"
});

const FINAL_DECISIONS = Object.freeze({
  PENDING_ENROLLMENT: "PENDING_ENROLLMENT",
  WAITLISTED: "WAITLISTED",
  ACCEPTED: "ACCEPTED",
  NOT_SELECTED: "NOT_SELECTED",
  CLOSED: "CLOSED",
  WITHDRAWN: "WITHDRAWN"
});

const WAITLIST_TYPES = Object.freeze({
  INTERVIEW: "INTERVIEW",
  ENROLLMENT: "ENROLLMENT"
});

const WAITLIST_STATUSES = Object.freeze({
  ACTIVE: "ACTIVE",
  PROMOTED: "PROMOTED",
  EXITED: "EXITED"
});

const ENROLLMENT_SEAT_STATUSES = Object.freeze({
  OCCUPIED: "OCCUPIED",
  WAITLISTED: "WAITLISTED",
  RELEASED: "RELEASED"
});

const INTERVIEW_SCHEMA_CACHE_KEY = "DD_INTERVIEW_SCHEMA_READY_V13_MULTIROUND_REVIEWER";

const REQUIRED_FORM_FIELD_KEYS = Object.freeze([
  "TIMESTAMP",
  "EMAIL",
  "FULL_NAME",
  "APPLIED_GRADE"
]);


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
  if (responseSheet.getName() !== SHEETS.RESPONSES) return;

  // Share the same lock as web-app mutations; DocumentLock is not available
  // in web-app executions and would not serialize those calls with ingestion.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    throw new Error("Could not obtain lock for applicant creation.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const sourceRow = e.range.getRow();

    if (sourceRow <= 1) return;
    if (applicantAlreadyExists_(applicantsSheet, sourceRow)) return;

    const responseLastColumn = responseSheet.getLastColumn();
    const responseHeaders = responseSheet
      .getRange(1, 1, 1, responseLastColumn)
      .getDisplayValues()[0];

    const responseValues = responseSheet
      .getRange(sourceRow, 1, 1, responseLastColumn)
      .getValues()[0];

    const fieldMap = getFormFieldMap_();

    ensureHeadersOnSheet_(applicantsSheet, ["Admissions Cycle"]);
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
      getAdmissionsConfiguration_().cycleId
    );

    applicantsSheet.appendRow(newRow);

  } finally {
    lock.releaseLock();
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


// ============================================================================
// WEB APP ENTRY / AUTHORIZATION
// ============================================================================

function doGet() {
  const user = getCurrentUserRecord_();

  if (!user) {
    return HtmlService
      .createHtmlOutput(`
        <h2>Access Denied</h2>
        <p>Your account is not authorized to use the DD Classroom Admissions Management System.</p>
      `)
      .setTitle("Access Denied");
  }

  if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") {
    return HtmlService
      .createHtmlOutputFromFile("Index")
      .setTitle(`${getAdmissionsConfiguration_().cycleName} – DD Classroom Admissions`);
  }

  if (user.role === "REVIEWER") {
    return HtmlService
      .createHtmlOutputFromFile("Reviewer")
      .setTitle(`${getAdmissionsConfiguration_().cycleName} – DD Classroom Admissions Review`);
  }

  return HtmlService
    .createHtmlOutput("Access Denied")
    .setTitle("Access Denied");
}


function getCurrentUserEmail_() {
  const email = Session.getActiveUser().getEmail();

  if (!email) {
    throw new Error(
      "Your Google account could not be identified. Please sign in with your authorized organization account."
    );
  }

  return normalizeEmail_(email);
}


function getCurrentUserRecord_() {
  const email = getCurrentUserEmail_();
  return getUserByEmail_(email);
}


function getUserByEmail_(email) {
  const normalizedEmail = normalizeEmail_(email);

  return getUsers_().find(user =>
    user.email === normalizedEmail && user.active === "YES"
  ) || null;
}


function getUsers_() {
  return getCachedJson_(CACHE.USERS, () => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = requireSheet_(ss, SHEETS.USERS);

    if (sheet.getLastRow() < 2) return [];

    const headerInfo = getSheetHeaderMap_(sheet);
    const data = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length)
      .getDisplayValues();

    const emailIndex = requireHeaderIndex_(headerInfo, "User Email");
    const nameIndex = requireHeaderIndex_(headerInfo, "Full Name");
    const roleIndex = requireHeaderIndex_(headerInfo, "Role");
    const activeIndex = requireHeaderIndex_(headerInfo, "Active");

    return data
      .filter(row => row[emailIndex])
      .map(row => ({
        email: normalizeEmail_(row[emailIndex]),
        fullName: (row[nameIndex] || "").toString().trim(),
        role: (row[roleIndex] || "").toString().trim().toUpperCase(),
        active: (row[activeIndex] || "").toString().trim().toUpperCase()
      }));
  }, CONFIG_CACHE_TTL_SECONDS);
}


function getActiveReviewers_() {
  return getUsers_()
    .filter(user => user.role === "REVIEWER" && user.active === "YES")
    .map(user => ({
      email: user.email,
      name: user.fullName
    }));
}


function getReviewerUsers_() {
  return getUsers_()
    .filter(user => user.role === "REVIEWER")
    .map(user => ({
      email: user.email,
      name: user.fullName,
      active: user.active === "YES" ? "YES" : "NO"
    }));
}


function findUserRowByEmail_(sheet, email) {
  const normalizedEmail = normalizeEmail_(email);
  if (!normalizedEmail || sheet.getLastRow() < 2) return null;

  const headerInfo = getSheetHeaderMap_(sheet);
  const emailIndex = requireHeaderIndex_(headerInfo, "User Email");
  const values = sheet
    .getRange(2, emailIndex + 1, sheet.getLastRow() - 1, 1)
    .getDisplayValues()
    .flat();

  const offset = values.findIndex(value => normalizeEmail_(value) === normalizedEmail);
  return offset >= 0 ? offset + 2 : null;
}


function saveReviewerUser(reviewerData) {
  const admin = requireRole_("ADMIN");
  const data = reviewerData || {};
  const email = normalizeEmail_(data.email);
  const fullName = (data.fullName || "").toString().trim();
  const active = normalizeUpper_(data.active) === "NO" ? "NO" : "YES";

  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error("Enter a valid reviewer email address.");
  }
  if (!fullName) {
    throw new Error("Enter the reviewer full name.");
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const usersSheet = requireSheet_(ss, SHEETS.USERS);
  const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
  const lock = LockService.getScriptLock();

  if (!lock.tryLock(30000)) {
    throw new Error("Reviewer management is currently being updated. Please try again.");
  }

  try {
    const row = findUserRowByEmail_(usersSheet, email);
    const now = new Date();

    if (row) {
      const existing = getRowObject_(usersSheet, row);
      const existingRole = normalizeUpper_(existing["Role"]);
      if (existingRole === "ADMIN" || existingRole === "SUPER_ADMIN") {
        throw new Error("This email belongs to an administrator and cannot be converted to a reviewer.");
      }

      updateRowFields_(usersSheet, row, {
        "Full Name": fullName,
        "Role": "REVIEWER",
        "Active": active,
        "Updated At": now
      });

      CacheService.getScriptCache().remove(CACHE.USERS);
      appendAuditLog_(
        auditSheet,
        "",
        admin.email,
        "REVIEWER_UPDATED",
        `${existing["Full Name"] || ""}; ${existingRole || "REVIEWER"}; ${normalizeUpper_(existing["Active"]) || "NO"}`,
        `${fullName}; REVIEWER; ${active}`,
        `Reviewer ${email} updated from the Admin Overview.`
      );

      return { success: true, created: false, email, fullName, active };
    }

    appendRecordByHeaders_(usersSheet, {
      "User Email": email,
      "Full Name": fullName,
      "Role": "REVIEWER",
      "Active": active,
      "Created At": now,
      "Updated At": now
    });

    CacheService.getScriptCache().remove(CACHE.USERS);
    appendAuditLog_(
      auditSheet,
      "",
      admin.email,
      "REVIEWER_CREATED",
      "",
      email,
      `${fullName}; REVIEWER; ${active}`
    );

    return { success: true, created: true, email, fullName, active };
  } finally {
    lock.releaseLock();
  }
}


function requireRole_(requiredRole) {
  const user = getCurrentUserRecord_();
  const required = normalizeUpper_(requiredRole);
  const actual = user ? normalizeUpper_(user.role) : "";
  const allowed =
    (required === "ADMIN" && (actual === "ADMIN" || actual === "SUPER_ADMIN")) ||
    (required === "SUPER_ADMIN" && actual === "SUPER_ADMIN") ||
    (required === "REVIEWER" && actual === "REVIEWER");

  if (!user || !allowed) {
    throw new Error(`You are not authorized to perform this action as ${requiredRole}.`);
  }

  return user;
}

function hasActiveSuperAdmin_() {
  return getUsers_().some(user => user.role === "SUPER_ADMIN" && user.active === "YES");
}

function ensureSuperAdminBootstrap_() {
  const current = requireRole_("ADMIN");
  if (current.role === "SUPER_ADMIN") return current;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("System Settings are currently being initialized. Please try again.");
  }

  try {
    // Re-read the Users sheet while holding the lock so two Admins cannot both
    // bootstrap themselves as the first Super Admin at the same time.
    CacheService.getScriptCache().remove(CACHE.USERS);
    const refreshed = getUserByEmail_(current.email);
    if (!refreshed) throw new Error("Your administrator user record could not be found.");
    if (refreshed.role === "SUPER_ADMIN") return refreshed;
    if (hasActiveSuperAdmin_()) {
      throw new Error("Only a Super Admin can open System Settings.");
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const usersSheet = requireSheet_(ss, SHEETS.USERS);
    const row = findUserRowByEmail_(usersSheet, current.email);
    if (!row) throw new Error("Your administrator user record could not be found.");

    updateRowFields_(usersSheet, row, {
      "Role":"SUPER_ADMIN",
      "Updated At":new Date()
    });
    CacheService.getScriptCache().remove(CACHE.USERS);
    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      current.email,
      "SUPER_ADMIN_BOOTSTRAPPED",
      "ADMIN",
      "SUPER_ADMIN",
      "No active Super Admin existed, so the current administrator was promoted during the Settings upgrade."
    );
    return getUserByEmail_(current.email);
  } finally {
    lock.releaseLock();
  }
}



// ============================================================================
// LARGE-DATA READ HELPERS
// ============================================================================

/**
 * Reads full applicant rows only for sheet rows whose Current Stage matches one
 * of the requested stages. This prevents operational pages from loading every
 * Applicants column for large datasets when only a small workflow slice is
 * relevant.
 */
function getApplicantRowsForStages_(applicantsSheet, stages, fieldNames) {
  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const lastRow = applicantsSheet.getLastRow();
  if (lastRow < 2) return { headerInfo, rows: [], totalRows: 0 };

  const requested = new Set((stages || []).map(normalizeWorkflowStage_).filter(Boolean));
  if (!requested.size) return { headerInfo, rows: [], totalRows: lastRow - 1 };

  const stageIndex = requireHeaderIndex_(headerInfo, "Current Stage");
  const stageValues = applicantsSheet
    .getRange(2, stageIndex + 1, lastRow - 1, 1)
    .getDisplayValues()
    .flat();

  const rowNumbers = [];
  stageValues.forEach((value, offset) => {
    if (requested.has(normalizeWorkflowStage_(value))) rowNumbers.push(offset + 2);
  });

  // Preserve the existing sparse/dense row strategy and displayed-stage rules.
  // An optional prefix omits unused trailing fields without adding range calls.
  const width = rowNumbers.length && fieldNames?.length
    ? Math.max(stageIndex, ...fieldNames.map(name => requireHeaderIndex_(headerInfo, name))) + 1
    : headerInfo.headers.length;
  const rowHeaders = width === headerInfo.headers.length ? headerInfo : { headers:headerInfo.headers.slice(0, width) };
  return {
    headerInfo,
    rows: readSheetRowsByNumber_(applicantsSheet, rowHeaders, rowNumbers),
    totalRows: lastRow - 1
  };
}

/**
 * Reads a small set of cheap applicant columns first, then materializes full
 * rows only for entries accepted by predicate. Useful for pages whose relevant
 * records are defined by more than Current Stage alone.
 */
function getApplicantRowsByCheapFilter_(applicantsSheet, headerNames, predicate) {
  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const lastRow = applicantsSheet.getLastRow();
  if (lastRow < 2) return { headerInfo, rows: [], totalRows: 0 };

  const count = lastRow - 1;
  const columns = {};
  (headerNames || []).forEach(name => {
    const index = requireHeaderIndex_(headerInfo, name);
    columns[name] = applicantsSheet.getRange(2, index + 1, count, 1).getDisplayValues().flat();
  });

  const rowNumbers = [];
  for (let offset = 0; offset < count; offset++) {
    const light = {};
    (headerNames || []).forEach(name => { light[name] = columns[name][offset]; });
    if (predicate(light, offset + 2)) rowNumbers.push(offset + 2);
  }

  return {
    headerInfo,
    rows: readSheetRowsByNumber_(applicantsSheet, headerInfo, rowNumbers),
    totalRows: count
  };
}

/**
 * Materializes full rows for selected sheet row numbers. Nearby rows are read
 * in contiguous runs. If the requested set is large/highly fragmented, one
 * full read is faster than hundreds of small Spreadsheet calls.
 */
function readSheetRowsByNumber_(sheet, headerInfo, rowNumbers, scopedOnly) {
  const numbers = [...new Set((rowNumbers || []).map(Number).filter(n => Number.isInteger(n) && n >= 2))]
    .sort((a, b) => a - b);
  if (!numbers.length) return [];

  const totalRows = scopedOnly ? 0 : Math.max(0, sheet.getLastRow() - 1);
  const runs = [];
  numbers.forEach(row => {
    const last = runs[runs.length - 1];
    if (last && row === last.end + 1) last.end = row;
    else runs.push({ start: row, end: row });
  });

  // Avoid excessive Spreadsheet service round-trips for dense/fragmented sets.
  if (!scopedOnly && ((totalRows && numbers.length / totalRows >= 0.35) || runs.length > 80)) {
    const all = sheet.getRange(2, 1, totalRows, headerInfo.headers.length).getValues();
    return numbers.map(row => ({ row, values: all[row - 2] }));
  }

  const result = [];
  runs.forEach(run => {
    const count = run.end - run.start + 1;
    const values = sheet.getRange(run.start, 1, count, headerInfo.headers.length).getValues();
    values.forEach((rowValues, offset) => result.push({ row: run.start + offset, values: rowValues }));
  });
  return result;
}

function getApplicantRowsByIds_(applicantsSheet, applicantIds) {
  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const ids = new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean));
  const lastRow = applicantsSheet.getLastRow();
  if (!ids.size || lastRow < 2) return { headerInfo, rows: [], totalRows: Math.max(0, lastRow - 1) };

  const idIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const values = applicantsSheet.getRange(2, idIndex + 1, lastRow - 1, 1).getDisplayValues().flat();
  const rowNumbers = [];
  values.forEach((value, offset) => {
    if (ids.has((value || "").toString().trim())) rowNumbers.push(offset + 2);
  });
  return { headerInfo, rows: readSheetRowsByNumber_(applicantsSheet, headerInfo, rowNumbers), totalRows: lastRow - 1 };
}

/**
 * Reads only the requested sheet columns, merging nearby columns into a small
 * number of contiguous ranges. This keeps large Applicant datasets fast without
 * issuing one Spreadsheet call per row.
 */
function getSheetProjectionReader_(sheet, headerNames, freshHeaders, rowNumbers, readOptions) {
  const headerInfo = getSheetHeaderMap_(sheet, Boolean(freshHeaders));
  const lastRow = readOptions ? readOptions.lastRow : sheet.getLastRow();
  const selected = rowNumbers ? [...new Set(rowNumbers)].sort((a, b) => a - b) : null;
  const count = selected ? selected.length : Math.max(0, lastRow - 1);
  const names = [...new Set((headerNames || []).filter(Boolean))];
  const indexes = names.map(name => ({
    name,
    index: requireHeaderIndex_(headerInfo, name)
  })).sort((a, b) => a.index - b.index);

  if (!count || !indexes.length) {
    return { headerInfo, count, valueAt: () => "" };
  }

  const spans = [];
  indexes.forEach(item => {
    const last = spans[spans.length - 1];
    if (
      last &&
      (selected || item.index <= last.end + 2) &&
      (item.index - last.start + 1) <= (selected ? 32 : 10)
    ) {
      last.end = item.index;
      last.items.push(item);
    } else {
      spans.push({ start:item.index, end:item.index, items:[item], values:null });
    }
  });

  const runs = [];
  if (selected) {
    selected.forEach(row => {
      const last = runs[runs.length - 1];
      // Bound over-read while coalescing nearby rows of a small visible page.
      // A census can use its known sheet-row bound instead of the page-sized cap.
      if (last && row - last.end <= 20 && row - last.start < (readOptions?.maxRowsPerRun || 160)) last.end = row;
      else runs.push({ start:row, end:row });
    });
  } else runs.push({ start:2, end:lastRow });
  const positions = selected ? new Map(selected.map((row, offset) => [row, offset])) : null;
  spans.forEach(span => {
    span.values = [];
    runs.forEach(run => {
      const values = sheet.getRange(run.start, span.start + 1, run.end - run.start + 1, span.end - span.start + 1).getValues();
      if (!selected) span.values = values;
      else for (let row = run.start; row <= run.end; row++) {
        if (positions.has(row)) span.values[positions.get(row)] = values[row - run.start];
      }
    });
  });

  const locator = {};
  spans.forEach((span, spanIndex) => {
    span.items.forEach(item => {
      locator[item.name] = { spanIndex, offset:item.index - span.start };
    });
  });

  return {
    headerInfo,
    count,
    rowNumbers:selected,
    valueAt(name, rowOffset) {
      const loc = locator[name];
      if (!loc || rowOffset < 0 || rowOffset >= count) return "";
      return spans[loc.spanIndex].values[rowOffset][loc.offset];
    }
  };
}

function getApplicantProjectionRowsForStages_(applicantsSheet, stages, fieldNames) {
  const requestedStages = new Set(
    (stages || []).map(normalizeWorkflowStage_).filter(Boolean)
  );
  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const count = Math.max(0, applicantsSheet.getLastRow() - 1);
  if (!count) return { headerInfo, rows:[], totalRows:0 };

  // Stage-first fast path: large admissions datasets often have only a small
  // fraction of applicants in an operational stage. Read one column first so
  // Entry Exam does not read 10–15 extra columns for 20k Pre-Applications.
  const stageIndex = requireHeaderIndex_(headerInfo, "Current Stage");
  const stageValues = applicantsSheet
    .getRange(2, stageIndex + 1, count, 1)
    .getValues()
    .flat();
  const matchingOffsets = [];
  for (let offset = 0; offset < count; offset++) {
    const stage = normalizeWorkflowStage_(stageValues[offset]);
    if (!requestedStages.size || requestedStages.has(stage)) matchingOffsets.push(offset);
  }
  if (!matchingOffsets.length) return { headerInfo, rows:[], totalRows:count };

  const fields = [...new Set(["Current Stage", ...(fieldNames || [])])];
  // A small contiguous stage block avoids a request per row. Its full-row
  // upper bound guarantees fewer cells even when column gaps are coalesced.
  // Scattered pools retain the original full-column strategy.
  const contiguous=matchingOffsets[matchingOffsets.length-1]-matchingOffsets[0]+1===matchingOffsets.length;
  const selected=contiguous && matchingOffsets.length*headerInfo.headers.length<fields.length*count;
  const reader = getSheetProjectionReader_(applicantsSheet, fields,false,selected?matchingOffsets.map(offset=>offset+2):null,{lastRow:count+1,maxRowsPerRun:count});
  const rows = [];
  matchingOffsets.forEach((offset,index) => {
    const position=selected?index:offset;
    const stage = normalizeWorkflowStage_(reader.valueAt("Current Stage", position));
    const item = { __row:offset + 2, "Current Stage":stage };
    fields.forEach(name => {
      if (name === "Current Stage") return;
      item[name] = reader.valueAt(name, position);
    });
    rows.push(item);
  });

  return { headerInfo:reader.headerInfo, rows, totalRows:count };
}



/**
 * Lightweight dashboard payload for large datasets. It updates overview counts
 * without serializing tens of thousands of applicant objects to the browser.
 */


// ============================================================================
// ADMIN DASHBOARD / ASSIGNMENTS
// ============================================================================


// Retained R2 cache helpers for compatibility. Active Admin reads bypass this
// TTL/row-count cache because it cannot verify same-row/manual edits.
const ADMIN_INDEX_MANIFEST_KEY_ = 'dd-admin-applicant-index-r2';
function invalidateAdminApplicantIndex_() {
  CacheService.getScriptCache().remove(ADMIN_INDEX_MANIFEST_KEY_);
}
function readAdminApplicantIndex_() {
  const cache = CacheService.getScriptCache();
  const manifestText = cache.get(ADMIN_INDEX_MANIFEST_KEY_);
  if (!manifestText) return null;
  try {
    const manifest = JSON.parse(manifestText);
    const parts = cache.getAll(manifest.keys);
    if (manifest.keys.some(k => !parts[k])) return null;
    const blob = Utilities.newBlob(Utilities.base64Decode(manifest.keys.map(k=>parts[k]).join('')));
    const rows = JSON.parse(Utilities.ungzip(blob).getDataAsString('UTF-8'));
    return Array.isArray(rows) ? {rows,sourceRowCount:manifest.sourceRowCount} : null;
  } catch (err) { return null; }
}
function writeAdminApplicantIndex_(items, sourceRowCount) {
  try {
    const bytes = Utilities.gzip(Utilities.newBlob(JSON.stringify(items),'application/json')).getBytes();
    const encoded = Utilities.base64Encode(bytes);
    const generation = Utilities.getUuid().replace(/-/g,'').slice(0,12);
    const keys = [], chunks = {};
    for (let at=0;at<encoded.length;at+=80000) {
      const key = `dd-ai-${generation}-${keys.length}`;
      keys.push(key);chunks[key] = encoded.slice(at,at+80000);
    }
    if (keys.length > 160) return; // avoid pathological cache resource usage
    const cache = CacheService.getScriptCache();
    cache.putAll(chunks,90);
    cache.put(ADMIN_INDEX_MANIFEST_KEY_,JSON.stringify({keys,sourceRowCount}),85);
  } catch (err) { /* Cache is an optional accelerator, never a correctness dependency. */ }
}
function getAdminApplicantProjection_(applicantsSheet, reviewerNameMap, bypassCache) {
  const cached = bypassCache ? null : readAdminApplicantIndex_();
  if (cached && cached.sourceRowCount === Math.max(0, applicantsSheet.getLastRow()-1)) {
    // Reviewer name changes should not wait for the applicant index TTL.
    cached.rows.forEach(item => {
      item.reviewerName = item.assignedReviewer ? (reviewerNameMap[item.assignedReviewer] || item.assignedReviewer) : "";
    });
    return cached.rows;
  }
  const rows = buildAdminApplicantProjection_(applicantsSheet, reviewerNameMap, bypassCache);
  if (!bypassCache) writeAdminApplicantIndex_(rows,Math.max(0, applicantsSheet.getLastRow()-1));
  return rows;
}
function buildAdminApplicantProjection_(applicantsSheet, reviewerNameMap, freshHeaders, pageReader) {
  const reader = pageReader || getSheetProjectionReader_(applicantsSheet, [
    "Applicant ID",
    "Full Name",
    "Email",
    "Applied Grade",
    "Submitted At",
    "Assigned Reviewer",
    "Review Batch",
    "Pre-Application Decision",
    "Current Stage",
    "Gibbon Application Status",
    "Entry Exam Grade"
  ], freshHeaders);

  const items = [];
  for (let offset = 0; offset < reader.count; offset++) {
    const applicantId = (reader.valueAt("Applicant ID", offset) || "").toString().trim();
    if (!applicantId) continue;

    const reviewerEmail = normalizeEmail_(reader.valueAt("Assigned Reviewer", offset));
    const submittedRaw = reader.valueAt("Submitted At", offset);
    let submittedMillis = 0;
    if (submittedRaw instanceof Date) submittedMillis = submittedRaw.getTime();
    else if (submittedRaw) {
      const parsed = Date.parse(submittedRaw);
      if (Number.isFinite(parsed)) submittedMillis = parsed;
    }

    items.push({
      __row: reader.rowNumbers ? reader.rowNumbers[offset] : offset + 2,
      _submittedMillis: submittedMillis,
      applicantId,
      fullName: reader.valueAt("Full Name", offset) || "",
      email: reader.valueAt("Email", offset) || "",
      appliedGrade: reader.valueAt("Applied Grade", offset) || "",
      // Keep native dates as milliseconds internally; format only visible rows.
      submittedAt: Object.prototype.toString.call(submittedRaw) === "[object Date]" && Number.isFinite(submittedRaw.getTime()) ? submittedRaw.getTime() : formatDateForWeb_(submittedRaw),
      assignedReviewer: reviewerEmail,
      reviewerName: reviewerEmail ? (reviewerNameMap[reviewerEmail] || reviewerEmail) : "",
      reviewBatch: normalizeUpper_(reader.valueAt("Review Batch", offset)),
      preApplicationDecision: normalizeUpper_(reader.valueAt("Pre-Application Decision", offset)) || PREAPP_DECISIONS.PENDING,
      gibbonApplicationStatus: normalizeUpper_(reader.valueAt("Gibbon Application Status", offset)),
      entryExamGrade: reader.valueAt("Entry Exam Grade", offset) || "",
      currentStage: normalizeWorkflowStage_(reader.valueAt("Current Stage", offset)) || STAGES.PRE_APPLICATION_REVIEW
    });
  }

  return items;
}

function stripAdminApplicantInternalFields_(item) {
  return {
    applicantId:item.applicantId,
    fullName:item.fullName,
    email:item.email,
    appliedGrade:item.appliedGrade,
    submittedAt:typeof item.submittedAt === "number" ? formatDateForWeb_(new Date(item.submittedAt)) : item.submittedAt,
    assignedReviewer:item.assignedReviewer,
    reviewerName:item.reviewerName,
    reviewBatch:item.reviewBatch,
    preApplicationDecision:item.preApplicationDecision,
    gibbonApplicationStatus:item.gibbonApplicationStatus,
    entryExamGrade:item.entryExamGrade,
    currentStage:item.currentStage
  };
}

function buildAdminApplicantGradeCounts_(items) {
  const counts = {};
  (items || []).forEach(item => {
    const grade = (item.appliedGrade || "").toString().trim();
    if (grade) counts[grade] = (counts[grade] || 0) + 1;
  });
  return counts;
}

function pageAdminApplicantItems_(baseItems, query, hydratePage) {
  const data = query || {};
  const type = (data.type || "assigned").toString().trim().toLowerCase();
  const pageSize = Math.max(1, Math.min(100, Math.floor(Number(data.pageSize) || 10)));
  let page = Math.max(1, Math.floor(Number(data.page) || 1));
  const search = (data.search || "").toString().trim().toLowerCase();
  const grade = (data.grade || "").toString().trim();
  const reviewer = normalizeEmail_(data.reviewer);
  const stage = normalizeWorkflowStage_(data.stage);
  const decision = normalizeUpper_(data.decision);
  const sort = normalizeUpper_(data.sort) || "OLDEST";

  const matches = item => {
    if (search) {
      const haystack = `${item.applicantId} ${item.fullName} ${item.email}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    if (grade && item.appliedGrade !== grade) return false;
    if (reviewer && item.assignedReviewer !== reviewer) return false;
    if (stage && item.currentStage !== stage) return false;
    if (decision && item.preApplicationDecision !== decision) return false;
    return true;
  };
  // The dashboard supplies objects already needed by its other panels. Page
  // requests supply a fresh narrow reader; reuse one scratch item while counting
  // and filtering, retaining row offsets rather than 20K applicant objects.
  const reader = baseItems && typeof baseItems.valueAt === "function" ? baseItems : null;
  const gradeCounts = reader ? {} : buildAdminApplicantGradeCounts_(baseItems);
  let baseTotal = reader ? 0 : (baseItems || []).length;
  let rows;
  const submitted = [];
  if (reader) {
    rows = [];
    const item = {};
    for (let n = 0; n < reader.count; n++) {
      item.applicantId = (reader.valueAt("Applicant ID", n) || "").toString().trim();
      if (!item.applicantId) continue;
      item.assignedReviewer = normalizeEmail_(reader.valueAt("Assigned Reviewer", n));
      if (type === "unassigned" ? !!item.assignedReviewer : !item.assignedReviewer) continue;
      baseTotal++;
      item.appliedGrade = reader.valueAt("Applied Grade", n) || "";
      const countedGrade = item.appliedGrade.toString().trim();
      if (countedGrade) gradeCounts[countedGrade] = (gradeCounts[countedGrade] || 0) + 1;
      if (search) { item.fullName = reader.valueAt("Full Name", n) || ""; item.email = reader.valueAt("Email", n) || ""; }
      if (stage) item.currentStage = normalizeWorkflowStage_(reader.valueAt("Current Stage", n)) || STAGES.PRE_APPLICATION_REVIEW;
      if (decision) item.preApplicationDecision = normalizeUpper_(reader.valueAt("Pre-Application Decision", n)) || PREAPP_DECISIONS.PENDING;
      if (!matches(item)) continue;
      rows.push(n);
      if (type === "unassigned") {
        const raw = reader.valueAt("Submitted At", n);
        submitted[n] = raw instanceof Date ? raw.getTime() : raw ? (Date.parse(raw) || 0) : 0;
      }
    }
  } else rows = (baseItems || []).filter(matches);

  if (type === "unassigned") {
    rows = rows.slice().sort((a, b) => {
      const aTime = reader ? submitted[a] : a._submittedMillis;
      const bTime = reader ? submitted[b] : b._submittedMillis;
      const aMissing = !aTime;
      const bMissing = !bTime;
      if (aMissing !== bMissing) return aMissing ? 1 : -1;
      if (aTime !== bTime) {
        return sort === "NEWEST"
          ? bTime - aTime
          : aTime - bTime;
      }
      return reader ? a - b : a.__row - b.__row;
    });
  }

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (page > totalPages) page = totalPages;
  const offset = (page - 1) * pageSize;
  const selected = rows.slice(offset, offset + pageSize);
  const pageRows = reader ? hydratePage(selected) : selected.map(stripAdminApplicantInternalFields_);

  return {
    type,
    page,
    pageSize,
    baseTotal,
    total,
    totalPages,
    start: total ? offset + 1 : 0,
    end: total ? Math.min(offset + pageSize, total) : 0,
    rows:pageRows,
    gradeCounts
  };
}

// Phase 3C: only the native-verified Admin page may use this private, source-only gate.
function adminAssignedBatchReadEnabled_() { return false; }

function getAdminAssignedBatchReader_(ss, sheet, lastRow) {
  const fallback = reason => { console.warn("DD_ADMIN_PAGE_BATCH_FALLBACK " + reason); return null; };
  const fields = ["Applicant ID", "Applied Grade", "Assigned Reviewer"];
  const columns = ["A", "U", "G"];
  const headerInfo = getSheetHeaderMap_(sheet, true);
  if (fields.some((name, n) => requireHeaderIndex_(headerInfo, name) !== [0, 20, 6][n])) return fallback("LAYOUT");
  if (typeof Sheets === "undefined") throw new Error("Sheets API is unavailable. Disable the Admin batch-read flag.");
  const title = sheet.getName(), quoted = "'" + title.replace(/'/g, "''") + "'!";
  const ranges = columns.map(column => quoted + column + "2:" + column + lastRow);
  const spreadsheetId = ss.getId();
  let response;
  try {
    // One request, no API retries. Execute-as-owner deployments share the owner's quota.
    response = Sheets.Spreadsheets.Values.batchGet(spreadsheetId, {
      ranges, majorDimension:"COLUMNS", valueRenderOption:"UNFORMATTED_VALUE", dateTimeRenderOption:"SERIAL_NUMBER",
      fields:"spreadsheetId,valueRanges(range,majorDimension,values)"
    });
  } catch (error) {
    const code = Number(error && (error.details?.code || error.code));
    const message = String(error && error.message || "");
    const transientMessage = /^API call to sheets\.spreadsheets\.values\.batchGet failed with error: (?:Internal error encountered\.?|The service is currently unavailable\.?|Quota exceeded for quota metric ['"]Read requests['"] and limit ['"]Read requests per minute(?: per user)?['"] of service ['"]sheets\.googleapis\.com['"].*)$/i;
    if ([429, 500, 502, 503, 504].includes(code) || (!Number.isFinite(code) && transientMessage.test(message))) return fallback("TRANSIENT");
    throw error; // Authorization/configuration/unknown failures are never disguised as success.
  }
  const invalid = "Applicant batch read returned invalid data. Disable the Admin batch-read flag and investigate.";
  if (!response || response.spreadsheetId !== spreadsheetId || !Array.isArray(response.valueRanges) || response.valueRanges.length !== 3) throw new Error(invalid);
  let unsupportedTypes = false;
  const values = response.valueRanges.map((range, n) => {
    const match = /^('(?:[^']|'')*'|[^!]+)!(\$?[A-Z]+)\$?2:(\$?[A-Z]+)\$?(\d+)$/.exec(range && range.range || "");
    const returnedTitle = match && (match[1][0] === "'" ? match[1].slice(1, -1).replace(/''/g, "'") : match[1]);
    if (!match || returnedTitle !== title || match[2].replace(/\$/g, "") !== columns[n] ||
        match[3].replace(/\$/g, "") !== columns[n] || Number(match[4]) !== lastRow || range.majorDimension !== "COLUMNS" ||
        (range.values !== undefined && !Array.isArray(range.values))) throw new Error(invalid);
    const outer = range.values || [];
    if (outer.length > 1 || (outer.length && !Array.isArray(outer[0]))) throw new Error(invalid);
    const column = outer[0] || [];
    if (column.length > lastRow - 1 || column.some(value => !["string", "number", "boolean"].includes(typeof value) ||
        (typeof value === "number" && !Number.isFinite(value)))) throw new Error(invalid);
    // A numeric API value could be a native Date. Use SpreadsheetApp for the entire query.
    if (column.some(value => typeof value !== "string")) unsupportedTypes = true;
    return column;
  });
  if (unsupportedTypes) return fallback("TYPES");
  const locator = new Map(fields.map((name, n) => [name, n]));
  console.log("DD_ADMIN_PAGE_BATCH_OK");
  return {headerInfo, count:lastRow - 1, valueAt(name, offset) {
    if (!locator.has(name) || offset < 0 || offset >= lastRow - 1) return "";
    const value = values[locator.get(name)][offset];
    return value === undefined ? "" : value;
  }};
}

function getAdminApplicantPage(query) {
  requireRole_("ADMIN");
  const data = query || {};
  const type = (data.type || "assigned").toString().trim().toLowerCase();
  if (!["unassigned", "assigned", "pipeline"].includes(type)) {
    throw new Error("Invalid applicant list type.");
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const reviewerNameMap = {};
  getReviewerUsers_().forEach(reviewer => {
    reviewerNameMap[reviewer.email] = reviewer.name || reviewer.email;
  });

  const lastRow = applicantsSheet.getLastRow();
  if (lastRow < 2) {
    return {
      type,
      page:1,
      pageSize:Math.max(1, Math.min(100, Math.floor(Number(data.pageSize) || 10))),
      total:0,
      baseTotal:0,
      totalPages:1,
      start:0,
      end:0,
      rows:[],
      gradeCounts:{}
    };
  }

  // Fresh query fields only: row-count/TTL caches cannot detect same-row edits.
  const fields = ["Applicant ID", "Applied Grade", "Assigned Reviewer"];
  if ((data.search || "").toString().trim()) fields.push("Full Name", "Email");
  if (type === "unassigned") fields.push("Submitted At");
  if (normalizeWorkflowStage_(data.stage)) fields.push("Current Stage");
  if (normalizeUpper_(data.decision)) fields.push("Pre-Application Decision");
  // Reuse this execution's row bound; recheck it after all page reads below.
  const batchKeys = ["type", "page", "pageSize", "search", "grade", "reviewer", "stage", "decision", "sort"];
  const useBatch = adminAssignedBatchReadEnabled_() && data.type === "assigned" && data.page === 2 && data.pageSize === 10 &&
    ["search", "grade", "reviewer", "stage", "decision", "sort"].every(key => data[key] === undefined || data[key] === "") &&
    Object.keys(data).every(key => batchKeys.includes(key));
  const reader = (useBatch ? getAdminAssignedBatchReader_(ss, applicantsSheet, lastRow) : null) ||
    getSheetProjectionReader_(applicantsSheet, fields, true, null, {lastRow});
  const page = pageAdminApplicantItems_(reader, data, offsets => {
    if (!offsets.length) return [];
    const pageFields = ["Applicant ID", "Full Name", "Email", "Applied Grade", "Submitted At", "Assigned Reviewer", "Review Batch", "Pre-Application Decision", "Current Stage", "Gibbon Application Status", "Entry Exam Grade"];
    const visible = getSheetProjectionReader_(applicantsSheet, pageFields, true, offsets.map(n => n + 2), {lastRow});
    if (JSON.stringify(reader.headerInfo.headers) !== JSON.stringify(visible.headerInfo.headers)) {
      throw new Error("Applicant data changed during this read. Please refresh the page.");
    }
    const byRow = new Map(visible.rowNumbers.map((row, n) => [row, n]));
    offsets.forEach(n => {
      const at = byRow.get(n + 2);
      if (JSON.stringify(fields.map(name => reader.valueAt(name, n))) !== JSON.stringify(fields.map(name => visible.valueAt(name, at)))) {
        throw new Error("Applicant data changed during this read. Please refresh the page.");
      }
    });
    const items = buildAdminApplicantProjection_(applicantsSheet, reviewerNameMap, false, visible);
    const hydrated = new Map(items.map(item => [item.__row, item]));
    return offsets.map(n => stripAdminApplicantInternalFields_(hydrated.get(n + 2)));
  });
  if (applicantsSheet.getLastRow() !== lastRow) {
    throw new Error("Applicant data changed during this read. Please refresh the page.");
  }
  return page;
  });
}

function getAdminDashboardData(forceFresh) {
  const user = requireRole_("ADMIN");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (selectionRecoveryEnabled_() && selectionFenceSnapshot_(ss).state?.claim) return {selectionRecoveryEnabled:true,recoveryOnly:true};
  return selectionFenceRead_(ss, () => {
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
  const reviewBatchesSheet = requireSheet_(ss, SHEETS.REVIEW_BATCHES);

  const reviewers = getActiveReviewers_();
  const allReviewerUsers = getReviewerUsers_();
  const reviewerNameMap = {};
  allReviewerUsers.forEach(reviewer => {
    reviewerNameMap[reviewer.email] = reviewer.name || reviewer.email;
  });

  const batchMap = getReviewerBatchOverviewMap_(reviewBatchesSheet);
  const reviewerOptions = reviewers.map(reviewer => ({
    email: reviewer.email,
    name: reviewer.name,
    batchId: batchMap[reviewer.email] ? batchMap[reviewer.email].batchId : "",
    batchStatus: batchMap[reviewer.email] ? batchMap[reviewer.email].status : ""
  }));
  const reviewerAssignedCounts = {};
  const reviewerManagement = allReviewerUsers.map(reviewer => ({
    email: reviewer.email,
    name: reviewer.name,
    active: reviewer.active,
    batchId: batchMap[reviewer.email] ? batchMap[reviewer.email].batchId : "",
    batchStatus: batchMap[reviewer.email] ? batchMap[reviewer.email].status : "",
    assignedCount: 0
  }));

  const admissionsConfig = getAdmissionsConfiguration_();
  const result = {
    selectionRecoveryEnabled:selectionRecoveryEnabled_(),
    currentUser: user.email,
    currentUserRole: user.role,
    canAccessSettings: user.role === "SUPER_ADMIN" || !hasActiveSuperAdmin_(),
    admissionsConfig,
    activeGrades: admissionsConfig.activeGrades,
    totalApplicants: 0,
    assignedApplicants: 0,
    unassignedApplicants: 0,
    pendingReview: 0,
    needsReview: 0,
    reviewers: reviewerOptions,
    reviewerManagement,
    // Email delivery is refreshed in a separate request to keep the dashboard responsive.
    systemEmailDelivery: null,
    // Keep these aliases small for backward compatibility. They now contain
    // only the first server-paged result rather than all applicants.
    unassigned: [],
    assigned: [],
    assignmentPages: {
      unassigned:null,
      assigned:null
    },
    assignmentMeta: {
      unassignedGradeCounts:{},
      assignedGradeCounts:{}
    },
    needsReviewApplicants: [],
    pipelineCounts: {}
  };

  Object.keys(STAGES).forEach(key => {
    result.pipelineCounts[STAGES[key]] = 0;
  });

  if (applicantsSheet.getLastRow() < 2) {
    result.needsReviewApplicants = getNeedsReviewCaseHistory_(reviewsSheet, {}, reviewerNameMap);
    result.needsReview = result.needsReviewApplicants.filter(item => item.caseStatus === "OPEN").length;
    result.assignmentPages.unassigned = pageAdminApplicantItems_([], { type:"unassigned", page:1, pageSize:10, sort:"OLDEST" });
    result.assignmentPages.assigned = pageAdminApplicantItems_([], { type:"assigned", page:1, pageSize:10 });
    return result;
  }

  // One compact applicant scan powers Overview counts, Needs Review identity
  // lookup, reviewer counts, and the first pages of Assignments. The
  // browser never receives all 20k applicant objects at once.
  const allItems = getAdminApplicantProjection_(applicantsSheet, reviewerNameMap, true);
  const applicantMap = {};
  const unassignedItems = [];
  const assignedItems = [];

  allItems.forEach(applicant => {
    result.totalApplicants++;
    applicantMap[applicant.applicantId] = applicant;

    if (Object.prototype.hasOwnProperty.call(result.pipelineCounts, applicant.currentStage)) {
      result.pipelineCounts[applicant.currentStage]++;
    } else {
      result.pipelineCounts[applicant.currentStage] = (result.pipelineCounts[applicant.currentStage] || 0) + 1;
    }
    if (applicant.preApplicationDecision === PREAPP_DECISIONS.PENDING) result.pendingReview++;

    if (applicant.assignedReviewer) {
      result.assignedApplicants++;
      reviewerAssignedCounts[applicant.assignedReviewer] = (reviewerAssignedCounts[applicant.assignedReviewer] || 0) + 1;
      assignedItems.push(applicant);
    } else {
      result.unassignedApplicants++;
      unassignedItems.push(applicant);
    }
  });

  result.needsReviewApplicants = getNeedsReviewCaseHistory_(reviewsSheet, applicantMap, reviewerNameMap);
  result.needsReview = result.needsReviewApplicants.filter(item => item.caseStatus === "OPEN").length;

  result.reviewerManagement.forEach(reviewer => {
    reviewer.assignedCount = reviewerAssignedCounts[reviewer.email] || 0;
  });

  result.assignmentPages.unassigned = pageAdminApplicantItems_(unassignedItems, {
    type:"unassigned", page:1, pageSize:10, sort:"OLDEST"
  });
  result.assignmentPages.assigned = pageAdminApplicantItems_(assignedItems, {
    type:"assigned", page:1, pageSize:10
  });
  result.assignmentMeta.unassignedGradeCounts = result.assignmentPages.unassigned.gradeCounts;
  result.assignmentMeta.assignedGradeCounts = result.assignmentPages.assigned.gradeCounts;
  result.unassigned = result.assignmentPages.unassigned.rows;
  result.assigned = result.assignmentPages.assigned.rows;

  return result;
  });
}

function getReviewerBatchOverviewMap_(reviewBatchesSheet) {
  const map = {};

  if (reviewBatchesSheet.getLastRow() < 2) {
    return map;
  }

  const headerInfo = getSheetHeaderMap_(reviewBatchesSheet);
  const data = reviewBatchesSheet
    .getRange(2, 1, reviewBatchesSheet.getLastRow() - 1, headerInfo.headers.length)
    .getValues();

  const batchIndex = requireHeaderIndex_(headerInfo, "Batch ID");
  const reviewerIndex = requireHeaderIndex_(headerInfo, "Reviewer Email");
  const statusIndex = requireHeaderIndex_(headerInfo, "Status");

  data.forEach(row => {
    const email = normalizeEmail_(row[reviewerIndex]);
    const batchId = normalizeUpper_(row[batchIndex]);

    // Rxx is the current reviewer-code format. Bxx is accepted only so
    // older test data can still be opened until it is cleared or migrated.
    const match = batchId.match(/^[RB](\d{2})$/);
    if (!email || !match) return;

    const batchNumber = Number(match[1]);
    const existing = map[email];

    // Prefer an R-code over a legacy B-code with the same number.
    if (
      !existing ||
      batchNumber < existing.batchNumber ||
      (batchNumber === existing.batchNumber && batchId.startsWith("R") && existing.batchId.startsWith("B"))
    ) {
      map[email] = {
        batchId,
        batchNumber,
        status: normalizeUpper_(row[statusIndex]) || "ACTIVE"
      };
    }
  });

  return map;
}


function getLatestNeedsReviewNotes_(reviewsSheet) {
  const notesByApplicant = {};

  if (reviewsSheet.getLastRow() < 2) {
    return notesByApplicant;
  }

  const headerInfo = getSheetHeaderMap_(reviewsSheet);
  const data = reviewsSheet
    .getRange(2, 1, reviewsSheet.getLastRow() - 1, headerInfo.headers.length)
    .getValues();

  const applicantIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const typeIndex = requireHeaderIndex_(headerInfo, "Review Type");
  const reviewerIndex = requireHeaderIndex_(headerInfo, "Reviewer Email");
  const decisionIndex = requireHeaderIndex_(headerInfo, "Decision");
  const notesIndex = requireHeaderIndex_(headerInfo, "Notes");
  const reviewedAtIndex = requireHeaderIndex_(headerInfo, "Reviewed At");

  data.forEach(row => {
    const applicantId = (row[applicantIndex] || "").toString().trim();
    if (!applicantId) return;

    const reviewType = normalizeUpper_(row[typeIndex]);
    if (
      reviewType !== "PRE_APPLICATION" &&
      reviewType !== "GIBBON_APPLICATION"
    ) {
      return;
    }

    if (normalizeUpper_(row[decisionIndex]) !== "NEEDS_REVIEW") {
      return;
    }

    notesByApplicant[applicantId] = {
      reviewType,
      reviewerEmail: normalizeEmail_(row[reviewerIndex]),
      notes: (row[notesIndex] || "").toString().trim(),
      reviewedAt: formatDateForWeb_(row[reviewedAtIndex])
    };
  });

  return notesByApplicant;
}



function getNeedsReviewCaseHistory_(reviewsSheet, applicantMap, reviewerNameMap, lookup) {
  const cases = [];
  const casesByApplicant = new Map();

  if (reviewsSheet.getLastRow() < 2) {
    return cases;
  }

  const headerInfo = lookup ? lookup.headerInfo : getSheetHeaderMap_(reviewsSheet);
  const scopedRows = lookup ? lookup.rows.slice().sort((a,b)=>a.rowNumber-b.rowNumber) : null;
  const data = scopedRows ? scopedRows.map(item=>item.values) : reviewsSheet
    .getRange(2, 1, reviewsSheet.getLastRow() - 1, headerInfo.headers.length)
    .getValues();

  const reviewIdIndex = requireHeaderIndex_(headerInfo, "Review ID");
  const applicantIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const typeIndex = requireHeaderIndex_(headerInfo, "Review Type");
  const reviewerIndex = requireHeaderIndex_(headerInfo, "Reviewer Email");
  const decisionIndex = requireHeaderIndex_(headerInfo, "Decision");
  const notesIndex = requireHeaderIndex_(headerInfo, "Notes");
  const reviewedAtIndex = requireHeaderIndex_(headerInfo, "Reviewed At");

  data.forEach((row, rowOffset) => {
    const reviewId = (row[reviewIdIndex] || "").toString().trim();
    const applicantId = (row[applicantIndex] || "").toString().trim();
    const reviewType = normalizeUpper_(row[typeIndex]);
    const reviewerEmail = normalizeEmail_(row[reviewerIndex]);
    const decision = normalizeUpper_(row[decisionIndex]);
    const notes = (row[notesIndex] || "").toString().trim();
    const reviewedAt = row[reviewedAtIndex];

    if (!applicantId) return;
    const applicantCases = casesByApplicant.get(applicantId) || [];

    if (
      (reviewType === "PRE_APPLICATION" || reviewType === "GIBBON_APPLICATION") &&
      decision === PREAPP_DECISIONS.NEEDS_REVIEW
    ) {
      const applicant = applicantMap[applicantId] || {};

      cases.push({
        reviewId,
        applicantId,
        fullName: applicant.fullName || "",
        email: applicant.email || "",
        appliedGrade: applicant.appliedGrade || "",
        assignedReviewer: applicant.assignedReviewer || reviewerEmail,
        reviewerName:
          applicant.reviewerName ||
          reviewerNameMap[reviewerEmail] ||
          reviewerEmail,
        reviewBatch: applicant.reviewBatch || "",
        currentStage: applicant.currentStage || "",
        preApplicationDecision: applicant.preApplicationDecision || "",
        gibbonApplicationStatus: applicant.gibbonApplicationStatus || "",
        entryExamGrade: applicant.entryExamGrade || "",
        reviewType,
        reviewNotes: notes,
        reviewerEmail,
        reviewedAt,
        caseStatus: "OPEN",
        resolutionDecision: "",
        resolutionNotes: "",
        resolvedAt: "",
        resolvedBy: "",
        previousResolutionDecision: "",
        previousResolutionNotes: "",
        previousResolvedAt: "",
        previousResolvedBy: "",
        reopenedAt: "",
        reopenedBy: "",
        reopenNotes: "",
        _rowOrder: scopedRows ? scopedRows[rowOffset].rowNumber-2 : rowOffset
      });
      applicantCases.push(cases[cases.length-1]);
      casesByApplicant.set(applicantId,applicantCases);

      return;
    }

    // If the reviewer later makes a normal decision on the same review type,
    // the escalation is no longer waiting for Admin. Close the most recent
    // OPEN/RETURNED case and keep it in history. This covers cases that were
    // resolved by the reviewer after being returned, and also protects legacy
    // data where the applicant moved forward without a matching ADMIN_REVIEW
    // resolution row.
    if (
      (reviewType === "PRE_APPLICATION" || reviewType === "GIBBON_APPLICATION") &&
      decision !== PREAPP_DECISIONS.NEEDS_REVIEW
    ) {
      for (let i = applicantCases.length - 1; i >= 0; i--) {
        const candidate = applicantCases[i];

        if (candidate.applicantId !== applicantId) continue;
        if (candidate.reviewType !== reviewType) continue;
        if (candidate.caseStatus === "CLOSED") continue;

        candidate.caseStatus = "CLOSED";
        candidate.resolutionDecision = decision || "RESOLVED";
        candidate.resolutionNotes = notes;
        candidate.resolvedAt = reviewedAt;
        candidate.resolvedBy = reviewerEmail;
        break;
      }

      return;
    }

    if (reviewType !== "ADMIN_REVIEW") return;

    // Reopening is an Admin event, not a new escalation. Reopen the exact
    // historical case while preserving the previous resolution in the case
    // history. The applicant row is also moved back to NEEDS_REVIEW by
    // reopenAdminNeedsReview(), so the final safety check below will keep
    // the case OPEN.
    if (decision === "REOPENED") {
      const reopenContext = extractAdminReviewContext_(notes);
      const reopenedReviewId = extractAdminReviewEscalationId_(notes);

      let targetCase = null;

      if (reopenedReviewId) {
        targetCase = applicantCases.find(candidate =>
          candidate.reviewId === reopenedReviewId &&
          candidate.applicantId === applicantId &&
          (!reopenContext || candidate.reviewType === reopenContext)
        ) || null;
      }

      if (!targetCase) {
        for (let i = applicantCases.length - 1; i >= 0; i--) {
          const candidate = applicantCases[i];
          if (candidate.applicantId !== applicantId) continue;
          if (reopenContext && candidate.reviewType !== reopenContext) continue;
          if (candidate.caseStatus !== "CLOSED") continue;
          targetCase = candidate;
          break;
        }
      }

      if (!targetCase || targetCase.caseStatus !== "CLOSED") return;

      targetCase.previousResolutionDecision =
        targetCase.resolutionDecision || "";
      targetCase.previousResolutionNotes =
        targetCase.resolutionNotes || "";
      targetCase.previousResolvedAt =
        targetCase.resolvedAt || "";
      targetCase.previousResolvedBy =
        targetCase.resolvedBy || "";

      targetCase.caseStatus = "OPEN";
      targetCase.reopenedAt = reviewedAt;
      targetCase.reopenedBy = reviewerEmail;
      targetCase.reopenNotes = extractAdminReviewNote_(notes);

      targetCase.resolutionDecision = "";
      targetCase.resolutionNotes = "";
      targetCase.resolvedAt = "";
      targetCase.resolvedBy = "";
      return;
    }

    // Newer ADMIN_REVIEW records include an explicit Context line so the
    // history row can be matched to the correct escalation. Older records
    // created before that metadata was added do not. Infer the context for
    // those legacy records so already-resolved cases do not remain OPEN.
    let context = extractAdminReviewContext_(notes);

    if (!context) {
      if (
        decision === PREAPP_DECISIONS.APPROVED ||
        decision === PREAPP_DECISIONS.INELIGIBLE
      ) {
        context = "PRE_APPLICATION";
      } else if (decision === GIBBON_STATUSES.VERIFIED) {
        context = "GIBBON_APPLICATION";
      } else if (decision === "RETURNED_TO_REVIEWER") {
        // RETURNED_TO_REVIEWER can belong to either review type. For a
        // legacy record, associate it with the most recent still-open case
        // for this applicant.
        for (let i = applicantCases.length - 1; i >= 0; i--) {
          const candidate = applicantCases[i];
          if (
            candidate.applicantId === applicantId &&
            candidate.caseStatus === "OPEN"
          ) {
            context = candidate.reviewType;
            break;
          }
        }
      }
    }

    if (!context) return;

    for (let i = applicantCases.length - 1; i >= 0; i--) {
      const candidate = applicantCases[i];

      if (candidate.applicantId !== applicantId) continue;
      if (candidate.reviewType !== context) continue;
      if (candidate.caseStatus !== "OPEN") continue;

      candidate.caseStatus =
        decision === "RETURNED_TO_REVIEWER"
          ? "RETURNED"
          : "CLOSED";

      candidate.resolutionDecision = decision;
      candidate.resolutionNotes = extractAdminReviewNote_(notes);
      candidate.resolvedAt = reviewedAt;
      candidate.resolvedBy = reviewerEmail;
      break;
    }
  });

  // Final safety check: an OPEN case must represent an applicant who is
  // actually still waiting for Admin at that exact review stage. If the
  // applicant has already become ineligible, been approved/verified, or moved
  // to a later workflow stage, the historical case is automatically CLOSED.
  // Returned cases remain RETURNED while they are genuinely back with the
  // reviewer (PRE_APPLICATION=PENDING or invited Gibbon status blank).
  cases.forEach(candidate => {
    if (candidate.caseStatus === "CLOSED") return;

    const applicant = applicantMap[candidate.applicantId] || {};
    const stage = normalizeWorkflowStage_(applicant.currentStage || "");
    const preDecision = normalizeUpper_(applicant.preApplicationDecision || "");
    const gibbonStatus = normalizeUpper_(applicant.gibbonApplicationStatus || "");

    let shouldClose = false;
    let fallbackDecision = "";

    if (candidate.reviewType === "PRE_APPLICATION") {
      if (candidate.caseStatus === "OPEN") {
        shouldClose =
          stage !== STAGES.PRE_APPLICATION_REVIEW ||
          preDecision !== PREAPP_DECISIONS.NEEDS_REVIEW;
      } else if (candidate.caseStatus === "RETURNED") {
        shouldClose =
          stage !== STAGES.PRE_APPLICATION_REVIEW ||
          (preDecision && preDecision !== PREAPP_DECISIONS.PENDING);
      }

      fallbackDecision =
        preDecision ||
        (stage && stage !== STAGES.PRE_APPLICATION_REVIEW ? stage : "RESOLVED");
    } else if (candidate.reviewType === "GIBBON_APPLICATION") {
      if (candidate.caseStatus === "OPEN") {
        shouldClose =
          stage !== STAGES.INVITED ||
          gibbonStatus !== GIBBON_STATUSES.NEEDS_REVIEW;
      } else if (candidate.caseStatus === "RETURNED") {
        shouldClose =
          stage !== STAGES.INVITED ||
          (gibbonStatus && gibbonStatus !== GIBBON_STATUSES.NEEDS_REVIEW);
      }

      fallbackDecision =
        gibbonStatus ||
        (stage && stage !== STAGES.INVITED ? stage : "RESOLVED");
    }

    if (shouldClose) {
      candidate.caseStatus = "CLOSED";

      if (!candidate.resolutionDecision) {
        candidate.resolutionDecision = fallbackDecision || "RESOLVED";
      }

      if (!candidate.resolutionNotes) {
        candidate.resolutionNotes =
          "Automatically closed because the applicant was resolved or moved to another admissions stage.";
      }
    }
  });

  return cases
    .sort((a, b) => b._rowOrder - a._rowOrder)
    .map(item => {
      const copy = { ...item };
      delete copy._rowOrder;
      ["reviewedAt","resolvedAt","previousResolvedAt","reopenedAt"].forEach(field=>{copy[field]=formatDateForWeb_(copy[field]);});
      return copy;
    });
}



function extractAdminReviewEscalationId_(notes) {
  const text = (notes || "").toString();

  const match = text.match(
    /(?:^|\n)\s*Escalation Review ID:\s*([^\n]+)\s*(?:\n|$)/i
  );

  return match ? (match[1] || "").toString().trim() : "";
}


function getReviewRecordById_(reviewsSheet, reviewId) {
  const target = (reviewId || "").toString().trim();
  if (!target || reviewsSheet.getLastRow() < 2) return null;

  const headerInfo = getSheetHeaderMap_(reviewsSheet);
  const data = reviewsSheet
    .getRange(2, 1, reviewsSheet.getLastRow() - 1, headerInfo.headers.length)
    .getValues();

  const reviewIdIndex = requireHeaderIndex_(headerInfo, "Review ID");
  const applicantIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const typeIndex = requireHeaderIndex_(headerInfo, "Review Type");
  const reviewerIndex = requireHeaderIndex_(headerInfo, "Reviewer Email");
  const decisionIndex = requireHeaderIndex_(headerInfo, "Decision");
  const notesIndex = requireHeaderIndex_(headerInfo, "Notes");
  const reviewedAtIndex = requireHeaderIndex_(headerInfo, "Reviewed At");

  for (let i = data.length - 1; i >= 0; i--) {
    const row = data[i];
    if ((row[reviewIdIndex] || "").toString().trim() !== target) continue;

    return {
      reviewId: target,
      applicantId: (row[applicantIndex] || "").toString().trim(),
      reviewType: normalizeUpper_(row[typeIndex]),
      reviewerEmail: normalizeEmail_(row[reviewerIndex]),
      decision: normalizeUpper_(row[decisionIndex]),
      notes: (row[notesIndex] || "").toString().trim(),
      reviewedAt: formatDateForWeb_(row[reviewedAtIndex])
    };
  }

  return null;
}


function formatDateForWeb_(value) {
  if (!value) return "";

  if (Object.prototype.toString.call(value) === "[object Date]" && !isNaN(value.getTime())) {
    return Utilities.formatDate(
      value,
      ADMISSIONS_SCHEDULING_TIME_ZONE,
      "yyyy-MM-dd HH:mm"
    );
  }

  return value.toString();
}

function assignApplicantRangeFromWeb(startApplicantId, endApplicantId, reviewerEmail) {
  const admin = requireRole_("ADMIN");

  return assignApplicantRange_(
    startApplicantId,
    endApplicantId,
    reviewerEmail,
    admin.email
  );
}


function assignSelectedApplicantsFromWeb(applicantIds, reviewerEmail) {
  const admin = requireRole_("ADMIN");

  if (!Array.isArray(applicantIds) || applicantIds.length === 0) {
    throw new Error("Please select at least one applicant.");
  }

  const cleanIds = [...new Set(
    applicantIds
      .map(id => (id || "").toString().trim())
      .filter(Boolean)
  )];

  return assignSelectedApplicants_(cleanIds, reviewerEmail, admin.email);
}


function assignSelectedApplicants_(applicantIds, reviewerEmail, adminEmail) {
  const reviewer = getUserByEmail_(reviewerEmail);
  const admin = getUserByEmail_(adminEmail);

  if (!admin || (admin.role !== "ADMIN" && admin.role !== "SUPER_ADMIN")) {
    throw new Error("The assigning user is not an active administrator.");
  }

  if (!reviewer || reviewer.role !== "REVIEWER") {
    throw new Error("The selected reviewer is not an active REVIEWER.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error("Could not obtain assignment lock. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const assignmentsSheet = requireSheet_(ss, SHEETS.ASSIGNMENTS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const reviewBatchesSheet = requireSheet_(ss, SHEETS.REVIEW_BATCHES);

    if (applicantsSheet.getLastRow() < 2) {
      throw new Error("There are no applicants to assign.");
    }

    const existingBatch = getReviewerBatchRecord_(reviewBatchesSheet, reviewer.email);
    let batchId = "";
    let batchRow = null;
    let batchIsNew = false;

    if (existingBatch) {
      batchId = existingBatch.batchId;
      batchRow = existingBatch.rowNumber;

      if (existingBatch.status !== "ACTIVE") {
        throw new Error(
          `Review batch ${batchId} for ${reviewer.email} is inactive. ` +
          "Reactivate the batch before assigning more applications."
        );
      }
    } else {
      batchId = generateNextReviewBatchId_(reviewBatchesSheet);
      batchIsNew = true;
    }

    // Fetch only selected rows. Reading/writing every Applicant cell becomes
    // prohibitively slow when the dataset contains 20,000 applications.
    const chosen = getApplicantRowsByIds_(applicantsSheet, applicantIds);
    const headerInfo = chosen.headerInfo;
    const data = chosen.rows;

    const idIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
    const reviewerIndex = requireHeaderIndex_(headerInfo, "Assigned Reviewer");
    const batchIndex = requireHeaderIndex_(headerInfo, "Review Batch");
    const updatedAtIndex = requireHeaderIndex_(headerInfo, "Updated At");

    const wanted = new Set(applicantIds);
    const now = new Date();
    const assignmentRecords = [];
    const auditRecords = [];
    const assignedApplicantIds = [];

    let assignmentSequence = getNextSequenceNumber_(assignmentsSheet, "Assignment ID", "ASN-");
    let auditSequence = getNextSequenceNumber_(auditSheet, "Audit ID", "AUD-");
    let skipped = 0;
    let notFound = 0;

    const cellChanges = [];
    data.forEach(entry => {
      const row = entry.values;
      const applicantId = (row[idIndex] || "").toString().trim();
      if (!wanted.has(applicantId)) return;

      wanted.delete(applicantId);

      const currentReviewer = normalizeEmail_(row[reviewerIndex]);
      const currentBatch = normalizeUpper_(row[batchIndex]);

      if (currentReviewer || currentBatch) {
        skipped++;
        return;
      }

      row[reviewerIndex] = reviewer.email;
      row[batchIndex] = batchId;
      row[updatedAtIndex] = now;
      cellChanges.push({row:entry.row,updates:{
        "Assigned Reviewer":reviewer.email,"Review Batch":batchId,"Updated At":now
      }});

      assignedApplicantIds.push(applicantId);

      assignmentRecords.push({
        "Assignment ID": `ASN-${String(assignmentSequence++).padStart(5, "0")}`,
        "Applicant ID": applicantId,
        "Reviewer Email": reviewer.email,
        "Assigned By": admin.email,
        "Assigned At": now,
        "Unassigned At": "",
        "Assignment Status": "ACTIVE",
        "Notes": `Assigned through permanent review batch ${batchId}`,
        "Review Batch": batchId
      });

      auditRecords.push({
        "Audit ID": `AUD-${String(auditSequence++).padStart(5, "0")}`,
        "Applicant ID": applicantId,
        "User Email": admin.email,
        "Action": "ASSIGNED",
        "Previous Value": "",
        "New Value": reviewer.email,
        "Details": `Assigned to ${reviewer.email} under permanent review batch ${batchId}`,
        "Timestamp": now
      });
    });

    notFound = wanted.size;

    if (assignedApplicantIds.length === 0) {
      return {
        assigned: 0,
        skipped,
        notFound,
        batchId: batchIsNew ? "" : batchId,
        batchReused: !batchIsNew
      };
    }

    batchUpdateRowsByFields_(applicantsSheet, cellChanges);

    appendRecordsByHeaders_(assignmentsSheet, assignmentRecords);
    appendRecordsByHeaders_(auditSheet, auditRecords);

    if (batchIsNew) {
      appendRecordByHeaders_(reviewBatchesSheet, {
        "Batch ID": batchId,
        "Reviewer Email": reviewer.email,
        "Start Applicant ID": assignedApplicantIds[0],
        "End Applicant ID": assignedApplicantIds[assignedApplicantIds.length - 1],
        "Assigned By": admin.email,
        "Assigned At": now,
        "Status": "ACTIVE",
        "Notes": "Permanent reviewer batch. Later applicant assignments are tracked in the Assignments sheet.",
        "Updated At": now
      });
    } else if (batchRow) {
      updateRowFields_(reviewBatchesSheet, batchRow, {
        "Updated At": now
      });
    }

    CacheService.getScriptCache().remove(CACHE.REVIEW_BATCHES);

    return {
      assigned: assignedApplicantIds.length,
      skipped,
      notFound,
      batchId,
      batchReused: !batchIsNew
    };

  } finally {
    lock.releaseLock();
  }
}


function assignApplicantRange_(
  startApplicantId,
  endApplicantId,
  reviewerEmail,
  adminEmail
) {
  const reviewer = getUserByEmail_(reviewerEmail);
  const admin = getUserByEmail_(adminEmail);

  if (!admin || (admin.role !== "ADMIN" && admin.role !== "SUPER_ADMIN")) {
    throw new Error("The assigning user is not an active administrator.");
  }

  if (!reviewer || reviewer.role !== "REVIEWER") {
    throw new Error("The selected reviewer is not an active REVIEWER.");
  }

  const startInfo = parseApplicantId_(startApplicantId);
  const endInfo = parseApplicantId_(endApplicantId);

  if (!startInfo || !endInfo) {
    throw new Error("Invalid Applicant ID format.");
  }

  if (startInfo.prefix !== endInfo.prefix) {
    throw new Error(
      "Start and end Applicant IDs must use the same prefix."
    );
  }

  if (startInfo.number > endInfo.number) {
    throw new Error(
      "Start Applicant ID cannot be greater than End Applicant ID."
    );
  }

  const lock = LockService.getScriptLock();

  if (!lock.tryLock(10000)) {
    throw new Error("Could not obtain assignment lock.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    const applicantsSheet =
      requireSheet_(ss, SHEETS.APPLICANTS);

    const assignmentsSheet =
      requireSheet_(ss, SHEETS.ASSIGNMENTS);

    const auditSheet =
      requireSheet_(ss, SHEETS.AUDIT_LOG);

    const reviewBatchesSheet =
      requireSheet_(ss, SHEETS.REVIEW_BATCHES);

    const lastRow = applicantsSheet.getLastRow();

    if (lastRow < 2) {
      throw new Error("There are no applicants to assign.");
    }

    const headerInfo =
      getSheetHeaderMap_(applicantsSheet);

    const applicantIdCol =
      requireHeaderIndex_(headerInfo, "Applicant ID") + 1;

    const reviewerCol =
      requireHeaderIndex_(headerInfo, "Assigned Reviewer") + 1;

    const reviewBatchCol =
      requireHeaderIndex_(headerInfo, "Review Batch") + 1;

    const updatedAtCol =
      requireHeaderIndex_(headerInfo, "Updated At") + 1;

    const rowCount = lastRow - 1;

    const applicantIds =
      applicantsSheet
        .getRange(2, applicantIdCol, rowCount, 1)
        .getValues();

    const assignedReviewers =
      applicantsSheet
        .getRange(2, reviewerCol, rowCount, 1)
        .getValues();

    const reviewBatches =
      applicantsSheet
        .getRange(2, reviewBatchCol, rowCount, 1)
        .getValues();

    const updatedAtValues =
      applicantsSheet
        .getRange(2, updatedAtCol, rowCount, 1)
        .getValues();

    const now = new Date();

    // A review batch belongs permanently to the reviewer, not to an
    // individual assignment action. Reuse the reviewer's existing batch
    // whenever one already exists. Only create a new batch for a reviewer
    // who has never had one before.
    const existingBatch =
      getReviewerBatchRecord_(
        reviewBatchesSheet,
        reviewer.email
      );

    let batchId = "";
    let batchRow = null;
    let batchIsNew = false;

    if (existingBatch) {
      batchId = existingBatch.batchId;
      batchRow = existingBatch.rowNumber;

      if (existingBatch.status !== "ACTIVE") {
        throw new Error(
          `Review batch ${batchId} for ${reviewer.email} is inactive. ` +
          "Change the batch status back to ACTIVE before assigning more applications. " +
          "A new batch will not be created for this reviewer."
        );
      }
    } else {
      batchId = generateNextReviewBatchId_(reviewBatchesSheet);
      batchIsNew = true;
    }

    const assignmentRecords = [];
    const auditRecords = [];

    let assignmentSequence =
      getNextSequenceNumber_(
        assignmentsSheet,
        "Assignment ID",
        "ASN-"
      );

    let auditSequence =
      getNextSequenceNumber_(
        auditSheet,
        "Audit ID",
        "AUD-"
      );

    let assignedCount = 0;
    let skippedCount = 0;

    const assignedApplicantIds = [];

    for (let i = 0; i < rowCount; i++) {
      const applicantId =
        (applicantIds[i][0] || "")
          .toString()
          .trim();

      const applicantInfo =
        parseApplicantId_(applicantId);

      if (!applicantInfo) continue;

      if (applicantInfo.prefix !== startInfo.prefix) {
        continue;
      }

      if (
        applicantInfo.number < startInfo.number ||
        applicantInfo.number > endInfo.number
      ) {
        continue;
      }

      const currentReviewer =
        normalizeEmail_(assignedReviewers[i][0]);

      const currentBatch =
        (reviewBatches[i][0] || "")
          .toString()
          .trim()
          .toUpperCase();

      // Never overwrite an existing assignment or batch.
      if (currentReviewer || currentBatch) {
        skippedCount++;
        continue;
      }

      assignedReviewers[i][0] = reviewer.email;
      reviewBatches[i][0] = batchId;
      updatedAtValues[i][0] = now;

      assignedApplicantIds.push(applicantId);

      const assignmentId =
        `ASN-${String(assignmentSequence++)
          .padStart(5, "0")}`;

      const auditId =
        `AUD-${String(auditSequence++)
          .padStart(5, "0")}`;

      assignmentRecords.push({
        "Assignment ID": assignmentId,
        "Applicant ID": applicantId,
        "Reviewer Email": reviewer.email,
        "Assigned By": admin.email,
        "Assigned At": now,
        "Unassigned At": "",
        "Assignment Status": "ACTIVE",
        "Notes":
          `Assigned through permanent review batch ${batchId}`,
        "Review Batch": batchId
      });

      auditRecords.push({
        "Audit ID": auditId,
        "Applicant ID": applicantId,
        "User Email": admin.email,
        "Action": "ASSIGNED",
        "Previous Value": "",
        "New Value": reviewer.email,
        "Details":
          `Assigned to ${reviewer.email} under permanent review batch ${batchId}`,
        "Timestamp": now
      });

      assignedCount++;
    }

    if (assignedCount === 0) {
      return {
        assigned: 0,
        skipped: skippedCount,
        batchId: batchIsNew ? "" : batchId,
        batchReused: !batchIsNew
      };
    }

    // Update Applicants.
    applicantsSheet
      .getRange(2, reviewerCol, rowCount, 1)
      .setValues(assignedReviewers);

    applicantsSheet
      .getRange(2, reviewBatchCol, rowCount, 1)
      .setValues(reviewBatches);

    applicantsSheet
      .getRange(2, updatedAtCol, rowCount, 1)
      .setValues(updatedAtValues);
    invalidateAdminApplicantIndex_();

    // Permanent assignment history.
    appendRecordsByHeaders_(
      assignmentsSheet,
      assignmentRecords
    );

    // Audit history.
    appendRecordsByHeaders_(
      auditSheet,
      auditRecords
    );

    if (batchIsNew) {
      // Create one permanent Review Batches row for this reviewer.
      // Start/End Applicant ID are retained only as the initial assignment
      // range for compatibility with the existing sheet. All later assignment
      // activity is recorded precisely in the Assignments sheet.
      appendRecordByHeaders_(
        reviewBatchesSheet,
        {
          "Batch ID": batchId,
          "Reviewer Email": reviewer.email,
          "Start Applicant ID":
            assignedApplicantIds[0],
          "End Applicant ID":
            assignedApplicantIds[
              assignedApplicantIds.length - 1
            ],
          "Assigned By": admin.email,
          "Assigned At": now,
          "Status": "ACTIVE",
          "Notes":
            "Permanent reviewer batch. Later applicant assignments are tracked in the Assignments sheet.",
          "Updated At": now
        }
      );
    } else if (batchRow) {
      // Reusing an existing reviewer batch does not create another batch row.
      // Only refresh its Updated At timestamp; ownership and batch ID remain
      // unchanged for the life of the reviewer batch.
      updateRowFields_(
        reviewBatchesSheet,
        batchRow,
        {
          "Updated At": now
        }
      );
    }

    CacheService.getScriptCache().remove(CACHE.REVIEW_BATCHES);

    return {
      assigned: assignedCount,
      skipped: skippedCount,
      batchId,
      batchReused: !batchIsNew
    };

  } finally {
    lock.releaseLock();
  }
}


/**
 * Returns the reviewer's permanent batch record, if one already exists.
 *
 * If historical data contains multiple batches for the same reviewer from the
 * old per-assignment behavior, the lowest batch number is treated as the
 * reviewer's permanent batch for all future assignments. Existing applicants
 * in the other historical batches are left unchanged so previously issued
 * invitation codes continue to work.
 */
function getReviewerBatchRecord_(reviewBatchesSheet, reviewerEmail) {
  const normalizedReviewerEmail = normalizeEmail_(reviewerEmail);

  if (!normalizedReviewerEmail || reviewBatchesSheet.getLastRow() < 2) {
    return null;
  }

  const headerInfo = getSheetHeaderMap_(reviewBatchesSheet);
  const batchIdIndex = requireHeaderIndex_(headerInfo, "Batch ID");
  const reviewerIndex = requireHeaderIndex_(headerInfo, "Reviewer Email");
  const statusIndex = requireHeaderIndex_(headerInfo, "Status");

  const data = reviewBatchesSheet
    .getRange(
      2,
      1,
      reviewBatchesSheet.getLastRow() - 1,
      headerInfo.headers.length
    )
    .getValues();

  const matches = [];
  const validationMap = {};

  data.forEach((row, index) => {
    const batchId = normalizeUpper_(row[batchIdIndex]);
    if (!batchId) return;

    // Warm the reviewer-action validation cache from the same Review Batches
    // read the dashboard/assignment flow already performed. This avoids a
    // second Review Batches read when Preview Email or Send Invitation runs.
    validationMap[batchId] = {
      reviewerEmail: normalizeEmail_(row[reviewerIndex]),
      status: normalizeUpper_(row[statusIndex]) || "ACTIVE"
    };

    if (normalizeEmail_(row[reviewerIndex]) !== normalizedReviewerEmail) {
      return;
    }

    // Rxx is current; Bxx remains readable for legacy test records.
    const batchMatch = batchId.match(/^[RB](\d{2})$/);

    if (!batchMatch) {
      throw new Error(
        `Reviewer ${normalizedReviewerEmail} has an invalid reviewer code: ${batchId}`
      );
    }

    matches.push({
      batchId,
      batchNumber: Number(batchMatch[1]),
      status: normalizeUpper_(row[statusIndex]) || "ACTIVE",
      rowNumber: index + 2
    });
  });

  try {
    CacheService.getScriptCache().put(
      CACHE.REVIEW_BATCHES,
      JSON.stringify(validationMap),
      CONFIG_CACHE_TTL_SECONDS
    );
  } catch (_) {}

  if (matches.length === 0) {
    return null;
  }

  matches.sort((a, b) => {
    if (a.batchNumber !== b.batchNumber) return a.batchNumber - b.batchNumber;
    if (a.batchId.startsWith("R") && b.batchId.startsWith("B")) return -1;
    if (a.batchId.startsWith("B") && b.batchId.startsWith("R")) return 1;
    return 0;
  });

  return matches[0];
}


function generateNextReviewBatchId_(reviewBatchesSheet) {
  const lastRow = reviewBatchesSheet.getLastRow();

  if (lastRow < 2) {
    return "R01";
  }

  const headerInfo = getSheetHeaderMap_(reviewBatchesSheet);
  const batchIdCol = requireHeaderIndex_(headerInfo, "Batch ID") + 1;

  const values = reviewBatchesSheet
    .getRange(2, batchIdCol, lastRow - 1, 1)
    .getValues()
    .flat()
    .filter(Boolean);

  let highest = 0;

  values.forEach(value => {
    const match = value
      .toString()
      .trim()
      .toUpperCase()
      .match(/^[RB](\d+)$/);

    if (!match) return;
    highest = Math.max(highest, Number(match[1]));
  });

  const next = highest + 1;

  if (next > 99) {
    throw new Error(
      "The maximum reviewer code R99 has been reached."
    );
  }

  return `R${String(next).padStart(2, "0")}`;
}


// ============================================================================
// REVIEWER DASHBOARD / PRE-APPLICATION REVIEW
// ============================================================================

/**
 * Read-only background warm-up for the reviewer workflow. The browser calls
 * this after the dashboard has already rendered, so cold configuration/header
 * reads are paid before the reviewer reaches Open / Preview / Send.
 */
function warmReviewerPerformanceCaches() {
  requireRole_("REVIEWER");

  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // Configuration used by Open Application and invitation preview/sending.
  getSettingsMap_();
  getFormFieldMap_();
  getEmailTemplates_();
  getReviewBatchValidationMap_();

  // Header rows are stable configuration. Warming them avoids multiple
  // Spreadsheet service round trips across the next reviewer actions.
  [
    SHEETS.APPLICANTS,
    SHEETS.RESPONSES,
    SHEETS.REVIEWS,
    SHEETS.AUDIT_LOG,
    SHEETS.EMAIL_LOG,
    SHEETS.REVIEW_BATCHES
  ].forEach(sheetName => {
    const sheet = ss.getSheetByName(sheetName);
    if (sheet) getSheetHeaderMap_(sheet);
  });

  return { success:true };
}

function getReviewerDashboardData() {
  const user = requireRole_("REVIEWER");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const interviewSchema = getInterviewSchemaFast_(ss);
  const applicantsSheet = interviewSchema.applicantsSheet;
  const reviewBatchesSheet = requireSheet_(ss, SHEETS.REVIEW_BATCHES);
  const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);

  const batchRecord = getReviewerBatchRecord_(reviewBatchesSheet, user.email);
  const latestAdminMaps = getLatestReviewMapsByTypes_(
    reviewsSheet,
    ["ADMIN_REVIEW", "ADMIN_OVERRIDE"]
  );
  const latestAdminReviewMap = latestAdminMaps.ADMIN_REVIEW || {};
  const latestAdminOverrideMap = latestAdminMaps.ADMIN_OVERRIDE || {};
  const examGroupsSheet = ss.getSheetByName(SHEETS.EXAM_GROUPS);
  const examGroupMap = examGroupsSheet ? getExamGroupMap_(examGroupsSheet) : {};

  const admissionsConfig = getAdmissionsConfiguration_();
  const applicationInvitationQueueMap = admissionsConfig.reviewerBulkInvitations === "YES"
    ? getApplicationInvitationQueueStatusMap_(ss)
    : {};
  const result = {
    reviewer: user,
    admissionsConfig,
    activeGrades: admissionsConfig.activeGrades,
    reviewBatch: batchRecord ? batchRecord.batchId : "",
    batchStatus: batchRecord ? batchRecord.status : "",
    totalAssigned: 0,
    pendingReview: 0,
    reviewed: 0,
    stageCounts: {},
    applicants: []
  };

  Object.keys(STAGES).forEach(key => {
    result.stageCounts[STAGES[key]] = 0;
  });

  if (applicantsSheet.getLastRow() < 2) {
    return result;
  }

  // Reviewer dashboards only need applicants assigned to the signed-in
  // reviewer. Scan the single Assigned Reviewer column first, then materialize
  // full rows only for matches instead of reading all applicant rows.
  const reviewerSlice = getApplicantRowsByCheapFilter_(
    applicantsSheet,
    ["Assigned Reviewer"],
    light => normalizeEmail_(light["Assigned Reviewer"]) === user.email
  );
  const headerInfo = reviewerSlice.headerInfo;
  const data = reviewerSlice.rows.map(entry => entry.values);

  const idIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const nameIndex = requireHeaderIndex_(headerInfo, "Full Name");
  const emailIndex = requireHeaderIndex_(headerInfo, "Email");
  const gradeIndex = requireHeaderIndex_(headerInfo, "Applied Grade");
  const entryExamGradeIndex = requireHeaderIndex_(headerInfo, "Entry Exam Grade");
  const stageIndex = requireHeaderIndex_(headerInfo, "Current Stage");
  const reviewerIndex = requireHeaderIndex_(headerInfo, "Assigned Reviewer");
  const decisionIndex = requireHeaderIndex_(headerInfo, "Pre-Application Decision");
  const batchIndex = requireHeaderIndex_(headerInfo, "Review Batch");
  const codeIndex = requireHeaderIndex_(headerInfo, "Unique Code");
  const invitationSentIndex = requireHeaderIndex_(headerInfo, "Invitation Sent At");
  const gibbonStatusIndex = requireHeaderIndex_(headerInfo, "Gibbon Application Status");
  const examGroupIndex = requireHeaderIndex_(headerInfo, "Exam Group");
  const examResultIndex = requireHeaderIndex_(headerInfo, "Exam Result");
  const interviewGroupIndex = requireHeaderIndex_(headerInfo, "Interview Group");
  const interviewResultIndex = requireHeaderIndex_(headerInfo, "Interview Result");
  const finalDecisionIndex = requireHeaderIndex_(headerInfo, "Final Decision");

  data.forEach(row => {
    if (normalizeEmail_(row[reviewerIndex]) !== user.email) return;

    const applicantId = (row[idIndex] || "").toString().trim();
    const stage = normalizeWorkflowStage_(row[stageIndex]) || STAGES.PRE_APPLICATION_REVIEW;
    const decision = normalizeUpper_(row[decisionIndex]) || PREAPP_DECISIONS.PENDING;
    const latestAdminReview = latestAdminReviewMap[applicantId] || null;
    const latestAdminOverride = latestAdminOverrideMap[applicantId] || null;
    const adminOverrideApplied =
      stage === STAGES.PRE_APPLICATION_REVIEW &&
      latestAdminOverride &&
      decision === latestAdminOverride.decision;
    const adminReturnContext =
      latestAdminReview && latestAdminReview.decision === "RETURNED_TO_REVIEWER"
        ? extractAdminReviewContext_(latestAdminReview.notes)
        : "";

    const returnedToReviewer =
      latestAdminReview &&
      latestAdminReview.decision === "RETURNED_TO_REVIEWER" &&
      (
        (stage === STAGES.PRE_APPLICATION_REVIEW &&
         decision === PREAPP_DECISIONS.PENDING &&
         adminReturnContext === "PRE_APPLICATION") ||
        (stage === STAGES.INVITED &&
         !normalizeUpper_(row[gibbonStatusIndex]) &&
         adminReturnContext === "GIBBON_APPLICATION")
      );

    result.applicants.push({
      applicantId,
      fullName: row[nameIndex] || "",
      email: row[emailIndex] || "",
      appliedGrade: row[gradeIndex] || "",
      entryExamGrade: row[entryExamGradeIndex] || "",
      currentStage: stage,
      preApplicationDecision: decision,
      reviewBatch: normalizeUpper_(row[batchIndex]),
      uniqueCode: (row[codeIndex] || "").toString().trim(),
      invitationSentAt: formatDateForWeb_(row[invitationSentIndex]),
      invitationQueueStatus: applicationInvitationQueueMap[applicantId] || "",
      gibbonApplicationStatus: normalizeUpper_(row[gibbonStatusIndex]),
      returnedToReviewer: Boolean(returnedToReviewer),
      adminReturnContext,
      adminOverridden: Boolean(adminOverrideApplied),
      adminOverrideDecision: adminOverrideApplied ? latestAdminOverride.decision : "",
      examGroup: row[examGroupIndex] || "",
      examGroupName:
        examGroupMap[(row[examGroupIndex] || "").toString().trim()]
          ? examGroupMap[(row[examGroupIndex] || "").toString().trim()].groupName
          : "",
      examDate:
        examGroupMap[(row[examGroupIndex] || "").toString().trim()]
          ? examGroupMap[(row[examGroupIndex] || "").toString().trim()].examDate
          : "",
      examStartTime:
        examGroupMap[(row[examGroupIndex] || "").toString().trim()]
          ? examGroupMap[(row[examGroupIndex] || "").toString().trim()].startTime
          : "",
      examResult: normalizeUpper_(row[examResultIndex]),
      interviewGroup: row[interviewGroupIndex] || "",
      interviewResult: normalizeUpper_(row[interviewResultIndex]),
      finalDecision: normalizeUpper_(row[finalDecisionIndex])
    });

    result.stageCounts[stage] = (result.stageCounts[stage] || 0) + 1;

    if (stage === STAGES.PRE_APPLICATION_REVIEW && decision === PREAPP_DECISIONS.PENDING) {
      result.pendingReview++;
    }
  });

  result.totalAssigned = result.applicants.length;
  result.reviewed = result.applicants.filter(
    applicant => applicant.preApplicationDecision !== PREAPP_DECISIONS.PENDING
  ).length;

  return result;
  });
}


function findInvitedApplicantByCode(code) {
  const user = requireRole_("REVIEWER");
  const normalizedCode = normalizeUniqueCode_(code);

  if (!normalizedCode) {
    throw new Error("Paste the full unique code from Gibbon.");
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);

  if (applicantsSheet.getLastRow() < 2) {
    throw new Error("No matching invited applicant was found in your assigned applications.");
  }

  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const count = applicantsSheet.getLastRow() - 1;
  const reviewerIndex = requireHeaderIndex_(headerInfo, "Assigned Reviewer");
  const stageIndex = requireHeaderIndex_(headerInfo, "Current Stage");
  const codeIndex = requireHeaderIndex_(headerInfo, "Unique Code");
  const reviewers = applicantsSheet.getRange(2, reviewerIndex + 1, count, 1).getDisplayValues().flat();
  const stages = applicantsSheet.getRange(2, stageIndex + 1, count, 1).getDisplayValues().flat();
  const codes = applicantsSheet.getRange(2, codeIndex + 1, count, 1).getDisplayValues().flat();

  for (let i = 0; i < count; i++) {
    if (normalizeEmail_(reviewers[i]) !== user.email) continue;
    if (normalizeWorkflowStage_(stages[i]) !== STAGES.INVITED) continue;
    if (normalizeUniqueCode_(codes[i]) !== normalizedCode) continue;

    const row = applicantsSheet.getRange(i + 2, 1, 1, headerInfo.headers.length).getValues()[0];
    const idIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
    const nameIndex = requireHeaderIndex_(headerInfo, "Full Name");
    const emailIndex = requireHeaderIndex_(headerInfo, "Email");
    const gradeIndex = requireHeaderIndex_(headerInfo, "Applied Grade");
    const entryExamGradeIndex = requireHeaderIndex_(headerInfo, "Entry Exam Grade");
    const batchIndex = requireHeaderIndex_(headerInfo, "Review Batch");
    const gibbonStatusIndex = requireHeaderIndex_(headerInfo, "Gibbon Application Status");
    const gibbonStatus = normalizeUpper_(row[gibbonStatusIndex]);
    const applicantId = row[idIndex] || "";
    const latestAdminReview =
      getLatestReviewForApplicant_(reviewsSheet, applicantId, "ADMIN_REVIEW");

    return {
      applicantId: applicantId,
      fullName: row[nameIndex] || "",
      email: row[emailIndex] || "",
      appliedGrade: row[gradeIndex] || "",
      entryExamGrade: row[entryExamGradeIndex] || "",
      reviewBatch: normalizeUpper_(row[batchIndex]),
      uniqueCode: normalizedCode,
      gibbonApplicationStatus: gibbonStatus,
      adminReview: buildAdminReviewForWeb_(latestAdminReview),
      reviewLocked: gibbonStatus === GIBBON_STATUSES.NEEDS_REVIEW
    };
  }

  throw new Error("No matching invited applicant was found in your assigned applications.");
}


function verifyGibbonApplication(applicantId, code, notes, entryExamGrade) {
  const user = requireRole_("REVIEWER");
  const normalizedCode = normalizeUniqueCode_(code);
  const normalizedNotes = (notes || "").toString().trim();
  const normalizedExamGrade = normalizeEntryExamGrade_(entryExamGrade);

  if (!normalizedCode) {
    throw new Error("The Gibbon unique code is required.");
  }

  if (!normalizedExamGrade || !isActiveAdmissionsGrade_(normalizedExamGrade)) {
    throw new Error(`Please select an active Entry Exam Grade: ${getActiveGrades_().join(", ")}.`);
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error("The applicant is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss,normalizedExamGrade);
    selectionFenceApplicants_(ss,[applicantId]);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

    const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
    if (!applicantRow) {
      throw new Error("Applicant was not found.");
    }

    const applicant = getRowObject_(applicantsSheet, applicantRow);

    validateGibbonReviewApplicant_(
      applicantsSheet,
      applicantRow,
      applicant,
      user.email,
      normalizedCode
    );

    const previousGibbonStatus =
      normalizeUpper_(applicant["Gibbon Application Status"]);

    const now = new Date();

    updateRowFields_(applicantsSheet, applicantRow, {
      "Gibbon Application Status": GIBBON_STATUSES.VERIFIED,
      "Gibbon Code": normalizedCode,
      "Code Match": "MATCH",
      "Entry Exam Grade": normalizedExamGrade,
      "Current Stage": STAGES.ENTRY_EXAM,
      "Updated At": now
    });

    const reviewNotes = [
      normalizedNotes,
      `Entry Exam Grade: ${normalizedExamGrade}`
    ].filter(Boolean).join("\n");

    appendGibbonReview_(
      reviewsSheet,
      applicantId,
      user.email,
      GIBBON_STATUSES.VERIFIED,
      reviewNotes,
      now
    );

    appendAuditLog_(
      auditSheet,
      applicantId,
      user.email,
      "GIBBON_APPLICATION_VERIFIED",
      previousGibbonStatus || STAGES.INVITED,
      `${GIBBON_STATUSES.VERIFIED} / ${STAGES.ENTRY_EXAM}`,
      `Gibbon application verified using unique code ${normalizedCode}. Entry Exam Grade: ${normalizedExamGrade}.`
    );

    return {
      success: true,
      applicantId,
      uniqueCode: normalizedCode,
      entryExamGrade: normalizedExamGrade,
      gibbonApplicationStatus: GIBBON_STATUSES.VERIFIED,
      currentStage: STAGES.ENTRY_EXAM
    };

  } finally {
    lock.releaseLock();
  }
}


function prepareGibbonActionEmailPreview(applicantId, code, reason, notes) {
  const user = requireRole_("REVIEWER");
  const normalizedCode = normalizeUniqueCode_(code);
  const reasonLabel = getGibbonActionReasonLabel_(reason);
  const normalizedNotes = (notes || "").toString().trim();

  if (!normalizedCode) {
    throw new Error("The Gibbon unique code is required.");
  }

  if (normalizeUpper_(reason) === "OTHER" && !normalizedNotes) {
    throw new Error("Please add a reviewer note when selecting Other correction required.");
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);

  const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
  if (!applicantRow) {
    throw new Error("Applicant was not found.");
  }

  const applicant = getRowObject_(applicantsSheet, applicantRow);

  validateGibbonReviewApplicant_(
    applicantsSheet,
    applicantRow,
    applicant,
    user.email,
    normalizedCode
  );

  const template = getEmailTemplate_("TPL-GIBBON-ACTION");

  const variables = {
    name: applicant["Full Name"] || "",
    applicantId: applicant["Applicant ID"] || "",
    reason: reasonLabel,
    notes: normalizedNotes
  };

  const renderedEmail = renderBilingualEmailTemplate_(template, variables);
  const subject = renderedEmail.subject;
  const htmlBody = renderedEmail.htmlBody;
  const plainBody = renderedEmail.plainBody;

  return {
    applicantId: applicant["Applicant ID"] || "",
    fullName: applicant["Full Name"] || "",
    recipientEmail: normalizeEmail_(applicant["Email"]),
    reason: reasonLabel,
    notes: normalizedNotes,
    subject,
    htmlBody,
    plainBody,
    templateId: template.templateId
  };
}


function sendGibbonActionRequired(applicantId, code, reason, notes, requestId) {
  const user = requireRole_("REVIEWER");
  if(!/^[A-Za-z0-9:_-]{8,128}$/.test(String(requestId || "")))throw new Error("A stable email request ID is required.");
  const normalizedCode = normalizeUniqueCode_(code);
  const normalizedReason = normalizeUpper_(reason);
  const reasonLabel = getGibbonActionReasonLabel_(normalizedReason);
  const normalizedNotes = (notes || "").toString().trim();

  if (!normalizedCode) {
    throw new Error("The Gibbon unique code is required.");
  }

  if (normalizedReason === "OTHER" && !normalizedNotes) {
    throw new Error("Please add a reviewer note when selecting Other correction required.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The applicant is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
    const emailLogSheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

    const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
    if (!applicantRow) {
      throw new Error("Applicant was not found.");
    }

    const applicant = getRowObject_(applicantsSheet, applicantRow);

    validateGibbonReviewApplicant_(
      applicantsSheet,
      applicantRow,
      applicant,
      user.email,
      normalizedCode
    );

    const recipientEmail = normalizeEmail_(applicant["Email"]);
    if (!recipientEmail) {
      throw new Error("Applicant email address is missing.");
    }

    const template = getEmailTemplate_("TPL-GIBBON-ACTION");

    const variables = {
      name: applicant["Full Name"] || "",
      applicantId: applicant["Applicant ID"] || "",
      reason: reasonLabel,
      notes: normalizedNotes
    };

    const renderedEmail = renderBilingualEmailTemplate_(template, variables);
    const subject = renderedEmail.subject;
    const htmlBody = renderedEmail.htmlBody;
    const plainBody = renderedEmail.plainBody;
    const systemName =
      getSetting_("SYSTEM_NAME") || "DD Classroom Admissions";

    const emailAttempt = createEmailAttempt_(
      emailLogSheet,
      applicantId,
      "GIBBON_ACTION_REQUIRED",
      template.templateId,
      recipientEmail,
      subject,
      user.email,
      JSON.stringify(["GIBBON_ACTION_REQUIRED",normalizedCode,requestId])
    );

    try {deliverEmailAttempt_(emailLogSheet,emailAttempt,recipientEmail,subject,plainBody,{htmlBody,name:systemName});}
    catch(err) {appendAuditLog_(auditSheet,applicantId,user.email,"GIBBON_ACTION_EMAIL_FAILED","",EMAIL_STATUSES.FAILED,err.message);throw err;}

    const previousGibbonStatus =
      normalizeUpper_(applicant["Gibbon Application Status"]);

    const now = emailAttempt.reconciled ? emailAttempt.sentAt : new Date();

    updateRowFields_(applicantsSheet, applicantRow, {
      "Gibbon Application Status": GIBBON_STATUSES.ACTION_REQUIRED,
      "Gibbon Code": normalizedCode,
      "Code Match": "MATCH",
      "Current Stage": STAGES.INVITED,
      "Updated At": now
    });

    const reviewNotes = [
      `Reason: ${reasonLabel}`,
      normalizedNotes ? `Note: ${normalizedNotes}` : ""
    ].filter(Boolean).join("\n");

    appendGibbonReview_(
      reviewsSheet,
      applicantId,
      user.email,
      GIBBON_STATUSES.ACTION_REQUIRED,
      reviewNotes,
      now
    );

    appendAuditLog_(
      auditSheet,
      applicantId,
      user.email,
      "GIBBON_ACTION_REQUIRED",
      previousGibbonStatus,
      GIBBON_STATUSES.ACTION_REQUIRED,
      `Applicant action requested: ${reasonLabel}. Email ${emailAttempt.emailId} sent successfully.`
    );

    return {
      success: true,
      applicantId,
      recipientEmail,
      gibbonApplicationStatus: GIBBON_STATUSES.ACTION_REQUIRED,
      currentStage: STAGES.INVITED
    };

  } finally {
    lock.releaseLock();
  }
}


function escalateGibbonApplicationToAdmin(applicantId, code, notes) {
  const user = requireRole_("REVIEWER");
  const normalizedCode = normalizeUniqueCode_(code);
  const normalizedNotes = (notes || "").toString().trim();

  if (!normalizedCode) {
    throw new Error("The Gibbon unique code is required.");
  }

  if (!normalizedNotes) {
    throw new Error("Please add notes explaining why this application needs admin review.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error("The applicant is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

    const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
    if (!applicantRow) {
      throw new Error("Applicant was not found.");
    }

    const applicant = getRowObject_(applicantsSheet, applicantRow);

    validateGibbonReviewApplicant_(
      applicantsSheet,
      applicantRow,
      applicant,
      user.email,
      normalizedCode
    );

    const previousGibbonStatus =
      normalizeUpper_(applicant["Gibbon Application Status"]);

    const now = new Date();

    updateRowFields_(applicantsSheet, applicantRow, {
      "Gibbon Application Status": GIBBON_STATUSES.NEEDS_REVIEW,
      "Gibbon Code": normalizedCode,
      "Code Match": "MATCH",
      "Current Stage": STAGES.INVITED,
      "Updated At": now
    });

    appendGibbonReview_(
      reviewsSheet,
      applicantId,
      user.email,
      GIBBON_STATUSES.NEEDS_REVIEW,
      normalizedNotes,
      now
    );

    appendAuditLog_(
      auditSheet,
      applicantId,
      user.email,
      "GIBBON_NEEDS_ADMIN_REVIEW",
      previousGibbonStatus,
      GIBBON_STATUSES.NEEDS_REVIEW,
      normalizedNotes
    );

    return {
      success: true,
      applicantId,
      gibbonApplicationStatus: GIBBON_STATUSES.NEEDS_REVIEW,
      currentStage: STAGES.INVITED
    };

  } finally {
    lock.releaseLock();
  }
}


function validateGibbonReviewApplicant_(
  applicantsSheet,
  applicantRow,
  applicant,
  reviewerEmail,
  normalizedCode
) {
  if (normalizeEmail_(applicant["Assigned Reviewer"]) !== normalizeEmail_(reviewerEmail)) {
    throw new Error("This applicant is not assigned to you.");
  }

  getActiveReviewBatchForApplicant_(
    applicantsSheet,
    applicantRow,
    reviewerEmail
  );

  if (normalizeUpper_(applicant["Current Stage"]) !== STAGES.INVITED) {
    throw new Error("This applicant is no longer in the invited stage.");
  }

  if (normalizeUpper_(applicant["Gibbon Application Status"]) === GIBBON_STATUSES.NEEDS_REVIEW) {
    throw new Error(
      "This Gibbon application is awaiting admin review. The reviewer decision is locked until an admin returns the case."
    );
  }

  const storedCode = normalizeUniqueCode_(applicant["Unique Code"]);
  if (!storedCode || storedCode !== normalizedCode) {
    throw new Error("The Gibbon code does not match this invited applicant.");
  }
}


function getGibbonActionReasonLabel_(reason) {
  const normalizedReason = normalizeUpper_(reason);

  if (!Object.prototype.hasOwnProperty.call(GIBBON_ACTION_REASONS, normalizedReason)) {
    throw new Error("Please select a valid action-required reason.");
  }

  return GIBBON_ACTION_REASONS[normalizedReason];
}


function appendGibbonReview_(
  reviewsSheet,
  applicantId,
  reviewerEmail,
  decision,
  notes,
  reviewedAt
) {
  return selectionSharedAudit_(reviewsSheet, () => {
  const reviewId = getNextSequenceId_(reviewsSheet, "Review ID", "REV-");
  const now = reviewedAt || new Date();

  appendRecordByHeaders_(reviewsSheet, {
    "Review ID": reviewId,
    "Applicant ID": applicantId,
    "Review Type": "GIBBON_APPLICATION",
    "Reviewer Email": reviewerEmail,
    "Decision": normalizeUpper_(decision),
    "Notes": (notes || "").toString().trim(),
    "Reviewed At": now,
    "Updated At": now
  });
  });
}


function buildSafeTemplateHtml_(templateBody, variables) {
  let body = (templateBody || "").toString();

  Object.keys(variables).forEach(key => {
    const safeValue = escapeHtmlForEmail_(
      variables[key] == null ? "" : String(variables[key])
    ).replace(/\r?\n/g, "<br>");

    const pattern = new RegExp(
      `{{\\s*${escapeRegExp_(key)}\\s*}}`,
      "g"
    );

    body = body.replace(pattern, safeValue);
  });

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.6;font-size:14px;">
      ${body}
    </div>
  `;
}

function renderBilingualEmailTemplate_(template, variables) {
  const englishSubject = replaceTemplateVariables_(template.subject || "", variables).trim();
  const dariSubject = replaceTemplateVariables_(template.subjectDari || "", variables).trim();
  const subject = dariSubject ? `${englishSubject} | ${dariSubject}` : englishSubject;
  const renderSection = (body, direction, language) => {
    if (!(body || "").toString().trim()) return "";
    const renderedBody = template.templateId === "TPL-INVITATION" ? buildInvitationHtml_(body, variables) : buildSafeTemplateHtml_(body, variables);
    return `<div dir="${direction}" lang="${language}" style="direction:${direction};text-align:${direction === "rtl" ? "right" : "left"};">${renderedBody}</div>`;
  };
  const englishHtml = renderSection(template.body, "ltr", "en");
  const dariHtml = renderSection(template.bodyDari, "rtl", "fa");
  const divider = dariHtml ? '<div style="border-top:1px solid #dfe3e8;margin:24px 0;"></div>' : "";
  const htmlBody = `<div style="font-family:Arial,Tahoma,sans-serif;line-height:1.6;font-size:14px;">${englishHtml}${divider}${dariHtml}</div>`;
  return { subject, englishSubject, dariSubject, htmlBody, plainBody:htmlToPlainText_(htmlBody) };
}


function getApplicantReviewData(applicantId) {
  const user = requireRole_("REVIEWER");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const responsesSheet = requireSheet_(ss, SHEETS.RESPONSES);
  const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);

  const applicantLookup = getApplicantRowDataById_(applicantsSheet, applicantId);
  if (!applicantLookup) {
    throw new Error("Applicant was not found.");
  }
  if (normalizeEmail_(applicantLookup.rowData.object["Assigned Reviewer"]) !== user.email) {
    throw new Error("This applicant is not assigned to you.");
  }
  const applicantRow = applicantLookup.row;

  const reviewData = getApplicantFormReviewData_(
    applicantsSheet,
    responsesSheet,
    applicantRow,
    applicantLookup.rowData, applicantId, user.email
  );

  const applicant = reviewData.applicant;

  const currentDecision =
    normalizeUpper_(applicant["Pre-Application Decision"]) || PREAPP_DECISIONS.PENDING;

  const currentStage =
    normalizeUpper_(applicant["Current Stage"]) || STAGES.PRE_APPLICATION_REVIEW;

  // Performance: locate this applicant's review rows once, then derive both
  // PRE_APPLICATION and ADMIN_REVIEW state from that small result set.
  const latestReviews = getLatestReviewsForApplicant_(reviewsSheet, applicantId);
  const latestPreReview = latestReviews.PRE_APPLICATION || null;
  const latestAdminReview = latestReviews.ADMIN_REVIEW || null;
  const latestAdminOverride = latestReviews.ADMIN_OVERRIDE || null;

  const adminOverrideApplied =
    currentStage === STAGES.PRE_APPLICATION_REVIEW &&
    latestAdminOverride &&
    currentDecision === latestAdminOverride.decision;

  const adminReviewForWeb = buildAdminReviewForWeb_(
    adminOverrideApplied ? latestAdminOverride : latestAdminReview
  );

  const needsAdminReview =
    currentStage === STAGES.PRE_APPLICATION_REVIEW &&
    currentDecision === PREAPP_DECISIONS.NEEDS_REVIEW;

  const adminResolvedPreApplication =
    currentStage === STAGES.PRE_APPLICATION_REVIEW &&
    latestAdminReview &&
    (
      latestAdminReview.decision === PREAPP_DECISIONS.APPROVED ||
      latestAdminReview.decision === PREAPP_DECISIONS.INELIGIBLE
    ) &&
    currentDecision === latestAdminReview.decision;

  const movedForward = currentStage !== STAGES.PRE_APPLICATION_REVIEW;
  const invitationQueueStatus =
    currentStage === STAGES.PRE_APPLICATION_REVIEW &&
    currentDecision === PREAPP_DECISIONS.APPROVED
      ? getApplicationInvitationQueueStatusForApplicant_(ss, applicantId)
      : "";
  const invitationQueuedOrProcessing =
    invitationQueueStatus === EMAIL_QUEUE_STATUSES.QUEUED ||
    invitationQueueStatus === EMAIL_QUEUE_STATUSES.PROCESSING;

  let reviewLockReason = "";
  if (invitationQueuedOrProcessing) {
    reviewLockReason =
      "This decision is locked because the application invitation is already queued for background delivery.";
  } else if (needsAdminReview) {
    reviewLockReason =
      "This pre-application is awaiting admin review. The reviewer decision is locked until an admin returns the case.";
  } else if (adminOverrideApplied) {
    reviewLockReason =
      "This pre-application decision was overridden by an admin and is read-only for reviewers.";
  } else if (adminResolvedPreApplication) {
    reviewLockReason =
      "This pre-application decision was resolved by an admin and is now read-only.";
  } else if (movedForward) {
    reviewLockReason =
      "This pre-application review is locked because the applicant has already moved to the next admissions stage.";
  }

  return {
    applicantId: applicant["Applicant ID"] || "",
    fullName: applicant["Full Name"] || "",
    email: applicant["Email"] || "",
    appliedGrade: applicant["Applied Grade"] || "",
    entryExamGrade: applicant["Entry Exam Grade"] || "",
    currentStage,
    currentDecision,
    currentNotes: latestPreReview ? latestPreReview.notes : "",
    adminReview: adminReviewForWeb,
    adminOverridden: Boolean(adminOverrideApplied),
    reviewLocked: invitationQueuedOrProcessing || needsAdminReview || adminOverrideApplied || adminResolvedPreApplication || movedForward,
    reviewLockReason,
    invitationQueueStatus,
    invitationSentAt: formatDateForWeb_(applicant["Invitation Sent At"]),
    uniqueCode: (applicant["Unique Code"] || "").toString().trim(),
    gibbonApplicationStatus: normalizeUpper_(applicant["Gibbon Application Status"]),
    reviewer: user,
    fields: reviewData.fields
  };
  }, [applicantId]);
}


function savePreApplicationReview(applicantId, decision, notes) {
  const user = requireRole_("REVIEWER");

  const normalizedDecision = normalizeUpper_(decision);
  const normalizedNotes = (notes || "").toString().trim();

  const allowedDecisions = [
    PREAPP_DECISIONS.APPROVED,
    PREAPP_DECISIONS.INELIGIBLE,
    PREAPP_DECISIONS.NEEDS_REVIEW
  ];

  if (!allowedDecisions.includes(normalizedDecision)) {
    throw new Error("Please select a valid review decision.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The application is currently being updated by another request. Please wait a moment and try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

    const applicantLookup = getApplicantRowDataById_(applicantsSheet, applicantId);
    if (!applicantLookup) {
      throw new Error("Applicant was not found.");
    }
    const applicantRow = applicantLookup.row;
    const applicantRowData = applicantLookup.rowData;
    const applicant = applicantRowData.object;

    if (normalizeEmail_(applicant["Assigned Reviewer"]) !== user.email) {
      throw new Error("This applicant is not assigned to you.");
    }

    const currentStage = normalizeUpper_(applicant["Current Stage"]);
    if (currentStage !== STAGES.PRE_APPLICATION_REVIEW) {
      throw new Error(
        "This pre-application review is locked because the applicant has already moved to the next admissions stage."
      );
    }

    const previousDecision =
      normalizeUpper_(applicant["Pre-Application Decision"]) || PREAPP_DECISIONS.PENDING;

    if (previousDecision === PREAPP_DECISIONS.APPROVED) {
      const invitationQueueStatus = getApplicationInvitationQueueStatusForApplicant_(ss, applicantId);
      if (
        invitationQueueStatus === EMAIL_QUEUE_STATUSES.QUEUED ||
        invitationQueueStatus === EMAIL_QUEUE_STATUSES.PROCESSING
      ) {
        throw new Error(
          "This decision is locked because the application invitation is already queued for background delivery."
        );
      }
    }

    if (previousDecision === PREAPP_DECISIONS.NEEDS_REVIEW) {
      throw new Error(
        "This pre-application is awaiting admin review. The reviewer decision is locked until an admin returns the case."
      );
    }

    // Only an already APPROVED/INELIGIBLE record can possibly be locked by a
    // prior admin resolution. For the normal PENDING -> reviewer decision path,
    // skip the Reviews lookup entirely.
    if (
      previousDecision === PREAPP_DECISIONS.APPROVED ||
      previousDecision === PREAPP_DECISIONS.INELIGIBLE
    ) {
      const latestAdminReview =
        getLatestReviewForApplicant_(reviewsSheet, applicantId, "ADMIN_REVIEW");

      if (
        latestAdminReview &&
        (
          latestAdminReview.decision === PREAPP_DECISIONS.APPROVED ||
          latestAdminReview.decision === PREAPP_DECISIONS.INELIGIBLE
        ) &&
        previousDecision === latestAdminReview.decision
      ) {
        throw new Error(
          "This pre-application decision was resolved by an admin and is now read-only."
        );
      }
    }

    const now = new Date();

    updateRowFieldsFromData_(applicantsSheet, applicantRow, applicantRowData, {
      "Pre-Application Decision": normalizedDecision,
      "Updated At": now
    });

    const reviewsHeaderInfo = getSheetHeaderMap_(reviewsSheet);
    const reviewId = getNextSequenceIdFromHeaderInfo_(
      reviewsSheet, reviewsHeaderInfo, "Review ID", "REV-"
    );

    appendRecordWithHeaderInfo_(reviewsSheet, reviewsHeaderInfo, {
      "Review ID": reviewId,
      "Applicant ID": applicantId,
      "Review Type": "PRE_APPLICATION",
      "Reviewer Email": user.email,
      "Decision": normalizedDecision,
      "Notes": normalizedNotes,
      "Reviewed At": now,
      "Updated At": now
    });

    appendAuditLog_(
      auditSheet,
      applicantId,
      user.email,
      "PRE_APPLICATION_REVIEW",
      previousDecision,
      normalizedDecision,
      "Pre-application review saved."
    );

    return {
      success: true,
      applicantId,
      decision: normalizedDecision,
      notes: normalizedNotes,
      reviewLocked: normalizedDecision === PREAPP_DECISIONS.NEEDS_REVIEW
    };

  } finally {
    lock.releaseLock();
  }
}


// ============================================================================
// INVITATION PREVIEW / SENDING
// ============================================================================

function prepareInvitationPreview(applicantId) {
  const user = requireRole_("REVIEWER");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error("The applicant is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);

    const applicantLookup = getApplicantRowDataById_(applicantsSheet, applicantId);
    if (!applicantLookup) {
      throw new Error("Applicant was not found.");
    }
    const applicantRow = applicantLookup.row;
    const applicantRowData = applicantLookup.rowData;
    let applicant = applicantRowData.object;

    if (normalizeEmail_(applicant["Assigned Reviewer"]) !== user.email) {
      throw new Error("This applicant is not assigned to you.");
    }

    const reviewerCode = getActiveReviewBatchFromApplicant_(
      applicant,
      user.email
    );

    const decision = normalizeUpper_(applicant["Pre-Application Decision"]);
    if (decision !== PREAPP_DECISIONS.APPROVED) {
      throw new Error(
        "The pre-application must be approved before an invitation can be prepared."
      );
    }

    const stage = normalizeUpper_(applicant["Current Stage"]);
    if (
      stage !== STAGES.PRE_APPLICATION_REVIEW &&
      stage !== STAGES.INVITED
    ) {
      throw new Error("This applicant is not currently eligible for the invitation workflow.");
    }

    let uniqueCode = (applicant["Unique Code"] || "").toString().trim();

    if (!uniqueCode) {
      uniqueCode = generateUniqueInvitationCode_(
        applicantsSheet,
        reviewerCode
      );

      const now = new Date();

      applicant = updateRowFieldsFromData_(
        applicantsSheet,
        applicantRow,
        applicantRowData,
        {
          "Unique Code": uniqueCode,
          "Updated At": now
        }
      );

      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        applicantId,
        user.email,
        "UNIQUE_CODE_GENERATED",
        "",
        uniqueCode,
        "Unique invitation code generated."
      );

      applicant["Unique Code"] = uniqueCode;
    }

    const template = getEmailTemplate_("TPL-INVITATION");

    const variables = {
      name: applicant["Full Name"] || "",
      code: uniqueCode,
      applicantId: applicant["Applicant ID"] || "",
      gibbonLink: getSetting_("GIBBON_APPLICATION_URL") || ""
    };

    const renderedEmail = renderBilingualEmailTemplate_(template, variables);
    const subject = renderedEmail.subject;
    const plainBody = renderedEmail.plainBody;
    const htmlBody = renderedEmail.htmlBody;

    return {
      applicantId: applicant["Applicant ID"] || "",
      fullName: applicant["Full Name"] || "",
      recipientEmail: applicant["Email"] || "",
      uniqueCode,
      subject,
      plainBody,
      htmlBody,
      templateId: template.templateId,
      // Invitation Sent At is written only after Gmail reports success. Using
      // the applicant row here avoids an Email Log lookup during preview.
      alreadySent: !!applicant["Invitation Sent At"],
      invitationSentAt: formatDateForWeb_(applicant["Invitation Sent At"])
    };

  } finally {
    lock.releaseLock();
  }
}


function sendApplicantInvitation(applicantId, requestId) {
  return sendApplicantInvitationInternal_(applicantId, false, requestId);
}


function resendApplicantInvitation(applicantId, requestId) {
  return sendApplicantInvitationInternal_(applicantId, true, requestId);
}


function sendApplicantInvitationInternal_(applicantId, isResend, requestId) {
  const user = requireRole_("REVIEWER");

  if (isResend && !/^[A-Za-z0-9:_-]{8,128}$/.test(String(requestId || ""))) throw new Error("A stable resend request ID is required. Refresh the interface before resending.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The applicant is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!isResend) {
      const queueStatus = getApplicationInvitationQueueStatusForApplicant_(ss, applicantId);
      if (
        queueStatus === EMAIL_QUEUE_STATUSES.QUEUED ||
        queueStatus === EMAIL_QUEUE_STATUSES.PROCESSING
      ) {
        throw new Error(
          "This invitation is already queued for background delivery. Wait for the queued email to finish instead of sending another copy."
        );
      }
    }
    return sendApplicantInvitationUnlocked_(
      ss,
      applicantId,
      Boolean(isResend),
      user.email, requestId
    );
  } finally {
    lock.releaseLock();
  }
}


/**
 * Sends the standard application invitation without acquiring another script
 * lock. This is shared by the individual reviewer action and the background
 * bulk email queue so both paths use exactly the same validation, template,
 * unique-code, Email Log, Applicant and Audit logic.
 */
function sendApplicantInvitationUnlocked_(ss, applicantId, isResend, requestedBy, deliveryRequestId) {
  if (isResend && !/^[A-Za-z0-9:_-]{8,128}$/.test(String(deliveryRequestId || ""))) throw new Error("A stable resend request ID is required. Refresh the interface before resending.");
  selectionFenceApplicants_(ss,[applicantId]);
  const actorEmail = normalizeEmail_(requestedBy);
  if (!actorEmail) throw new Error("The reviewer email is missing for this invitation request.");

  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const emailLogSheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
  const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

  const applicantLookup = getApplicantRowDataById_(applicantsSheet, applicantId);
  if (!applicantLookup) throw new Error("Applicant was not found.");

  const applicantRow = applicantLookup.row;
  const applicantRowData = applicantLookup.rowData;
  let applicant = applicantRowData.object;

  if (normalizeEmail_(applicant["Assigned Reviewer"]) !== actorEmail) {
    throw new Error("This applicant is no longer assigned to the reviewer who requested the invitation.");
  }

  const reviewerCode = getActiveReviewBatchFromApplicant_(applicant, actorEmail);
  const decision = normalizeUpper_(applicant["Pre-Application Decision"]);
  if (decision !== PREAPP_DECISIONS.APPROVED) {
    throw new Error("The pre-application must be approved before sending an invitation.");
  }

  const stage = normalizeUpper_(applicant["Current Stage"]);
  const invitationEmailHistory = getEmailHistoryForApplicantType_(
    emailLogSheet, applicantId, "INVITATION"
  );
  const latestAttempt = invitationEmailHistory.latestAttempt;
  const hasSuccessfulInvitation = invitationEmailHistory.hasSuccessful;

  if (latestAttempt && latestAttempt.status === EMAIL_STATUSES.SENDING) {
    throw new Error("An invitation send is already in progress. Please refresh before trying again.");
  }

  if (isResend) {
    if (stage !== STAGES.INVITED || !hasSuccessfulInvitation) {
      throw new Error("An invitation can only be resent after the original invitation has been sent successfully.");
    }
  } else {
    if (stage !== STAGES.PRE_APPLICATION_REVIEW) {
      if (stage === STAGES.INVITED && hasSuccessfulInvitation) {
        throw new Error("This applicant has already been invited. Use Resend Invitation if another copy is needed.");
      }
      throw new Error("This applicant is not currently eligible for an initial invitation.");
    }
    if (hasSuccessfulInvitation) {
      throw new Error("An invitation has already been successfully sent. Use Resend Invitation if another copy is needed.");
    }
  }

  let uniqueCode = (applicant["Unique Code"] || "").toString().trim();
  if (!uniqueCode) {
    if (isResend) {
      throw new Error("The existing invitation code is missing. Please contact an administrator before resending.");
    }

    uniqueCode = generateUniqueInvitationCode_(applicantsSheet, reviewerCode);
    applicant = updateRowFieldsFromData_(
      applicantsSheet,
      applicantRow,
      applicantRowData,
      { "Unique Code": uniqueCode, "Updated At": new Date() }
    );

    appendAuditLog_(
      auditSheet,
      applicantId,
      actorEmail,
      "UNIQUE_CODE_GENERATED",
      "",
      uniqueCode,
      "Unique invitation code generated."
    );
    applicant["Unique Code"] = uniqueCode;
  }

  const template = getEmailTemplate_("TPL-INVITATION");
  const variables = {
    name: applicant["Full Name"] || "",
    code: uniqueCode,
    applicantId: applicant["Applicant ID"] || "",
    gibbonLink: getSetting_("GIBBON_APPLICATION_URL") || ""
  };
  const renderedEmail = renderBilingualEmailTemplate_(template, variables);
  const subject = renderedEmail.subject;
  const plainBody = renderedEmail.plainBody;
  const htmlBody = renderedEmail.htmlBody;

  const recipientEmail = normalizeEmail_(applicant["Email"]);
  if (!recipientEmail) throw new Error("Applicant email address is missing.");

  const systemName = getSetting_("SYSTEM_NAME") || "DD Classroom Admissions";
  const emailAttempt = createEmailAttempt_(
    emailLogSheet,
    applicantId,
    "INVITATION",
    template.templateId,
    recipientEmail,
    subject,
    actorEmail,
    JSON.stringify(["INVITATION",reviewerCode,isResend ? deliveryRequestId : "INITIAL"])
  );

  try {
    deliverEmailAttempt_(emailLogSheet,emailAttempt,recipientEmail,subject,plainBody,{htmlBody,name:systemName});
  } catch (err) {
    appendAuditLog_(
      auditSheet,
      applicantId,
      actorEmail,
      isResend ? "INVITATION_RESEND_FAILED" : "INVITATION_SEND_FAILED",
      "",
      EMAIL_STATUSES.FAILED,
      err.message
    );
    throw err;
  }

  const now = emailAttempt.reconciled ? new Date(emailAttempt.sentAt) : new Date();
  updateRowFieldsFromData_(
    applicantsSheet,
    applicantRow,
    applicantRowData,
    {
      "Current Stage": STAGES.INVITED,
      "Invitation Sent At": now,
      "Updated At": now
    }
  );

  appendAuditLog_(
    auditSheet,
    applicantId,
    actorEmail,
    isResend ? "INVITATION_RESENT" : "INVITATION_SENT",
    isResend ? STAGES.INVITED : STAGES.PRE_APPLICATION_REVIEW,
    STAGES.INVITED,
    isResend
      ? `Application invitation resent successfully using the existing code ${uniqueCode}.`
      : "Application invitation sent successfully."
  );

  return {
    success: true,
    applicantId,
    recipientEmail,
    uniqueCode,
    invitationSentAt: formatDateForWeb_(now),
    resent: !!isResend
  };
}


/**
 * Reviewer-only bulk queue for initial application invitations. The feature is
 * disabled unless Super Admin explicitly enables it in System Settings.
 */
function queueApplicantInvitations(applicantIds) {
  const reviewer = requireRole_("REVIEWER");
  if (getAdmissionsConfiguration_().reviewerBulkInvitations !== "YES") {
    throw new Error("Bulk application invitations are currently disabled by Super Admin.");
  }

  const ids = [...new Set((applicantIds || [])
    .map(value => (value || "").toString().trim())
    .filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one approved applicant.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The email queue is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,applicantIds);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const queueSheet = ensureEmailQueueSchema_(ss);
    const pendingMap = getPendingEmailQueueKeyMap_(queueSheet);
    const successfulInvitationMap = getSuccessfulEmailApplicantMap_(
      requireSheet_(ss, SHEETS.EMAIL_LOG),
      "INVITATION"
    );

    const selectedSlice = getApplicantRowsByIds_(applicantsSheet, ids);
    const byId = {};
    selectedSlice.rows.forEach(entry => {
      const applicant = rowToObject_(selectedSlice.headerInfo.headers, entry.values);
      const id = (applicant["Applicant ID"] || "").toString().trim();
      if (id) byId[id] = applicant;
    });

    const queueRows = [];
    const queued = [];
    const skipped = [];
    const failed = [];
    const now = new Date();

    ids.forEach(applicantId => {
      try {
        const applicant = byId[applicantId];
        if (!applicant) throw new Error("Applicant could not be found.");
        if (normalizeEmail_(applicant["Assigned Reviewer"]) !== reviewer.email) {
          throw new Error("Applicant is not assigned to you.");
        }
        if (normalizeUpper_(applicant["Pre-Application Decision"]) !== PREAPP_DECISIONS.APPROVED) {
          throw new Error("Pre-application is not approved.");
        }
        if (normalizeUpper_(applicant["Current Stage"]) !== STAGES.PRE_APPLICATION_REVIEW) {
          throw new Error("Applicant is no longer waiting for the initial application invitation.");
        }
        if (successfulInvitationMap[applicantId] || applicant["Invitation Sent At"]) {
          skipped.push({ applicantId, message:"Invitation was already sent." });
          return;
        }

        const reviewerBatch = getActiveReviewBatchFromApplicant_(applicant, reviewer.email);
        const key = applicantId + "|APPLICATION_INVITATION|" + reviewerBatch;
        if (pendingMap[key]) {
          skipped.push({ applicantId, message:"Invitation is already queued." });
          return;
        }

        queueRows.push({
          "Queue ID": makeEmailQueueId_(),
          "Applicant ID": applicantId,
          "Email Type": "APPLICATION_INVITATION",
          "Exam Group ID": reviewerBatch,
          "Resend": "NO",
          "Requested By": reviewer.email,
          "Requested At": now,
          "Status": EMAIL_QUEUE_STATUSES.QUEUED,
          "Attempts": 0,
          "Last Attempt At": "",
          "Sent At": "",
          "Error Message": ""
        });
        pendingMap[key] = EMAIL_QUEUE_STATUSES.QUEUED;
        queued.push(applicantId);
      } catch (err) {
        failed.push({ applicantId, message: err && err.message ? err.message : String(err) });
      }
    });

    if (queueRows.length) {
      appendEmailQueueRecords_(queueSheet, queueRows);
      queued.forEach(applicantId => {
        appendAuditLog_(
          auditSheet,
          applicantId,
          reviewer.email,
          "APPLICATION_INVITATION_QUEUED",
          STAGES.PRE_APPLICATION_REVIEW,
          STAGES.PRE_APPLICATION_REVIEW,
          "Application invitation queued for background delivery."
        );
      });
    }
    const workerScheduled = queueRows.length
      ? ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS)
      : false;

    return {
      success:true,
      queued,
      skipped,
      failed,
      workerScheduled,
      remainingDailyQuota:getRemainingEmailQuotaSafe_()
    };
  } finally {
    lock.releaseLock();
  }
}


// ============================================================================
// EMAIL TEMPLATES / EMAIL LOG
// ============================================================================

function getEmailTemplate_(templateId) {
  const normalizedId = (templateId || "").toString().trim();

  // Performance: normal reviewer actions should read the cached templates
  // directly. Only run the schema/default repair path when the requested
  // template is actually missing.
  let templates = getEmailTemplates_();
  let template = templates.find(item =>
    item.templateId === normalizedId && item.active === "YES"
  );

  if (!template) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const created = ensureManagedSystemEmailTemplateRow_(ss, normalizedId);
    if (created) {
      CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
      templates = getEmailTemplates_();
      template = templates.find(item =>
        item.templateId === normalizedId && item.active === "YES"
      );
    }
  }

  if (!template) {
    throw new Error(`Active email template ${normalizedId} was not found.`);
  }

  if (!template.subject || !template.body) {
    throw new Error(
      `Email template ${normalizedId} is missing its subject or body.`
    );
  }

  return template;
}


function getEmailTemplates_() {
  return getCachedJson_(CACHE.EMAIL_TEMPLATES, () => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // Reviewer/email-delivery fast path: schema repair and bilingual default
    // maintenance belong to the Admin Email Templates workflow. Performing
    // those checks here made every cold-cache preview/send unnecessarily scan
    // all managed templates multiple times.
    const sheet = requireSheet_(ss, SHEETS.EMAIL_TEMPLATES);

    if (sheet.getLastRow() < 2) return [];

    const headerInfo = getSheetHeaderMap_(sheet);
    const data = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length)
      .getDisplayValues();

    const idIndex = requireHeaderIndex_(headerInfo, "Template ID");
    const nameIndex = requireHeaderIndex_(headerInfo, "Template Name");
    const typeIndex = requireHeaderIndex_(headerInfo, "Email Type");
    const subjectIndex = requireHeaderIndex_(headerInfo, "Subject");
    const bodyIndex = requireHeaderIndex_(headerInfo, "Body");
    const subjectDariIndex = requireHeaderIndex_(headerInfo, "Subject Dari");
    const bodyDariIndex = requireHeaderIndex_(headerInfo, "Body Dari");
    const activeIndex = requireHeaderIndex_(headerInfo, "Active");

    return data
      .filter(row => row[idIndex])
      .map(row => ({
        templateId: (row[idIndex] || "").toString().trim(),
        templateName: (row[nameIndex] || "").toString().trim(),
        emailType: normalizeUpper_(row[typeIndex]),
        subject: (row[subjectIndex] || "").toString(),
        body: (row[bodyIndex] || "").toString(),
        subjectDari: (row[subjectDariIndex] || "").toString(),
        bodyDari: (row[bodyDariIndex] || "").toString(),
        active: normalizeUpper_(row[activeIndex])
      }));
  }, CONFIG_CACHE_TTL_SECONDS);
}



function getSystemEmailTemplateDefinitions_() {
  return {
    "TPL-INVITATION": {
      templateId:"TPL-INVITATION", templateName:"Application Invitation", emailType:"INVITATION",
      variables:["name","code","applicantId","gibbonLink"],
      subject:"DD Classroom Application Invitation",
      body:["<p>Dear {{name}},</p>","<p>Your DD Classroom pre-application has been approved and you are invited to continue the application process.</p>","<p><strong>Your unique application code:</strong> {{code}}</p>","<p>Applicant ID: <strong>{{applicantId}}</strong></p>","<p><a href=\"{{gibbonLink}}\">Continue your application</a></p>","<p>Please keep your unique code safe. You will need it during the admissions process.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"دعوت‌نامه ادامه روند درخواست شمولیت DD Classroom",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>درخواست ابتدایی شما برای DD Classroom تأیید شده است و از شما دعوت می‌شود تا روند درخواست شمولیت را ادامه دهید.</p>","<p><strong>کُد یکتای درخواست شما:</strong> {{code}}</p>","<p>شناسه متقاضی: <strong>{{applicantId}}</strong></p>","<p><a href=\"{{gibbonLink}}\">ادامه درخواست</a></p>","<p>لطفاً کُد یکتای خود را محفوظ نگه دارید. در مراحل بعدی روند پذیرش به آن نیاز خواهید داشت.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-GIBBON-ACTION": {
      templateId:"TPL-GIBBON-ACTION", templateName:"Application Action Required", emailType:"GIBBON_ACTION_REQUIRED",
      variables:["name","applicantId","reason","notes"],
      subject:"Action Required – DD Classroom Application",
      body:["<p>Dear {{name}},</p>","<p>We reviewed your DD Classroom application and some information requires your attention.</p>","<p><strong>Reason:</strong> {{reason}}</p>","<p><strong>Reviewer notes:</strong><br>{{notes}}</p>","<p>Applicant ID: <strong>{{applicantId}}</strong></p>","<p>Please correct the requested information and submit the updated application.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"اقدام لازم – درخواست DD Classroom",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>درخواست شما برای DD Classroom بررسی شد و برخی معلومات نیاز به اصلاح یا توجه شما دارد.</p>","<p><strong>دلیل:</strong> {{reason}}</p>","<p><strong>یادداشت بررسی‌کننده:</strong><br>{{notes}}</p>","<p>شناسه متقاضی: <strong>{{applicantId}}</strong></p>","<p>لطفاً معلومات خواسته‌شده را اصلاح نموده و درخواست به‌روزشده را دوباره ارسال کنید.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-ENTRY-EXAM": {
      templateId:"TPL-ENTRY-EXAM", templateName:"Entry Exam Invitation", emailType:"ENTRY_EXAM",
      variables:["name","applicantId","entryExamGrade","entryExamGradeDari","examGroup","examDate","startTime","endTime","afghanistanDate","afghanistanSolarHijriDate","afghanistanSolarHijriDateDari","afghanistanStartTime","afghanistanEndTime","meetLink","quizLink","examLink","examAccessEmail"],
      subject:"DD Classroom Entry Exam Invitation – {{afghanistanDate}}",
      body:["<p>Dear {{name}},</p>","<p>You have been invited to take the DD Classroom entry exam for <strong>{{entryExamGrade}}</strong>.</p>","<p><strong>Exam group:</strong> {{examGroup}}</p>","<p><strong>Exam date (Afghanistan):</strong> {{afghanistanDate}}<br>","<strong>Hijri Shamsi:</strong> {{afghanistanSolarHijriDate}}<br>","<strong>Time (Afghanistan):</strong> {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>","<p><strong>Google Meet:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>","<p><strong>Entry Exam quiz:</strong><br><a href=\"{{quizLink}}\">Open Entry Exam Quiz</a></p>","<p>Please open the quiz while signed in with <strong>{{examAccessEmail}}</strong>.</p>","<p><strong>Important:</strong> When the quiz opens, please enter the unique application code you received earlier. Your signed-in email address and unique code will be used together to verify your exam submission.</p>","<p>Please join the Meet on time. The quiz will remain closed until the exam reviewer opens it.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"دعوت‌نامه امتحان ورودی DD Classroom – {{afghanistanSolarHijriDateDari}}",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>از شما دعوت شده است تا در امتحان ورودی DD Classroom برای <strong>{{entryExamGradeDari}}</strong> اشتراک کنید.</p>","<p><strong>گروپ امتحان:</strong> {{examGroup}}</p>","<p><strong>تاریخ امتحان به وقت افغانستان:</strong> {{afghanistanDate}}<br>","<strong>تاریخ هجری شمسی:</strong> {{afghanistanSolarHijriDateDari}}<br>","<strong>زمان به وقت افغانستان:</strong> {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>","<p><strong>گوگل میت:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>","<p><strong>فورم امتحان ورودی:</strong><br><a href=\"{{quizLink}}\">باز کردن امتحان ورودی</a></p>","<p>لطفاً فورم امتحان را با حساب <strong>{{examAccessEmail}}</strong> باز کنید.</p>","<p><strong>مهم:</strong> هنگام باز شدن امتحان، کُد یکتای درخواست خود را وارد کنید. آدرس ایمیل حساب واردشده و کُد یکتا برای تأیید پاسخ امتحان شما استفاده می‌شود.</p>","<p>لطفاً به موقع وارد جلسه گوگل میت شوید. فورم امتحان تا زمانی که بررسی‌کننده آن را باز نکند، بسته خواهد ماند.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-INTERVIEW": {
      templateId:"TPL-INTERVIEW", templateName:"Interview Invitation", emailType:"INTERVIEW",
      variables:["name","applicantId","interviewGroup","afghanistanDate","afghanistanSolarHijriDate","afghanistanSolarHijriDateDari","afghanistanStartTime","afghanistanEndTime","meetLink"],
      subject:"DD Classroom Interview Invitation – {{afghanistanDate}}",
      body:["<p>Dear {{name}},</p>","<p>You have been invited to a DD Classroom admissions interview.</p>","<p><strong>Interview group:</strong> {{interviewGroup}}</p>","<p><strong>Date (Afghanistan):</strong> {{afghanistanDate}}<br>","<strong>Hijri Shamsi:</strong> {{afghanistanSolarHijriDate}}<br>","<strong>Time (Afghanistan):</strong> {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>","<p><strong>Google Meet:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>","<p>Please join the meeting on time and use your full name when joining.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"دعوت‌نامه مصاحبه DD Classroom – {{afghanistanSolarHijriDateDari}}",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>از شما دعوت شده است تا در مصاحبه پذیرش DD Classroom اشتراک کنید.</p>","<p><strong>گروپ مصاحبه:</strong> {{interviewGroup}}</p>","<p><strong>تاریخ به وقت افغانستان:</strong> {{afghanistanDate}}<br>","<strong>تاریخ هجری شمسی:</strong> {{afghanistanSolarHijriDateDari}}<br>","<strong>زمان به وقت افغانستان:</strong> {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>","<p><strong>گوگل میت:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>","<p>لطفاً به موقع وارد جلسه شوید و هنگام ورود از نام کامل خود استفاده کنید.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-CODE-OF-CONDUCT": {
      templateId:"TPL-CODE-OF-CONDUCT", templateName:"Code of Conduct", emailType:"CODE_OF_CONDUCT",
      variables:["name","cohortName","codeOfConductFileName"],
      subject:"DD Classroom Code of Conduct – {{cohortName}}",
      body:["<p>Dear {{name}},</p>","<p>Congratulations on progressing to final enrollment for DD Classroom.</p>","<p>Your assigned cohort is <strong>{{cohortName}}</strong>.</p>","<p>The DD Classroom Code of Conduct is attached to this email.</p>","<p>Please read the attached document carefully and keep this email for your records.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"اصول رفتاری DD Classroom – {{cohortName}}",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>تبریک! شما به مرحله نهایی ثبت‌نام DD Classroom راه یافته‌اید.</p>","<p>گروپ درسی تعیین‌شده برای شما <strong>{{cohortName}}</strong> است.</p>","<p>فایل اصول رفتاری DD Classroom به این ایمیل ضمیمه شده است.</p>","<p>لطفاً سند ضمیمه را با دقت مطالعه نموده و این ایمیل را برای سوابق خود نگه دارید.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-WAITLIST-INTERVIEW": {
      templateId:"TPL-WAITLIST-INTERVIEW", templateName:"Interview Waiting List", emailType:"WAITLIST_INTERVIEW",
      variables:["name","grade","gradeDari","waitlistPosition"],
      subject:"DD Classroom Admissions – Interview Waiting List",
      body:["<p>Dear {{name}},</p>","<p>You have successfully passed the DD Classroom Entry Exam.</p>","<p>Because the number of applicants is higher than the number of available Interview places, your application has been placed on the <strong>Interview Waiting List</strong> for {{grade}}.</p>","<p>If an Interview place becomes available, the admissions team will contact you with the next steps.</p>","<p>Please keep an eye on your email. Being placed on the waiting list does not guarantee an Interview place.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"پذیرش DD Classroom – فهرست انتظار مصاحبه",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>شما امتحان ورودی DD Classroom را با موفقیت سپری کرده‌اید.</p>","<p>به دلیل بیشتر بودن تعداد متقاضیان از ظرفیت موجود مصاحبه، درخواست شما برای {{gradeDari}} در <strong>فهرست انتظار مصاحبه</strong> قرار گرفته است.</p>","<p>اگر جای مصاحبه باز شود، تیم پذیرش در مورد مراحل بعدی با شما تماس خواهد گرفت.</p>","<p>لطفاً ایمیل خود را مرتب بررسی کنید. قرار گرفتن در فهرست انتظار به معنی تضمین دعوت به مصاحبه نیست.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    },
    "TPL-WAITLIST-ENROLLMENT": {
      templateId:"TPL-WAITLIST-ENROLLMENT", templateName:"Enrollment Waiting List", emailType:"WAITLIST_ENROLLMENT",
      variables:["name","grade","gradeDari","waitlistPosition"],
      subject:"DD Classroom Admissions – Enrollment Waiting List",
      body:["<p>Dear {{name}},</p>","<p>You have successfully passed the DD Classroom admissions Interview.</p>","<p>All currently available enrollment seats for {{grade}} are occupied, so your application has been placed on the <strong>Enrollment Waiting List</strong>.</p>","<p>If a seat becomes available because another selected student withdraws, declines, or leaves, the admissions team may contact you to continue the enrollment process.</p>","<p>Please keep an eye on your email. Being placed on the waiting list does not guarantee enrollment.</p>","<p>Thank you,<br>DD Classroom Admissions Team</p>"].join(""),
      subjectDari:"پذیرش DD Classroom – فهرست انتظار ثبت‌نام",
      bodyDari:["<p>محترم/محترمه {{name}}،</p>","<p>شما مصاحبه پذیرش DD Classroom را با موفقیت سپری کرده‌اید.</p>","<p>در حال حاضر تمام ظرفیت ثبت‌نام برای {{gradeDari}} تکمیل است؛ بنابراین درخواست شما در <strong>فهرست انتظار ثبت‌نام</strong> قرار گرفته است.</p>","<p>اگر به دلیل انصراف، عدم ادامه یا ترک یکی از شاگردان منتخب یک جای خالی ایجاد شود، تیم پذیرش ممکن است برای ادامه روند ثبت‌نام با شما تماس بگیرد.</p>","<p>لطفاً ایمیل خود را مرتب بررسی کنید. قرار گرفتن در فهرست انتظار به معنی تضمین ثبت‌نام نیست.</p>","<p>با سپاس،<br>تیم پذیرش DD Classroom</p>"].join("")
    }
  };
}

function ensureEmailTemplateManagerSchema_(ss) {
  const sheet = requireSheet_(ss || SpreadsheetApp.getActiveSpreadsheet(), SHEETS.EMAIL_TEMPLATES);
  ensureHeadersOnSheet_(sheet, ["Template ID","Template Name","Email Type","Subject","Body","Subject Dari","Body Dari","Active","Created At","Updated At"]);
  return sheet;
}

function ensureManagedSystemEmailTemplateRow_(ss, templateId) {
  const id = (templateId || "").toString().trim();
  const definition = getSystemEmailTemplateDefinitions_()[id];
  if (!definition) return false;
  const sheet = ensureEmailTemplateManagerSchema_(ss || SpreadsheetApp.getActiveSpreadsheet());
  if (findRowByHeaderValue_(sheet, "Template ID", id)) return false;
  const now = new Date();
  appendRecordByHeaders_(sheet, {
    "Template ID":definition.templateId,
    "Template Name":definition.templateName,
    "Email Type":definition.emailType,
    "Subject":definition.subject,
    "Body":definition.body,
    "Subject Dari":definition.subjectDari || "",
    "Body Dari":definition.bodyDari || "",
    "Active":"YES",
    "Created At":now,
    "Updated At":now
  });
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  return true;
}

function ensureBilingualEmailTemplateDefaults_(ss) {
  const sheet = ensureEmailTemplateManagerSchema_(ss || SpreadsheetApp.getActiveSpreadsheet());
  const definitions = getSystemEmailTemplateDefinitions_();
  let changed = false;
  Object.keys(definitions).forEach(id => {
    const row = findRowByHeaderValue_(sheet, "Template ID", id);
    if (!row) return;
    const current = getRowObject_(sheet, row);
    const updates = {};
    if (!(current["Subject Dari"] || "").toString().trim()) updates["Subject Dari"] = definitions[id].subjectDari || "";
    if (!(current["Body Dari"] || "").toString().trim()) updates["Body Dari"] = definitions[id].bodyDari || "";
    if (Object.keys(updates).length) {
      updates["Updated At"] = new Date();
      updateRowFields_(sheet, row, updates);
      changed = true;
    }
  });
  if (changed) CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  return sheet;
}

function ensureCoreApplicationEmailTemplates_(ss) {
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  const definitions = getSystemEmailTemplateDefinitions_();
  ["TPL-INVITATION","TPL-GIBBON-ACTION"].forEach(id => {
    if (findRowByHeaderValue_(sheet, "Template ID", id)) return;
    const d = definitions[id];
    const now = new Date();
    appendRecordByHeaders_(sheet, {
      "Template ID":d.templateId,
      "Template Name":d.templateName,
      "Email Type":d.emailType,
      "Subject":d.subject,
      "Body":d.body,
      "Active":"YES",
      "Created At":now,
      "Updated At":now
    });
  });
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
}

function ensureAllManagedEmailTemplates_(ss) {
  ensureCoreApplicationEmailTemplates_(ss);
  ensureEntryExamTemplate_(ss);
  ensureInterviewEmailTemplates_(ss);
  ensureBilingualEmailTemplateDefaults_(ss);
}

function managedEmailTemplateUpdatedTimestamp_(rowObject) {
  const value = rowObject && rowObject["Updated At"];
  if (value instanceof Date && !isNaN(value.getTime())) return value.getTime();
  const parsed = Date.parse((value || "").toString());
  return Number.isFinite(parsed) ? parsed : 0;
}

function managedSystemTemplateCustomizationScore_(rowObject, definition) {
  if (!rowObject || !definition) return 0;
  const subject = (rowObject["Subject"] || "").toString().trim();
  const body = (rowObject["Body"] || "").toString().trim();
  const subjectDari = (rowObject["Subject Dari"] || "").toString().trim();
  const bodyDari = (rowObject["Body Dari"] || "").toString().trim();
  const englishChanged = subject !== (definition.subject || "").toString().trim() || body !== (definition.body || "").toString().trim();
  const dariChanged = Boolean(subjectDari || bodyDari) && (
    subjectDari !== (definition.subjectDari || "").toString().trim() ||
    bodyDari !== (definition.bodyDari || "").toString().trim()
  );
  return (englishChanged ? 2 : 0) + (dariChanged ? 1 : 0);
}

function managedEmailTemplateContentSignature_(rowObject) {
  return [
    rowObject && rowObject["Template Name"],
    rowObject && rowObject["Email Type"],
    rowObject && rowObject["Subject"],
    rowObject && rowObject["Body"],
    rowObject && rowObject["Subject Dari"],
    rowObject && rowObject["Body Dari"],
    normalizeUpper_(rowObject && rowObject["Active"]) === "NO" ? "NO" : "YES"
  ].map(value => (value || "").toString().trim()).join("\u241F");
}

function managedSystemTemplateIsBuiltInDefault_(rowObject, definition) {
  if (!rowObject || !definition) return false;
  const subject = (rowObject["Subject"] || "").toString().trim();
  const body = (rowObject["Body"] || "").toString().trim();
  const subjectDari = (rowObject["Subject Dari"] || "").toString().trim();
  const bodyDari = (rowObject["Body Dari"] || "").toString().trim();
  const englishDefault = subject === (definition.subject || "").toString().trim() && body === (definition.body || "").toString().trim();
  const dariDefaultOrLegacyBlank = (!subjectDari && !bodyDari) || (
    subjectDari === (definition.subjectDari || "").toString().trim() &&
    bodyDari === (definition.bodyDari || "").toString().trim()
  );
  return englishDefault && dariDefaultOrLegacyBlank;
}

/**
 * Repairs legacy duplicate rows for fixed System Workflow template IDs.
 * Identical duplicates are removed. A duplicate containing different wording
 * is preserved as an inactive custom "Recovered Copy" so user edits are not lost.
 */
function reconcileDuplicateSystemEmailTemplateRows_(ss) {
  const spreadsheet = ss || SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureEmailTemplateManagerSchema_(spreadsheet);
  return selectionSharedAudit_(sheet, () => {
  const definitions = getSystemEmailTemplateDefinitions_();
  if (sheet.getLastRow() < 3) return { repaired:0, recovered:0, removed:0 };

  const h = getSheetHeaderMap_(sheet);
  const idIndex = requireHeaderIndex_(h, "Template ID");
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const groups = {};
  rows.forEach((values, offset) => {
    const id = (values[idIndex] || "").toString().trim();
    if (!definitions[id]) return;
    if (!groups[id]) groups[id] = [];
    const rowNumber = offset + 2;
    groups[id].push({ rowNumber, object:getRowObject_(sheet, rowNumber) });
  });

  const deleteRows = [];
  let recovered = 0;
  let removed = 0;
  let repaired = 0;

  Object.keys(groups).forEach(id => {
    const entries = groups[id];
    if (entries.length < 2) return;
    const definition = definitions[id];
    entries.sort((a, b) => {
      const customDiff = managedSystemTemplateCustomizationScore_(b.object, definition) - managedSystemTemplateCustomizationScore_(a.object, definition);
      if (customDiff) return customDiff;
      const activeDiff = (normalizeUpper_(b.object["Active"]) === "YES" ? 1 : 0) - (normalizeUpper_(a.object["Active"]) === "YES" ? 1 : 0);
      if (activeDiff) return activeDiff;
      const updatedDiff = managedEmailTemplateUpdatedTimestamp_(b.object) - managedEmailTemplateUpdatedTimestamp_(a.object);
      if (updatedDiff) return updatedDiff;
      return a.rowNumber - b.rowNumber;
    });

    const canonical = entries[0];
    const canonicalSignature = managedEmailTemplateContentSignature_(canonical.object);
    entries.slice(1).forEach(extra => {
      const extraSignature = managedEmailTemplateContentSignature_(extra.object);
      if (extraSignature === canonicalSignature || managedSystemTemplateIsBuiltInDefault_(extra.object, definition)) {
        deleteRows.push(extra.rowNumber);
        removed++;
        return;
      }

      const newId = getNextSequenceId_(sheet, "Template ID", "TPL-CUSTOM-");
      const originalName = (extra.object["Template Name"] || definition.templateName || id).toString().trim();
      updateRowFields_(sheet, extra.rowNumber, {
        "Template ID":newId,
        "Template Name":`${originalName} (Recovered Copy)`,
        "Email Type":normalizeManagedEmailType_(extra.object["Email Type"] || definition.emailType),
        "Active":"NO",
        "Updated At":new Date()
      });
      recovered++;
    });
    repaired++;
  });

  deleteRows.sort((a,b) => b-a).forEach(rowNumber => sheet.deleteRow(rowNumber));
  if (repaired) {
    CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
    try {
      appendAuditLog_(
        requireSheet_(spreadsheet, SHEETS.AUDIT_LOG),
        "",
        getCurrentUserEmail_ ? getCurrentUserEmail_() : "SYSTEM",
        "EMAIL_TEMPLATE_DUPLICATES_RECONCILED",
        "",
        `${repaired} system template ID(s) repaired`,
        `${removed} identical duplicate row(s) removed; ${recovered} differing duplicate row(s) preserved as inactive custom recovered copies.`
      );
    } catch (err) {
      console.warn(`Could not write duplicate template reconciliation audit: ${err && err.message ? err.message : err}`);
    }
  }
  return { repaired, recovered, removed };
  });
}

function getEmailTemplateManagerRows_(ss) {
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  if (sheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow()-1, h.headers.length).getValues();
  const idx = name => requireHeaderIndex_(h, name);
  const defs = getSystemEmailTemplateDefinitions_();
  return rows.map((row, i) => {
    const id = (row[idx("Template ID")] || "").toString().trim();
    if (!id) return null;
    const definition = defs[id] || null;
    return {
      row:i+2,
      templateId:id,
      templateName:(row[idx("Template Name")] || "").toString().trim(),
      emailType:normalizeUpper_(row[idx("Email Type")]),
      subject:(row[idx("Subject")] || "").toString(),
      body:(row[idx("Body")] || "").toString(),
      subjectDari:(row[idx("Subject Dari")] || "").toString(),
      bodyDari:(row[idx("Body Dari")] || "").toString(),
      active:normalizeUpper_(row[idx("Active")]) === "NO" ? "NO" : "YES",
      createdAt:formatDateForWeb_(row[idx("Created At")]),
      updatedAt:formatDateForWeb_(row[idx("Updated At")]),
      systemTemplate:Boolean(definition),
      variables:definition ? definition.variables.slice() : getGenericEmailTemplateVariables_(),
      defaultAvailable:Boolean(definition)
    };
  }).filter(Boolean).sort((a,b) => {
    if (a.systemTemplate !== b.systemTemplate) return a.systemTemplate ? -1 : 1;
    return (a.templateName || a.templateId).localeCompare(b.templateName || b.templateId);
  });
}

function getGenericEmailTemplateVariables_() {
  return ["name","applicantId","grade","gradeDari","code","gibbonLink","reason","notes","entryExamGrade","entryExamGradeDari","examGroup","interviewGroup","afghanistanDate","afghanistanSolarHijriDate","afghanistanSolarHijriDateDari","afghanistanStartTime","afghanistanEndTime","meetLink","quizLink","examAccessEmail","cohortName","waitlistPosition","codeOfConductFileName"];
}

function getEmailTemplateSampleVariables_(templateId, emailType, subject, body) {
  const sample = {
    name:"Sample Student",
    applicantId:"DD27-00001",
    grade:"Grade 7",
    gradeDari:"صنف ۷",
    code:"R01ABCD12",
    gibbonLink:"https://example.org/application",
    reason:"Information does not match",
    notes:"Please review the highlighted information and submit the correction.",
    entryExamGrade:"Grade 7",
    entryExamGradeDari:"صنف ۷",
    examGroup:"Grade 7 – Entry Exam Group A",
    examDate:"September 20, 2026",
    startTime:"9:00 AM",
    endTime:"10:00 AM",
    afghanistanDate:"September 20, 2026",
    afghanistanSolarHijriDate:"29 Sunbula 1405",
    afghanistanSolarHijriDateDari:"۲۹ سنبله ۱۴۰۵",
    afghanistanStartTime:"7:30 PM",
    afghanistanEndTime:"8:30 PM",
    meetLink:"https://meet.google.com/abc-defg-hij",
    quizLink:"https://docs.google.com/forms/d/e/example/viewform",
    examLink:"https://meet.google.com/abc-defg-hij",
    examAccessEmail:"student@example.com",
    interviewGroup:"Grade 7 – Interview Group A",
    cohortName:"Grade 7A",
    waitlistPosition:"3",
    codeOfConductFileName:"DD Classroom Code of Conduct.pdf"
  };
  const text = `${subject || ""}\n${body || ""}`;
  const re = /{{\s*([A-Za-z0-9_]+)\s*}}/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (!Object.prototype.hasOwnProperty.call(sample, m[1])) sample[m[1]] = `[${m[1]}]`;
  }
  return sample;
}

function getAdminEmailTemplatesData() {
  const admin = requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureAllManagedEmailTemplates_(ss);
  const duplicateRepair = reconcileDuplicateSystemEmailTemplateRows_(ss);
  ensureBilingualEmailTemplateDefaults_(ss);
  const defs = getSystemEmailTemplateDefinitions_();
  return {
    currentUser:admin.email,
    templates:getEmailTemplateManagerRows_(ss),
    systemDefinitions:Object.keys(defs).map(id => ({
      templateId:id,
      templateName:defs[id].templateName,
      emailType:defs[id].emailType,
      variables:defs[id].variables.slice()
    })),
    genericVariables:getGenericEmailTemplateVariables_(),
    duplicateRepair
  };
}

function normalizeManagedEmailType_(value) {
  const type = normalizeUpper_(value).replace(/[^A-Z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  return type || "CUSTOM";
}

function extractTemplateVariables_(text) {
  const found = [];
  const seen = {};
  const re = /{{\s*([A-Za-z0-9_]+)\s*}}/g;
  let m;
  while ((m = re.exec((text || "").toString())) !== null) {
    if (!seen[m[1]]) { seen[m[1]] = true; found.push(m[1]); }
  }
  return found;
}

function validateManagedTemplateVariables_(templateId, subject, body, subjectDari, bodyDari) {
  const definition = getSystemEmailTemplateDefinitions_()[(templateId || "").toString().trim()];
  if (!definition) return;
  const allowed = new Set(definition.variables);
  const allText = `${subject || ""}
${body || ""}
${subjectDari || ""}
${bodyDari || ""}`;
  const unknown = extractTemplateVariables_(allText).filter(name => !allowed.has(name));
  if (unknown.length) throw new Error(`Unsupported variable(s) for ${templateId}: ${unknown.map(v => `{{${v}}}`).join(", ")}. Use only the variables shown in the Email Templates editor.`);
}

function saveManagedEmailTemplate(templateData) {
  const admin = requireRole_("SUPER_ADMIN");
  const data = templateData || {};
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  return selectionSharedAudit_(sheet, () => {
  const definitions = getSystemEmailTemplateDefinitions_();
  let templateId = (data.templateId || "").toString().trim();
  const isNew = !templateId;
  if (isNew) templateId = getNextSequenceId_(sheet, "Template ID", "TPL-CUSTOM-");
  const existingRow = findRowByHeaderValue_(sheet, "Template ID", templateId);
  const definition = definitions[templateId] || null;
  if (!isNew && !existingRow) throw new Error("Email template could not be found.");

  const templateName = (data.templateName || "").toString().trim();
  const subject = (data.subject || "").toString().trim();
  const body = (data.body || "").toString().trim();
  const subjectDari = (data.subjectDari || "").toString().trim();
  const bodyDari = (data.bodyDari || "").toString().trim();
  const active = normalizeUpper_(data.active) === "NO" ? "NO" : "YES";
  const emailType = definition ? definition.emailType : normalizeManagedEmailType_(data.emailType);
  if (!templateName) throw new Error("Enter a template name.");
  if (!subject) throw new Error("Enter the English email subject.");
  if (!body) throw new Error("Enter the English email body.");
  if (definition && !subjectDari) throw new Error("Enter the Dari email subject for this System Workflow template.");
  if (definition && !bodyDari) throw new Error("Enter the Dari email body for this System Workflow template.");
  if ((subjectDari && !bodyDari) || (!subjectDari && bodyDari)) throw new Error("For Dari content, enter both the Dari subject and Dari body.");
  validateManagedTemplateVariables_(templateId, subject, body, subjectDari, bodyDari);

  const now = new Date();
  const before = existingRow ? getRowObject_(sheet, existingRow) : null;
  const values = {
    "Template ID":templateId,
    "Template Name":templateName,
    "Email Type":emailType,
    "Subject":subject,
    "Body":body,
    "Subject Dari":subjectDari,
    "Body Dari":bodyDari,
    "Active":active,
    "Updated At":now
  };
  if (existingRow) updateRowFields_(sheet, existingRow, values);
  else {
    values["Created At"] = now;
    appendRecordByHeaders_(sheet, values);
  }
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, existingRow ? "EMAIL_TEMPLATE_UPDATED" : "EMAIL_TEMPLATE_CREATED", before ? `${before["Template Name"] || templateId}; ${before["Email Type"] || ""}; ${before["Active"] || ""}` : "", `${templateName}; ${emailType}; ${active}`, templateId);
  const preview = buildManagedEmailTemplatePreview_({ templateId, emailType, subject, body, subjectDari, bodyDari });
  return { success:true, templateId, templates:getEmailTemplateManagerRows_(ss), preview };
  });
}

function duplicateManagedEmailTemplate(templateId) {
  const admin = requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  return selectionSharedAudit_(sheet, () => {
  const row = findRowByHeaderValue_(sheet, "Template ID", (templateId || "").toString().trim());
  if (!row) throw new Error("Email template could not be found.");
  const source = getRowObject_(sheet, row);
  const newId = getNextSequenceId_(sheet, "Template ID", "TPL-CUSTOM-");
  const now = new Date();
  appendRecordByHeaders_(sheet, {
    "Template ID":newId,
    "Template Name":`${(source["Template Name"] || templateId).toString().trim()} Copy`,
    "Email Type":normalizeManagedEmailType_(source["Email Type"]),
    "Subject":source["Subject"] || "",
    "Body":source["Body"] || "",
    "Subject Dari":source["Subject Dari"] || "",
    "Body Dari":source["Body Dari"] || "",
    "Active":"NO",
    "Created At":now,
    "Updated At":now
  });
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "EMAIL_TEMPLATE_DUPLICATED", templateId, newId, `Created custom copy of ${templateId}.`);
  return { success:true, templateId:newId, templates:getEmailTemplateManagerRows_(ss) };
  });
}

function restoreManagedEmailTemplateDefault(templateId) {
  const admin = requireRole_("SUPER_ADMIN");
  const id = (templateId || "").toString().trim();
  const definition = getSystemEmailTemplateDefinitions_()[id];
  if (!definition) throw new Error("Only System Workflow templates have a built-in default to restore.");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureAllManagedEmailTemplates_(ss);
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  const row = findRowByHeaderValue_(sheet, "Template ID", id);
  if (!row) throw new Error("Email template could not be found.");
  const before = getRowObject_(sheet, row);
  updateRowFields_(sheet, row, {
    "Template Name":definition.templateName,
    "Email Type":definition.emailType,
    "Subject":definition.subject,
    "Body":definition.body,
    "Subject Dari":definition.subjectDari || "",
    "Body Dari":definition.bodyDari || "",
    "Active":"YES",
    "Updated At":new Date()
  });
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "EMAIL_TEMPLATE_DEFAULT_RESTORED", before["Subject"] || "", definition.subject, id);
  return { success:true, templateId:id, templates:getEmailTemplateManagerRows_(ss) };
}

function deleteManagedEmailTemplate(templateId) {
  const admin = requireRole_("SUPER_ADMIN");
  const id = (templateId || "").toString().trim();
  if (getSystemEmailTemplateDefinitions_()[id]) throw new Error("System Workflow templates cannot be deleted. You may edit or deactivate them instead.");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureEmailTemplateManagerSchema_(ss);
  const row = findRowByHeaderValue_(sheet, "Template ID", id);
  if (!row) throw new Error("Email template could not be found.");
  const before = getRowObject_(sheet, row);
  sheet.deleteRow(row);
  CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "EMAIL_TEMPLATE_DELETED", id, "", before["Template Name"] || "Custom email template");
  return { success:true, templates:getEmailTemplateManagerRows_(ss) };
}

function buildManagedEmailTemplatePreview_(templateData) {
  const data = templateData || {};
  const templateId = (data.templateId || "").toString().trim();
  const subject = (data.subject || "").toString();
  const body = (data.body || "").toString();
  const subjectDari = (data.subjectDari || "").toString();
  const bodyDari = (data.bodyDari || "").toString();
  if (!subject.trim() || !body.trim()) throw new Error("Enter the English subject and body before previewing.");
  if ((subjectDari.trim() && !bodyDari.trim()) || (!subjectDari.trim() && bodyDari.trim())) throw new Error("For Dari content, enter both the Dari subject and Dari body.");
  validateManagedTemplateVariables_(templateId, subject, body, subjectDari, bodyDari);
  const variables = getEmailTemplateSampleVariables_(templateId, data.emailType, `${subject}
${subjectDari}`, `${body}
${bodyDari}`);
  const rendered = renderBilingualEmailTemplate_({templateId, subject, body, subjectDari, bodyDari}, variables);
  return { success:true, subject:rendered.subject, englishSubject:rendered.englishSubject, dariSubject:rendered.dariSubject, htmlBody:rendered.htmlBody, plainBody:rendered.plainBody, variables };
}

function previewManagedEmailTemplate(templateData) {
  requireRole_("SUPER_ADMIN");
  return buildManagedEmailTemplatePreview_(templateData);
}

function sendManagedEmailTemplateTest(templateData, recipientEmail) {
  const admin = requireRole_("SUPER_ADMIN");
  const recipient = normalizeEmail_(recipientEmail);
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) throw new Error("Enter a valid test recipient email address.");
  const preview = previewManagedEmailTemplate(templateData);
  GmailApp.sendEmail(recipient, `[TEST] ${preview.subject}`, preview.plainBody, {
    htmlBody:preview.htmlBody,
    name:getSetting_("SYSTEM_NAME") || "DD Classroom Admissions"
  });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "EMAIL_TEMPLATE_TEST_SENT", "", recipient, (templateData && templateData.templateId) || "UNSAVED_TEMPLATE");
  return { success:true, recipient, subject:`[TEST] ${preview.subject}` };
}


function createEmailAttempt_(
  sheet,
  applicantId,
  emailType,
  templateId,
  recipientEmail,
  subject,
  sentBy,
  deliveryKey
) {
  return selectionSharedAudit_(sheet, () => {
  if (deliveryKey) {
    ensureHeadersOnSheet_(sheet,["Delivery Key","Delivery Hash"]);
    const history = getHistoryRowsForApplicant_(sheet,applicantId).filter(record => normalizeUpper_(record["Email Type"]) === normalizeUpper_(emailType));
    history.forEach(record => {
      if (!record["Delivery Key"]) return; // Legacy receipts require native cutover review.
      let key;try {key=JSON.parse(record["Delivery Key"]);} catch (_) {throw new Error("Email delivery outcome is uncertain. A saved delivery identity is damaged.");}
      const digest=String(record["Delivery Hash"] || "").split(".");
      if (!Array.isArray(key) || key.length<3 || normalizeUpper_(record["Status"]) === EMAIL_STATUSES.SUCCESS && !record["Delivery Hash"] || record["Delivery Hash"] && (digest.length!==2 || digest[0]!==selectionJournalHash_([record["Delivery Key"]]) || !/^[a-f0-9]{64}$/.test(digest[1]))) throw new Error("Email delivery outcome is uncertain. A saved delivery receipt is damaged.");
    });
    const matching = history.filter(record => record["Delivery Key"] === deliveryKey);
    if (matching.length > 1) throw new Error("Email delivery outcome is uncertain. Conflicting receipts require administrator review.");
    const receipt = matching[0];
    if (receipt && normalizeUpper_(receipt["Status"]) === EMAIL_STATUSES.SUCCESS) {
      if (!receipt["Email ID"] || normalizeEmail_(receipt["Recipient Email"]) !== normalizeEmail_(recipientEmail) || receipt["Template ID"] !== templateId) throw new Error("Email delivery outcome is uncertain. The saved receipt no longer matches this request.");
      if (toTimestamp_(receipt["Sent At"]) === null) throw new Error("Email delivery outcome is uncertain. The accepted receipt is incomplete.");
      return {emailId:receipt["Email ID"],reconciled:true,deliveryKey,deliveryHash:receipt["Delivery Hash"] || "",sentAt:receipt["Sent At"]};
    }
    if(!receipt && history.some(record=>!record["Delivery Key"] && normalizeUpper_(record.Status)===EMAIL_STATUSES.SUCCESS))throw new Error("Email delivery outcome is uncertain. A legacy accepted receipt has no delivery identity; reconcile it before starting another delivery.");
    if (receipt || history.some(record => normalizeUpper_(record["Status"]) === EMAIL_STATUSES.SENDING)) throw new Error("Email delivery outcome is uncertain. Automatic delivery has stopped; an administrator must reconcile the existing attempt.");
  }
  const headerInfo = getSheetHeaderMap_(sheet);
  const emailId = getNextSequenceIdFromHeaderInfo_(
    sheet, headerInfo, "Email ID", "EML-"
  );
  const now = new Date();
  const record = {
    "Email ID": emailId,
    "Applicant ID": applicantId,
    "Email Type": normalizeUpper_(emailType),
    "Template ID": templateId,
    "Recipient Email": recipientEmail,
    "Subject": subject,
    "Sent By": sentBy,
    "Sent At": now,
    "Status": EMAIL_STATUSES.SENDING,
    "Delivery Key":deliveryKey || "",
    "Error Message": ""
  };
  const values = headerInfo.headers.map(header =>
    Object.prototype.hasOwnProperty.call(record, header) ? record[header] : ""
  );
  const row = sheet.getLastRow() + 1;

  sheet
    .getRange(row, 1, 1, headerInfo.headers.length)
    .setValues([values]);

  return {
    emailId,
    row,
    rowData: {
      headerInfo,
      values,
      object: rowToObject_(headerInfo.headers, values)
    }
  };
  });
}


function updateEmailAttemptStatus_(sheet, emailId, status, errorMessage, knownRow, rowData) {
  const row = Number(knownRow) || findRowByValue_(sheet, "Email ID", emailId);

  if (!row) {
    throw new Error(`Email Log record ${emailId} could not be found.`);
  }

  const updates = {
    "Status": normalizeUpper_(status),
    "Error Message": errorMessage || "",
    "Sent At": new Date()
  };

  if (rowData && rowData.headerInfo && Array.isArray(rowData.values)) {
    updateRowFieldsFromData_(sheet, row, rowData, updates);
    return;
  }

  updateRowFields_(sheet, row, updates);
}


function getBlockingEmailAttempt_(applicantId, emailType) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = requireSheet_(ss, SHEETS.EMAIL_LOG);

  if (sheet.getLastRow() < 2) return null;

  const headerInfo = getSheetHeaderMap_(sheet);
  const data = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length)
    .getValues();

  const applicantIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const typeIndex = requireHeaderIndex_(headerInfo, "Email Type");
  const statusIndex = requireHeaderIndex_(headerInfo, "Status");
  const emailIdIndex = requireHeaderIndex_(headerInfo, "Email ID");

  const normalizedApplicantId = (applicantId || "").toString().trim();
  const normalizedType = normalizeUpper_(emailType);

  for (let i = data.length - 1; i >= 0; i--) {
    const row = data[i];

    if ((row[applicantIndex] || "").toString().trim() !== normalizedApplicantId) {
      continue;
    }

    if (normalizeUpper_(row[typeIndex]) !== normalizedType) {
      continue;
    }

    const status = normalizeUpper_(row[statusIndex]);

    if (
      status === EMAIL_STATUSES.SUCCESS ||
      status === EMAIL_STATUSES.SENDING
    ) {
      return {
        emailId: (row[emailIdIndex] || "").toString().trim(),
        status
      };
    }
  }

  return null;
}


function replaceTemplateVariables_(text, variables) {
  let result = (text || "").toString();

  Object.keys(variables).forEach(key => {
    const pattern = new RegExp(`{{\\s*${escapeRegExp_(key)}\\s*}}`, "g");
    result = result.replace(pattern, variables[key] == null ? "" : String(variables[key]));
  });

  return result;
}


function buildInvitationHtml_(templateBody, variables) {
  let body = (templateBody || "").toString();

  const safeName = escapeHtmlForEmail_(variables.name || "");
  const safeApplicantId = escapeHtmlForEmail_(variables.applicantId || "");
  const safeGibbonLink = escapeHtmlForEmail_(variables.gibbonLink || "");
  const safeCode = escapeHtmlForEmail_(variables.code || "");

  body = body.replace(/{{\s*name\s*}}/g, safeName);
  body = body.replace(/{{\s*applicantId\s*}}/g, safeApplicantId);
  body = body.replace(/{{\s*gibbonLink\s*}}/g, safeGibbonLink);
  body = body.replace(
    /{{\s*code\s*}}/g,
    `<span style="background:#ffeb3b;padding:4px 8px;border-radius:4px;font-weight:bold;letter-spacing:1px;">${safeCode}</span>`
  );

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.6;font-size:14px;">
      ${body}
    </div>
  `;
}


function escapeHtmlForEmail_(value) {
  return (value || "")
    .toString()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


function htmlToPlainText_(html) {
  return (html || "")
    .toString()
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<li>/gi, "• ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .trim();
}


// ============================================================================
// APPLICANT HISTORY (READ ONLY)
// ============================================================================

/**
 * Returns one applicant's complete admissions history for the Admin interface.
 * History is derived from the existing permanent workflow sheets; no duplicate
 * history table is maintained.
 */
function getApplicantHistory(applicantId) {
  requireRole_("ADMIN");

  const id = (applicantId || "").toString().trim();
  if (!id) throw new Error("Applicant ID is required.");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const selectionHistoryFence=selectionFenceSnapshot_(ss,true);
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const applicantRow = findApplicantRow_(applicantsSheet, id);
  if (!applicantRow) throw new Error("Applicant could not be found.");

  const applicant = getRowObject_(applicantsSheet, applicantRow);
  const events = [];
  if (String(applicant["Applicant ID"] || "").trim().toLowerCase() !== id.toLowerCase()) throw new Error("Applicant changed during this read. Refresh and try again.");

  const addEvent = (category, title, dateValue, actor, details, status, source, recordId) => {
    const cleanDetails = Array.isArray(details)
      ? details.filter(Boolean).join("\n")
      : (details || "").toString().trim();
    const sortKey = historySortKey_(dateValue);
    events.push({
      category: category || "System",
      title: title || "Activity",
      date: historyDateText_(dateValue),
      sortKey,
      actor: (actor || "").toString().trim(),
      details: cleanDetails,
      status: (status || "").toString().trim(),
      source: source || "",
      recordId: (recordId || "").toString().trim()
    });
  };

  // The initial application submission is not guaranteed to have an Audit Log
  // row, so add it directly from the Applicant record.
  if (applicant["Submitted At"]) {
    addEvent(
      "Pre-Application",
      "Pre-Application submitted",
      applicant["Submitted At"],
      applicant["Email"] || "",
      [
        applicant["Applied Grade"] ? `Applied grade: ${applicant["Applied Grade"]}` : "",
        applicant["Email"] ? `Email: ${applicant["Email"]}` : ""
      ],
      "SUBMITTED",
      SHEETS.APPLICANTS,
      id
    );
  }

  // Reviewer/admin assignment history.
  getHistoryRowsForApplicant_(ss.getSheetByName(SHEETS.ASSIGNMENTS), id).forEach(row => {
    addEvent(
      "Pre-Application",
      "Assigned to reviewer",
      row["Assigned At"] || row["Updated At"],
      row["Assigned By"],
      [
        row["Reviewer Email"] ? `Reviewer: ${row["Reviewer Email"]}` : "",
        row["Review Batch"] ? `Reviewer code: ${row["Review Batch"]}` : "",
        row["Notes"] || ""
      ],
      row["Assignment Status"] || "ACTIVE",
      SHEETS.ASSIGNMENTS,
      row["Assignment ID"]
    );

    if (row["Unassigned At"]) {
      addEvent(
        "Pre-Application",
        "Reviewer assignment ended",
        row["Unassigned At"],
        row["Assigned By"],
        row["Reviewer Email"] ? `Reviewer: ${row["Reviewer Email"]}` : "",
        "UNASSIGNED",
        SHEETS.ASSIGNMENTS,
        row["Assignment ID"]
      );
    }
  });

  // Review decisions and reviewer/admin notes.
  getHistoryRowsForApplicant_(ss.getSheetByName(SHEETS.REVIEWS), id).forEach(row => {
    const reviewType = normalizeUpper_(row["Review Type"]);
    const decision = normalizeUpper_(row["Decision"]);
    let title = "Review decision";
    let category = "Pre-Application";
    if (reviewType === "GIBBON_APPLICATION") {
      title = "Application review: " + historyHumanizeCode_(decision || "Reviewed");
      category = "Application";
    } else if (reviewType === "ADMIN_REVIEW") {
      title = "Admin review: " + historyHumanizeCode_(decision || "Reviewed");
    } else if (reviewType === "ADMIN_OVERRIDE") {
      title = "Admin override: " + historyHumanizeCode_(decision || "Reviewed");
    } else {
      title = "Pre-Application review: " + historyHumanizeCode_(decision || "Reviewed");
    }

    addEvent(
      category,
      title,
      row["Reviewed At"] || row["Updated At"],
      row["Reviewer Email"],
      row["Notes"] || "",
      decision,
      SHEETS.REVIEWS,
      row["Review ID"]
    );
  });

  // Email delivery history. This is useful even when an email failed because
  // the Audit Log may only record the workflow action, not the delivery status.
  getHistoryRowsForApplicant_(ss.getSheetByName(SHEETS.EMAIL_LOG), id).forEach(row => {
    const emailType = normalizeUpper_(row["Email Type"]);
    const status = normalizeUpper_(row["Status"]);
    addEvent(
      "Communication",
      historyHumanizeCode_(emailType || "Email") + " email",
      row["Sent At"],
      row["Sent By"],
      [
        row["Recipient Email"] ? `Recipient: ${row["Recipient Email"]}` : "",
        row["Subject"] ? `Subject: ${row["Subject"]}` : "",
        row["Error Message"] ? `Error: ${row["Error Message"]}` : ""
      ],
      status,
      SHEETS.EMAIL_LOG,
      row["Email ID"]
    );
  });

  // Entry Exam results (including re-recorded/manual results).
  getHistoryRowsForApplicant_(ss.getSheetByName(SHEETS.EXAM_RESULTS), id).forEach(row => {
    const result = normalizeUpper_(row["Exam Result"]);
    const score = row["Exam Score"] !== "" && row["Exam Score"] != null
      ? row["Exam Score"]
      : row["Score Earned"];
    addEvent(
      "Entry Exam",
      "Entry Exam result: " + historyHumanizeCode_(result || "Pending"),
      row["Entered At"] || row["Synced At"] || row["Updated At"],
      row["Entered By"],
      [
        row["Exam Group ID"] ? `Exam group: ${row["Exam Group ID"]}` : "",
        score !== "" && score != null ? `Score: ${score}${row["Score Possible"] ? ` / ${row["Score Possible"]}` : ""}` : "",
        row["Pass Mark"] !== "" && row["Pass Mark"] != null ? `Pass mark: ${row["Pass Mark"]}` : "",
        row["Verification Status"] ? `Verification: ${row["Verification Status"]}` : "",
        row["Notes"] || ""
      ],
      result,
      SHEETS.EXAM_RESULTS,
      row["Exam Result ID"]
    );
  });

  // Interview selection / lottery history.
  getHistoryRowsForApplicant_(ss.getSheetByName(SHEETS.INTERVIEW_SELECTION_RESULTS), id).forEach(row => {
    if (!selectionFenceHistoryRow_(selectionHistoryFence,SHEETS.INTERVIEW_SELECTION_RESULTS,row)) return;
    const status = normalizeUpper_(row["Selection Status"]);
    const method = normalizeUpper_(row["Selection Method"]);
    addEvent(
      "Interview Selection",
      "Interview selection: " + historyHumanizeCode_(status || "Pending"),
      row["Created At"] || row["Updated At"],
      "",
      [
        method ? `Method: ${historyHumanizeCode_(method)}` : "",
        row["Exam Score"] !== "" && row["Exam Score"] != null ? `Exam score: ${row["Exam Score"]}` : "",
        row["Rank"] !== "" && row["Rank"] != null ? `Rank: ${row["Rank"]}` : "",
        row["Lottery Order"] !== "" && row["Lottery Order"] != null ? `Lottery order: ${row["Lottery Order"]}` : "",
        row["Draw ID"] ? `Draw: ${row["Draw ID"]}` : ""
      ],
      status,
      SHEETS.INTERVIEW_SELECTION_RESULTS,
      row["Selection Result ID"]
    );

    if (row["Promoted At"]) {
      addEvent(
        "Interview Selection",
        "Promoted from Interview Waiting List",
        row["Promoted At"],
        "",
        row["Draw ID"] ? `Draw: ${row["Draw ID"]}` : "",
        "PROMOTED",
        SHEETS.INTERVIEW_SELECTION_RESULTS,
        row["Selection Result ID"]
      );
    }
  });

  // Interview attendance, score, notes, follow-up and result.
  getHistoryRowsForApplicant_(ss.getSheetByName(SHEETS.INTERVIEW_RECORDS), id).forEach(row => {
    const result = normalizeUpper_(row["Interview Result"]);
    const attendance = normalizeUpper_(row["Attendance"]);
    addEvent(
      "Interview",
      "Interview result: " + historyHumanizeCode_(result || "Pending"),
      row["Entered At"] || row["Updated At"],
      row["Entered By"],
      [
        row["Interview Group ID"] ? `Interview group: ${row["Interview Group ID"]}` : "",
        attendance ? `Attendance: ${historyHumanizeCode_(attendance)}` : "",
        row["Score"] !== "" && row["Score"] != null ? `Score: ${row["Score"]}` : "",
        normalizeUpper_(row["Follow-up Required"]) === "YES" ? "Follow-up required" : "",
        row["Interviewer Notes"] ? `Notes: ${row["Interviewer Notes"]}` : ""
      ],
      result,
      SHEETS.INTERVIEW_RECORDS,
      row["Interview Record ID"]
    );
  });

  // Waiting-list history can have several meaningful timestamps in one record.
  getHistoryRowsForApplicant_(ss.getSheetByName(SHEETS.WAITING_LIST), id).forEach(row => {
    if (!selectionFenceHistoryRow_(selectionHistoryFence,SHEETS.WAITING_LIST,row)) return;
    const waitlistType = normalizeUpper_(row["Waitlist Type"]);
    const typeLabel = waitlistType === "ENROLLMENT" ? "Enrollment" : "Interview";
    const position = row["Position"] !== "" && row["Position"] != null ? row["Position"] : "";

    if (row["Entered At"]) {
      addEvent(
        typeLabel === "Enrollment" ? "Final Enrollment" : "Interview Selection",
        `Added to ${typeLabel} Waiting List`,
        row["Entered At"],
        "",
        [
          position !== "" ? `Position: ${position}` : "",
          row["Source ID"] ? `Source: ${row["Source ID"]}` : ""
        ],
        row["Status"] || "ACTIVE",
        SHEETS.WAITING_LIST,
        row["Waitlist Record ID"]
      );
    }

    if (row["Email Sent At"]) {
      addEvent(
        "Communication",
        `${typeLabel} Waiting List email sent`,
        row["Email Sent At"],
        "",
        position !== "" ? `Position: ${position}` : "",
        "SENT",
        SHEETS.WAITING_LIST,
        row["Waitlist Record ID"]
      );
    }

    if (row["Promoted At"]) {
      addEvent(
        typeLabel === "Enrollment" ? "Final Enrollment" : "Interview Selection",
        `Promoted from ${typeLabel} Waiting List`,
        row["Promoted At"],
        "",
        position !== "" ? `Previous position: ${position}` : "",
        "PROMOTED",
        SHEETS.WAITING_LIST,
        row["Waitlist Record ID"]
      );
    }

    if (row["Exited At"]) {
      addEvent(
        typeLabel === "Enrollment" ? "Final Enrollment" : "Interview Selection",
        `Exited ${typeLabel} Waiting List`,
        row["Exited At"],
        "",
        row["Exit Reason"] || "",
        "EXITED",
        SHEETS.WAITING_LIST,
        row["Waitlist Record ID"]
      );
    }
  });

  // Audit Log fills in workflow events that do not have their own permanent
  // record (group changes, cohort assignment, Moodle export, seat release, etc.).
  const structuredAuditActions = new Set([
    "ASSIGNED",
    "PRE_APPLICATION_REVIEW",
    "GIBBON_ACTION_REQUIRED",
    "GIBBON_NEEDS_ADMIN_REVIEW",
    "ADMIN_REVIEW_RESOLVED",
    "ADMIN_PRE_APPLICATION_OVERRIDE",
    "ENTRY_EXAM_RESULT_RECORDED",
    "INTERVIEW_RECORD_SAVED",
    "ENROLLMENT_WAITLIST_ADDED",
    "ENROLLMENT_WAITLIST_PROMOTED",
    "INTERVIEW_WAITLIST_PROMOTED"
  ]);

  getHistoryRowsForApplicant_(ss.getSheetByName(SHEETS.AUDIT_LOG), id).forEach(row => {
    if (!selectionFenceHistoryRow_(selectionHistoryFence,SHEETS.AUDIT_LOG,row)) return;
    const action = normalizeUpper_(row["Action"]);
    if (!action || structuredAuditActions.has(action)) return;

    const transition = [];
    const previousValue = (row["Previous Value"] || "").toString().trim();
    const newValue = (row["New Value"] || "").toString().trim();
    if (previousValue || newValue) {
      transition.push(`Change: ${previousValue || "—"} → ${newValue || "—"}`);
    }
    if (row["Details"]) transition.push(row["Details"]);

    addEvent(
      historyCategoryForAuditAction_(action),
      historyHumanizeCode_(action),
      row["Timestamp"],
      row["User Email"],
      transition,
      "",
      SHEETS.AUDIT_LOG,
      row["Audit ID"]
    );
  });

  // Oldest-to-newest makes the modal read as an actual applicant journey.
  events.sort((a, b) => {
    if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
    return String(a.recordId || "").localeCompare(String(b.recordId || ""));
  });

  if (selectionHistoryFence.state?.claim &&
      normalizeEntryExamGrade_(applicant["Entry Exam Grade"])===selectionHistoryFence.state.claim.intent.grade &&
      [STAGES.INTERVIEW_SELECTION,STAGES.INTERVIEW].includes(normalizeWorkflowStage_(applicant["Current Stage"]))) {
    Object.assign(applicant,{"Current Stage":STAGES.INTERVIEW_SELECTION,"Interview Selection Status":"PENDING",
      "Interview Selection Method":"","Interview Group":"","Interview Result":"PENDING","Final Decision":""});
  }
  selectionFenceReadEnd_(ss,selectionHistoryFence.token,null);

  return {
    applicant: {
      applicantId: id,
      fullName: applicant["Full Name"] || "",
      email: applicant["Email"] || "",
      appliedGrade: applicant["Applied Grade"] || "",
      entryExamGrade: applicant["Entry Exam Grade"] || "",
      submittedAt: historyDateText_(applicant["Submitted At"]),
      assignedReviewer: applicant["Assigned Reviewer"] || "",
      reviewBatch: applicant["Review Batch"] || "",
      preApplicationDecision: normalizeUpper_(applicant["Pre-Application Decision"]),
      gibbonApplicationStatus: normalizeUpper_(applicant["Gibbon Application Status"]),
      currentStage: normalizeWorkflowStage_(applicant["Current Stage"]),
      uniqueCode: (applicant["Unique Code"] || "").toString().trim(),
      examGroup: applicant["Exam Group"] || "",
      examResult: normalizeUpper_(applicant["Exam Result"]),
      interviewSelectionStatus: normalizeUpper_(applicant["Interview Selection Status"]),
      interviewSelectionMethod: normalizeUpper_(applicant["Interview Selection Method"]),
      interviewGroup: applicant["Interview Group"] || "",
      interviewResult: normalizeUpper_(applicant["Interview Result"]),
      finalDecision: normalizeUpper_(applicant["Final Decision"]),
      enrollmentCohort: applicant["Enrollment Cohort"] || "",
      enrollmentSeatStatus: normalizeUpper_(applicant["Enrollment Seat Status"]),
      waitlistType: normalizeUpper_(applicant["Waitlist Type"]),
      waitlistStatus: normalizeUpper_(applicant["Waitlist Status"]),
      waitlistPosition: applicant["Waitlist Position"] || "",
      codeOfConductSentAt: historyDateText_(applicant["Code of Conduct Sent At"]),
      codeOfConductAcceptedAt: historyDateText_(applicant["Code of Conduct Accepted At"]),
      moodleExportedAt: historyDateText_(applicant["Moodle Exported At"]),
      enrollmentCompletedAt: historyDateText_(applicant["Enrollment Completed At"])
    },
    events
  };
}

function getHistoryRowsForApplicant_(sheet, applicantId) {
  if (!sheet || sheet.getLastRow() < 2) return [];

  const headerInfo = getSheetHeaderMap_(sheet);
  const applicantIndex = headerInfo.map["Applicant ID"];
  if (applicantIndex == null) return [];

  const count = sheet.getLastRow() - 1;
  const matches = sheet
    .getRange(2, applicantIndex + 1, count, 1)
    .createTextFinder((applicantId || "").toString().trim())
    .matchEntireCell(true)
    .findAll();

  if (!matches.length) return [];

  // Most applicants have only a handful of rows in each history sheet. Read
  // just those rows rather than downloading the entire log sheet.
  const numbers=matches.map(match=>match.getRow());
  const rows=readSheetRowsByNumber_(sheet,headerInfo,numbers,true);
  const records=new Map(rows.map(row=>[row.row,rowToObject_(headerInfo.headers,row.values)]));
  return numbers.map(row=>records.get(row));
}

function historySortKey_(value) {
  if (!value) return 0;
  if (Object.prototype.toString.call(value) === "[object Date]" && !isNaN(value.getTime())) {
    return value.getTime();
  }
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? 0 : parsed.getTime();
}

function historyDateText_(value) {
  if (!value) return "";
  return formatDateForWeb_(value);
}

function historyHumanizeCode_(value) {
  const text = (value || "").toString().trim();
  if (!text) return "";
  return text
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, char => char.toUpperCase())
    .replace(/\bGibbon\b/g, "Gibbon")
    .replace(/\bMoodle\b/g, "Moodle")
    .replace(/\bCsv\b/g, "CSV")
    .replace(/\bId\b/g, "ID");
}

function historyCategoryForAuditAction_(action) {
  const value = normalizeUpper_(action);
  if (value.indexOf("ENTRY_EXAM") === 0) return "Entry Exam";
  if (value.indexOf("INTERVIEW_SELECTION") === 0 || value.indexOf("INTERVIEW_WAITLIST") === 0) return "Interview Selection";
  if (value.indexOf("INTERVIEW_") === 0) return "Interview";
  if (
    value.indexOf("ENROLLMENT_") === 0 ||
    value.indexOf("FINAL_ENROLLMENT") === 0 ||
    value.indexOf("CODE_OF_CONDUCT") === 0 ||
    value.indexOf("MOODLE_") === 0
  ) return "Final Enrollment";
  if (value.indexOf("INVITATION") >= 0 || value.indexOf("EMAIL") >= 0) return "Communication";
  if (
    value.indexOf("PRE_APPLICATION") === 0 ||
    value.indexOf("GIBBON_") === 0 ||
    value.indexOf("ADMIN_REVIEW") === 0 ||
    value.indexOf("UNIQUE_CODE") === 0 ||
    value === "ASSIGNED"
  ) return "Pre-Application";
  return "System";
}

// ============================================================================
// AUDIT / HISTORY
// ============================================================================

function appendAuditLog_(
  sheet,
  applicantId,
  userEmail,
  action,
  previousValue,
  newValue,
  details
) {
  return selectionSharedAudit_(sheet, () => {
  const headerInfo = getSheetHeaderMap_(sheet);
  const auditId = getNextSequenceIdFromHeaderInfo_(
    sheet, headerInfo, "Audit ID", "AUD-"
  );

  appendRecordWithHeaderInfo_(sheet, headerInfo, {
    "Audit ID": auditId,
    "Applicant ID": applicantId,
    "User Email": userEmail,
    "Action": action,
    "Previous Value": previousValue || "",
    "New Value": newValue || "",
    "Details": details || "",
    "Timestamp": new Date()
  });
  });
}

function appendAuditLogsBatch_(sheet, entries) {
  if (!sheet || !Array.isArray(entries) || !entries.length) return 0;
  return selectionSharedAudit_(sheet, () => {
  const headerInfo = getSheetHeaderMap_(sheet);
  const nextSequence = getNextSequenceNumberFromHeaderInfo_(sheet, headerInfo, "Audit ID", "AUD-");
  const timestamp = new Date();
  const rows = entries.map((entry, index) => {
    const record = {
      "Audit ID":`AUD-${String(nextSequence + index).padStart(5, "0")}`,
      "Applicant ID":entry.applicantId || "",
      "User Email":entry.userEmail || "",
      "Action":entry.action || "",
      "Previous Value":entry.previousValue || "",
      "New Value":entry.newValue || "",
      "Details":entry.details || "",
      "Timestamp":entry.timestamp || timestamp
    };
    return headerInfo.headers.map(header =>
      Object.prototype.hasOwnProperty.call(record, header) ? record[header] : ""
    );
  });
  const records = rows.map(row=>rowToObject_(headerInfo.headers,row));
  sheet.getRange(selectionSharedAppendRow_(sheet,headerInfo,records), 1, rows.length, headerInfo.headers.length).setValues(rows);
  if (SELECTION_FENCE_MEMO_?.state?.claim) SpreadsheetApp.flush();
  return rows.length;
  });
}




// ============================================================================
// FORM FIELD MAP / SETTINGS / CACHE
// ============================================================================

function getFormFieldMap_() {
  return getCachedJson_(CACHE.FORM_FIELD_MAP, () => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = requireSheet_(ss, SHEETS.FORM_FIELD_MAP);

    if (sheet.getLastRow() < 2) {
      throw new Error("Form Field Map is empty.");
    }

    const headerInfo = getSheetHeaderMap_(sheet);
    const data = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length)
      .getDisplayValues();

    const keyIndex = requireHeaderIndex_(headerInfo, "Field Key");
    const questionIndex = requireHeaderIndex_(headerInfo, "Form Question");
    const orderIndex = requireHeaderIndex_(headerInfo, "Display Order");
    const showIndex = requireHeaderIndex_(headerInfo, "Show in Review");
    const applicantFieldIndex = requireHeaderIndex_(headerInfo, "Applicant Field");

    return data
      .filter(row => row[keyIndex])
      .map(row => ({
        key: normalizeUpper_(row[keyIndex]),
        questionPrefix: (row[questionIndex] || "").toString().trim(),
        displayOrder: Number(row[orderIndex]) || 999,
        showInReview: normalizeUpper_(row[showIndex]) === "YES",
        applicantField: (row[applicantFieldIndex] || "").toString().trim()
      }));
  }, CONFIG_CACHE_TTL_SECONDS);
}


function validateRequiredFormMappings_(fieldMap, responseHeaders, responseValues) {
  REQUIRED_FORM_FIELD_KEYS.forEach(fieldKey => {
    const mapping = fieldMap.find(field => field.key === fieldKey);

    if (!mapping) {
      throw new Error(
        `Form Field Map is missing the required field key ${fieldKey}.`
      );
    }

    if (!mapping.questionPrefix) {
      throw new Error(
        `Form Field Map entry ${fieldKey} does not have a Form Question value.`
      );
    }

    const index = findFormFieldIndex_(responseHeaders, mapping.questionPrefix);

    if (index === -1) {
      throw new Error(
        `Form mapping error: ${fieldKey} could not be matched. Update Form Field Map to match the current Google Form question.`
      );
    }

    if (responseValues && isBlank_(responseValues[index])) {
      throw new Error(
        `Required form field ${fieldKey} is blank in the submitted response.`
      );
    }
  });
}


function findFormFieldIndex_(headers, questionPrefix) {
  const prefix = (questionPrefix || "").toString().trim();

  if (!prefix) return -1;

  return headers.findIndex(header => {
    const value = (header || "").toString().trim();
    return value === prefix || value.startsWith(prefix);
  });
}


function getMappedFormValue_(headers, values, fieldMap, fieldKey) {
  const mapping = fieldMap.find(
    field => field.key === normalizeUpper_(fieldKey)
  );

  if (!mapping) return "";

  const index = findFormFieldIndex_(headers, mapping.questionPrefix);
  return index >= 0 ? values[index] : "";
}


function getSettingsMap_() {
  return getCachedJson_(CACHE.SETTINGS, () => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = requireSheet_(ss, SHEETS.SETTINGS);

    if (sheet.getLastRow() < 2) return {};

    const headerInfo = getSheetHeaderMap_(sheet);
    const data = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length)
      .getDisplayValues();

    const keyIndex = requireHeaderIndex_(headerInfo, "Setting Key");
    const valueIndex = requireHeaderIndex_(headerInfo, "Setting Value");

    const settings = {};

    data.forEach(row => {
      const key = (row[keyIndex] || "").toString().trim();
      if (!key) return;
      settings[key] = row[valueIndex] || "";
    });

    return settings;
  }, CONFIG_CACHE_TTL_SECONDS);
}


function getSetting_(key) {
  const settings = getSettingsMap_();
  return Object.prototype.hasOwnProperty.call(settings, key)
    ? settings[key]
    : "";
}


function parseJsonSetting_(key, fallbackValue) {
  const raw = (getSetting_(key) || "").toString().trim();
  if (!raw) return fallbackValue;
  try { return JSON.parse(raw); } catch (_) { return fallbackValue; }
}

function canonicalGradeList_(values) {
  const seen = {};
  return (Array.isArray(values) ? values : [])
    .map(normalizeEntryExamGrade_)
    .filter(grade => {
      if (!grade || seen[grade]) return false;
      seen[grade] = true;
      return true;
    })
    .sort((a, b) => Number(a.replace(/\D/g, "")) - Number(b.replace(/\D/g, "")));
}

function getAdmissionsConfiguration_() {
  const year = (getSetting_("ADMISSIONS_YEAR") || DEFAULT_ADMISSIONS_YEAR).toString().trim();
  const cycleId = (getSetting_("ADMISSIONS_CYCLE_ID") || `ADM-${year}`).toString().trim();
  const cycleName = (getSetting_("ADMISSIONS_CYCLE_NAME") || `${year} Admissions`).toString().trim();
  const cycleStatus = normalizeUpper_(getSetting_("ADMISSIONS_CYCLE_STATUS")) || "ACTIVE";
  const applicationsOpen = normalizeUpper_(getSetting_("APPLICATIONS_OPEN")) === "NO" ? "NO" : "YES";
  let activeGrades = canonicalGradeList_(parseJsonSetting_("ACTIVE_GRADES_JSON", DEFAULT_ACTIVE_GRADES.slice()));
  if (!activeGrades.length) activeGrades = DEFAULT_ACTIVE_GRADES.slice();

  const storedGradeConfig = parseJsonSetting_("GRADE_CONFIG_JSON", {});
  const gradeSettings = {};
  activeGrades.forEach(grade => {
    const raw = storedGradeConfig && storedGradeConfig[grade] ? storedGradeConfig[grade] : {};
    const enrollmentTarget = Math.max(1, Number(raw.enrollmentTarget) || DEFAULT_GRADE_SETTINGS.enrollmentTarget);
    const directPercent = Math.min(100, Math.max(0, Number.isFinite(Number(raw.directPercent)) ? Number(raw.directPercent) : DEFAULT_GRADE_SETTINGS.directPercent));
    let interviewInviteBufferPercent;
    if (Number.isFinite(Number(raw.interviewInviteBufferPercent))) {
      interviewInviteBufferPercent = Number(raw.interviewInviteBufferPercent);
    } else if (Number.isFinite(Number(raw.lotteryOverbookPercent))) {
      // Backward compatibility: convert the legacy "% of remaining seats" rule
      // into a much clearer total interview-invite buffer.
      const legacyOverbook = Math.max(0, Number(raw.lotteryOverbookPercent));
      const legacyInvitePercent = directPercent + ((100 - directPercent) * legacyOverbook / 100);
      interviewInviteBufferPercent = Math.max(0, legacyInvitePercent - 100);
    } else {
      interviewInviteBufferPercent = DEFAULT_GRADE_SETTINGS.interviewInviteBufferPercent;
    }
    gradeSettings[grade] = {
      enrollmentTarget,
      directPercent,
      interviewInviteBufferPercent: Math.min(300, Math.max(0, interviewInviteBufferPercent))
    };
  });

  return {
    systemVersion:SYSTEM_VERSION,
    year,
    cycleId,
    cycleName,
    cycleStatus,
    applicationsOpen,
    activeGrades,
    gradeSettings,
    systemName:(getSetting_("SYSTEM_NAME") || "DD Classroom Admissions").toString().trim(),
    admissionsContactEmail:normalizeEmail_(getSetting_("ADMISSIONS_CONTACT_EMAIL")),
    applicantIdPrefix:(getSetting_("APPLICANT_ID_PREFIX") || `DD${year.slice(-2)}`).toString().trim(),
    uniqueCodeLength:Number(getSetting_("UNIQUE_CODE_LENGTH")) || 6,
    gibbonApplicationUrl:(getSetting_("GIBBON_APPLICATION_URL") || "").toString().trim(),
    reviewerBulkInvitations:normalizeUpper_(getSetting_("REVIEWER_BULK_APPLICATION_INVITATIONS")) === "YES" ? "YES" : "NO",
    autoWaitlistEmails:normalizeUpper_(getSetting_("AUTO_WAITLIST_EMAILS")) === "NO" ? "NO" : "YES",
    defaultEntryExamPassMark:(() => { const raw = getSetting_("DEFAULT_ENTRY_EXAM_PASS_MARK"); const n = Number(raw); return raw !== "" && Number.isFinite(n) ? n : 60; })(),
    defaultExamGroupCapacity:Number(getSetting_("DEFAULT_EXAM_GROUP_CAPACITY")) || 30,
    defaultInterviewGroupCapacity:Number(getSetting_("DEFAULT_INTERVIEW_GROUP_CAPACITY")) || 10,
    schedulingTimeZone:ADMISSIONS_SCHEDULING_TIME_ZONE
  };
}

function getActiveGrades_() {
  return getAdmissionsConfiguration_().activeGrades.slice();
}

function isActiveAdmissionsGrade_(gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  return Boolean(grade && getActiveGrades_().includes(grade));
}

function getConfiguredGradeSettings_(gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return null;
  return getAdmissionsConfiguration_().gradeSettings[grade] || null;
}

function isAutoWaitlistEmailEnabled_() {
  return getAdmissionsConfiguration_().autoWaitlistEmails === "YES";
}

function validateActiveGrade_(gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  const active = getActiveGrades_();
  if (!grade || !active.includes(grade)) {
    throw new Error(`Select an active admissions grade: ${active.join(", ")}.`);
  }
  return grade;
}

function getSystemUsersForSettings_() {
  return getUsers_().map(user => ({
    email:user.email,
    fullName:user.fullName,
    role:user.role,
    active:user.active
  })).sort((a, b) => a.role.localeCompare(b.role) || a.email.localeCompare(b.email));
}

function getSystemHealthSummary_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const form = getLinkedPreApplicationFormInfo_(ss);
  let quota = -1;
  try { quota = MailApp.getRemainingDailyQuota(); } catch (_) {}
  return {
    systemVersion:SYSTEM_VERSION,
    spreadsheetName:ss.getName(),
    schedulingTimeZone:ADMISSIONS_SCHEDULING_TIME_ZONE,
    scriptTimeZone:Session.getScriptTimeZone() || "",
    calendarApiAvailable:typeof Calendar !== "undefined" && Boolean(Calendar.Events),
    emailQuotaRemaining:quota,
    preApplicationForm:form
  };
}

function backfillCurrentAdmissionsCycle_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceMaintenance_(ss, () => {
  const sheet = requireSheet_(ss, SHEETS.APPLICANTS);
  ensureHeadersOnSheet_(sheet, ["Admissions Cycle"]);
  if (sheet.getLastRow() < 2) return 0;
  const h = getSheetHeaderMap_(sheet);
  const ci = requireHeaderIndex_(h, "Admissions Cycle");
  const values = sheet.getRange(2, ci + 1, sheet.getLastRow() - 1, 1).getValues();
  const cycleId = getAdmissionsConfiguration_().cycleId;
  let changed = 0;
  values.forEach(row => { if (!(row[0] || "").toString().trim()) { row[0] = cycleId; changed++; } });
  if (changed) sheet.getRange(2, ci + 1, values.length, 1).setValues(values);
  return changed;
  });
}


function ensureUsersRoleValidation_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = requireSheet_(ss, SHEETS.USERS);
  if (sheet.getMaxRows() < 2) sheet.insertRowAfter(1);
  const h = getSheetHeaderMap_(sheet);
  const roleColumn = requireHeaderIndex_(h, "Role") + 1;
  const rows = Math.max(1, sheet.getMaxRows() - 1);
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(["SUPER_ADMIN","ADMIN","REVIEWER"], true)
    .setAllowInvalid(false)
    .setHelpText("Select SUPER_ADMIN, ADMIN, or REVIEWER.")
    .build();
  sheet.getRange(2, roleColumn, rows, 1).setDataValidation(rule);
}

function getAdminSettingsData() {
  ensureUsersRoleValidation_();
  let user = requireRole_("ADMIN");
  if (user.role !== "SUPER_ADMIN") user = ensureSuperAdminBootstrap_();
  user = requireRole_("SUPER_ADMIN");
  // Cycle backfill is a migration tool, not a read-only Settings side effect.
  return {
    currentUser:user.email,
    currentUserRole:user.role,
    configuration:getAdmissionsConfiguration_(),
    users:getSystemUsersForSettings_(),
    health:getSystemHealthSummary_(),
    codeOfConductFile:getCodeOfConductFileInfo_(),
    emailTemplates:getAdminEmailTemplatesData()
  };
}

function getGradeOperationalUsage_(ss, gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return 0;
  let count = 0;
  const applicants = ss.getSheetByName(SHEETS.APPLICANTS);
  if (applicants && applicants.getLastRow() >= 2) {
    const h = getSheetHeaderMap_(applicants);
    const rowCount = applicants.getLastRow() - 1;
    const applied = requireHeaderIndex_(h, "Applied Grade");
    const entry = requireHeaderIndex_(h, "Entry Exam Grade");
    const appliedValues = applicants.getRange(2, applied + 1, rowCount, 1).getDisplayValues().flat();
    const entryValues = applicants.getRange(2, entry + 1, rowCount, 1).getDisplayValues().flat();
    for (let i = 0; i < rowCount; i++) {
      if (normalizeEntryExamGrade_(entryValues[i]) === grade || normalizeEntryExamGrade_(appliedValues[i]) === grade) count++;
    }
  }
  [SHEETS.EXAM_GROUPS, SHEETS.INTERVIEW_SELECTION_DRAWS, SHEETS.COHORTS].forEach(name => {
    const sheet = ss.getSheetByName(name);
    if (!sheet || sheet.getLastRow() < 2) return;
    const h = getSheetHeaderMap_(sheet);
    const gradeHeader = name === SHEETS.EXAM_GROUPS ? "Exam Grade" : "Grade";
    const gi = requireHeaderIndex_(h, gradeHeader);
    const vals = sheet.getRange(2, gi + 1, sheet.getLastRow() - 1, 1).getValues().flat();
    count += vals.filter(v => normalizeEntryExamGrade_(v) === grade).length;
  });
  return count;
}

function saveAdmissionsConfiguration(payload) {
  const superAdmin = requireRole_("SUPER_ADMIN");
  const data = payload || {};
  const year = (data.year || "").toString().trim();
  if (!/^20\d{2}$/.test(year)) throw new Error("Enter a valid four-digit admissions year.");
  const cycleId = (data.cycleId || `ADM-${year}`).toString().trim();
  const cycleName = (data.cycleName || `${year} Admissions`).toString().trim();
  const cycleStatus = normalizeUpper_(data.cycleStatus);
  if (!["PREPARATION","ACTIVE","CLOSED"].includes(cycleStatus)) throw new Error("Select a valid cycle status.");
  const activeGrades = canonicalGradeList_(data.activeGrades);
  if (!activeGrades.length) throw new Error("Select at least one active grade.");

  const gradeSettings = {};
  activeGrades.forEach(grade => {
    const raw = data.gradeSettings && data.gradeSettings[grade] ? data.gradeSettings[grade] : {};
    const target = Number(raw.enrollmentTarget);
    const direct = Number(raw.directPercent);
    const buffer = Number(raw.interviewInviteBufferPercent);
    if (!Number.isInteger(target) || target < 1) throw new Error(`${grade}: enrollment target must be a whole number greater than zero.`);
    if (!Number.isFinite(direct) || direct < 0 || direct > 100) throw new Error(`${grade}: direct percentage must be between 0 and 100.`);
    if (!Number.isFinite(buffer) || buffer < 0 || buffer > 300) throw new Error(`${grade}: Interview invite buffer must be between 0 and 300 percent.`);
    gradeSettings[grade] = { enrollmentTarget:target, directPercent:direct, interviewInviteBufferPercent:buffer };
  });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("System Settings are currently being updated. Please try again.");
  }
  let documentLock = null;
  let documentLocked = false;

  try {
    documentLock = LockService.getDocumentLock();
    if (documentLock) {
      if (!documentLock.tryLock(30000)) {
        throw new Error("A Pre-Application submission is currently being processed. Please try saving Settings again.");
      }
      documentLocked = true;
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss);
    if (!ss) throw new Error("Could not access the admissions spreadsheet.");
    const previous = getAdmissionsConfiguration_();
    const cycleDataSheets = [SHEETS.APPLICANTS, SHEETS.EXAM_GROUPS, SHEETS.INTERVIEW_SELECTION_DRAWS, SHEETS.INTERVIEW_GROUPS, SHEETS.COHORTS, SHEETS.WAITING_LIST];
    const cycleDataRows = cycleDataSheets.reduce((sum, name) => {
      const sheet = ss.getSheetByName(name);
      return sum + (sheet ? Math.max(0, sheet.getLastRow() - 1) : 0);
    }, 0);
    if ((cycleId !== previous.cycleId || year !== previous.year) && cycleDataRows > 0) {
      throw new Error(`The admissions year/cycle cannot be changed while ${cycleDataRows} current-cycle operational record(s) still exist. Create an archive backup and reset/clear the current cycle first.`);
    }
  const removed = previous.activeGrades.filter(grade => !activeGrades.includes(grade));
  removed.forEach(grade => {
    const usage = getGradeOperationalUsage_(ss, grade);
    if (usage > 0) throw new Error(`${grade} cannot be deactivated because ${usage} current operational record(s) still use it. Clean/reset that test data or finish the cycle first.`);
  });

  const applicantsForSeatValidation = ss.getSheetByName(SHEETS.APPLICANTS);
  if (applicantsForSeatValidation) {
    activeGrades.forEach(grade => {
      const occupied = countOccupiedEnrollmentSeatsByGrade_(applicantsForSeatValidation, grade);
      if (gradeSettings[grade].enrollmentTarget < occupied) {
        throw new Error(`${grade}: enrollment target cannot be lower than the ${occupied} seat(s) already occupied. Historical draws keep their original rules; updated rules apply only to future rounds.`);
      }
    });
  }

  const applicantIdPrefix = (data.applicantIdPrefix || `DD${year.slice(-2)}`).toString().trim();
  if (!/^[A-Za-z0-9_-]{2,16}$/.test(applicantIdPrefix)) throw new Error("Applicant ID prefix must be 2–16 letters, numbers, hyphens, or underscores.");
  const uniqueCodeLength = Number(data.uniqueCodeLength);
  if (!Number.isInteger(uniqueCodeLength) || uniqueCodeLength < 4 || uniqueCodeLength > 12) throw new Error("Unique Code length must be a whole number from 4 to 12.");
  const gibbonApplicationUrl = (data.gibbonApplicationUrl || "").toString().trim();
  if (gibbonApplicationUrl && !/^https?:\/\//i.test(gibbonApplicationUrl)) throw new Error("Gibbon Application URL must start with http:// or https://.");

  const applicantsSheetForConfig = ss.getSheetByName(SHEETS.APPLICANTS);
  const applicantRowsForConfig = applicantsSheetForConfig ? Math.max(0, applicantsSheetForConfig.getLastRow() - 1) : 0;
  if (applicantRowsForConfig > 0 && applicantIdPrefix !== previous.applicantIdPrefix) {
    throw new Error("Applicant ID Prefix cannot be changed while applicant records exist. Reset/archive the current cycle first.");
  }
  if (applicantRowsForConfig > 0 && uniqueCodeLength !== previous.uniqueCodeLength) {
    const applicantHeaders = getSheetHeaderMap_(applicantsSheetForConfig);
    const codeIndex = requireHeaderIndex_(applicantHeaders, "Unique Code");
    const issuedCodes = applicantsSheetForConfig
      .getRange(2, codeIndex + 1, applicantRowsForConfig, 1)
      .getDisplayValues()
      .flat()
      .filter(value => (value || "").toString().trim()).length;
    if (issuedCodes > 0) {
      throw new Error(`Unique Code Length cannot be changed because ${issuedCodes} applicant code(s) have already been issued. Reset/archive the current cycle first.`);
    }
  }

  const defaultPass = Number(data.defaultEntryExamPassMark);
  const defaultExamCapacity = Number(data.defaultExamGroupCapacity);
  const defaultInterviewCapacity = Number(data.defaultInterviewGroupCapacity);
  if (!Number.isFinite(defaultPass) || defaultPass < 0 || defaultPass > 100) throw new Error("Default Entry Exam pass mark must be between 0 and 100.");
  if (!Number.isInteger(defaultExamCapacity) || defaultExamCapacity < 1) throw new Error("Default Exam Group capacity must be a whole number greater than zero.");
  if (!Number.isInteger(defaultInterviewCapacity) || defaultInterviewCapacity < 1) throw new Error("Default Interview Group capacity must be a whole number greater than zero.");

  const requestedApplicationsOpen = normalizeUpper_(data.applicationsOpen) === "NO" ? "NO" : "YES";
  const settings = {
    ADMISSIONS_YEAR:year,
    ADMISSIONS_CYCLE_ID:cycleId,
    ADMISSIONS_CYCLE_NAME:cycleName,
    ADMISSIONS_CYCLE_STATUS:cycleStatus,
    APPLICATIONS_OPEN:cycleStatus === "CLOSED" ? "NO" : requestedApplicationsOpen,
    ACTIVE_GRADES_JSON:JSON.stringify(activeGrades),
    GRADE_CONFIG_JSON:JSON.stringify(gradeSettings),
    SYSTEM_NAME:(data.systemName || "DD Classroom Admissions").toString().trim(),
    ADMISSIONS_CONTACT_EMAIL:normalizeEmail_(data.admissionsContactEmail),
    APPLICANT_ID_PREFIX:applicantIdPrefix,
    UNIQUE_CODE_LENGTH:String(uniqueCodeLength),
    GIBBON_APPLICATION_URL:gibbonApplicationUrl,
    REVIEWER_BULK_APPLICATION_INVITATIONS:normalizeUpper_(data.reviewerBulkInvitations) === "YES" ? "YES" : "NO",
    AUTO_WAITLIST_EMAILS:normalizeUpper_(data.autoWaitlistEmails) === "NO" ? "NO" : "YES",
    DEFAULT_ENTRY_EXAM_PASS_MARK:String(defaultPass),
    DEFAULT_EXAM_GROUP_CAPACITY:String(defaultExamCapacity),
    DEFAULT_INTERVIEW_GROUP_CAPACITY:String(defaultInterviewCapacity)
  };
  Object.keys(settings).forEach(key => setSettingValue_(key, settings[key]));

  let formWarning = "";
  const formInfo = getLinkedPreApplicationFormInfo_(ss);
  if (formInfo.linked && formInfo.error) {
    formWarning = `Settings were saved, but the linked Pre-Application Form could not be inspected or synchronized: ${formInfo.error}`;
  } else if (formInfo.linked) {
    try {
      FormApp.openByUrl(formInfo.formUrl).setAcceptingResponses(settings.APPLICATIONS_OPEN === "YES");
    } catch (err) {
      formWarning = `Settings were saved, but the linked Pre-Application Form status could not be synchronized: ${err && err.message ? err.message : err}`;
    }
  }

    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", superAdmin.email, "SYSTEM_SETTINGS_UPDATED", JSON.stringify(previous), JSON.stringify(getAdmissionsConfiguration_()), `Admissions configuration updated.${formWarning ? " " + formWarning : ""}`);
    return { success:true, configuration:getAdmissionsConfiguration_(), formWarning };
  } finally {
    try {
      if (documentLocked) documentLock.releaseLock();
    } finally {
      lock.releaseLock();
    }
  }
}

function saveSystemUser(userData) {
  const superAdmin = requireRole_("SUPER_ADMIN");
  ensureUsersRoleValidation_();
  const data = userData || {};
  const email = normalizeEmail_(data.email);
  const fullName = (data.fullName || "").toString().trim();
  const role = normalizeUpper_(data.role);
  const active = normalizeUpper_(data.active) === "NO" ? "NO" : "YES";
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid user email address.");
  if (!fullName) throw new Error("Enter the user's full name.");
  if (!["SUPER_ADMIN","ADMIN","REVIEWER"].includes(role)) throw new Error("Select a valid user role.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("User permissions are currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = requireSheet_(ss, SHEETS.USERS);
    CacheService.getScriptCache().remove(CACHE.USERS);
    const row = findUserRowByEmail_(sheet, email);
    const before = row ? getRowObject_(sheet, row) : null;

    if (before && normalizeUpper_(before["Role"]) === "SUPER_ADMIN" && (role !== "SUPER_ADMIN" || active !== "YES")) {
      const activeSuperAdmins = getUsers_().filter(u => u.role === "SUPER_ADMIN" && u.active === "YES" && u.email !== email);
      if (!activeSuperAdmins.length) throw new Error("You cannot deactivate or demote the last active Super Admin.");
    }

    const now = new Date();
    if (row) {
      updateRowFields_(sheet, row, { "Full Name":fullName, "Role":role, "Active":active, "Updated At":now });
    } else {
      appendRecordByHeaders_(sheet, { "User Email":email, "Full Name":fullName, "Role":role, "Active":active, "Created At":now, "Updated At":now });
    }
    CacheService.getScriptCache().remove(CACHE.USERS);
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", superAdmin.email, row ? "SYSTEM_USER_UPDATED" : "SYSTEM_USER_CREATED", before ? `${before["Full Name"] || ""};${before["Role"] || ""};${before["Active"] || ""}` : "", `${fullName};${role};${active}`, email);
    return { success:true, users:getSystemUsersForSettings_() };
  } finally {
    lock.releaseLock();
  }
}


/**
 * "Remove Access" is intentionally not a physical sheet-row deletion. The
 * historical user identity is referenced in audits, assignments and grading.
 * Admin can remove REVIEWER access; only Super Admin can remove ADMIN access.
 */
function removeSystemUserAccess(targetEmail) {
  const actor = requireRole_("ADMIN");
  const email = normalizeEmail_(targetEmail);
  if (!email) throw new Error("Select a valid user email.");
  if (actor.email === email) throw new Error("You cannot remove your own access.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("User access is being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = requireSheet_(ss, SHEETS.USERS);
    // Invalidate cached users before checking current permissions and target.
    CacheService.getScriptCache().remove(CACHE.USERS);
    const row = findUserRowByEmail_(sheet, email);
    if (!row) throw new Error("This user no longer exists.");
    const before = getRowObject_(sheet, row);
    const role = normalizeUpper_(before["Role"]);
    if (role === "SUPER_ADMIN") throw new Error("Super Admin access must be transferred or deactivated through a separately authorized recovery procedure.");
    if (role === "ADMIN" && actor.role !== "SUPER_ADMIN") throw new Error("Only Super Admin may remove Admin access.");
    if (role !== "REVIEWER" && role !== "ADMIN") throw new Error("Unsupported user role.");
    if (normalizeUpper_(before["Active"]) === "NO") throw new Error("User access is already inactive.");

    // Do not strand operational exam/interview groups when disabling the only
    // person authorized to run the group. Admins remain emergency controllers.
    // Historical membership/audits remain intact for accountability.
    updateRowFields_(sheet, row, { "Active":"NO", "Updated At":new Date() });
    CacheService.getScriptCache().remove(CACHE.USERS);
    const warnings=[];
    if(role==="REVIEWER"){
      const groupSheet=ss.getSheetByName(SHEETS.EXAM_GROUPS);
      if(groupSheet){
        const groups=getExamGroupMap_(groupSheet);
        Object.values(groups).forEach(group=>{
          if(group.quizFormId && isAssignedExamReviewerForGroup_(group,email)){
            try {FormApp.openById(group.quizFormId).removeEditor(email);}
            catch(err){warnings.push(`${group.groupName}: ${err&&err.message?err.message:err}`);}
          }
        });
      }
    }
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", actor.email,
      "SYSTEM_USER_ACCESS_REMOVED", `${email};${role};YES`, `${email};${role};NO`,
      `Access deactivated; history retained. Quiz sharing cleanup warnings: ${warnings.join(' | ')||'none'}`);
    return {success:true,email,role,users:getSystemUsersForSettings_(),warnings};
  } finally { lock.releaseLock(); }
}

function createAdmissionsBackup() {
  const superAdmin = requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const timestamp = Utilities.formatDate(new Date(), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyyMMdd-HHmmss");
  const backup = DriveApp.getFileById(ss.getId()).makeCopy(`${ss.getName()} - Manual Backup ${timestamp}`);
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", superAdmin.email, "MANUAL_BACKUP_CREATED", "", backup.getName(), backup.getUrl());
  return { success:true, name:backup.getName(), url:backup.getUrl() };
}


/**
 * Run manually from the Apps Script editor after editing configuration if you
 * want to clear cached values immediately. Normal sheet edits also clear the
 * relevant cache automatically through onEdit(e).
 */
function clearSystemCache() {
  const cache = CacheService.getScriptCache();
  cache.removeAll([
    CACHE.USERS,
    CACHE.SETTINGS,
    CACHE.EMAIL_TEMPLATES,
    CACHE.FORM_FIELD_MAP,
    CACHE.REVIEW_BATCHES
  ]);

  try {
    SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(sheet => {
      cache.remove(getSheetHeaderCacheKey_(sheet));
    });
  } catch (_) {}
}


function getCachedJson_(cacheKey, loader, ttlSeconds) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(cacheKey);

  if (cached) {
    return JSON.parse(cached);
  }

  const value = loader();

  try {
    cache.put(
      cacheKey,
      JSON.stringify(value),
      Number(ttlSeconds) > 0 ? Number(ttlSeconds) : CACHE_TTL_SECONDS
    );
  } catch (_) {
    // Cache is an optimization only. Never fail the admissions workflow because
    // a cached object was too large or CacheService was temporarily unavailable.
  }

  return value;
}



function runAdmissionsIntegrityAudit() {
  const admin = requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const entrySchema = getEntryExamSchemaFast_(ss);
  const interviewSchema = getInterviewSchemaFast_(ss);
  const applicantsSheet = interviewSchema.applicantsSheet;
  const examGroupsSheet = entrySchema.examGroupsSheet;
  const interviewGroupsSheet = interviewSchema.interviewGroupsSheet;
  const cohortsSheet = interviewSchema.cohortsSheet;
  const selectionDrawsSheet = interviewSchema.interviewSelectionDrawsSheet;

  const issues = [];
  const warnings = [];
  const stats = {
    applicants:0,
    duplicateApplicantIds:0,
    duplicateSourceRows:0,
    danglingExamGroups:0,
    duplicateExamAccessEmails:0,
    danglingInterviewGroups:0,
    danglingCohorts:0,
    staleMoodleCohortTracking:0,
    incompleteCompletedRecords:0,
    overEnrollmentGrades:0,
    invalidWaitlistRecords:0
  };

  if (applicantsSheet.getLastRow() < 2) {
    return {
      success:true,
      checkedBy:admin.email,
      checkedAt:formatDateForWeb_(new Date()),
      stats,
      issues,
      warnings
    };
  }

  const h = getSheetHeaderMap_(applicantsSheet);
  const rows = applicantsSheet
    .getRange(2, 1, applicantsSheet.getLastRow() - 1, h.headers.length)
    .getValues();
  const idx = name => requireHeaderIndex_(h, name);
  stats.applicants = rows.length;

  const examGroups = examGroupsSheet ? getExamGroupMap_(examGroupsSheet) : {};
  const interviewGroups = interviewGroupsSheet ? getInterviewGroupMap_(interviewGroupsSheet) : {};
  const cohorts = cohortsSheet ? getCohortMap_(cohortsSheet) : {};
  const seenApplicantIds = {};
  const seenSourceRows = {};
  const examAccessByGroup = {};
  const completedByGrade = {};
  const occupiedByGrade = {};

  rows.forEach((row, offset) => {
    const sheetRow = offset + 2;
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    if (!applicantId) return;

    if (seenApplicantIds[applicantId]) {
      stats.duplicateApplicantIds++;
      issues.push({
        type:"DUPLICATE_APPLICANT_ID",
        applicantId,
        row:sheetRow,
        details:`Also appears on row ${seenApplicantIds[applicantId]}.`
      });
    } else {
      seenApplicantIds[applicantId] = sheetRow;
    }

    const sourceRow = Number(row[idx("Source Row")]);
    if (sourceRow >= 2) {
      if (seenSourceRows[sourceRow]) {
        stats.duplicateSourceRows++;
        warnings.push({
          type:"DUPLICATE_SOURCE_ROW",
          applicantId,
          row:sheetRow,
          details:`Source Row ${sourceRow} is also used by ${seenSourceRows[sourceRow]}.`
        });
      } else {
        seenSourceRows[sourceRow] = applicantId;
      }
    }

    const examGroupId = (row[idx("Exam Group")] || "").toString().trim();
    if (examGroupId && !examGroups[examGroupId]) {
      stats.danglingExamGroups++;
      issues.push({
        type:"MISSING_EXAM_GROUP",
        applicantId,
        row:sheetRow,
        details:`Exam Group ${examGroupId} does not exist.`
      });
    }

    if (examGroupId) {
      const accessEmail =
        normalizeEmail_(row[idx("Exam Access Email")]) ||
        normalizeEmail_(row[idx("Email")]);
      if (accessEmail) {
        const key = `${examGroupId}|${accessEmail}`;
        if (examAccessByGroup[key] && examAccessByGroup[key] !== applicantId) {
          stats.duplicateExamAccessEmails++;
          issues.push({
            type:"DUPLICATE_EXAM_ACCESS_EMAIL",
            applicantId,
            row:sheetRow,
            details:`${accessEmail} is also used by ${examAccessByGroup[key]} in ${examGroupId}.`
          });
        } else {
          examAccessByGroup[key] = applicantId;
        }
      }
    }

    const interviewGroupId = (row[idx("Interview Group")] || "").toString().trim();
    if (interviewGroupId && !interviewGroups[interviewGroupId]) {
      stats.danglingInterviewGroups++;
      issues.push({
        type:"MISSING_INTERVIEW_GROUP",
        applicantId,
        row:sheetRow,
        details:`Interview Group ${interviewGroupId} does not exist.`
      });
    }

    const cohortId = (row[idx("Enrollment Cohort ID")] || "").toString().trim();
    if (cohortId && !cohorts[cohortId]) {
      stats.danglingCohorts++;
      issues.push({
        type:"MISSING_ENROLLMENT_COHORT",
        applicantId,
        row:sheetRow,
        details:`Enrollment Cohort ${cohortId} does not exist.`
      });
    }

    const exportedAt = row[idx("Moodle Exported At")];
    const exportedCohortId = (row[idx("Moodle Exported Cohort ID")] || "").toString().trim();
    if (exportedAt && exportedCohortId && cohortId && exportedCohortId !== cohortId) {
      stats.staleMoodleCohortTracking++;
      issues.push({
        type:"STALE_MOODLE_COHORT_EXPORT",
        applicantId,
        row:sheetRow,
        details:`Exported for ${exportedCohortId} but currently assigned to ${cohortId}.`
      });
    }

    const stage = normalizeWorkflowStage_(row[idx("Current Stage")]);
    const gradeForSeat =
      normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) ||
      normalizeEntryExamGrade_(row[idx("Applied Grade")]);
    const seatStatus = normalizeUpper_(row[idx("Enrollment Seat Status")]);
    const finalDecision = normalizeUpper_(row[idx("Final Decision")]);
    const interviewResult = normalizeUpper_(row[idx("Interview Result")]);

    const occupiesSeat =
      seatStatus === ENROLLMENT_SEAT_STATUSES.OCCUPIED ||
      (
        !seatStatus &&
        interviewResult === INTERVIEW_RESULTS.PASSED &&
        (finalDecision === FINAL_DECISIONS.PENDING_ENROLLMENT || finalDecision === FINAL_DECISIONS.ACCEPTED) &&
        (stage === STAGES.FINAL_DECISION || stage === STAGES.COMPLETED)
      );
    if (occupiesSeat && gradeForSeat) {
      occupiedByGrade[gradeForSeat] = (occupiedByGrade[gradeForSeat] || 0) + 1;
    }

    const waitlistType = normalizeUpper_(row[idx("Waitlist Type")]);
    const waitlistStatus = normalizeUpper_(row[idx("Waitlist Status")]);
    if (waitlistStatus === WAITLIST_STATUSES.ACTIVE) {
      const validInterviewWaitlist =
        waitlistType === WAITLIST_TYPES.INTERVIEW &&
        stage === STAGES.INTERVIEW_SELECTION &&
        normalizeUpper_(row[idx("Interview Selection Status")]) === INTERVIEW_SELECTION_STATUSES.RESERVE;
      const validEnrollmentWaitlist =
        waitlistType === WAITLIST_TYPES.ENROLLMENT &&
        stage === STAGES.FINAL_DECISION &&
        interviewResult === INTERVIEW_RESULTS.PASSED &&
        finalDecision === FINAL_DECISIONS.WAITLISTED &&
        seatStatus === ENROLLMENT_SEAT_STATUSES.WAITLISTED;
      if (!validInterviewWaitlist && !validEnrollmentWaitlist) {
        stats.invalidWaitlistRecords++;
        issues.push({
          type:"INVALID_WAITLIST_STATE",
          applicantId,
          row:sheetRow,
          details:`Active ${waitlistType || "unknown"} waiting-list state does not match the applicant workflow fields.`
        });
      }
    }

    if (stage === STAGES.COMPLETED) {
      const missing = [];
      if (!cohortId) missing.push("cohort");
      if (!row[idx("Code of Conduct Sent At")]) missing.push("Code of Conduct");
      if (!exportedAt) missing.push("Moodle export");
      if (missing.length) {
        stats.incompleteCompletedRecords++;
        issues.push({
          type:"INCOMPLETE_COMPLETED_RECORD",
          applicantId,
          row:sheetRow,
          details:`Completed applicant is missing: ${missing.join(", ")}.`
        });
      }

      const grade =
        normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) ||
        normalizeEntryExamGrade_(row[idx("Applied Grade")]);
      if (grade) completedByGrade[grade] = (completedByGrade[grade] || 0) + 1;
    }
  });

  Object.keys(occupiedByGrade).forEach(grade => {
    const target = getEnrollmentSeatTargetForGrade_(interviewSchema, grade);
    if (!target) return;
    if (occupiedByGrade[grade] > target) {
      stats.overEnrollmentGrades++;
      issues.push({
        type:"OVER_ENROLLMENT_TARGET",
        applicantId:"",
        row:"",
        details:`${grade}: ${occupiedByGrade[grade]} occupied enrollment seats vs configured target ${target}.`
      });
    }
  });

  return {
    success:issues.length === 0,
    checkedBy:admin.email,
    checkedAt:formatDateForWeb_(new Date()),
    stats,
    issues,
    warnings
  };
}



function getAdmissionsDataCleanupSheetNames_() {
  return [
    SHEETS.RESPONSES,
    SHEETS.APPLICANTS,
    SHEETS.ASSIGNMENTS,
    SHEETS.REVIEWS,
    SHEETS.EMAIL_LOG,
    SHEETS.EMAIL_QUEUE,
    SHEETS.AUDIT_LOG,
    SHEETS.REVIEW_BATCHES,
    SHEETS.EXAM_GROUPS,
    SHEETS.EXAM_RESULTS,
    SHEETS.EXAM_SIMULATIONS,
    SHEETS.INTERVIEW_GROUPS,
    SHEETS.INTERVIEW_RECORDS,
    SHEETS.INTERVIEW_SELECTION_DRAWS,
    SHEETS.INTERVIEW_SELECTION_RESULTS,
    SHEETS.COHORTS,
    SHEETS.WAITING_LIST
  ];
}

function getLinkedPreApplicationFormInfo_(ss) {
  const responseSheet = ss.getSheetByName(SHEETS.RESPONSES);
  if (!responseSheet || typeof responseSheet.getFormUrl !== "function") {
    return { linked:false, formUrl:"", responseCount:0, error:"" };
  }

  let formUrl = "";
  try {
    formUrl = (responseSheet.getFormUrl() || "").toString().trim();
  } catch (err) {
    return {
      linked:false,
      formUrl:"",
      responseCount:0,
      error:`Could not inspect the linked Pre-Application Form: ${err && err.message ? err.message : err}`
    };
  }

  if (!formUrl) return { linked:false, formUrl:"", responseCount:0, error:"" };

  try {
    const form = FormApp.openByUrl(formUrl);
    return {
      linked:true,
      formUrl,
      formId:form.getId(),
      formTitle:form.getTitle(),
      responseCount:form.getResponses().length,
      acceptingResponses:Boolean(form.isAcceptingResponses()),
      error:""
    };
  } catch (err) {
    return {
      linked:true,
      formUrl,
      formId:"",
      formTitle:"Pre-Application Form",
      responseCount:null,
      error:`The linked Pre-Application Form could not be opened: ${err && err.message ? err.message : err}`
    };
  }
}

function getAdmissionsDataCleanupPreview() {
  const admin = requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = [];
  let totalRows = 0;

  getAdmissionsDataCleanupSheetNames_().forEach(name => {
    const sheet = ss.getSheetByName(name);
    const rows = sheet ? Math.max(0, sheet.getLastRow() - 1) : 0;
    totalRows += rows;
    sheets.push({ name, rows, exists:Boolean(sheet) });
  });

  const preApplicationForm = getLinkedPreApplicationFormInfo_(ss);

  return {
    success:true,
    requestedBy:admin.email,
    spreadsheetName:ss.getName(),
    totalRows,
    sheets,
    preApplicationForm,
    preserved:[
      SHEETS.USERS,
      SHEETS.SETTINGS,
      SHEETS.FORM_FIELD_MAP,
      SHEETS.EMAIL_TEMPLATES,
      SHEETS.ENTRY_EXAM_TEMPLATES
    ],
    confirmationText:"RESET TEST DATA",
    notes:[
      "A full copy of this spreadsheet will be created in Google Drive before data is cleared.",
      "Only rows below the header are cleared; sheet structure and headers are preserved.",
      "Users, Settings, Form Field Map, Email Templates, and Entry Exam Templates are preserved.",
      preApplicationForm.linked
        ? "The response history inside the linked Pre-Application Google Form will also be deleted so the next test starts fresh."
        : "No linked Pre-Application Google Form was detected, so only spreadsheet operational data will be cleared.",
      "Generated Entry Exam quiz copies and Google Calendar events are not deleted from Drive/Calendar; their admissions-system references are cleared."
    ]
  };
}

function resetAdmissionsTestData(confirmationText) {
  const admin = requireRole_("SUPER_ADMIN");
  const confirmation = (confirmationText || "").toString().trim();
  if (confirmation !== "RESET TEST DATA") {
    throw new Error('Type exactly "RESET TEST DATA" to confirm the cleanup.');
  }

  const scriptLock = LockService.getScriptLock();
  if (!scriptLock.tryLock(30000)) {
    throw new Error("The admissions system is currently being updated. Please try the cleanup again.");
  }

  let documentLock = null;
  let documentLocked = false;
  let linkedForm = null;
  let restoreFormAccepting = false;
  let formRestored = false;

  try {
    documentLock = LockService.getDocumentLock();
    if (documentLock) {
      if (!documentLock.tryLock(30000)) {
        throw new Error("A Pre-Application submission is currently being processed. Please try the cleanup again.");
      }
      documentLocked = true;
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss);
    if (!ss) throw new Error("Could not access the admissions spreadsheet.");

    // Inspect the linked Pre-Application Form before making any destructive
    // change. If a linked form exists but is inaccessible, do not perform a
    // partial reset.
    const preApplicationForm = getLinkedPreApplicationFormInfo_(ss);
    if (preApplicationForm.error) {
      throw new Error(
        "Cleanup was cancelled because the linked Pre-Application Google Form could not be reset. " +
        preApplicationForm.error
      );
    }

    // Temporarily stop new Form submissions while the backup/reset is running.
    // Restore the original accepting-responses state before returning.
    if (preApplicationForm.linked) {
      try {
        linkedForm = FormApp.openByUrl(preApplicationForm.formUrl);
        restoreFormAccepting = Boolean(linkedForm.isAcceptingResponses());
        if (restoreFormAccepting) linkedForm.setAcceptingResponses(false);
      } catch (err) {
        throw new Error(
          "Cleanup was cancelled because the linked Pre-Application Google Form could not be temporarily closed. " +
          (err && err.message ? err.message : err)
        );
      }
    }

    // Make the destructive action recoverable. If backup creation fails, do not
    // delete anything. The Form is reopened in finally if we temporarily closed it.
    let backupFile;
    try {
      const timestamp = Utilities.formatDate(
        new Date(),
        ADMISSIONS_SCHEDULING_TIME_ZONE,
        "yyyyMMdd-HHmmss"
      );
      backupFile = DriveApp
        .getFileById(ss.getId())
        .makeCopy(`${ss.getName()} - Pre Cleanup Backup ${timestamp}`);
    } catch (err) {
      throw new Error(
        "Cleanup was cancelled because the safety backup could not be created. " +
        (err && err.message ? err.message : err)
      );
    }

    let preApplicationFormResponsesDeleted = 0;
    if (linkedForm) {
      try {
        preApplicationFormResponsesDeleted = Number(preApplicationForm.responseCount || 0);
        if (preApplicationFormResponsesDeleted > 0) linkedForm.deleteAllResponses();
      } catch (err) {
        throw new Error(
          "Cleanup was cancelled because the linked Pre-Application Google Form responses could not be deleted. " +
          (err && err.message ? err.message : err)
        );
      }
    }

    // Prevent old queued test emails from waking up after the reset.
    clearEmailQueueWorkerTriggers_();

    const cleared = [];
    getAdmissionsDataCleanupSheetNames_().forEach(name => {
      const sheet = ss.getSheetByName(name);
      if (!sheet || sheet.getLastRow() < 2) {
        cleared.push({ name, rows:0 });
        return;
      }

      const rowCount = sheet.getLastRow() - 1;
      const columnCount = Math.max(1, sheet.getLastColumn());
      sheet.getRange(2, 1, rowCount, columnCount).clearContent();
      cleared.push({ name, rows:rowCount });
    });

    // Re-establish current schema headers/columns after cleanup. This also
    // creates the Waiting List sheet on older workbooks if needed.
    CacheService.getScriptCache().remove(ENTRY_EXAM_SCHEMA_CACHE_KEY);
    CacheService.getScriptCache().remove(INTERVIEW_SCHEMA_CACHE_KEY);
    ensureEntryExamSchema_(ss);
    ensureInterviewSchema_(ss);

    clearSystemCache();
    CacheService.getScriptCache().remove(ENTRY_EXAM_SCHEMA_CACHE_KEY);
    CacheService.getScriptCache().remove(INTERVIEW_SCHEMA_CACHE_KEY);
    SpreadsheetApp.flush();

    // The old audit history was intentionally cleared, but record the reset as
    // the first event in the fresh dataset.
    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "TEST_DATA_RESET",
      "",
      "FRESH_DATASET",
      `Operational admissions data was cleared after backup ${backupFile.getName()}. Linked Pre-Application Form responses deleted: ${preApplicationFormResponsesDeleted}.`
    );

    let formRestoreWarning = "";
    if (linkedForm && restoreFormAccepting) {
      try {
        linkedForm.setAcceptingResponses(true);
        formRestored = true;
      } catch (err) {
        formRestoreWarning =
          "The data reset succeeded, but the Pre-Application Form could not be reopened automatically. Reopen accepting responses manually. " +
          (err && err.message ? err.message : err);
      }
    } else {
      formRestored = true;
    }

    return {
      success:true,
      backupName:backupFile.getName(),
      backupUrl:backupFile.getUrl(),
      cleared,
      totalRows:cleared.reduce((sum, item) => sum + Number(item.rows || 0), 0),
      preApplicationFormResponsesDeleted,
      preApplicationFormTitle:preApplicationForm.formTitle || "",
      formRestoreWarning,
      message:"Test admissions data was cleared. Configuration and templates were preserved."
    };
  } finally {
    // Best-effort safety restore if an error occurred after the Form was closed.
    if (linkedForm && restoreFormAccepting && !formRestored) {
      try { linkedForm.setAcceptingResponses(true); } catch (_) {}
    }
    try {
      if (documentLocked) documentLock.releaseLock();
    } finally {
      scriptLock.releaseLock();
    }
  }
}



// ============================================================================
// TEST DATA GENERATOR (SUPER ADMIN)
// ============================================================================

/**
 * Builds one Applicants row from a Pre-Application response row.
 * This is shared by the real Google Form submit trigger and the synthetic
 * stress-test generator so both paths create the same applicant structure.
 */
function buildApplicantRowFromResponse_(
  applicantHeaderInfo,
  responseHeaders,
  responseValues,
  sourceRow,
  applicantId,
  fieldMap,
  now,
  cycleId
) {
  validateRequiredFormMappings_(fieldMap, responseHeaders, responseValues);

  const newRow = new Array(applicantHeaderInfo.headers.length).fill("");
  setRowValueByHeader_(newRow, applicantHeaderInfo.map, "Applicant ID", applicantId);
  setRowValueByHeader_(newRow, applicantHeaderInfo.map, "Source Row", sourceRow);
  setRowValueByHeader_(newRow, applicantHeaderInfo.map, "Current Stage", STAGES.PRE_APPLICATION_REVIEW);
  setRowValueByHeader_(newRow, applicantHeaderInfo.map, "Pre-Application Decision", PREAPP_DECISIONS.PENDING);
  setRowValueByHeader_(newRow, applicantHeaderInfo.map, "Created At", now);
  setRowValueByHeader_(newRow, applicantHeaderInfo.map, "Updated At", now);
  setRowValueByHeader_(newRow, applicantHeaderInfo.map, "Admissions Cycle", cycleId || getAdmissionsConfiguration_().cycleId);

  fieldMap.forEach(field => {
    if (!field.applicantField) return;
    const responseIndex = findFormFieldIndex_(responseHeaders, field.questionPrefix);
    if (responseIndex === -1) {
      throw new Error(
        `Form mapping error: ${field.key} could not be matched to a Google Form response column.`
      );
    }
    setRowValueByHeader_(
      newRow,
      applicantHeaderInfo.map,
      field.applicantField,
      responseValues[responseIndex]
    );
  });

  return newRow;
}

function buildPlusAliasEmail_(baseEmail, aliasPrefix, sequence) {
  const normalized = normalizeEmail_(baseEmail);
  const at = normalized.lastIndexOf("@");
  if (at <= 0 || at >= normalized.length - 1) {
    throw new Error("Enter a valid base email address.");
  }

  const local = normalized.slice(0, at);
  const domain = normalized.slice(at + 1);
  const cleanLocal = local.split("+")[0];
  const cleanPrefix = (aliasPrefix || "ddtest")
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "") || "ddtest";
  return `${cleanLocal}+${cleanPrefix}${String(sequence).padStart(4, "0")}@${domain}`;
}

function getSyntheticApplicantName_(index) {
  const firstNames = [
    "Ariana", "Lima", "Maryam", "Sahar", "Zahra", "Farzana", "Nadia", "Shabnam",
    "Omid", "Farid", "Hamid", "Jawad", "Sami", "Faisal", "Yama", "Naveed"
  ];
  const lastNames = [
    "Ahmadi", "Rahimi", "Hosseini", "Karimi", "Nazari", "Mohammadi", "Azizi", "Safi",
    "Noori", "Akbari", "Rasouli", "Hashimi", "Qaderi", "Fazli", "Yousufi", "Wahidi"
  ];
  const first = firstNames[(index - 1) % firstNames.length];
  const last = lastNames[Math.floor((index - 1) / firstNames.length) % lastNames.length];
  return `${first} ${last} T${String(index).padStart(4, "0")}`;
}

function getSyntheticFormValue_(field, context) {
  const key = normalizeUpper_(field && field.key);
  const label = normalizeUpper_(field && field.questionPrefix);
  const combined = `${key} ${label}`;
  const idx = context.index;

  if (key === "TIMESTAMP" || /TIMESTAMP|SUBMISSION DATE|DATE SUBMITTED/.test(combined)) return context.timestamp;
  if (key === "EMAIL" || /EMAIL/.test(combined) && !/PARENT|GUARDIAN|MOTHER|FATHER/.test(combined)) return context.email;
  if (key === "FULL_NAME" || /FULL NAME|STUDENT NAME|APPLICANT NAME/.test(combined)) return context.fullName;
  if (key === "APPLIED_GRADE" || /APPLIED GRADE|GRADE APPLY|CLASS APPLY|صنف/.test(combined)) return context.grade;
  if (/GENDER|SEX/.test(combined)) return idx % 2 ? "Female" : "Male";
  if (/DATE OF BIRTH|BIRTH DATE|DOB/.test(combined)) {
    const gradeNum = Number((context.grade.match(/\d+/) || [7])[0]);
    const age = Math.max(10, Math.min(19, gradeNum + 5));
    return new Date(context.timestamp.getFullYear() - age, (idx * 7) % 12, ((idx * 11) % 27) + 1);
  }
  if (/PHONE|MOBILE|WHATSAPP|CONTACT NUMBER/.test(combined)) return `070${String(1000000 + idx).slice(-7)}`;
  if (/PARENT|GUARDIAN|FATHER|MOTHER/.test(combined) && /NAME/.test(combined)) return `Test Guardian ${String(idx).padStart(4, "0")}`;
  if (/PARENT|GUARDIAN|FATHER|MOTHER/.test(combined) && /EMAIL/.test(combined)) return context.email;
  if (/COUNTRY/.test(combined)) return "Afghanistan";
  if (/PROVINCE|STATE/.test(combined)) return ["Kabul", "Herat", "Balkh", "Nangarhar"][(idx - 1) % 4];
  if (/CITY|DISTRICT|ADDRESS|LOCATION/.test(combined)) return ["Kabul", "Herat", "Mazar-e-Sharif", "Jalalabad"][(idx - 1) % 4];
  if (/SCHOOL/.test(combined)) return `Test School ${((idx - 1) % 20) + 1}`;
  if (/CURRENT GRADE|CURRENT CLASS/.test(combined)) {
    const gradeNum = Number((context.grade.match(/\d+/) || [7])[0]);
    return `Grade ${Math.max(1, gradeNum - 1)}`;
  }
  if (/LANGUAGE/.test(combined)) return idx % 3 === 0 ? "Pashto" : "Dari";
  if (/CONSENT|AGREE|CONFIRM|ACKNOWLEDGE|TERMS/.test(combined)) return "Yes";
  if (/REASON|WHY|MOTIVATION/.test(combined)) return "I would like to continue my education through DD Classroom.";
  if (/DOCUMENT|ID|Tazkira|TAZKIRA/.test(combined)) return `TEST-${String(idx).padStart(6, "0")}`;
  return `Test response ${String(idx).padStart(4, "0")}`;
}

function getAdmissionsTestGenerationProgress(options) {
  requireRole_("SUPER_ADMIN");
  const data = options || {};
  const totalCount = Math.floor(Number(data.totalCount));
  const maxTotalCount = 20000;
  if (!Number.isInteger(totalCount) || totalCount < 1 || totalCount > maxTotalCount) {
    throw new Error(`Test applicant total must be a whole number from 1 to ${maxTotalCount}.`);
  }

  const baseEmail = normalizeEmail_(data.baseEmail);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(baseEmail)) {
    throw new Error("Enter a valid base email address for +alias generation.");
  }
  const aliasPrefix = (data.aliasPrefix || "ddtest").toString().trim() || "ddtest";

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const responseSheet = requireSheet_(ss, SHEETS.RESPONSES);
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const responseRows = Math.max(0, responseSheet.getLastRow() - 1);
  const applicantRows = Math.max(0, applicantsSheet.getLastRow() - 1);

  if (responseRows !== applicantRows) {
    return {
      safe:false,
      existingCount:Math.min(responseRows, applicantRows),
      responseRows,
      applicantRows,
      message:`Cannot resume safely because the Pre-Application Responses sheet has ${responseRows} row(s) while Applicants has ${applicantRows}.`
    };
  }

  const existingCount = applicantRows;
  if (existingCount === 0) {
    return {
      safe:true,
      fresh:true,
      complete:false,
      existingCount:0,
      nextStartIndex:1,
      responseRows:0,
      applicantRows:0,
      lastCreatedAtMillis:0,
      firstApplicantId:"",
      lastApplicantId:"",
      gradeCounts:{},
      sampleEmails:[],
      message:"Fresh dataset ready for stress-test generation."
    };
  }

  if (existingCount > totalCount) {
    return {
      safe:false,
      existingCount,
      responseRows,
      applicantRows,
      message:`The current dataset already has ${existingCount} applicant(s), which is more than the requested ${totalCount}. Use Reset Test Data before starting a different-sized stress test.`
    };
  }

  const config = getAdmissionsConfiguration_();
  const prefix = config.applicantIdPrefix || getSetting_("APPLICANT_ID_PREFIX") || "DD27";
  const h = getSheetHeaderMap_(applicantsSheet);
  const idColumn = requireHeaderIndex_(h, "Applicant ID") + 1;
  const sourceColumn = requireHeaderIndex_(h, "Source Row") + 1;
  const emailColumn = requireHeaderIndex_(h, "Email") + 1;
  const stageColumn = requireHeaderIndex_(h, "Current Stage") + 1;
  const decisionColumn = requireHeaderIndex_(h, "Pre-Application Decision") + 1;
  const createdColumn = requireHeaderIndex_(h, "Created At") + 1;
  const gradeColumn = requireHeaderIndex_(h, "Applied Grade") + 1;

  const ids = applicantsSheet.getRange(2, idColumn, existingCount, 1).getDisplayValues().flat();
  const sources = applicantsSheet.getRange(2, sourceColumn, existingCount, 1).getValues().flat();
  const emails = applicantsSheet.getRange(2, emailColumn, existingCount, 1).getDisplayValues().flat();
  const stages = applicantsSheet.getRange(2, stageColumn, existingCount, 1).getDisplayValues().flat();
  const decisions = applicantsSheet.getRange(2, decisionColumn, existingCount, 1).getDisplayValues().flat();
  const grades = applicantsSheet.getRange(2, gradeColumn, existingCount, 1).getDisplayValues().flat();
  const gradeCounts = {};

  for (let offset = 0; offset < existingCount; offset++) {
    const sequence = offset + 1;
    const expectedId = `${prefix}-${String(sequence).padStart(5, "0")}`;
    const expectedEmail = buildPlusAliasEmail_(baseEmail, aliasPrefix, sequence);
    const expectedSourceRow = sequence + 1;
    if ((ids[offset] || "").toString().trim() !== expectedId) {
      return { safe:false, existingCount, responseRows, applicantRows, message:`Cannot resume safely: applicant row ${sequence + 1} has ID ${ids[offset] || "(blank)"}, expected ${expectedId}.` };
    }
    if (normalizeEmail_(emails[offset]) !== normalizeEmail_(expectedEmail)) {
      return { safe:false, existingCount, responseRows, applicantRows, message:`Cannot resume safely: ${expectedId} does not use the expected ${aliasPrefix} test email sequence.` };
    }
    if (Number(sources[offset]) !== expectedSourceRow) {
      return { safe:false, existingCount, responseRows, applicantRows, message:`Cannot resume safely: ${expectedId} has Source Row ${sources[offset] || "(blank)"}, expected ${expectedSourceRow}.` };
    }
    if (normalizeWorkflowStage_(stages[offset]) !== STAGES.PRE_APPLICATION_REVIEW || normalizeUpper_(decisions[offset]) !== PREAPP_DECISIONS.PENDING) {
      return { safe:false, existingCount, responseRows, applicantRows, message:`Cannot resume safely: ${expectedId} is no longer an untouched Pending Pre-Application. Reset test data before regenerating.` };
    }
    const grade = (grades[offset] || "").toString().trim();
    if (grade) gradeCounts[grade] = Number(gradeCounts[grade] || 0) + 1;
  }

  const lastCreated = applicantsSheet.getRange(existingCount + 1, createdColumn).getValue();
  const lastCreatedAtMillis = lastCreated instanceof Date && !isNaN(lastCreated.getTime()) ? lastCreated.getTime() : 0;
  const complete = existingCount === totalCount;
  return {
    safe:true,
    fresh:false,
    complete,
    existingCount,
    nextStartIndex:complete ? null : existingCount + 1,
    responseRows,
    applicantRows,
    lastCreatedAtMillis,
    firstApplicantId:ids[0] || "",
    lastApplicantId:ids[existingCount - 1] || "",
    gradeCounts,
    sampleEmails:Array.from({length:Math.min(5, existingCount)}, (_, offset) => buildPlusAliasEmail_(baseEmail, aliasPrefix, offset + 1)),
    message:complete
      ? `${existingCount} expected test applications already exist.`
      : `${existingCount} expected test applications verified. Generation can resume at ${existingCount + 1}.`
  };
}

function generateAdmissionsTestApplications(options) {
  const admin = requireRole_("SUPER_ADMIN");
  const data = options || {};

  // Large stress tests are generated over several short server calls instead
  // of one long Apps Script execution. The UI currently requests 1,000 rows at
  // a time; keep this backend cap defensive so a caller cannot accidentally
  // send a 20,000-row single request.
  const batchCount = Math.floor(Number(data.count));
  const totalCount = Math.floor(Number(data.totalCount || batchCount));
  const startIndex = Math.floor(Number(data.startIndex || 1));
  const maxTotalCount = 20000;
  const maxBatchCount = 2000;

  if (!Number.isInteger(totalCount) || totalCount < 1 || totalCount > maxTotalCount) {
    throw new Error(`Test applicant total must be a whole number from 1 to ${maxTotalCount}.`);
  }
  if (!Number.isInteger(batchCount) || batchCount < 1 || batchCount > maxBatchCount) {
    throw new Error(`Each test-generation batch must contain 1 to ${maxBatchCount} applicants.`);
  }
  if (!Number.isInteger(startIndex) || startIndex < 1 || startIndex > totalCount) {
    throw new Error("Test-generation start position is invalid.");
  }
  const endIndex = Math.min(totalCount, startIndex + batchCount - 1);
  const actualBatchCount = endIndex - startIndex + 1;
  const expectedExistingRows = startIndex - 1;

  const baseEmail = normalizeEmail_(data.baseEmail);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(baseEmail)) {
    throw new Error("Enter a valid base email address for +alias generation.");
  }
  const aliasPrefix = (data.aliasPrefix || "ddtest").toString().trim() || "ddtest";
  const runStartedAtMillis = Number(data.runStartedAtMillis) || Date.now();

  const scriptLock = LockService.getScriptLock();
  if (!scriptLock.tryLock(30000)) {
    throw new Error("The admissions system is currently being updated. Please try again.");
  }

  let documentLock = null;
  let documentLocked = false;
  let linkedForm = null;
  let restoreFormAccepting = false;
  let formRestored = false;

  try {
    documentLock = LockService.getDocumentLock();
    if (documentLock) {
      if (!documentLock.tryLock(30000)) {
        throw new Error("A Pre-Application submission is currently being processed. Please try again.");
      }
      documentLocked = true;
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss);
    if (!ss) throw new Error("Could not access the admissions spreadsheet.");
    const responseSheet = requireSheet_(ss, SHEETS.RESPONSES);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);

    // First batch must start on a fresh dataset. Later chunks must see exactly
    // the number of rows written by earlier chunks. If anything else appears
    // between chunks, stop rather than mixing live/current data with the test.
    const responseRows = Math.max(0, responseSheet.getLastRow() - 1);
    const applicantRows = Math.max(0, applicantsSheet.getLastRow() - 1);

    // Idempotent retry: if this exact chunk was already written but the browser
    // never received the success response, verify the chunk before reporting it
    // as complete. This lets a transient network/Apps Script response failure be
    // retried without duplicating rows.
    if (startIndex > 1 && responseRows === endIndex && applicantRows === endIndex) {
      const configForRetry = getAdmissionsConfiguration_();
      const prefixForRetry = configForRetry.applicantIdPrefix || getSetting_("APPLICANT_ID_PREFIX") || "DD27";
      const hRetry = getSheetHeaderMap_(applicantsSheet);
      const idIndexRetry = requireHeaderIndex_(hRetry, "Applicant ID");
      const emailIndexRetry = requireHeaderIndex_(hRetry, "Email");
      const sourceIndexRetry = requireHeaderIndex_(hRetry, "Source Row");
      const gradeIndexRetry = requireHeaderIndex_(hRetry, "Applied Grade");
      const stageIndexRetry = requireHeaderIndex_(hRetry, "Current Stage");
      const decisionIndexRetry = requireHeaderIndex_(hRetry, "Pre-Application Decision");
      const chunkRows = applicantsSheet
        .getRange(startIndex + 1, 1, actualBatchCount, hRetry.headers.length)
        .getValues();
      const retryGradeCounts = {};
      chunkRows.forEach((rowValues, offset) => {
        const sequence = startIndex + offset;
        const expectedId = `${prefixForRetry}-${String(sequence).padStart(5, "0")}`;
        const expectedEmail = buildPlusAliasEmail_(baseEmail, aliasPrefix, sequence);
        const expectedSourceRow = sequence + 1;
        if ((rowValues[idIndexRetry] || "").toString().trim() !== expectedId ||
            normalizeEmail_(rowValues[emailIndexRetry]) !== normalizeEmail_(expectedEmail) ||
            Number(rowValues[sourceIndexRetry]) !== expectedSourceRow ||
            normalizeWorkflowStage_(rowValues[stageIndexRetry]) !== STAGES.PRE_APPLICATION_REVIEW ||
            normalizeUpper_(rowValues[decisionIndexRetry]) !== PREAPP_DECISIONS.PENDING) {
          throw new Error(`Stress-test retry found unexpected data in the already-written ${startIndex}-${endIndex} range. No new rows were written. Use the progress check before continuing.`);
        }
        const grade = (rowValues[gradeIndexRetry] || "").toString().trim();
        if (grade) retryGradeCounts[grade] = Number(retryGradeCounts[grade] || 0) + 1;
      });
      const completeRetry = endIndex >= totalCount;
      return {
        success:true,
        alreadyCompleted:true,
        count:0,
        totalCount,
        createdThrough:endIndex,
        nextStartIndex:completeRetry ? null : endIndex + 1,
        complete:completeRetry,
        cycleId:configForRetry.cycleId,
        gradeCounts:retryGradeCounts,
        firstApplicantId:`${prefixForRetry}-${String(startIndex).padStart(5, "0")}`,
        lastApplicantId:`${prefixForRetry}-${String(endIndex).padStart(5, "0")}`,
        sampleEmails:[],
        emailQueueRowsAdded:0,
        message:`Batch ${startIndex}-${endIndex} was already present and was verified instead of duplicated.`
      };
    }

    if (responseRows !== expectedExistingRows || applicantRows !== expectedExistingRows) {
      if (startIndex === 1) {
        throw new Error(
          `Generate test applications only on a fresh dataset. Current rows: ${responseRows} Pre-Application response(s), ${applicantRows} applicant(s). Use Preview Cleanup / Reset Test Data first.`
        );
      }
      throw new Error(
        `Stress-test generation stopped safely before batch ${startIndex}-${endIndex}. Expected ${expectedExistingRows} existing response/applicant rows, but found ${responseRows} response(s) and ${applicantRows} applicant(s). No rows from this batch were written. Use the Test Data Generator again to verify and resume the incomplete stress test.`
      );
    }

    const formInfo = getLinkedPreApplicationFormInfo_(ss);
    if (formInfo.error) {
      throw new Error(
        "Test generation was cancelled because the linked Pre-Application Form could not be safely paused. " +
        formInfo.error
      );
    }
    if (formInfo.linked) {
      linkedForm = FormApp.openByUrl(formInfo.formUrl);
      restoreFormAccepting = Boolean(linkedForm.isAcceptingResponses());
      if (restoreFormAccepting) linkedForm.setAcceptingResponses(false);
    }

    const config = getAdmissionsConfiguration_();
    const grades = config.activeGrades.slice();
    if (!grades.length) throw new Error("No active admissions grades are configured.");

    const responseLastColumn = responseSheet.getLastColumn();
    if (responseLastColumn < 1) throw new Error("Pre-application Responses does not have a header row.");
    const responseHeaders = responseSheet
      .getRange(1, 1, 1, responseLastColumn)
      .getDisplayValues()[0];
    const fieldMap = getFormFieldMap_();

    ensureHeadersOnSheet_(applicantsSheet, ["Admissions Cycle"]);
    const applicantHeaderInfo = getSheetHeaderMap_(applicantsSheet);
    const applicantIdIndex = requireHeaderIndex_(applicantHeaderInfo, "Applicant ID");
    const prefix = config.applicantIdPrefix || getSetting_("APPLICANT_ID_PREFIX") || "DD27";

    const firstResponseRow = responseSheet.getLastRow() + 1;
    const syntheticResponses = [];
    const syntheticApplicants = [];
    const sampleEmails = [];
    const gradeCounts = {};
    grades.forEach(grade => { gradeCounts[grade] = 0; });

    for (let sequence = startIndex; sequence <= endIndex; sequence++) {
      const grade = grades[(sequence - 1) % grades.length];
      const email = buildPlusAliasEmail_(baseEmail, aliasPrefix, sequence);
      const fullName = getSyntheticApplicantName_(sequence);
      // Use one shared run timestamp across every chunk so chronological order
      // stays deterministic for the complete 20k dataset.
      const timestamp = new Date(runStartedAtMillis - ((totalCount - sequence) * 10 * 60 * 1000));
      const context = { index:sequence, grade, email, fullName, timestamp };
      const responseValues = new Array(responseHeaders.length).fill("");

      fieldMap.forEach(field => {
        const responseIndex = findFormFieldIndex_(responseHeaders, field.questionPrefix);
        if (responseIndex === -1) {
          if (REQUIRED_FORM_FIELD_KEYS.includes(field.key)) {
            throw new Error(`Form mapping error: ${field.key} could not be matched to the current Pre-Application response headers.`);
          }
          return;
        }
        responseValues[responseIndex] = getSyntheticFormValue_(field, context);
      });

      validateRequiredFormMappings_(fieldMap, responseHeaders, responseValues);
      syntheticResponses.push(responseValues);

      const applicantId = `${prefix}-${String(sequence).padStart(5, "0")}`;
      const sourceRow = firstResponseRow + (sequence - startIndex);
      syntheticApplicants.push(
        buildApplicantRowFromResponse_(
          applicantHeaderInfo,
          responseHeaders,
          responseValues,
          sourceRow,
          applicantId,
          fieldMap,
          timestamp,
          config.cycleId
        )
      );
      gradeCounts[grade] += 1;
      if (sequence <= 5) sampleEmails.push(email);
    }

    // Programmatic setValues does not fire the spreadsheet Form Submit trigger.
    // Each chunk is written in two bulk operations: one to Responses and one to
    // Applicants. This keeps large stress tests fast while using the same row
    // structure as normal Pre-Application submissions.
    const requiredResponseLastRow = firstResponseRow + actualBatchCount - 1;
    if (requiredResponseLastRow > responseSheet.getMaxRows()) {
      responseSheet.insertRowsAfter(
        responseSheet.getMaxRows(),
        requiredResponseLastRow - responseSheet.getMaxRows()
      );
    }
    const firstApplicantRow = applicantsSheet.getLastRow() + 1;
    const requiredApplicantLastRow = firstApplicantRow + actualBatchCount - 1;
    if (requiredApplicantLastRow > applicantsSheet.getMaxRows()) {
      applicantsSheet.insertRowsAfter(
        applicantsSheet.getMaxRows(),
        requiredApplicantLastRow - applicantsSheet.getMaxRows()
      );
    }

    responseSheet
      .getRange(firstResponseRow, 1, actualBatchCount, responseHeaders.length)
      .setValues(syntheticResponses);
    applicantsSheet
      .getRange(firstApplicantRow, 1, actualBatchCount, applicantHeaderInfo.headers.length)
      .setValues(syntheticApplicants);

    SpreadsheetApp.flush();

    const complete = endIndex >= totalCount;
    if (complete) {
      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        "",
        admin.email,
        "GENERATE_TEST_APPLICATIONS",
        "",
        `${totalCount} PENDING applications`,
        `Generated ${totalCount} normal Pre-Application records in chunked stress-test mode. Base alias account: ${baseEmail}. No emails were queued or sent.`
      );
    }

    if (linkedForm && restoreFormAccepting) {
      linkedForm.setAcceptingResponses(true);
      formRestored = true;
    } else {
      formRestored = true;
    }

    return {
      success:true,
      count:actualBatchCount,
      totalCount,
      createdThrough:endIndex,
      nextStartIndex:complete ? null : endIndex + 1,
      complete,
      cycleId:config.cycleId,
      gradeCounts,
      firstApplicantId:syntheticApplicants.length ? syntheticApplicants[0][applicantIdIndex] : "",
      lastApplicantId:syntheticApplicants.length ? syntheticApplicants[syntheticApplicants.length - 1][applicantIdIndex] : "",
      sampleEmails,
      emailQueueRowsAdded:0,
      message:complete
        ? `Generated ${totalCount} normal pending Pre-Applications. No emails were queued or sent.`
        : `Generated ${endIndex} of ${totalCount} normal pending Pre-Applications. No emails were queued or sent.`
    };
  } finally {
    if (linkedForm && restoreFormAccepting && !formRestored) {
      try { linkedForm.setAcceptingResponses(true); } catch (_) {}
    }
    try {
      if (documentLocked) documentLock.releaseLock();
    } finally {
      scriptLock.releaseLock();
    }
  }
}


// ============================================================================
// APPLICANT / RESPONSE LOOKUP
// ============================================================================

function applicantAlreadyExists_(sheet, sourceRow) {
  if (sheet.getLastRow() < 2) return false;

  const row = findRowByValue_(sheet, "Source Row", sourceRow);
  return !!row;
}


function generateApplicantId_(applicantsSheet) {
  const prefix = getSetting_("APPLICANT_ID_PREFIX") || "DD27";
  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const idColumn = requireHeaderIndex_(headerInfo, "Applicant ID") + 1;
  const lastRow = applicantsSheet.getLastRow();

  if (lastRow < 2) {
    return `${prefix}-00001`;
  }

  const ids = applicantsSheet
    .getRange(2, idColumn, lastRow - 1, 1)
    .getValues()
    .flat()
    .filter(Boolean);

  let highestNumber = 0;

  ids.forEach(id => {
    const match = id.toString().trim().match(/-(\d+)$/);

    if (match) {
      highestNumber = Math.max(
        highestNumber,
        parseInt(match[1], 10)
      );
    }
  });

  const nextNumber = highestNumber + 1;
  return `${prefix}-${String(nextNumber).padStart(5, "0")}`;
}


function getApplicantRowDataById_(applicantsSheet, applicantId) {
  const target = (applicantId || "").toString().trim();
  if (!target) return null;

  const lastRow = applicantsSheet.getLastRow();
  if (lastRow < 2) return null;

  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const idIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const idColumn = idIndex + 1;
  const cache = CacheService.getScriptCache();
  const cacheKey = `DD_APP_ROW_${target}`;
  const cachedRow = Number(cache.get(cacheKey));

  // Fast path: read the cached row once (all applicant fields), then validate
  // Applicant ID from the same values. This replaces the old validation-cell
  // read followed by a second full-row read.
  if (
    Number.isInteger(cachedRow) &&
    cachedRow >= 2 &&
    cachedRow <= lastRow
  ) {
    const rowData = getRowData_(applicantsSheet, cachedRow, headerInfo);
    const rowApplicantId = (rowData.values[idIndex] || "").toString().trim();

    if (rowApplicantId.toLowerCase() === target.toLowerCase()) {
      return { row:cachedRow, rowData };
    }

    try { cache.remove(cacheKey); } catch (_) {}
  }

  const match = applicantsSheet
    .getRange(2, idColumn, lastRow - 1, 1)
    .createTextFinder(target)
    .matchEntireCell(true)
    .matchCase(false)
    .findNext();

  if (!match) return null;

  const row = match.getRow();
  const rowData = getRowData_(applicantsSheet, row, headerInfo);
  try { cache.put(cacheKey, String(row), CACHE_TTL_SECONDS); } catch (_) {}
  return { row, rowData };
}


function findApplicantRow_(applicantsSheet, applicantId) {
  const target = (applicantId || "").toString().trim();
  if (!target || applicantsSheet.getLastRow() < 2) return null;

  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const idColumn = requireHeaderIndex_(headerInfo, "Applicant ID") + 1;
  const cache = CacheService.getScriptCache();
  const cacheKey = `DD_APP_ROW_${target}`;
  const cachedRow = Number(cache.get(cacheKey));

  if (
    Number.isInteger(cachedRow) &&
    cachedRow >= 2 &&
    cachedRow <= applicantsSheet.getLastRow()
  ) {
    const cachedId = (
      applicantsSheet.getRange(cachedRow, idColumn).getDisplayValue() || ""
    ).toString().trim();

    if (cachedId.toLowerCase() === target.toLowerCase()) {
      return cachedRow;
    }
  }

  const match = applicantsSheet
    .getRange(2, idColumn, applicantsSheet.getLastRow() - 1, 1)
    .createTextFinder(target)
    .matchEntireCell(true)
    .matchCase(false)
    .findNext();

  if (!match) return null;

  const row = match.getRow();
  try { cache.put(cacheKey, String(row), CACHE_TTL_SECONDS); } catch (_) {}
  return row;
}

function resolveApplicantSourceRow_(
  responsesSheet,
  applicant,
  fieldMap,
  responseHeaders,
  responseLastColumn
) {
  const lastResponseRow = responsesSheet.getLastRow();
  const lastColumn = Number(responseLastColumn) || responsesSheet.getLastColumn();

  if (lastResponseRow < 2) {
    throw new Error("The original pre-application response could not be found.");
  }

  // Phase 1 performance optimization: Source Row is normally already correct.
  // Validate that single row first. Return the values we already fetched so the
  // caller does not read the exact same response row a second time.
  const storedRow = Number(applicant["Source Row"]);

  if (
    Number.isInteger(storedRow) &&
    storedRow >= 2 &&
    storedRow <= lastResponseRow
  ) {
    const storedResponseRange = responsesSheet.getRange(storedRow, 1, 1, lastColumn);
    const storedResponse = storedResponseRange.getValues()[0];

    if (
      responseMatchesApplicant_(
        storedResponse,
        responseHeaders,
        applicant,
        fieldMap
      )
    ) {
      return { rowNumber: storedRow, values: storedResponseRange.getDisplayValues()[0] };
    }
  }

  // Safe recovery path for stale/moved source-row pointers.
  const data = responsesSheet
    .getRange(2, 1, lastResponseRow - 1, lastColumn)
    .getValues();

  const applicantEmail = normalizeEmail_(applicant["Email"]);
  const applicantName = normalizeText_(applicant["Full Name"]);
  const applicantGrade = normalizeText_(applicant["Applied Grade"]);
  const applicantTime = toTimestamp_(applicant["Submitted At"]);

  const candidates = data.map((row, index) => ({
    rowNumber: index + 2,
    values: row,
    email: normalizeEmail_(
      getMappedFormValue_(responseHeaders, row, fieldMap, "EMAIL")
    ),
    name: normalizeText_(
      getMappedFormValue_(responseHeaders, row, fieldMap, "FULL_NAME")
    ),
    grade: normalizeText_(
      getMappedFormValue_(responseHeaders, row, fieldMap, "APPLIED_GRADE")
    ),
    submittedTime: toTimestamp_(
      getMappedFormValue_(responseHeaders, row, fieldMap, "TIMESTAMP")
    )
  })).filter(item => responseMatchesApplicant_(item.values, responseHeaders, applicant, fieldMap));

  const chooseFromAmbiguous_ = items => {
    if (items.length === 1) return items[0];
    if (!items.length) return null;

    let narrowed = items;

    if (applicantTime !== null) {
      const byTime = narrowed.filter(
        item => item.submittedTime !== null && item.submittedTime === applicantTime
      );
      if (byTime.length === 1) return byTime[0];
      if (byTime.length > 1) narrowed = byTime;
    }

    if (applicantName) {
      const byNameAndGrade = narrowed.filter(item =>
        item.name === applicantName &&
        (!applicantGrade || !item.grade || item.grade === applicantGrade)
      );
      if (byNameAndGrade.length === 1) return byNameAndGrade[0];
      if (byNameAndGrade.length > 1) narrowed = byNameAndGrade;

      const byName = narrowed.filter(item => item.name === applicantName);
      if (byName.length === 1) return byName[0];
      if (byName.length > 1) narrowed = byName;
    }

    if (applicantGrade) {
      const byGrade = narrowed.filter(item => item.grade === applicantGrade);
      if (byGrade.length === 1) return byGrade[0];
      if (byGrade.length > 1) narrowed = byGrade;
    }

    if (narrowed.length === 1 && narrowed[0].rowNumber === storedRow) {
      return narrowed[0];
    }

    return null;
  };

  if (applicantEmail) {
    const emailMatches = candidates.filter(item => item.email === applicantEmail);
    const chosen = chooseFromAmbiguous_(emailMatches);
    if (chosen) {
      return {
        rowNumber: chosen.rowNumber,
        values: responsesSheet.getRange(chosen.rowNumber, 1, 1, lastColumn).getDisplayValues()[0]
      };
    }

    if (emailMatches.length > 1) {
      throw new Error(
        "Multiple pre-application responses use this applicant's email address and the available timestamp, name, and grade are not sufficient to identify one safely. An administrator must verify the source response."
      );
    }
  }

  if (applicantTime !== null) {
    const timeMatches = candidates.filter(item =>
      item.submittedTime !== null &&
      item.submittedTime === applicantTime &&
      (!applicantName || !item.name || item.name === applicantName) &&
      (!applicantGrade || !item.grade || item.grade === applicantGrade)
    );
    const chosen = chooseFromAmbiguous_(timeMatches);
    if (chosen) {
      return {
        rowNumber: chosen.rowNumber,
        values: responsesSheet.getRange(chosen.rowNumber, 1, 1, lastColumn).getDisplayValues()[0]
      };
    }
    if (timeMatches.length > 1) {
      throw new Error(
        "Multiple pre-application responses matched this applicant's identifying data. An administrator must verify the source response."
      );
    }
  }

  throw new Error(
    "The original pre-application response could not be matched to this applicant. The response may have been deleted or its identifying fields were changed."
  );
}

function responseMatchesApplicant_(responseRow, headers, applicant, fieldMap) {
  const email = normalizeEmail_(
    getMappedFormValue_(headers, responseRow, fieldMap, "EMAIL")
  );
  const fullName = normalizeText_(
    getMappedFormValue_(headers, responseRow, fieldMap, "FULL_NAME")
  );
  const appliedGrade = normalizeText_(
    getMappedFormValue_(headers, responseRow, fieldMap, "APPLIED_GRADE")
  );
  const submittedAt = getMappedFormValue_(
    headers,
    responseRow,
    fieldMap,
    "TIMESTAMP"
  );

  const applicantEmail = normalizeEmail_(applicant["Email"]);
  const applicantName = normalizeText_(applicant["Full Name"]);
  const applicantGrade = normalizeText_(applicant["Applied Grade"]);
  const responseTime = toTimestamp_(submittedAt);
  const applicantTime = toTimestamp_(applicant["Submitted At"]);

  if (!email || !applicantEmail || email !== applicantEmail) return false;
  if (responseTime !== null && applicantTime !== null && responseTime !== applicantTime) return false;
  if (fullName && applicantName && fullName !== applicantName) return false;
  if (appliedGrade && applicantGrade && appliedGrade !== applicantGrade) return false;
  return true;
}


function generateUniqueInvitationCode_(
  applicantsSheet,
  reviewerCode
) {
  reviewerCode = normalizeUniqueCode_(reviewerCode);

  // Rxx is the current format; Bxx is accepted only for legacy test records.
  if (!/^[RB]\d{2}$/.test(reviewerCode)) {
    throw new Error(
      `Invalid reviewer code format: ${reviewerCode}`
    );
  }

  const randomLength =
    Number(getSetting_("UNIQUE_CODE_LENGTH")) || 6;

  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const codeCol = requireHeaderIndex_(headerInfo, "Unique Code") + 1;
  const lastRow = applicantsSheet.getLastRow();
  const codeRange = lastRow >= 2
    ? applicantsSheet.getRange(2, codeCol, lastRow - 1, 1)
    : null;

  while (true) {
    let randomPart = "";

    for (let i = 0; i < randomLength; i++) {
      randomPart += chars.charAt(
        Math.floor(Math.random() * chars.length)
      );
    }

    const uniqueCode = reviewerCode + randomPart;

    // Exact server-side lookup avoids downloading the entire Unique Code column.
    if (!codeRange) return uniqueCode;

    // Preserve the old normalization rule as well: legacy test data may
    // contain spaces/hyphens, so treat those as equivalent when checking
    // whether the newly generated code already exists.
    const normalizedPattern = "^" + uniqueCode
      .split("")
      .map(ch => escapeRegExp_(ch))
      .join("[\\s-]*") + "$";

    const existing = codeRange
      .createTextFinder(normalizedPattern)
      .useRegularExpression(true)
      .matchEntireCell(true)
      .matchCase(false)
      .findNext();

    if (!existing) return uniqueCode;
  }
}


function parseApplicantId_(applicantId) {
  if (!applicantId) return null;

  const match = applicantId
    .toString()
    .trim()
    .match(/^(.+)-(\d+)$/);

  if (!match) return null;

  return {
    prefix: match[1],
    number: parseInt(match[2], 10)
  };
}



// ============================================================================
// APPLICATION / REVIEW HELPERS
// ============================================================================

function getApplicantFormReviewData_(applicantsSheet, responsesSheet, applicantRow, preloadedApplicantRowData, expectedApplicantId, reviewerEmail) {
  let applicantRowData = preloadedApplicantRowData || getRowData_(
    applicantsSheet,
    applicantRow
  );
  const applicant = applicantRowData.object;
  if (expectedApplicantId && String(applicant["Applicant ID"] || "").trim().toLowerCase() !== String(expectedApplicantId).trim().toLowerCase()) throw new Error("Applicant changed during this read. Refresh and try again.");

  const fieldMap = getFormFieldMap_();
  const responseHeaderInfo = getSheetHeaderMap_(responsesSheet);
  const responseHeaders = responseHeaderInfo.headers;
  const responseLastColumn = responseHeaders.length;

  validateRequiredFormMappings_(fieldMap, responseHeaders);

  const resolved = resolveApplicantSourceRow_(
    responsesSheet,
    applicant,
    fieldMap,
    responseHeaders,
    responseLastColumn
  );
  const resolvedSourceRow = resolved.rowNumber;

  if (resolvedSourceRow !== Number(applicant["Source Row"])) {
    const lock = LockService.getScriptLock();
    const alreadyLocked = lock.hasLock();
    if (!alreadyLocked && !lock.tryLock(1000)) throw new Error("Applicant source is currently being updated. Refresh and try again.");
    try {
      const info = getSheetHeaderMap_(applicantsSheet);
      const target = String(expectedApplicantId || applicant["Applicant ID"] || "").trim();
      const matches = applicantsSheet.getRange(2, requireHeaderIndex_(info,"Applicant ID") + 1, applicantsSheet.getLastRow() - 1, 1)
        .createTextFinder(target).matchEntireCell(true).matchCase(false).findAll();
      if (!target || matches.length !== 1) throw new Error("Applicant could not be identified uniquely. Refresh and try again.");
      const row = matches[0].getRow();
      const fresh = getRowData_(applicantsSheet,row,info);
      if (String(fresh.object["Applicant ID"] || "").trim().toLowerCase() !== target.toLowerCase()) throw new Error("Applicant changed during this read. Refresh and try again.");
      if (reviewerEmail && normalizeEmail_(fresh.object["Assigned Reviewer"]) !== normalizeEmail_(reviewerEmail)) throw new Error("This applicant is not assigned to you.");
      if (String(fresh.object["Source Row"] ?? "") !== String(applicant["Source Row"] ?? "")) throw new Error("Source Row changed during this read. Refresh and try again.");
      if (["Email","Full Name","Applied Grade","Submitted At"].some(key => String(fresh.object[key] ?? "") !== String(applicant[key] ?? ""))) throw new Error("Applicant source identity changed. Refresh and try again.");
      const verifiedSourceRange = responsesSheet.getRange(resolvedSourceRow,1,1,responseLastColumn);
      const values = verifiedSourceRange.getValues()[0];
      if (!responseMatchesApplicant_(values,responseHeaders,fresh.object,fieldMap)) throw new Error("The source response changed. Refresh and try again.");
      selectionFenceSnapshot_(applicantsSheet.getParent(),true);
      selectionFenceApplicants_(applicantsSheet.getParent(),[fresh.object]);
      updateRowFieldsFromData_(applicantsSheet,row,fresh,{"Source Row":resolvedSourceRow});
      applicantRowData = fresh;
      resolved.values = verifiedSourceRange.getDisplayValues()[0];
    } finally {
      if (!alreadyLocked) lock.releaseLock();
    }
  }

  // The resolver already fetched display values for this response row. Reuse
  // them directly so the reviewer sees the exact same formatting as before.
  const responseValues = resolved.values;

  const fields = fieldMap
    .filter(field => field.showInReview)
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map(field => {
      const index = findFormFieldIndex_(responseHeaders, field.questionPrefix);

      if (index === -1) {
        return {
          key: field.key,
          label: field.questionPrefix,
          value: "Mapping not found. Please ask an administrator to update Form Field Map."
        };
      }

      return {
        key: field.key,
        label: responseHeaders[index],
        value: responseValues[index] || ""
      };
    });

  return { applicant: applicantRowData.object, fields };
}


function getLatestReviewMapsByTypes_(reviewsSheet, reviewTypes) {
  const targets = [...new Set(
    (reviewTypes || [])
      .map(type => normalizeUpper_(type))
      .filter(Boolean)
  )];
  const result = {};
  targets.forEach(type => { result[type] = {}; });

  if (!targets.length || reviewsSheet.getLastRow() < 2) return result;

  const headerInfo = getSheetHeaderMap_(reviewsSheet);
  const data = reviewsSheet
    .getRange(2, 1, reviewsSheet.getLastRow() - 1, headerInfo.headers.length)
    .getValues();

  const applicantIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const typeIndex = requireHeaderIndex_(headerInfo, "Review Type");
  const reviewerIndex = requireHeaderIndex_(headerInfo, "Reviewer Email");
  const decisionIndex = requireHeaderIndex_(headerInfo, "Decision");
  const notesIndex = requireHeaderIndex_(headerInfo, "Notes");
  const reviewedAtIndex = requireHeaderIndex_(headerInfo, "Reviewed At");
  const targetSet = new Set(targets);

  data.forEach((row, rowIndex) => {
    const type = normalizeUpper_(row[typeIndex]);
    if (!targetSet.has(type)) return;

    const applicantId = (row[applicantIndex] || "").toString().trim();
    if (!applicantId) return;

    const timestamp = toTimestamp_(row[reviewedAtIndex]);
    const order = timestamp === null ? rowIndex : timestamp;
    const existing = result[type][applicantId];

    if (existing && existing._order > order) return;

    result[type][applicantId] = {
      reviewType: type,
      reviewerEmail: normalizeEmail_(row[reviewerIndex]),
      decision: normalizeUpper_(row[decisionIndex]),
      notes: (row[notesIndex] || "").toString().trim(),
      reviewedAt: formatDateForWeb_(row[reviewedAtIndex]),
      _order: order
    };
  });

  targets.forEach(type => {
    Object.keys(result[type]).forEach(key => delete result[type][key]._order);
  });

  return result;
}


function getLatestReviewMapByType_(reviewsSheet, reviewType) {
  const map = {};
  if (reviewsSheet.getLastRow() < 2) return map;

  const headerInfo = getSheetHeaderMap_(reviewsSheet);
  const data = reviewsSheet
    .getRange(2, 1, reviewsSheet.getLastRow() - 1, headerInfo.headers.length)
    .getValues();

  const applicantIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const typeIndex = requireHeaderIndex_(headerInfo, "Review Type");
  const reviewerIndex = requireHeaderIndex_(headerInfo, "Reviewer Email");
  const decisionIndex = requireHeaderIndex_(headerInfo, "Decision");
  const notesIndex = requireHeaderIndex_(headerInfo, "Notes");
  const reviewedAtIndex = requireHeaderIndex_(headerInfo, "Reviewed At");
  const targetType = normalizeUpper_(reviewType);

  data.forEach((row, rowIndex) => {
    if (normalizeUpper_(row[typeIndex]) !== targetType) return;
    const applicantId = (row[applicantIndex] || "").toString().trim();
    if (!applicantId) return;

    const timestamp = toTimestamp_(row[reviewedAtIndex]);
    const order = timestamp === null ? rowIndex : timestamp;
    const existing = map[applicantId];
    if (existing && existing._order > order) return;

    map[applicantId] = {
      reviewType: normalizeUpper_(row[typeIndex]),
      reviewerEmail: normalizeEmail_(row[reviewerIndex]),
      decision: normalizeUpper_(row[decisionIndex]),
      notes: (row[notesIndex] || "").toString().trim(),
      reviewedAt: formatDateForWeb_(row[reviewedAtIndex]),
      _order: order
    };
  });

  Object.keys(map).forEach(key => delete map[key]._order);
  return map;
}


function extractAdminReviewContext_(notes) {
  const text = (notes || "").toString();
  const match = text.match(/(?:^|\n)\s*Context\s*:\s*([^\n\r]+)/i);
  return match ? normalizeUpper_(match[1]) : "";
}
function getReviewRowsForApplicant_(reviewsSheet, applicantId) {
  if (!reviewsSheet || reviewsSheet.getLastRow() < 2) {
    return { headerInfo:null, rows:[] };
  }

  const headerInfo = getSheetHeaderMap_(reviewsSheet);
  const applicantIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const targetApplicant = (applicantId || "").toString().trim();
  if (!targetApplicant) return { headerInfo, rows:[] };

  const matches = reviewsSheet
    .getRange(2, applicantIndex + 1, reviewsSheet.getLastRow() - 1, 1)
    .createTextFinder(targetApplicant)
    .matchEntireCell(true)
    .matchCase(false)
    .findAll();

  const rows = matches.map(match => {
    const values = reviewsSheet.getRange(match.getRow(), 1, 1, headerInfo.headers.length).getValues()[0];
    if (String(values[applicantIndex] || "").trim().toLowerCase() !== targetApplicant.toLowerCase()) throw new Error("Review identity changed during this read. Refresh and try again.");
    return {rowNumber:match.getRow(),values};
  });

  return { headerInfo, rows };
}


function getLatestReviewsForApplicant_(reviewsSheet, applicantId, existingLookup) {
  const lookup = existingLookup || getReviewRowsForApplicant_(reviewsSheet, applicantId);
  if (!lookup.headerInfo || !lookup.rows.length) return {};

  const headerInfo = lookup.headerInfo;
  const typeIndex = requireHeaderIndex_(headerInfo, "Review Type");
  const reviewerIndex = requireHeaderIndex_(headerInfo, "Reviewer Email");
  const decisionIndex = requireHeaderIndex_(headerInfo, "Decision");
  const notesIndex = requireHeaderIndex_(headerInfo, "Notes");
  const reviewedAtIndex = requireHeaderIndex_(headerInfo, "Reviewed At");
  const latest = {};

  lookup.rows.forEach(item => {
    const row = item.values;
    const type = normalizeUpper_(row[typeIndex]);
    if (!type) return;

    const timestamp = toTimestamp_(row[reviewedAtIndex]);
    const order = timestamp === null ? item.rowNumber : timestamp;
    const existing = latest[type];

    if (
      existing &&
      (existing._order > order ||
        (existing._order === order && existing._rowNumber > item.rowNumber))
    ) {
      return;
    }

    latest[type] = {
      reviewType: type,
      reviewerEmail: normalizeEmail_(row[reviewerIndex]),
      decision: normalizeUpper_(row[decisionIndex]),
      notes: (row[notesIndex] || "").toString().trim(),
      reviewedAt: row[reviewedAtIndex],
      _order: order,
      _rowNumber: item.rowNumber
    };
  });

  Object.keys(latest).forEach(type => {
    delete latest[type]._order;
    delete latest[type]._rowNumber;
    latest[type].reviewedAt = formatDateForWeb_(latest[type].reviewedAt);
  });

  return latest;
}


function getLatestReviewForApplicant_(reviewsSheet, applicantId, reviewType, decision) {
  const lookup = getReviewRowsForApplicant_(reviewsSheet, applicantId);
  if (!lookup.headerInfo || !lookup.rows.length) return null;

  const headerInfo = lookup.headerInfo;
  const typeIndex = requireHeaderIndex_(headerInfo, "Review Type");
  const reviewerIndex = requireHeaderIndex_(headerInfo, "Reviewer Email");
  const decisionIndex = requireHeaderIndex_(headerInfo, "Decision");
  const notesIndex = requireHeaderIndex_(headerInfo, "Notes");
  const reviewedAtIndex = requireHeaderIndex_(headerInfo, "Reviewed At");
  const targetType = normalizeUpper_(reviewType);
  const targetDecision = decision ? normalizeUpper_(decision) : "";
  let latest = null;
  let latestOrder = -Infinity;
  let latestRow = -Infinity;

  lookup.rows.forEach(item => {
    const row = item.values;
    if (normalizeUpper_(row[typeIndex]) !== targetType) return;
    if (targetDecision && normalizeUpper_(row[decisionIndex]) !== targetDecision) return;

    const timestamp = toTimestamp_(row[reviewedAtIndex]);
    const order = timestamp === null ? item.rowNumber : timestamp;
    if (order < latestOrder || (order === latestOrder && item.rowNumber < latestRow)) return;

    latestOrder = order;
    latestRow = item.rowNumber;
    latest = {
      reviewType: normalizeUpper_(row[typeIndex]),
      reviewerEmail: normalizeEmail_(row[reviewerIndex]),
      decision: normalizeUpper_(row[decisionIndex]),
      notes: (row[notesIndex] || "").toString().trim(),
      reviewedAt: formatDateForWeb_(row[reviewedAtIndex])
    };
  });

  return latest;
}


function buildAdminReviewForWeb_(review) {
  if (!review) return null;

  const reviewType = normalizeUpper_(review.reviewType);
  const isOverride = reviewType === "ADMIN_OVERRIDE";

  return {
    reviewType,
    kind: isOverride ? "OVERRIDE" : "REVIEW",
    title: isOverride ? "Admin Override" : "Admin Review",
    decision: review.decision || "",
    notes: isOverride
      ? extractAdminOverrideReason_(review.notes)
      : extractAdminReviewNote_(review.notes),
    reviewerEmail: review.reviewerEmail || "",
    reviewedAt: review.reviewedAt || ""
  };
}


function extractAdminOverrideReason_(notes) {
  const text = (notes || "").toString().trim();
  if (!text) return "";

  const lines = text.split(/\r?\n/);
  const reasonLine = lines.find(line =>
    /^\s*Override reason\s*:/i.test(line)
  );

  if (reasonLine) {
    return reasonLine.replace(/^\s*Override reason\s*:\s*/i, "").trim();
  }

  return lines
    .filter(line =>
      !/^\s*(Context|Previous effective decision|Original reviewer decision|Original reviewer)\s*:/i.test(line)
    )
    .join("\n")
    .trim();
}


function extractAdminReviewNote_(notes) {
  const text = (notes || "").toString().trim();
  if (!text) return "";

  const lines = text.split(/\r?\n/);
  const adminNoteLine = lines.find(line =>
    /^\s*Admin note\s*:/i.test(line)
  );

  if (adminNoteLine) {
    return adminNoteLine.replace(/^\s*Admin note\s*:\s*/i, "").trim();
  }

  return lines
    .filter(line => !/^\s*Context\s*:/i.test(line))
    .join("\n")
    .trim();
}


function normalizeEntryExamGrade_(value) {
  const raw = (value || "").toString().trim();
  const normalized = normalizeText_(raw);
  if (!normalized) return "";

  // Preserve the Dari labels already used by the admissions form.
  if (normalized.includes("صنف هفتم")) return "Grade 7";
  if (normalized.includes("صنف یازدهم")) return "Grade 11";

  const translatedDigits = normalized
    .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));

  // Match an explicit grade label first. Do not use an optional "Grade" prefix
  // here: "Grade 13" must never fall through and become "Grade 3".
  let match = translatedDigits.match(/\bgrade\s*[:\-]?\s*(\d{1,2})\b/i);
  if (!match) match = translatedDigits.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+grade\b/i);
  if (!match) match = translatedDigits.match(/صنف\s*[:\-]?\s*(\d{1,2})/i);
  if (!match) match = translatedDigits.match(/^\s*(\d{1,2})\s*$/);
  if (!match) return "";

  const number = Number(match[1]);
  return Number.isInteger(number) && number >= 1 && number <= 12
    ? `Grade ${number}`
    : "";
}


function getEmailHistoryForApplicantType_(sheet, applicantId, emailType) {
  const result = { latestAttempt:null, hasSuccessful:false };
  if (!sheet || sheet.getLastRow() < 2) return result;

  const headerInfo = getSheetHeaderMap_(sheet);
  const applicantIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const typeIndex = requireHeaderIndex_(headerInfo, "Email Type");
  const statusIndex = requireHeaderIndex_(headerInfo, "Status");
  const emailIdIndex = requireHeaderIndex_(headerInfo, "Email ID");
  const sentAtIndex = requireHeaderIndex_(headerInfo, "Sent At");
  const targetApplicant = (applicantId || "").toString().trim();
  const targetType = normalizeUpper_(emailType);
  if (!targetApplicant) return result;

  const matches = sheet
    .getRange(2, applicantIndex + 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(targetApplicant)
    .matchEntireCell(true)
    .matchCase(false)
    .findAll()
    .sort((a, b) => b.getRow() - a.getRow());

  for (let i = 0; i < matches.length; i++) {
    const row = sheet
      .getRange(matches[i].getRow(), 1, 1, headerInfo.headers.length)
      .getValues()[0];

    if (normalizeUpper_(row[typeIndex]) !== targetType) continue;

    const status = normalizeUpper_(row[statusIndex]);
    if (!result.latestAttempt) {
      result.latestAttempt = {
        emailId: (row[emailIdIndex] || "").toString().trim(),
        status,
        sentAt: formatDateForWeb_(row[sentAtIndex])
      };
    }

    if (status === EMAIL_STATUSES.SUCCESS) {
      result.hasSuccessful = true;
    }

    if (result.latestAttempt && result.hasSuccessful) break;
  }

  return result;
}



/** Return Applicant IDs that already have a successful Email Log entry of a type. */
function getSuccessfulEmailApplicantMap_(sheet, emailType) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const h = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const applicantIndex = requireHeaderIndex_(h, "Applicant ID");
  const typeIndex = requireHeaderIndex_(h, "Email Type");
  const statusIndex = requireHeaderIndex_(h, "Status");
  const targetType = normalizeUpper_(emailType);
  data.forEach(row => {
    if (normalizeUpper_(row[typeIndex]) !== targetType) return;
    if (normalizeUpper_(row[statusIndex]) !== EMAIL_STATUSES.SUCCESS) return;
    const id = (row[applicantIndex] || "").toString().trim();
    if (id) map[id] = true;
  });
  return map;
}

/** Latest background initial-application invitation queue status by applicant. */
function getApplicationInvitationQueueStatusMap_(ss) {
  const map = {};
  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return map;
  const h = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const applicantIndex = requireHeaderIndex_(h, "Applicant ID");
  const typeIndex = requireHeaderIndex_(h, "Email Type");
  const statusIndex = requireHeaderIndex_(h, "Status");
  data.forEach(row => {
    if (normalizeUpper_(row[typeIndex]) !== "APPLICATION_INVITATION") return;
    const id = (row[applicantIndex] || "").toString().trim();
    if (id) map[id] = normalizeUpper_(row[statusIndex]);
  });
  return map;
}


/**
 * Return the latest application-invitation queue status for one applicant.
 * Used only when an approved pre-application is opened/saved, so normal
 * PENDING review saves keep the fast path and avoid touching Email Queue.
 */
function getApplicationInvitationQueueStatusForApplicant_(ss, applicantId) {
  const targetId = (applicantId || "").toString().trim();
  if (!targetId) return "";
  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return "";

  const h = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const applicantIndex = requireHeaderIndex_(h, "Applicant ID");
  const typeIndex = requireHeaderIndex_(h, "Email Type");
  const statusIndex = requireHeaderIndex_(h, "Status");

  for (let i = data.length - 1; i >= 0; i--) {
    const row = data[i];
    if ((row[applicantIndex] || "").toString().trim() !== targetId) continue;
    if (normalizeUpper_(row[typeIndex]) !== "APPLICATION_INVITATION") continue;
    return normalizeUpper_(row[statusIndex]);
  }
  return "";
}


/**
 * Lightweight reviewer polling endpoint for bulk application invitations.
 * It lets the browser move successfully delivered applicants from Approved to
 * Invited without reloading the entire reviewer dashboard.
 */
function getReviewerApplicationInvitationQueueUpdates(applicantIds) {
  const reviewer = requireRole_("REVIEWER");
  const ids = [...new Set((applicantIds || [])
    .map(value => (value || "").toString().trim())
    .filter(Boolean))].slice(0, 100);

  if (!ids.length) return { updates:[] };

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const queueMap = getApplicationInvitationQueueStatusMap_(ss);
  const slice = getApplicantRowsByIds_(applicantsSheet, ids);
  const h = slice.headerInfo;
  const idIndex = requireHeaderIndex_(h, "Applicant ID");
  const reviewerIndex = requireHeaderIndex_(h, "Assigned Reviewer");
  const stageIndex = requireHeaderIndex_(h, "Current Stage");
  const decisionIndex = requireHeaderIndex_(h, "Pre-Application Decision");
  const sentIndex = requireHeaderIndex_(h, "Invitation Sent At");
  const codeIndex = requireHeaderIndex_(h, "Unique Code");

  const updates = [];
  slice.rows.forEach(entry => {
    const row = entry.values;
    const applicantId = (row[idIndex] || "").toString().trim();
    if (normalizeEmail_(row[reviewerIndex]) !== reviewer.email) return;

    updates.push({
      applicantId,
      currentStage: normalizeWorkflowStage_(row[stageIndex]) || STAGES.PRE_APPLICATION_REVIEW,
      preApplicationDecision: normalizeUpper_(row[decisionIndex]) || PREAPP_DECISIONS.PENDING,
      invitationSentAt: formatDateForWeb_(row[sentIndex]),
      uniqueCode: (row[codeIndex] || "").toString().trim(),
      invitationQueueStatus: queueMap[applicantId] || ""
    });
  });

  return { updates };
}


function getLatestEmailAttemptForType_(applicantId, emailType) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
  return getEmailHistoryForApplicantType_(sheet, applicantId, emailType).latestAttempt;
}


function hasSuccessfulEmailForType_(applicantId, emailType) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
  return getEmailHistoryForApplicantType_(sheet, applicantId, emailType).hasSuccessful;
}


// ============================================================================
// ADMIN NEEDS REVIEW
// ============================================================================


function getAdminApplicationData(applicantId) {
  const admin = requireRole_("ADMIN");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const responsesSheet = requireSheet_(ss, SHEETS.RESPONSES);
  const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);

  const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
  if (!applicantRow) {
    throw new Error("Applicant was not found.");
  }

  const reviewData = getApplicantFormReviewData_(
    applicantsSheet,
    responsesSheet,
    applicantRow, null, applicantId
  );

  const applicant = reviewData.applicant;

  // If this applicant currently has an OPEN Needs Review escalation,
  // always load the escalation case instead of the generic read-only
  // application view. This keeps Admin actions available even when the
  // applicant is opened from Assigned Applications, Pipeline, or another
  // Admin table rather than directly from the Needs Review tab.
  const applicantSummary = {
    applicantId: applicant["Applicant ID"] || "",
    fullName: applicant["Full Name"] || "",
    email: applicant["Email"] || "",
    appliedGrade: applicant["Applied Grade"] || "",
    assignedReviewer: normalizeEmail_(applicant["Assigned Reviewer"]),
    reviewerName: normalizeEmail_(applicant["Assigned Reviewer"]),
    reviewBatch: normalizeUpper_(applicant["Review Batch"]),
    currentStage: normalizeWorkflowStage_(applicant["Current Stage"]),
    preApplicationDecision:
      normalizeUpper_(applicant["Pre-Application Decision"]) || PREAPP_DECISIONS.PENDING,
    gibbonApplicationStatus:
      normalizeUpper_(applicant["Gibbon Application Status"]),
    entryExamGrade: applicant["Entry Exam Grade"] || ""
  };

  const reviewLookup = getReviewRowsForApplicant_(reviewsSheet, applicantSummary.applicantId);
  const needsReviewHistory = getNeedsReviewCaseHistory_(
    reviewsSheet,
    { [applicantSummary.applicantId]: applicantSummary },
    {}, reviewLookup
  );

  const activeNeedsReviewCase = needsReviewHistory.find(
    item => item.caseStatus === "OPEN"
  );

  if (activeNeedsReviewCase) {
    return getAdminNeedsReviewCase(
      applicantSummary.applicantId,
      activeNeedsReviewCase.reviewId
    );
  }

  const latestReviews = getLatestReviewsForApplicant_(reviewsSheet, applicantSummary.applicantId, reviewLookup);
  const latestPreReview = latestReviews.PRE_APPLICATION || null;
  const latestGibbonReview = latestReviews.GIBBON_APPLICATION || null;
  const latestAdminReview = latestReviews.ADMIN_REVIEW || null;
  const latestAdminOverride = latestReviews.ADMIN_OVERRIDE || null;

  const currentStage = normalizeWorkflowStage_(applicant["Current Stage"]);
  const currentDecision =
    normalizeUpper_(applicant["Pre-Application Decision"]) || PREAPP_DECISIONS.PENDING;

  const directReviewerDecision =
    latestPreReview &&
    (
      latestPreReview.decision === PREAPP_DECISIONS.APPROVED ||
      latestPreReview.decision === PREAPP_DECISIONS.INELIGIBLE
    ) &&
    currentDecision === latestPreReview.decision;

  const adminOverrideApplied =
    latestAdminOverride &&
    currentDecision === latestAdminOverride.decision;

  const queueStatus =
    currentStage === STAGES.PRE_APPLICATION_REVIEW &&
    currentDecision === PREAPP_DECISIONS.APPROVED
      ? getApplicationInvitationQueueStatusForApplicant_(ss, applicantId)
      : "";

  const queueLocked =
    queueStatus === EMAIL_QUEUE_STATUSES.QUEUED ||
    queueStatus === EMAIL_QUEUE_STATUSES.PROCESSING;

  const overrideAllowed =
    currentStage === STAGES.PRE_APPLICATION_REVIEW &&
    currentDecision !== PREAPP_DECISIONS.NEEDS_REVIEW &&
    !queueLocked &&
    (directReviewerDecision || adminOverrideApplied);

  let overrideBlockedReason = "";
  if (currentStage !== STAGES.PRE_APPLICATION_REVIEW) {
    overrideBlockedReason = "Admin Override is unavailable after the applicant moves beyond Pre-Application Review.";
  } else if (queueLocked) {
    overrideBlockedReason = "Admin Override is unavailable while the application invitation is queued or processing.";
  } else if (currentDecision === PREAPP_DECISIONS.NEEDS_REVIEW) {
    overrideBlockedReason = "Use the existing Needs Review resolution workflow for this applicant.";
  } else if (!directReviewerDecision && !adminOverrideApplied) {
    overrideBlockedReason = "Admin Override becomes available after a reviewer records an Approved or Ineligible decision.";
  }

  return {
    isEscalationCase: false,
    actionAllowed: false,
    overrideAllowed,
    overrideBlockedReason,
    invitationQueueStatus: queueStatus,
    applicantId: applicant["Applicant ID"] || "",
    fullName: applicant["Full Name"] || "",
    email: applicant["Email"] || "",
    appliedGrade: applicant["Applied Grade"] || "",
    entryExamGrade: applicant["Entry Exam Grade"] || "",
    assignedReviewer: normalizeEmail_(applicant["Assigned Reviewer"]),
    reviewBatch: normalizeUpper_(applicant["Review Batch"]),
    uniqueCode: (applicant["Unique Code"] || "").toString().trim(),
    gibbonCode: (applicant["Gibbon Code"] || "").toString().trim(),
    currentStage: normalizeWorkflowStage_(applicant["Current Stage"]),
    preApplicationDecision:
      normalizeUpper_(applicant["Pre-Application Decision"]) || PREAPP_DECISIONS.PENDING,
    gibbonApplicationStatus:
      normalizeUpper_(applicant["Gibbon Application Status"]),
    latestReviewerNotes:
      latestGibbonReview && normalizeUpper_(applicant["Current Stage"]) === STAGES.INVITED
        ? latestGibbonReview.notes
        : (latestPreReview ? latestPreReview.notes : ""),
    latestReviewerDecision:
      latestGibbonReview && normalizeUpper_(applicant["Current Stage"]) === STAGES.INVITED
        ? latestGibbonReview.decision
        : (latestPreReview ? latestPreReview.decision : ""),
    latestReviewerEmail:
      latestGibbonReview && normalizeUpper_(applicant["Current Stage"]) === STAGES.INVITED
        ? latestGibbonReview.reviewerEmail
        : (latestPreReview ? latestPreReview.reviewerEmail : ""),
    latestAdminReview: buildAdminReviewForWeb_(latestAdminReview),
    latestAdminOverride: buildAdminReviewForWeb_(latestAdminOverride),
    originalReviewerDecision: latestPreReview ? latestPreReview.decision : "",
    originalReviewerEmail: latestPreReview ? latestPreReview.reviewerEmail : "",
    fields: reviewData.fields,
    admin: admin.email
  };
  }, [applicantId]);
}



function ensureAdminOverrideReviewTypeValidation_(reviewsSheet, headerInfo) {
  const reviewTypeColumn = requireHeaderIndex_(headerInfo, "Review Type") + 1;
  const dataRows = Math.max(reviewsSheet.getMaxRows() - 1, 1);
  const sampleCell = reviewsSheet.getRange(2, reviewTypeColumn);
  const existingRule = sampleCell.getDataValidation();

  let allowedValues = [
    "PRE_APPLICATION",
    "GIBBON_APPLICATION",
    "ADMIN_REVIEW",
    "ADMIN_OVERRIDE"
  ];

  if (existingRule) {
    try {
      if (
        existingRule.getCriteriaType() ===
        SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST
      ) {
        const criteriaValues = existingRule.getCriteriaValues();
        const currentValues = Array.isArray(criteriaValues[0])
          ? criteriaValues[0]
              .map(value => normalizeUpper_(value))
              .filter(Boolean)
          : [];

        allowedValues = [...new Set(currentValues.concat("ADMIN_OVERRIDE"))];
      }
    } catch (error) {
      // Fall back to the known Reviews schema values above.
    }
  }

  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(allowedValues, true)
    .setAllowInvalid(false)
    .build();

  reviewsSheet
    .getRange(2, reviewTypeColumn, dataRows, 1)
    .setDataValidation(rule);
}


function adminOverridePreApplicationDecision(applicantId, decision, reason) {
  const admin = requireRole_("ADMIN");
  const normalizedDecision = normalizeUpper_(decision);
  const normalizedReason = (reason || "").toString().trim();

  const allowedDecisions = [
    PREAPP_DECISIONS.APPROVED,
    PREAPP_DECISIONS.INELIGIBLE,
    PREAPP_DECISIONS.PENDING
  ];

  if (!allowedDecisions.includes(normalizedDecision)) {
    throw new Error("Select Approved, Ineligible, or Pending as the override decision.");
  }

  if (!normalizedReason) {
    throw new Error("Please enter a reason for the Admin Override.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error(
      "The application is currently being updated by another request. Please wait a moment and try again."
    );
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

    const applicantLookup = getApplicantRowDataById_(applicantsSheet, applicantId);
    if (!applicantLookup) {
      throw new Error("Applicant was not found.");
    }

    const applicantRow = applicantLookup.row;
    const applicantRowData = applicantLookup.rowData;
    const applicant = applicantRowData.object;

    const currentStage =
      normalizeWorkflowStage_(applicant["Current Stage"]) || STAGES.PRE_APPLICATION_REVIEW;
    const currentDecision =
      normalizeUpper_(applicant["Pre-Application Decision"]) || PREAPP_DECISIONS.PENDING;

    if (currentStage !== STAGES.PRE_APPLICATION_REVIEW) {
      throw new Error(
        "Admin Override is unavailable after the applicant moves beyond Pre-Application Review."
      );
    }

    if (currentDecision === PREAPP_DECISIONS.NEEDS_REVIEW) {
      throw new Error(
        "Use the existing Needs Review resolution workflow for this applicant."
      );
    }

    if (currentDecision === PREAPP_DECISIONS.APPROVED) {
      const queueStatus = getApplicationInvitationQueueStatusForApplicant_(ss, applicantId);
      if (
        queueStatus === EMAIL_QUEUE_STATUSES.QUEUED ||
        queueStatus === EMAIL_QUEUE_STATUSES.PROCESSING
      ) {
        throw new Error(
          "Admin Override is unavailable while the application invitation is queued or processing."
        );
      }
    }

    const latestReviews = getLatestReviewsForApplicant_(reviewsSheet, applicantId);
    const latestPreReview = latestReviews.PRE_APPLICATION || null;
    const latestAdminOverride = latestReviews.ADMIN_OVERRIDE || null;

    const directReviewerDecision =
      latestPreReview &&
      (
        latestPreReview.decision === PREAPP_DECISIONS.APPROVED ||
        latestPreReview.decision === PREAPP_DECISIONS.INELIGIBLE
      ) &&
      currentDecision === latestPreReview.decision;

    const priorOverrideApplied =
      latestAdminOverride &&
      currentDecision === latestAdminOverride.decision;

    if (!directReviewerDecision && !priorOverrideApplied) {
      throw new Error(
        "Admin Override is only available for a reviewer Approved/Ineligible decision or an existing Admin Override."
      );
    }

    if (normalizedDecision === currentDecision) {
      throw new Error("The override decision must be different from the current effective decision.");
    }

    const now = new Date();

    updateRowFieldsFromData_(applicantsSheet, applicantRow, applicantRowData, {
      "Pre-Application Decision": normalizedDecision,
      "Current Stage": STAGES.PRE_APPLICATION_REVIEW,
      "Updated At": now
    });

    const originalReviewerDecision = latestPreReview ? latestPreReview.decision : "";
    const originalReviewerEmail = latestPreReview ? latestPreReview.reviewerEmail : "";

    const overrideNotes = [
      "Context: PRE_APPLICATION",
      `Override reason: ${normalizedReason}`,
      `Previous effective decision: ${currentDecision}`,
      originalReviewerDecision
        ? `Original reviewer decision: ${originalReviewerDecision}`
        : "",
      originalReviewerEmail
        ? `Original reviewer: ${originalReviewerEmail}`
        : ""
    ].filter(Boolean).join("\n");

    const reviewsHeaderInfo = getSheetHeaderMap_(reviewsSheet);
    ensureAdminOverrideReviewTypeValidation_(reviewsSheet, reviewsHeaderInfo);

    const reviewId = getNextSequenceIdFromHeaderInfo_(
      reviewsSheet,
      reviewsHeaderInfo,
      "Review ID",
      "REV-"
    );

    appendRecordWithHeaderInfo_(reviewsSheet, reviewsHeaderInfo, {
      "Review ID": reviewId,
      "Applicant ID": applicantId,
      "Review Type": "ADMIN_OVERRIDE",
      "Reviewer Email": admin.email,
      "Decision": normalizedDecision,
      "Notes": overrideNotes,
      "Reviewed At": now,
      "Updated At": now
    });

    appendAuditLog_(
      auditSheet,
      applicantId,
      admin.email,
      "ADMIN_PRE_APPLICATION_OVERRIDE",
      currentDecision,
      normalizedDecision,
      overrideNotes
    );

    return {
      success: true,
      applicantId,
      previousDecision: currentDecision,
      decision: normalizedDecision,
      reason: normalizedReason,
      reviewId
    };

  } finally {
    lock.releaseLock();
  }
}


function getAdminNeedsReviewCase(applicantId, escalationReviewId) {
  const admin = requireRole_("ADMIN");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const responsesSheet = requireSheet_(ss, SHEETS.RESPONSES);
  const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);

  const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
  if (!applicantRow) {
    throw new Error("Applicant was not found.");
  }

  const reviewData = getApplicantFormReviewData_(
    applicantsSheet,
    responsesSheet,
    applicantRow, null, applicantId
  );

  const applicant = reviewData.applicant;

  const applicantSummary = {
    applicantId: applicant["Applicant ID"] || "",
    fullName: applicant["Full Name"] || "",
    email: applicant["Email"] || "",
    appliedGrade: applicant["Applied Grade"] || "",
    assignedReviewer: normalizeEmail_(applicant["Assigned Reviewer"]),
    reviewerName: normalizeEmail_(applicant["Assigned Reviewer"]),
    reviewBatch: normalizeUpper_(applicant["Review Batch"]),
    currentStage: normalizeWorkflowStage_(applicant["Current Stage"]),
    preApplicationDecision:
      normalizeUpper_(applicant["Pre-Application Decision"]) || PREAPP_DECISIONS.PENDING,
    gibbonApplicationStatus:
      normalizeUpper_(applicant["Gibbon Application Status"]),
    entryExamGrade: applicant["Entry Exam Grade"] || ""
  };

  const history = getNeedsReviewCaseHistory_(
    reviewsSheet,
    { [applicantSummary.applicantId]: applicantSummary },
    {}, getReviewRowsForApplicant_(reviewsSheet, applicantSummary.applicantId)
  );

  let historyCase = null;

  if (escalationReviewId) {
    historyCase = history.find(
      item => item.reviewId === (escalationReviewId || "").toString().trim()
    );
  } else {
    historyCase = history.find(item => item.caseStatus === "OPEN") || history[0] || null;
  }

  if (!historyCase) {
    throw new Error("No Needs Review history was found for this applicant.");
  }

  const preDecision =
    normalizeUpper_(applicant["Pre-Application Decision"]) || PREAPP_DECISIONS.PENDING;

  const gibbonStatus =
    normalizeUpper_(applicant["Gibbon Application Status"]);

  const currentStage =
    normalizeUpper_(applicant["Current Stage"]);

  const currentlyOpen =
    historyCase.caseStatus === "OPEN" &&
    (
      (
        historyCase.reviewType === "PRE_APPLICATION" &&
        preDecision === PREAPP_DECISIONS.NEEDS_REVIEW
      ) ||
      (
        historyCase.reviewType === "GIBBON_APPLICATION" &&
        currentStage === STAGES.INVITED &&
        gibbonStatus === GIBBON_STATUSES.NEEDS_REVIEW
      )
    );

  // Reopening is intentionally limited to closed pre-application
  // escalations that have not progressed beyond PRE_APPLICATION_REVIEW.
  // NEEDS_REVIEW is also allowed here as a recovery state: an earlier reopen
  // may have updated Applicants before the REOPENED history row was saved.
  const reopenAllowed =
    historyCase.caseStatus === "CLOSED" &&
    historyCase.reviewType === "PRE_APPLICATION" &&
    currentStage === STAGES.PRE_APPLICATION_REVIEW &&
    (
      preDecision === PREAPP_DECISIONS.APPROVED ||
      preDecision === PREAPP_DECISIONS.INELIGIBLE ||
      preDecision === PREAPP_DECISIONS.NEEDS_REVIEW
    );

  return {
    isEscalationCase: true,
    escalationReviewId: historyCase.reviewId,
    caseStatus: historyCase.caseStatus,
    actionAllowed: currentlyOpen,
    reopenAllowed,
    applicantId: applicant["Applicant ID"] || "",
    fullName: applicant["Full Name"] || "",
    email: applicant["Email"] || "",
    appliedGrade: applicant["Applied Grade"] || "",
    entryExamGrade: applicant["Entry Exam Grade"] || "",
    assignedReviewer: normalizeEmail_(applicant["Assigned Reviewer"]),
    reviewBatch: normalizeUpper_(applicant["Review Batch"]),
    uniqueCode: (applicant["Unique Code"] || "").toString().trim(),
    gibbonCode: (applicant["Gibbon Code"] || "").toString().trim(),
    currentStage,
    preApplicationDecision: preDecision,
    gibbonApplicationStatus: gibbonStatus,
    reviewType: historyCase.reviewType,
    reviewerNotes: historyCase.reviewNotes || "",
    reviewerEmail: historyCase.reviewerEmail || normalizeEmail_(applicant["Assigned Reviewer"]),
    reviewedAt: historyCase.reviewedAt || "",
    resolutionDecision: historyCase.resolutionDecision || "",
    resolutionNotes: historyCase.resolutionNotes || "",
    resolvedAt: historyCase.resolvedAt || "",
    resolvedBy: historyCase.resolvedBy || "",
    previousResolutionDecision: historyCase.previousResolutionDecision || "",
    previousResolutionNotes: historyCase.previousResolutionNotes || "",
    previousResolvedAt: historyCase.previousResolvedAt || "",
    previousResolvedBy: historyCase.previousResolvedBy || "",
    reopenedAt: historyCase.reopenedAt || "",
    reopenedBy: historyCase.reopenedBy || "",
    reopenNotes: historyCase.reopenNotes || "",
    fields: reviewData.fields,
    admin: admin.email
  };
}


function reopenAdminNeedsReview(applicantId, notes, escalationReviewId) {
  const admin = requireRole_("ADMIN");
  const normalizedNotes = (notes || "").toString().trim();
  const targetReviewId = (escalationReviewId || "").toString().trim();

  if (!normalizedNotes) {
    throw new Error("Please enter a reason for reopening this case.");
  }

  if (!targetReviewId) {
    throw new Error("The Needs Review case could not be identified.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error(
      "The application is currently being updated by another request. Please wait a moment and try again."
    );
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

    const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
    if (!applicantRow) {
      throw new Error("Applicant was not found.");
    }

    const escalation = getReviewRecordById_(reviewsSheet, targetReviewId);

    if (
      !escalation ||
      escalation.applicantId !== (applicantId || "").toString().trim() ||
      escalation.reviewType !== "PRE_APPLICATION" ||
      escalation.decision !== PREAPP_DECISIONS.NEEDS_REVIEW
    ) {
      throw new Error(
        "Only a closed pre-application Needs Review case can be reopened with this action."
      );
    }

    const applicant = getRowObject_(applicantsSheet, applicantRow);
    const currentStage =
      normalizeWorkflowStage_(applicant["Current Stage"]);
    const preDecision =
      normalizeUpper_(applicant["Pre-Application Decision"]) ||
      PREAPP_DECISIONS.PENDING;

    const summary = {
      applicantId: (applicantId || "").toString().trim(),
      currentStage,
      preApplicationDecision: preDecision,
      gibbonApplicationStatus:
        normalizeUpper_(applicant["Gibbon Application Status"]),
      fullName: applicant["Full Name"] || "",
      email: applicant["Email"] || "",
      appliedGrade: applicant["Applied Grade"] || "",
      assignedReviewer: normalizeEmail_(applicant["Assigned Reviewer"]),
      reviewBatch: normalizeUpper_(applicant["Review Batch"]),
      entryExamGrade: applicant["Entry Exam Grade"] || ""
    };

    const history = getNeedsReviewCaseHistory_(
      reviewsSheet,
      { [summary.applicantId]: summary },
      {}, getReviewRowsForApplicant_(reviewsSheet, summary.applicantId)
    );

    const historyCase = history.find(
      item => item.reviewId === targetReviewId
    );

    if (!historyCase || historyCase.caseStatus !== "CLOSED") {
      throw new Error("Only a closed Needs Review case can be reopened.");
    }

    if (currentStage !== STAGES.PRE_APPLICATION_REVIEW) {
      throw new Error(
        "This applicant has already progressed beyond pre-application review. Reopening a later-stage case requires a separate rollback workflow."
      );
    }

    const interruptedReopen =
      preDecision === PREAPP_DECISIONS.NEEDS_REVIEW;

    if (
      preDecision !== PREAPP_DECISIONS.APPROVED &&
      preDecision !== PREAPP_DECISIONS.INELIGIBLE &&
      !interruptedReopen
    ) {
      throw new Error(
        "This closed case can only be reopened when the current pre-application decision is Approved, Ineligible, or is recovering from an interrupted reopen."
      );
    }

    // If a previous reopen was interrupted after Applicants had already been
    // changed to NEEDS_REVIEW, recover the original closed decision from the
    // case history so the new REOPENED event still has a correct audit trail.
    const previousDecision = interruptedReopen
      ? (
          historyCase.resolutionDecision ||
          historyCase.previousResolutionDecision ||
          "RESOLVED"
        )
      : preDecision;

    const now = new Date();

    const reviewId = getNextSequenceId_(
      reviewsSheet,
      "Review ID",
      "REV-"
    );

    const adminReviewNotes = [
      "Context: PRE_APPLICATION",
      `Escalation Review ID: ${targetReviewId}`,
      `Previous decision: ${previousDecision}`,
      interruptedReopen ? "Recovery: interrupted reopen completed" : "",
      `Admin note: ${normalizedNotes}`
    ].filter(Boolean).join("\n");

    // Save the REOPENED history event first. If the Reviews sheet rejects it
    // (for example because REOPENED is missing from data validation), the
    // applicant is not changed and cannot be left in another half-reopened
    // state.
    appendRecordByHeaders_(reviewsSheet, {
      "Review ID": reviewId,
      "Applicant ID": applicantId,
      "Review Type": "ADMIN_REVIEW",
      "Reviewer Email": admin.email,
      "Decision": "REOPENED",
      "Notes": adminReviewNotes,
      "Reviewed At": now,
      "Updated At": now
    });

    updateRowFields_(applicantsSheet, applicantRow, {
      "Pre-Application Decision": PREAPP_DECISIONS.NEEDS_REVIEW,
      "Current Stage": STAGES.PRE_APPLICATION_REVIEW,
      "Updated At": now
    });

    appendAuditLog_(
      auditSheet,
      applicantId,
      admin.email,
      "ADMIN_REVIEW_REOPENED",
      previousDecision,
      PREAPP_DECISIONS.NEEDS_REVIEW,
      adminReviewNotes
    );

    return {
      success: true,
      applicantId,
      escalationReviewId: targetReviewId,
      previousDecision,
      caseStatus: "OPEN"
    };

  } finally {
    lock.releaseLock();
  }
}


function resolveAdminNeedsReview(
  applicantId,
  action,
  notes,
  entryExamGrade,
  escalationReviewId
) {
  const admin = requireRole_("ADMIN");
  const normalizedAction = normalizeUpper_(action);
  const normalizedNotes = (notes || "").toString().trim();

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The application is currently being updated by another request. Please wait a moment and try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

    const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
    if (!applicantRow) {
      throw new Error("Applicant was not found.");
    }

    // Read the applicant before validating the escalation history.
    // getNeedsReviewCaseHistory_ uses the applicant's current stage/decision
    // to determine whether a Needs Review case is truly still OPEN.
    const applicant = getRowObject_(applicantsSheet, applicantRow);
    selectionFenceApplicants_(ss,[applicant]);

    let expectedContext = "";

    if (escalationReviewId) {
      const escalation = getReviewRecordById_(reviewsSheet, escalationReviewId);

      if (
        !escalation ||
        escalation.applicantId !== (applicantId || "").toString().trim() ||
        escalation.decision !== PREAPP_DECISIONS.NEEDS_REVIEW ||
        (
          escalation.reviewType !== "PRE_APPLICATION" &&
          escalation.reviewType !== "GIBBON_APPLICATION"
        )
      ) {
        throw new Error("The selected Needs Review case could not be verified.");
      }

      expectedContext = escalation.reviewType;

      const summary = {
        applicantId: (applicantId || "").toString().trim(),
        currentStage: normalizeWorkflowStage_(applicant["Current Stage"]),
        preApplicationDecision:
          normalizeUpper_(applicant["Pre-Application Decision"]) || PREAPP_DECISIONS.PENDING,
        gibbonApplicationStatus:
          normalizeUpper_(applicant["Gibbon Application Status"]),
        fullName: applicant["Full Name"] || "",
        email: applicant["Email"] || "",
        appliedGrade: applicant["Applied Grade"] || "",
        assignedReviewer: normalizeEmail_(applicant["Assigned Reviewer"]),
        reviewBatch: normalizeUpper_(applicant["Review Batch"]),
        entryExamGrade: applicant["Entry Exam Grade"] || ""
      };

      const history = getNeedsReviewCaseHistory_(
        reviewsSheet,
        { [summary.applicantId]: summary },
        {}, getReviewRowsForApplicant_(reviewsSheet, summary.applicantId)
      );

      const currentCase = history.find(
        item => item.reviewId === escalationReviewId
      );

      if (!currentCase || currentCase.caseStatus !== "OPEN") {
        throw new Error("This Needs Review case has already been resolved or returned.");
      }
    }

    const preDecision =
      normalizeUpper_(applicant["Pre-Application Decision"]) || PREAPP_DECISIONS.PENDING;
    const gibbonStatus =
      normalizeUpper_(applicant["Gibbon Application Status"]);
    const currentStage =
      normalizeUpper_(applicant["Current Stage"]);

    let reviewContext = "";
    let adminDecision = "";
    let previousValue = "";
    let newValue = "";
    const updates = { "Updated At": new Date() };

    if (
      currentStage === STAGES.INVITED &&
      gibbonStatus === GIBBON_STATUSES.NEEDS_REVIEW
    ) {
      reviewContext = "GIBBON_APPLICATION";
      previousValue = GIBBON_STATUSES.NEEDS_REVIEW;

      if (normalizedAction === "RETURN_TO_REVIEWER") {
        updates["Gibbon Application Status"] = "";
        updates["Current Stage"] = STAGES.INVITED;
        adminDecision = "RETURNED_TO_REVIEWER";
        newValue = "RETURNED_TO_REVIEWER";
      } else if (normalizedAction === "VERIFY_GIBBON") {
        const normalizedExamGrade = normalizeEntryExamGrade_(entryExamGrade);
        selectionFenceGuard_(ss,normalizedExamGrade);
        if (!normalizedExamGrade || !isActiveAdmissionsGrade_(normalizedExamGrade)) {
          throw new Error(`Please select an active Entry Exam Grade: ${getActiveGrades_().join(", ")}.`);
        }

        const storedCode =
          normalizeUniqueCode_(applicant["Gibbon Code"]) ||
          normalizeUniqueCode_(applicant["Unique Code"]);

        if (!storedCode) {
          throw new Error("The applicant does not have a valid Gibbon/unique code to verify.");
        }

        updates["Gibbon Application Status"] = GIBBON_STATUSES.VERIFIED;
        updates["Gibbon Code"] = storedCode;
        updates["Code Match"] = "MATCH";
        updates["Entry Exam Grade"] = normalizedExamGrade;
        updates["Current Stage"] = STAGES.ENTRY_EXAM;
        adminDecision = GIBBON_STATUSES.VERIFIED;
        newValue = `${GIBBON_STATUSES.VERIFIED} / ${STAGES.ENTRY_EXAM}`;
      } else {
        throw new Error("Please choose a valid admin action for this Gibbon review.");
      }

    } else if (preDecision === PREAPP_DECISIONS.NEEDS_REVIEW) {
      reviewContext = "PRE_APPLICATION";
      previousValue = PREAPP_DECISIONS.NEEDS_REVIEW;

      if (normalizedAction === "RETURN_TO_REVIEWER") {
        updates["Pre-Application Decision"] = PREAPP_DECISIONS.PENDING;
        updates["Current Stage"] = STAGES.PRE_APPLICATION_REVIEW;
        adminDecision = "RETURNED_TO_REVIEWER";
        newValue = PREAPP_DECISIONS.PENDING;
      } else if (normalizedAction === "APPROVE_PRE_APPLICATION") {
        updates["Pre-Application Decision"] = PREAPP_DECISIONS.APPROVED;
        updates["Current Stage"] = STAGES.PRE_APPLICATION_REVIEW;
        adminDecision = PREAPP_DECISIONS.APPROVED;
        newValue = PREAPP_DECISIONS.APPROVED;
      } else if (normalizedAction === "INELIGIBLE_PRE_APPLICATION") {
        updates["Pre-Application Decision"] = PREAPP_DECISIONS.INELIGIBLE;
        updates["Current Stage"] = STAGES.PRE_APPLICATION_REVIEW;
        adminDecision = PREAPP_DECISIONS.INELIGIBLE;
        newValue = PREAPP_DECISIONS.INELIGIBLE;
      } else {
        throw new Error("Please choose a valid admin action for this pre-application review.");
      }

    } else {
      throw new Error("This application is no longer waiting for admin review.");
    }

    if (expectedContext && reviewContext !== expectedContext) {
      throw new Error("This Needs Review case is no longer the active case for this application.");
    }

    const now = updates["Updated At"];
    updateRowFields_(applicantsSheet, applicantRow, updates);

    const reviewId = getNextSequenceId_(reviewsSheet, "Review ID", "REV-");
    const adminReviewNotes = [
      `Context: ${reviewContext}`,
      normalizedNotes ? `Admin note: ${normalizedNotes}` : ""
    ].filter(Boolean).join("\n");

    appendRecordByHeaders_(reviewsSheet, {
      "Review ID": reviewId,
      "Applicant ID": applicantId,
      "Review Type": "ADMIN_REVIEW",
      "Reviewer Email": admin.email,
      "Decision": adminDecision,
      "Notes": adminReviewNotes,
      "Reviewed At": now,
      "Updated At": now
    });

    appendAuditLog_(
      auditSheet,
      applicantId,
      admin.email,
      "ADMIN_REVIEW_RESOLVED",
      previousValue,
      newValue,
      adminReviewNotes || `Admin resolved ${reviewContext} escalation.`
    );

    return {
      success: true,
      applicantId,
      action: normalizedAction,
      reviewContext,
      currentStage: updates["Current Stage"] || currentStage
    };

  } finally {
    lock.releaseLock();
  }
}


// ============================================================================
// TEST-DATA MIGRATION HELPER
// ============================================================================

/**
 * Optional one-time helper for TEST DATA ONLY.
 * Converts legacy B01/B02 reviewer codes to R01/R02 in Review Batches,
 * Applicants (including Unique Code/Gibbon Code), and Assignments.
 *
 * Do not run this after real applicants have received B-prefixed codes by email.
 */
function migrateTestReviewerPrefixBToR() {
  requireRole_("ADMIN");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceMaintenance_(ss, () => {
  const changes = {
    reviewBatches: 0,
    applicants: 0,
    assignments: 0
  };

  const reviewBatchesSheet = requireSheet_(ss, SHEETS.REVIEW_BATCHES);
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const assignmentsSheet = requireSheet_(ss, SHEETS.ASSIGNMENTS);

  function convert(value) {
    const text = (value || "").toString().trim().toUpperCase();
    const match = text.match(/^B(\d{2})(.*)$/);
    return match ? `R${match[1]}${match[2]}` : value;
  }

  if (reviewBatchesSheet.getLastRow() >= 2) {
    const headers = getSheetHeaderMap_(reviewBatchesSheet);
    const range = reviewBatchesSheet.getRange(
      2, 1, reviewBatchesSheet.getLastRow() - 1, headers.headers.length
    );
    const rows = range.getValues();
    const batchIndex = requireHeaderIndex_(headers, "Batch ID");

    rows.forEach(row => {
      const next = convert(row[batchIndex]);
      if (next !== row[batchIndex]) {
        row[batchIndex] = next;
        changes.reviewBatches++;
      }
    });
    range.setValues(rows);
  }

  if (applicantsSheet.getLastRow() >= 2) {
    const headers = getSheetHeaderMap_(applicantsSheet);
    const range = applicantsSheet.getRange(
      2, 1, applicantsSheet.getLastRow() - 1, headers.headers.length
    );
    const rows = range.getValues();
    const batchIndex = requireHeaderIndex_(headers, "Review Batch");
    const uniqueCodeIndex = requireHeaderIndex_(headers, "Unique Code");
    const gibbonCodeIndex = requireHeaderIndex_(headers, "Gibbon Code");

    rows.forEach(row => {
      let changed = false;
      [batchIndex, uniqueCodeIndex, gibbonCodeIndex].forEach(index => {
        const next = convert(row[index]);
        if (next !== row[index]) {
          row[index] = next;
          changed = true;
        }
      });
      if (changed) changes.applicants++;
    });
    range.setValues(rows);
  }

  if (assignmentsSheet.getLastRow() >= 2) {
    const headers = getSheetHeaderMap_(assignmentsSheet);
    const batchIndex = headers.map["Review Batch"];

    if (batchIndex !== undefined) {
      const range = assignmentsSheet.getRange(
        2, 1, assignmentsSheet.getLastRow() - 1, headers.headers.length
      );
      const rows = range.getValues();

      rows.forEach(row => {
        const next = convert(row[batchIndex]);
        if (next !== row[batchIndex]) {
          row[batchIndex] = next;
          changes.assignments++;
        }
      });
      range.setValues(rows);
    }
  }

  return changes;
  });
}


// ============================================================================
// GENERIC SHEET HELPERS
// ============================================================================

function requireSheet_(spreadsheet, sheetName) {
  const sheet = spreadsheet.getSheetByName(sheetName);

  if (!sheet) {
    throw new Error(`Required sheet "${sheetName}" was not found.`);
  }

  return sheet;
}


function getSheetHeaderCacheKey_(sheet) {
  return `${HEADER_CACHE_PREFIX}${sheet.getSheetId()}`;
}

function getSheetHeaderMap_(sheet, bypassCache) {
  const cache = bypassCache ? null : CacheService.getScriptCache();
  const cacheKey = bypassCache ? null : getSheetHeaderCacheKey_(sheet);
  const cached = bypassCache ? null : cache.get(cacheKey);

  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      if (
        parsed &&
        Array.isArray(parsed.headers) &&
        parsed.map &&
        typeof parsed.map === "object"
      ) {
        return parsed;
      }
    } catch (_) {
      try { cache.remove(cacheKey); } catch (_) {}
    }
  }

  const lastColumn = sheet.getLastColumn();

  if (lastColumn < 1) {
    throw new Error(`Sheet "${sheet.getName()}" does not have headers.`);
  }

  const headers = sheet
    .getRange(1, 1, 1, lastColumn)
    .getDisplayValues()[0]
    .map(header => (header || "").toString().trim());

  const map = {};

  headers.forEach((header, index) => {
    if (!header) return;

    if (Object.prototype.hasOwnProperty.call(map, header)) {
      throw new Error(
        `Sheet "${sheet.getName()}" contains duplicate header "${header}".`
      );
    }

    map[header] = index;
  });

  const result = { headers, map };
  if (bypassCache) return result; // Fresh reads need no duplicate cache publication.
  try {
    cache.put(cacheKey, JSON.stringify(result), HEADER_CACHE_TTL_SECONDS);
  } catch (_) {
    // Header caching is an optimization only.
  }

  return result;
}


function requireHeaderIndex_(headerInfo, headerName) {
  const index = headerInfo.map[headerName];

  if (index === undefined) {
    throw new Error(`Required column "${headerName}" was not found.`);
  }

  return index;
}


function setRowValueByHeader_(row, headerMap, headerName, value) {
  const index = headerMap[headerName];

  if (index === undefined) {
    throw new Error(`Applicants column "${headerName}" was not found.`);
  }

  row[index] = value;
}


function rowToObject_(headers, row) {
  const result = {};

  headers.forEach((header, index) => {
    if (!header) return;
    result[header] = row[index];
  });

  return result;
}


function getRowObject_(sheet, rowNumber) {
  const headerInfo = getSheetHeaderMap_(sheet);
  const values = sheet
    .getRange(rowNumber, 1, 1, headerInfo.headers.length)
    .getValues()[0];

  return rowToObject_(headerInfo.headers, values);
}


// Performance helper: keep the header map + row values together so a request
// that reads a row and then updates it does not immediately fetch the same row
// a second time. This is intentionally request-local; no applicant data is
// cached across web-app calls.
function getRowData_(sheet, rowNumber, headerInfo) {
  const info = headerInfo || getSheetHeaderMap_(sheet);
  const values = sheet
    .getRange(rowNumber, 1, 1, info.headers.length)
    .getValues()[0];

  return {
    headerInfo: info,
    values,
    object: rowToObject_(info.headers, values)
  };
}


function updateRowFieldsFromData_(sheet, rowNumber, rowData, updates) {
  if (!rowData || !rowData.headerInfo || !Array.isArray(rowData.values)) {
    throw new Error("Row data is required for an in-memory row update.");
  }

  const headerInfo = rowData.headerInfo;
  const row = rowData.values.slice();

  Object.keys(updates).forEach(headerName => {
    const index = requireHeaderIndex_(headerInfo, headerName);
    row[index] = updates[headerName];
  });

  batchUpdateRowsByFields_(sheet, [{ row:rowNumber, updates }], null, true);
  rowData.values = row;
  rowData.object = rowToObject_(headerInfo.headers, row);
  return rowData.object;
}


function updateRowFields_(sheet, rowNumber, updates) {
  batchUpdateRowsByFields_(sheet, [{ row:rowNumber, updates }], null, true);
}


function appendRecordWithHeaderInfo_(sheet, headerInfo, record) {
  const row = headerInfo.headers.map(header =>
    Object.prototype.hasOwnProperty.call(record, header)
      ? record[header]
      : ""
  );

  const targetRow = selectionSharedAppendRow_(sheet,headerInfo,[record]);
  sheet
    .getRange(targetRow, 1, 1, headerInfo.headers.length)
    .setValues([row]);
  if (SELECTION_FENCE_MEMO_?.state?.claim) SpreadsheetApp.flush();
  if (sheet.getName() === SHEETS.APPLICANTS) invalidateAdminApplicantIndex_();

  return targetRow;
}


function appendRecordByHeaders_(sheet, record) {
  const headerInfo = getSheetHeaderMap_(sheet);
  return appendRecordWithHeaderInfo_(sheet, headerInfo, record);
}


function appendRecordsByHeaders_(sheet, records) {
  if (!records || records.length === 0) return;

  const headerInfo = getSheetHeaderMap_(sheet);

  const rows = records.map(record =>
    headerInfo.headers.map(header =>
      Object.prototype.hasOwnProperty.call(record, header)
        ? record[header]
        : ""
    )
  );

  sheet
    .getRange(selectionSharedAppendRow_(sheet,headerInfo,records), 1, rows.length, headerInfo.headers.length)
    .setValues(rows);
  if (SELECTION_FENCE_MEMO_?.state?.claim) SpreadsheetApp.flush();
  if (sheet.getName() === SHEETS.APPLICANTS) invalidateAdminApplicantIndex_();
}


function findRowByValue_(sheet, headerName, value) {
  const headerInfo = getSheetHeaderMap_(sheet);
  const column = requireHeaderIndex_(headerInfo, headerName) + 1;

  if (sheet.getLastRow() < 2) return null;

  const range = sheet.getRange(2, column, sheet.getLastRow() - 1, 1);
  const textFinder = range
    .createTextFinder((value == null ? "" : String(value)).trim())
    .matchEntireCell(true)
    .matchCase(false);

  const match = textFinder.findNext();
  return match ? match.getRow() : null;
}


function getNextSequenceNumberFromHeaderInfo_(sheet, headerInfo, idHeader, prefix) {
  const reserved = selectionSharedSequence_(sheet,headerInfo,idHeader,prefix);
  if (reserved!==null) return reserved;
  const column = requireHeaderIndex_(headerInfo, idHeader) + 1;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 1;

  // Row order, displayed formatting and imported tails are not sequence evidence.
  // Read only stored IDs; no persistent or cross-request maximum cache.
  const validId = new RegExp('^' + escapeRegExp_(prefix) + '(\\d+)$');
  const ids = sheet.getRange(2,column,lastRow-1,1).getValues();
  let highest = 0;
  ids.forEach(([id]) => {
    const match = String(id ?? '').trim().match(validId);
    if (!match) return;
    const number = Number(match[1]);
    if (!Number.isSafeInteger(number)) throw new Error('Cannot allocate a safe sequence ID from the existing identifiers.');
    highest = Math.max(highest,number);
  });
  if (!Number.isSafeInteger(highest+1)) throw new Error('Cannot allocate a safe sequence ID beyond the existing identifiers.');
  return highest+1;
}


function getNextSequenceNumber_(sheet, idHeader, prefix) {
  const headerInfo = getSheetHeaderMap_(sheet);
  return getNextSequenceNumberFromHeaderInfo_(
    sheet, headerInfo, idHeader, prefix
  );
}


function getNextSequenceIdFromHeaderInfo_(sheet, headerInfo, idHeader, prefix) {
  const next = getNextSequenceNumberFromHeaderInfo_(
    sheet, headerInfo, idHeader, prefix
  );
  return `${prefix}${String(next).padStart(5, "0")}`;
}


function getNextSequenceId_(sheet, idHeader, prefix) {
  const headerInfo = getSheetHeaderMap_(sheet);
  return getNextSequenceIdFromHeaderInfo_(
    sheet, headerInfo, idHeader, prefix
  );
}



function batchUpdateRowsByFields_(sheet, rowUpdates, reservedRange, exactFields) {
  if (!sheet || !Array.isArray(rowUpdates) || !rowUpdates.length) return 0;
  const h = getSheetHeaderMap_(sheet);
  // Private journal callers supply verified ownership/tuples. Ordinary callers
  // retain the original populated-row bound; reserved writes never append.
  if (reservedRange && (!LockService.getScriptLock().hasLock() || reservedRange.sheetId!==String(sheet.getSheetId()) ||
      !Number.isSafeInteger(reservedRange.start) || reservedRange.start<2 || !Number.isSafeInteger(reservedRange.count) || reservedRange.count<1 ||
      reservedRange.start+reservedRange.count-1>sheet.getMaxRows() || reservedRange.schemaHash!==selectionJournalHash_(h.headers))) throw new Error("Invalid reserved batch bounds.");
  const maxRow = reservedRange ? reservedRange.start+reservedRange.count-1 : sheet.getLastRow();
  const perRow = new Map();
  rowUpdates.forEach(entry => {
    const row = Number(entry.row);
    if (!Number.isInteger(row) || row < (reservedRange?reservedRange.start:2) || row > maxRow) {
      throw new Error(`Invalid row ${entry.row} while updating ${sheet.getName()}.`);
    }
    const old = perRow.get(row) || {};
    Object.assign(old, entry.updates || {});
    perRow.set(row, old);
  });
  const changes = [...perRow].sort((a,b) => a[0] - b[0]);
  const cols = [...new Set(changes.flatMap(([_, updates]) =>
    Object.keys(updates).map(name => requireHeaderIndex_(h, name) + 1)))].sort((a,b)=>a-b);
  if (!cols.length) return 0;
  // Ordinary row/cohort edits must not replay gap cells or array spill values.
  // Reserved lottery writes retain their existing verified batching below.
  if (exactFields) {
    if (reservedRange) throw new Error("Exact field writes cannot use reserved batch bounds.");
    try {
      changes.forEach(([row, updates]) => {
        const runs = [];
        Object.keys(updates).map(name => ({ column:h.map[name] + 1, value:updates[name] }))
          .sort((a,b) => a.column - b.column).forEach(item => {
            const last = runs[runs.length - 1];
            if (last && item.column === last.start + last.values.length) last.values.push(item.value);
            else runs.push({ start:item.column, values:[item.value] });
          });
        runs.forEach(run => sheet.getRange(row, run.start, 1, run.values.length).setValues([run.values]));
      });
    } finally {
      // A write may have persisted despite throwing or losing its response.
      if (sheet.getName() === SHEETS.APPLICANTS) invalidateAdminApplicantIndex_();
    }
    return rowUpdates.length;
  }
  // Build compact blocks of nearby changed columns, never rewrite 20,000 rows
  // just to update one applicant. Group row ranges when this saves service calls.
  const colBlocks = [];
  cols.forEach(col => {
    const last = colBlocks[colBlocks.length - 1];
    if (last && col - last.start <= 50 && col - last.end <= 4) last.end = col;
    else colBlocks.push({start:col,end:col});
  });
  const rowBlocks = [];
  changes.forEach(([row, updates]) => {
    let last = rowBlocks[rowBlocks.length - 1];
    if (!last || row - last.start >= 160 || row - last.end > 20) {
      last = {start:row,end:row,changes:[]};rowBlocks.push(last);
    } else last.end = row;
    last.changes.push([row,updates]);
  });
  rowBlocks.forEach(rb => colBlocks.forEach(cb => {
    const range = sheet.getRange(rb.start,cb.start,rb.end-rb.start+1,cb.end-cb.start+1);
    const values = range.getValues();
    // Preserve formulas in untouched cells inside a sparse rectangle.
    const formulas = range.getFormulas();
    formulas.forEach((row,ri) => row.forEach((formula,ci) => {
      if (formula) values[ri][ci] = formula;
    }));
    let modified = false;
    rb.changes.forEach(([row, updates]) => Object.keys(updates).forEach(name => {
      const col = requireHeaderIndex_(h,name) + 1;
      if (col >= cb.start && col <= cb.end) {
        values[row-rb.start][col-cb.start] = updates[name];modified=true;
      }
    }));
    if (modified) range.setValues(values);
  }));
  if (sheet.getName() === SHEETS.APPLICANTS) invalidateAdminApplicantIndex_();
  return rowUpdates.length;
}


// ============================================================================
// SMALL NORMALIZATION HELPERS
// ============================================================================

function normalizeEmail_(value) {
  return (value || "").toString().trim().toLowerCase();
}


function normalizeUpper_(value) {
  return (value || "").toString().trim().toUpperCase();
}


function normalizeWorkflowStage_(value) {
  const stage = normalizeUpper_(value);
  return stage === "SHORTLISTED_FOR_INTERVIEW" ? STAGES.INTERVIEW : stage;
}


function normalizeText_(value) {
  return (value || "")
    .toString()
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}


function isBlank_(value) {
  return value === null || value === undefined || String(value).trim() === "";
}


function toTimestamp_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return value.getTime();
  }

  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed.getTime();
}


function escapeRegExp_(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}




//batch helper functions
function getReviewBatchValidationMap_() {
  return getCachedJson_(CACHE.REVIEW_BATCHES, () => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const batchSheet = requireSheet_(ss, SHEETS.REVIEW_BATCHES);
    const result = {};

    if (batchSheet.getLastRow() < 2) return result;

    const headerInfo = getSheetHeaderMap_(batchSheet);
    const data = batchSheet
      .getRange(2, 1, batchSheet.getLastRow() - 1, headerInfo.headers.length)
      .getDisplayValues();
    const idIndex = requireHeaderIndex_(headerInfo, "Batch ID");
    const reviewerIndex = requireHeaderIndex_(headerInfo, "Reviewer Email");
    const statusIndex = requireHeaderIndex_(headerInfo, "Status");

    data.forEach(row => {
      const id = normalizeUpper_(row[idIndex]);
      if (!id) return;
      result[id] = {
        reviewerEmail: normalizeEmail_(row[reviewerIndex]),
        status: normalizeUpper_(row[statusIndex])
      };
    });

    return result;
  }, CONFIG_CACHE_TTL_SECONDS);
}


function validateActiveReviewBatchId_(batchId, reviewerEmail) {
  const normalizedBatchId = (batchId || "")
    .toString()
    .trim()
    .toUpperCase();

  if (!normalizedBatchId) {
    throw new Error("This applicant does not have a reviewer code.");
  }

  const batch = getReviewBatchValidationMap_()[normalizedBatchId];
  if (!batch) {
    throw new Error(`Reviewer code ${normalizedBatchId} was not found.`);
  }

  if (batch.status !== "ACTIVE") {
    throw new Error(
      `Reviewer code ${normalizedBatchId} is inactive. No new actions can be performed for this reviewer.`
    );
  }

  const batchReviewer = normalizeEmail_(batch.reviewerEmail);
  if (
    batchReviewer &&
    batchReviewer !== normalizeEmail_(reviewerEmail)
  ) {
    throw new Error(
      `Reviewer code ${normalizedBatchId} is not assigned to you.`
    );
  }

  return normalizedBatchId;
}


function getActiveReviewBatchFromApplicant_(applicant, reviewerEmail) {
  const assignedReviewer = normalizeEmail_(applicant && applicant["Assigned Reviewer"]);
  if (assignedReviewer !== normalizeEmail_(reviewerEmail)) {
    throw new Error("This applicant is not assigned to you.");
  }

  return validateActiveReviewBatchId_(
    applicant && applicant["Review Batch"],
    reviewerEmail
  );
}


function getActiveReviewBatchForApplicant_(
  applicantsSheet,
  applicantRow,
  reviewerEmail
) {
  const applicant = getRowObject_(applicantsSheet, applicantRow);
  return getActiveReviewBatchFromApplicant_(applicant, reviewerEmail);
}


function normalizeUniqueCode_(code) {
  return (code || "")
    .toString()
    .trim()
    .toUpperCase()
    .replace(/[\s-]/g, "");
}


// ============================================================================
// ENTRY EXAM MODULE
// ============================================================================

const ENTRY_EXAM_SCHEMA_CACHE_KEY = "DD_ENTRY_EXAM_SCHEMA_READY_V8";

const ENTRY_EXAM_QUIZ_STATUS = Object.freeze({
  CLOSED: "CLOSED",
  OPEN: "OPEN",
  MANUAL_REVIEW: "MANUAL_REVIEW",
  COMPLETED: "COMPLETED"
});

const ENTRY_EXAM_FORM_TITLES = Object.freeze({
  UNIQUE_CODE: "Unique Code"
});

const ENTRY_EXAM_LEGACY_FORM_TITLES = Object.freeze([
  "Applicant ID",
  "Exam Group ID"
]);


function getEntryExamResultArchiveMaps_(sheet) {
  const empty = { latestByApplicantGroup: {}, historyRows: [] };
  if (!sheet || sheet.getLastRow() < 2) return empty;

  const headerInfo = getSheetHeaderMap_(sheet);
  const data = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length)
    .getValues();

  const idx = name => requireHeaderIndex_(headerInfo, name);
  const optionalIdx = name => headerInfo.map[name] === undefined ? -1 : headerInfo.map[name];

  const resultIdIndex = idx("Exam Result ID");
  const applicantIndex = idx("Applicant ID");
  const groupIndex = idx("Exam Group ID");
  const scoreIndex = idx("Exam Score");
  const passMarkIndex = idx("Pass Mark");
  const resultIndex = idx("Exam Result");
  const verificationIndex = optionalIdx("Verification Status");
  const enteredByIndex = idx("Entered By");
  const enteredAtIndex = idx("Entered At");
  const syncedAtIndex = optionalIdx("Synced At");
  const notesIndex = idx("Notes");
  const updatedAtIndex = optionalIdx("Updated At");

  const latestByApplicantGroup = {};

  data.forEach((row, rowIndex) => {
    const applicantId = (row[applicantIndex] || "").toString().trim();
    const examGroupId = (row[groupIndex] || "").toString().trim();
    if (!applicantId || !examGroupId) return;

    const enteredAtRaw = row[enteredAtIndex];
    const syncedAtRaw = syncedAtIndex >= 0 ? row[syncedAtIndex] : "";
    const updatedAtRaw = updatedAtIndex >= 0 ? row[updatedAtIndex] : "";
    const timestamp =
      toTimestamp_(enteredAtRaw) ??
      toTimestamp_(syncedAtRaw) ??
      toTimestamp_(updatedAtRaw);
    const order = timestamp === null ? rowIndex : timestamp;

    const record = {
      examResultId: (row[resultIdIndex] || "").toString().trim(),
      applicantId,
      examGroupId,
      examScore: row[scoreIndex] === null || row[scoreIndex] === undefined ? "" : row[scoreIndex],
      passMark: row[passMarkIndex] === null || row[passMarkIndex] === undefined ? "" : row[passMarkIndex],
      examResult: normalizeUpper_(row[resultIndex]) || ENTRY_EXAM_RESULTS.PENDING,
      verificationStatus: verificationIndex >= 0 ? (row[verificationIndex] || "").toString().trim() : "",
      notes: (row[notesIndex] || "").toString().trim(),
      enteredBy: normalizeEmail_(row[enteredByIndex]),
      enteredAt: formatDateForWeb_(enteredAtRaw),
      syncedAt: syncedAtIndex >= 0 ? formatDateForWeb_(syncedAtRaw) : "",
      updatedAt: updatedAtIndex >= 0 ? formatDateForWeb_(updatedAtRaw) : "",
      _order: order
    };

    const key = `${applicantId}|${examGroupId}`;
    const existing = latestByApplicantGroup[key];
    if (!existing || existing._order <= order) {
      latestByApplicantGroup[key] = record;
    }
  });

  const historyRows = Object.values(latestByApplicantGroup)
    .map(record => {
      const copy = Object.assign({}, record);
      delete copy._order;
      return copy;
    });

  return { latestByApplicantGroup, historyRows };
}


function getEntryExamArchiveData() {
  const admin = requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getEntryExamSchemaFast_(ss);
  const groupMap = getExamGroupMap_(schema.examGroupsSheet);
  const groups = Object.values(groupMap);
  const resultMaps = getEntryExamResultArchiveMaps_(schema.examResultsSheet);
  const applicantsById = {};

  const applicantsSheet = schema.applicantsSheet;
  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  if (applicantsSheet.getLastRow() >= 2) {
    // Archive/history must not materialize all columns for 20K applicants.
    const names = ["Applicant ID","Full Name","Email","Entry Exam Grade", "Current Stage",
      "Exam Group","Exam Result","Exam Invitation Sent At","Exam Invitation Group"];
    if(headerInfo.map["Unique Code"]!==undefined)names.push("Unique Code");
    const reader = getSheetProjectionReader_(applicantsSheet, names);
    for (let offset = 0; offset < reader.count; offset++) {
      const val = name => reader.valueAt(name, offset);
      const applicantId = (val("Applicant ID") || "").toString().trim();
      if (!applicantId) continue;
      applicantsById[applicantId] = {
        applicantId,
        fullName: val("Full Name") || "",
        email: normalizeEmail_(val("Email")),
        uniqueCode: (val("Unique Code") || "").toString().trim(),
        entryExamGrade: normalizeEntryExamGrade_(val("Entry Exam Grade")) || val("Entry Exam Grade") || "",
        currentStage: normalizeWorkflowStage_(val("Current Stage")),
        examGroupId: (val("Exam Group") || "").toString().trim(),
        examResult: normalizeUpper_(val("Exam Result")) || ENTRY_EXAM_RESULTS.PENDING,
        invitationSentAt: val("Exam Invitation Sent At") ? formatDateForWeb_(val("Exam Invitation Sent At")) : "",
        invitationGroup: (val("Exam Invitation Group") || "").toString().trim()
      };
    }
  }

  const finalResults = new Set([
    ENTRY_EXAM_RESULTS.PASSED,
    ENTRY_EXAM_RESULTS.DID_NOT_PASS,
    ENTRY_EXAM_RESULTS.ABSENT
  ]);

  const examHistory = [];
  const archivedAttemptKeys = new Set();

  (resultMaps.historyRows || []).forEach(resultRecord => {
    const applicant = applicantsById[resultRecord.applicantId] || {
      applicantId: resultRecord.applicantId,
      fullName: "",
      email: "",
      uniqueCode: "",
      entryExamGrade: "",
      currentStage: "",
      examGroupId: "",
      examResult: ENTRY_EXAM_RESULTS.PENDING,
      invitationSentAt: "",
      invitationGroup: ""
    };
    const group = groupMap[resultRecord.examGroupId] || null;
    // If an imported score was later regraded/finalized, the applicant's
    // recorded group result is authoritative for the operational outcome.
    const persisted = applicant.examGroupId === resultRecord.examGroupId
      ? normalizeUpper_(applicant.examResult) : "";
    const result = finalResults.has(persisted) ? persisted : (normalizeUpper_(resultRecord.examResult) || ENTRY_EXAM_RESULTS.PENDING);
    if (!finalResults.has(result)) return;

    const groupCompleted = group && normalizeUpper_(group.quizStatus) === ENTRY_EXAM_QUIZ_STATUS.COMPLETED;
    const applicantAdvanced = applicant.currentStage && applicant.currentStage !== STAGES.ENTRY_EXAM;
    if (!groupCompleted && !applicantAdvanced) return;

    const invitationMatchesGroup =
      applicant.invitationGroup &&
      applicant.invitationGroup === resultRecord.examGroupId &&
      applicant.invitationSentAt;

    examHistory.push({
      examResultId: resultRecord.examResultId || "",
      applicantId: resultRecord.applicantId,
      fullName: applicant.fullName || "",
      email: applicant.email || "",
      uniqueCode: applicant.uniqueCode || "",
      entryExamGrade: (group && group.examGrade) || applicant.entryExamGrade || "",
      examGroupId: resultRecord.examGroupId,
      examGroupName: (group && group.groupName) || resultRecord.examGroupId,
      examDate: (group && group.examDate) || "",
      startTime: (group && group.startTime) || "",
      endTime: (group && group.endTime) || "",
      groupActive: group ? (normalizeUpper_(group.active) || "YES") : "NO",
      quizStatus: group ? normalizeUpper_(group.quizStatus) : "",
      assignedExamReviewer: group ? (group.assignedExamReviewer || "") : "",
      invitationStatus: invitationMatchesGroup ? "SENT" : "",
      invitationSentAt: invitationMatchesGroup ? applicant.invitationSentAt : "",
      attendance: result === ENTRY_EXAM_RESULTS.ABSENT ? "ABSENT" : "ATTENDED",
      examScore: resultRecord.examScore,
      passMark: resultRecord.passMark,
      examResult: result,
      verificationStatus: resultRecord.verificationStatus || "",
      resultNotes: resultRecord.notes || "",
      enteredBy: resultRecord.enteredBy || "",
      enteredAt: resultRecord.enteredAt || "",
      syncedAt: resultRecord.syncedAt || "",
      currentStage: applicant.currentStage || ""
    });
    archivedAttemptKeys.add(`${resultRecord.applicantId}|${resultRecord.examGroupId}`);
  });

  // Backward compatibility: retain finalized legacy applicant records even if
  // the Exam Results sheet did not yet exist when the result was recorded.
  Object.values(applicantsById).forEach(applicant => {
    const groupId = applicant.examGroupId || "";
    const result = normalizeUpper_(applicant.examResult) || ENTRY_EXAM_RESULTS.PENDING;
    if (!groupId || !finalResults.has(result)) return;

    const key = `${applicant.applicantId}|${groupId}`;
    if (archivedAttemptKeys.has(key)) return;

    const group = groupMap[groupId] || null;
    const groupCompleted = group && normalizeUpper_(group.quizStatus) === ENTRY_EXAM_QUIZ_STATUS.COMPLETED;
    const applicantAdvanced = applicant.currentStage && applicant.currentStage !== STAGES.ENTRY_EXAM;
    if (!groupCompleted && !applicantAdvanced) return;

    const invitationMatchesGroup =
      applicant.invitationGroup &&
      applicant.invitationGroup === groupId &&
      applicant.invitationSentAt;

    examHistory.push({
      examResultId: "",
      applicantId: applicant.applicantId,
      fullName: applicant.fullName || "",
      email: applicant.email || "",
      uniqueCode: applicant.uniqueCode || "",
      entryExamGrade: (group && group.examGrade) || applicant.entryExamGrade || "",
      examGroupId: groupId,
      examGroupName: (group && group.groupName) || groupId,
      examDate: (group && group.examDate) || "",
      startTime: (group && group.startTime) || "",
      endTime: (group && group.endTime) || "",
      groupActive: group ? (normalizeUpper_(group.active) || "YES") : "NO",
      quizStatus: group ? normalizeUpper_(group.quizStatus) : "",
      assignedExamReviewer: group ? (group.assignedExamReviewer || "") : "",
      invitationStatus: invitationMatchesGroup ? "SENT" : "",
      invitationSentAt: invitationMatchesGroup ? applicant.invitationSentAt : "",
      attendance: result === ENTRY_EXAM_RESULTS.ABSENT ? "ABSENT" : "ATTENDED",
      examScore: "",
      passMark: group && group.passMark !== undefined ? group.passMark : "",
      examResult: result,
      verificationStatus: "APPLICANT_RECORD",
      resultNotes: "",
      enteredBy: "",
      enteredAt: "",
      syncedAt: "",
      currentStage: applicant.currentStage || ""
    });
  });

  examHistory.sort((a, b) => {
    const dateCompare = (b.examDate || "").localeCompare(a.examDate || "");
    if (dateCompare) return dateCompare;
    const groupCompare = (a.examGroupName || "").localeCompare(b.examGroupName || "", undefined, { sensitivity:"base" });
    if (groupCompare) return groupCompare;
    return (a.applicantId || "").localeCompare(b.applicantId || "");
  });

  groups.sort((a, b) => {
    const dateCompare = (b.examDate || "").localeCompare(a.examDate || "");
    if (dateCompare) return dateCompare;
    return (a.groupName || "").localeCompare(b.groupName || "", undefined, { sensitivity:"base" });
  });

  const admissionsConfig = getAdmissionsConfiguration_();
  return {
    currentUser: admin.email,
    activeGrades: admissionsConfig.activeGrades,
    examHistory,
    groups
  };
  });
}

function getEntryExamAdminData() {
  const admin = requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getEntryExamSchemaFast_(ss);

  const applicantsSheet = schema.applicantsSheet;
  const examGroupsSheet = schema.examGroupsSheet;
  const examResultsSheet = schema.examResultsSheet;
  const entryExamTemplatesSheet = schema.entryExamTemplatesSheet;
  const examTemplates = getEntryExamTemplates_(entryExamTemplatesSheet);
  const groupMap = getExamGroupMap_(examGroupsSheet);
  let latestResults = null;
  const groups = Object.values(groupMap);
  const emailQueue = getEmailQueueSummary_(ss);
  if (emailQueue.pending > 0) {
    try { ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS); } catch (_) {}
  }
  const assignedCounts = {};
  groups.forEach(group => assignedCounts[group.groupId] = 0);

  const simulationIssueByApplicantGroup = {};
  const simulationHistoryCountByGroup = {};
  const activeSimulationCountByGroup = {};
  const allSimulationRecords = getEntryExamSimulationRecords_(schema.examSimulationSheet, "", false);
  allSimulationRecords.forEach(record => {
    simulationHistoryCountByGroup[record.examGroupId] = (simulationHistoryCountByGroup[record.examGroupId] || 0) + 1;
    if (record.active === "YES") {
      activeSimulationCountByGroup[record.examGroupId] = (activeSimulationCountByGroup[record.examGroupId] || 0) + 1;
      if (
        record.simulationOutcome === ENTRY_EXAM_SIMULATION_OUTCOMES.IDENTITY_MISMATCH ||
        record.simulationOutcome === ENTRY_EXAM_SIMULATION_OUTCOMES.PENDING_GRADING
      ) {
        simulationIssueByApplicantGroup[`${record.applicantId}|${record.examGroupId}`] = record.simulationOutcome;
      }
    }
  });

  // Entry Exam should scale with Entry Exam applicants, not with the total
  // application pool. Read only the columns used by this page and discard
  // non-Entry-Exam rows before building the response payload.
  const slice = getApplicantProjectionRowsForStages_(applicantsSheet, [STAGES.ENTRY_EXAM], [
    "Applicant ID",
    "Full Name",
    "Email",
    "Applied Grade",
    "Entry Exam Grade",
    "Assigned Reviewer",
    "Review Batch",
    "Exam Group",
    "Exam Result",
    "Submitted At",
    "Exam Invitation Sent At",
    "Exam Invitation Group",
    "Exam Access Email",
    "Exam Prefilled URL"
  ]);
  latestResults = slice.rows.length ? getLatestExamResultMap_(examResultsSheet) : {};

  const applicants = [];
  slice.rows.forEach(row => {
    const applicantId = (row["Applicant ID"] || "").toString().trim();
    if (!applicantId) return;

    const groupId = (row["Exam Group"] || "").toString().trim();
    if (groupId) assignedCounts[groupId] = (assignedCounts[groupId] || 0) + 1;

    const latestResultForApplicant = latestResults[applicantId] || null;
    const latestResult = latestResultForApplicant && latestResultForApplicant.examGroupId === groupId
      ? latestResultForApplicant
      : null;
    const invitationSentAt = row["Exam Invitation Sent At"] ? formatDateForWeb_(row["Exam Invitation Sent At"]) : "";
    const invitationGroup = (row["Exam Invitation Group"] || "").toString().trim();
    const applicationEmail = normalizeEmail_(row["Email"]);
    const examAccessEmail = normalizeEmail_(row["Exam Access Email"]) || applicationEmail;
    const simulationIssueType = simulationIssueByApplicantGroup[`${applicantId}|${groupId}`] || "";

    applicants.push({
      row: row.__row,
      applicantId,
      fullName: row["Full Name"] || "",
      email: applicationEmail,
      examAccessEmail,
      examPrefilledUrl: (row["Exam Prefilled URL"] || "").toString().trim(),
      appliedGrade: row["Applied Grade"] || "",
      entryExamGrade: normalizeEntryExamGrade_(row["Entry Exam Grade"]) || row["Entry Exam Grade"] || "",
      assignedReviewer: normalizeEmail_(row["Assigned Reviewer"]),
      reviewBatch: normalizeUpper_(row["Review Batch"]),
      submittedAt: formatDateForWeb_(row["Submitted At"]),
      examGroupId: groupId,
      examGroupName: groupId && groupMap[groupId] ? groupMap[groupId].groupName : "",
      examResult: normalizeUpper_(row["Exam Result"]) || ENTRY_EXAM_RESULTS.PENDING,
      examScore: latestResult ? latestResult.examScore : "",
      syncedExamResult: latestResult ? latestResult.examResult : "",
      resultNotes: latestResult ? latestResult.notes : "",
      invitationSentAt,
      invitationGroup,
      invitationCurrent: Boolean(invitationSentAt && invitationGroup && invitationGroup === groupId),
      invitationQueueStatus: groupId ? (emailQueue.applicantStatus[applicantId + "|" + groupId] || "") : "",
      hasOpenSimulationIssue: Boolean(simulationIssueType),
      simulationIssueType
    });
  });

  groups.forEach(group => {
    group.assignedCount = assignedCounts[group.groupId] || 0;
    group.remainingCapacity = Math.max(0, group.capacity - group.assignedCount);
    group.emailQueue = emailQueue.groupStatus[group.groupId] || { queued: 0, processing: 0, sent: 0, failed: 0, skipped: 0 };
    group.simulationHistoryCount = simulationHistoryCountByGroup[group.groupId] || 0;
    group.activeSimulationCount = activeSimulationCountByGroup[group.groupId] || 0;
    group.hasSimulationHistory = group.simulationHistoryCount > 0;
  });

  groups.sort((a, b) => {
    const left = `${a.examDate || "9999-99-99"} ${a.startTime || "99:99"} ${a.groupName}`;
    const right = `${b.examDate || "9999-99-99"} ${b.startTime || "99:99"} ${b.groupName}`;
    return left.localeCompare(right);
  });
  applicants.sort((a, b) => a.applicantId.localeCompare(b.applicantId));

  const admissionsConfig = getAdmissionsConfiguration_();
  return {
    currentUser: admin.email,
    activeGrades: admissionsConfig.activeGrades,
    admissionsConfig,
    reviewers: getActiveReviewers_(),
    examTemplates,
    groups,
    applicants,
    stats: {
      total: applicants.length,
      unassigned: applicants.filter(a => !a.examGroupId).length,
      assigned: applicants.filter(a => !!a.examGroupId).length,
      invitationPending: applicants.filter(a => a.examGroupId && !a.invitationCurrent).length,
      awaitingResult: applicants.filter(a => a.examGroupId && (a.examResult === ENTRY_EXAM_RESULTS.PENDING || !a.examResult)).length
    },
    emailQueue: {
      remainingDailyQuota: emailQueue.remainingDailyQuota,
      queued: emailQueue.queued,
      processing: emailQueue.processing,
      failed: emailQueue.failed,
      sentToday: emailQueue.sentToday,
      pending: emailQueue.pending,
      batchSize: EMAIL_QUEUE_BATCH_SIZE
    }
  };
  });
}


function getReviewerEntryExamGroups() {
  const reviewer = requireRole_("REVIEWER");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getEntryExamSchemaFast_(ss);
  const groups = Object.values(getExamGroupMap_(schema.examGroupsSheet))
    .filter(group => isAssignedExamReviewerForGroup_(group, reviewer.email))
    .sort((a, b) => {
      const left = `${a.examDate || "9999-99-99"} ${a.startTime || "99:99"} ${a.groupName}`;
      const right = `${b.examDate || "9999-99-99"} ${b.startTime || "99:99"} ${b.groupName}`;
      return left.localeCompare(right);
    });

  const counts = {};
  groups.forEach(group => counts[group.groupId] = 0);
  if (groups.length) {
    const slice = getApplicantProjectionRowsForStages_(schema.applicantsSheet, [STAGES.ENTRY_EXAM], ["Exam Group"]);
    slice.rows.forEach(row => {
      const groupId = (row["Exam Group"] || "").toString().trim();
      if (!groupId || counts[groupId] === undefined) return;
      counts[groupId]++;
    });
  }

  groups.forEach(group => group.assignedCount = counts[group.groupId] || 0);
  return { currentUser: reviewer.email, groups };
  });
}



function getEntryExamTemplates_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];

  const headerInfo = getSheetHeaderMap_(sheet);
  const data = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length)
    .getValues();

  const idx = name => requireHeaderIndex_(headerInfo, name);
  const templateIdIndex = idx("Template ID");
  const templateNameIndex = idx("Template Name");
  const examGradeIndex = idx("Exam Grade");
  const formIdIndex = idx("Form ID");
  const editUrlIndex = idx("Edit URL");
  const itemCountIndex = idx("Item Count");
  const totalPointsIndex = idx("Total Points");
  const validationStatusIndex = idx("Validation Status");
  const activeIndex = idx("Active");
  const notesIndex = idx("Notes");
  const lastValidatedAtIndex = idx("Last Validated At");
  const createdAtIndex = idx("Created At");
  const updatedAtIndex = idx("Updated At");

  return data
    .filter(row => (row[templateIdIndex] || "").toString().trim())
    .map(row => ({
      templateId: (row[templateIdIndex] || "").toString().trim(),
      templateName: (row[templateNameIndex] || "").toString().trim(),
      examGrade: normalizeEntryExamGrade_(row[examGradeIndex]) || (row[examGradeIndex] || "").toString().trim(),
      formId: (row[formIdIndex] || "").toString().trim(),
      editUrl: (row[editUrlIndex] || "").toString().trim(),
      itemCount: row[itemCountIndex] === "" ? "" : Number(row[itemCountIndex]),
      totalPoints: row[totalPointsIndex] === "" ? "" : Number(row[totalPointsIndex]),
      validationStatus: (row[validationStatusIndex] || "").toString().trim(),
      active: normalizeUpper_(row[activeIndex]) || "YES",
      notes: (row[notesIndex] || "").toString().trim(),
      lastValidatedAt: formatDateForWeb_(row[lastValidatedAtIndex]),
      createdAt: formatDateForWeb_(row[createdAtIndex]),
      updatedAt: formatDateForWeb_(row[updatedAtIndex])
    }));
}

function saveEntryExamTemplate(templateData) {
  const admin = requireRole_("ADMIN");
  const data = templateData || {};
  const templateId = (data.templateId || "").toString().trim();
  const templateName = (data.templateName || "").toString().trim();
  const examGrade = normalizeEntryExamGrade_(data.examGrade);
  const formId = extractGoogleFileId_(data.formId);
  const active = normalizeUpper_(data.active) === "NO" ? "NO" : "YES";
  const notes = (data.notes || "").toString().trim();

  if (!templateName) throw new Error("Enter the Entry Exam template name.");
  if (!examGrade || !isActiveAdmissionsGrade_(examGrade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);
  if (!formId) throw new Error("Enter a valid Google Form URL or Form ID.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Entry Exam template list is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const schema = getEntryExamSchemaFast_(ss);
    const sheet = schema.entryExamTemplatesSheet;
    const existingTemplates = getEntryExamTemplates_(sheet);
    const duplicate = existingTemplates.find(template =>
      template.formId === formId && template.templateId !== templateId
    );
    if (duplicate) {
      throw new Error(`This Google Form is already registered as "${duplicate.templateName}".`);
    }

    const inspection = prepareAndInspectEntryExamTemplate_(formId);
    const now = new Date();

    if (templateId) {
      const row = findRowByHeaderValue_(sheet, "Template ID", templateId);
      if (!row) throw new Error("The Entry Exam template could not be found.");

      updateRowFields_(sheet, row, {
        "Template Name": templateName,
        "Exam Grade": examGrade,
        "Form ID": formId,
        "Edit URL": inspection.editUrl,
        "Item Count": inspection.itemCount,
        "Total Points": inspection.totalPoints,
        "Validation Status": inspection.validationStatus,
        "Active": active,
        "Notes": notes,
        "Last Validated At": now,
        "Updated At": now
      });

      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        "",
        admin.email,
        "ENTRY_EXAM_TEMPLATE_UPDATED",
        templateId,
        templateId,
        `${templateName}; ${examGrade}; form ${formId}.`
      );

      return {
        success: true,
        templateId,
        updated: true,
        formId,
        itemCount: inspection.itemCount,
        totalPoints: inspection.totalPoints
      };
    }

    const newTemplateId = getNextSequenceId_(sheet, "Template ID", "EET-");
    appendRecordByHeaders_(sheet, {
      "Template ID": newTemplateId,
      "Template Name": templateName,
      "Exam Grade": examGrade,
      "Form ID": formId,
      "Edit URL": inspection.editUrl,
      "Item Count": inspection.itemCount,
      "Total Points": inspection.totalPoints,
      "Validation Status": inspection.validationStatus,
      "Active": active,
      "Notes": notes,
      "Last Validated At": now,
      "Created At": now,
      "Updated At": now
    });

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "ENTRY_EXAM_TEMPLATE_CREATED",
      "",
      newTemplateId,
      `${templateName}; ${examGrade}; form ${formId}.`
    );

    return {
      success: true,
      templateId: newTemplateId,
      updated: false,
      formId,
      itemCount: inspection.itemCount,
      totalPoints: inspection.totalPoints
    };
  } finally {
    lock.releaseLock();
  }
}

function validateEntryExamTemplate(templateId) {
  const admin = requireRole_("ADMIN");
  const normalizedTemplateId = (templateId || "").toString().trim();
  if (!normalizedTemplateId) throw new Error("Entry Exam template ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Entry Exam template list is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const schema = getEntryExamSchemaFast_(ss);
    const sheet = schema.entryExamTemplatesSheet;
    const row = findRowByHeaderValue_(sheet, "Template ID", normalizedTemplateId);
    if (!row) throw new Error("The Entry Exam template could not be found.");

    const template = getRowObject_(sheet, row);
    const formId = extractGoogleFileId_(template["Form ID"]);
    if (!formId) throw new Error("This template does not contain a valid Google Form ID.");

    const inspection = prepareAndInspectEntryExamTemplate_(formId);
    const now = new Date();
    updateRowFields_(sheet, row, {
      "Edit URL": inspection.editUrl,
      "Item Count": inspection.itemCount,
      "Total Points": inspection.totalPoints,
      "Validation Status": inspection.validationStatus,
      "Last Validated At": now,
      "Updated At": now
    });

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "ENTRY_EXAM_TEMPLATE_VALIDATED",
      normalizedTemplateId,
      normalizedTemplateId,
      `Form ${formId}; ${inspection.itemCount} question(s); ${inspection.totalPoints} point(s).`
    );

    return {
      success: true,
      templateId: normalizedTemplateId,
      formId,
      itemCount: inspection.itemCount,
      totalPoints: inspection.totalPoints,
      validationStatus: inspection.validationStatus
    };
  } finally {
    lock.releaseLock();
  }
}

function prepareAndInspectEntryExamTemplate_(formId) {
  let file;
  try {
    file = DriveApp.getFileById(formId);
  } catch (err) {
    throw new Error(
      "Google Drive could not open this form. Confirm that the account running the Admissions system has edit access. " +
      (err && err.message ? err.message : err)
    );
  }

  if (file.getMimeType() !== MimeType.GOOGLE_FORMS) {
    throw new Error("The supplied file is not a Google Form.");
  }

  let form;
  try {
    form = FormApp.openById(formId);
  } catch (err) {
    throw new Error(
      "Google Forms could not open this form. Confirm that you have permission to edit it. " +
      (err && err.message ? err.message : err)
    );
  }

  try {
    prepareEntryExamTemplateForm_(form);
  } catch (err) {
    throw new Error(
      "The Google Form was opened, but it could not be prepared as an Entry Exam template. " +
      (err && err.message ? err.message : err)
    );
  }

  const examQuestions = form.getItems().filter(item =>
    isEntryExamQuestionItem_(item) &&
    (item.getTitle() || "").toString().trim() !== ENTRY_EXAM_FORM_TITLES.UNIQUE_CODE
  );
  const totalPoints = getEntryExamPossiblePoints_(form);

  return {
    formId: form.getId(),
    editUrl: form.getEditUrl(),
    itemCount: examQuestions.length,
    totalPoints,
    validationStatus: totalPoints > 0 ? "READY" : "READY — 0 points"
  };
}

function prepareEntryExamTemplateForm_(form) {
  form.setIsQuiz(true);
  form.setCollectEmail(true);
  form.setLimitOneResponsePerUser(true);
  form.setAllowResponseEdits(false);
  form.setShowLinkToRespondAgain(false);
  form.setConfirmationMessage("Your DD Classroom Entry Exam has been submitted successfully.");
  prepareEntryExamIdentityFields_(form);
  // Keep the master closed. Group copies are opened only by the exam workflow.
  form.setAcceptingResponses(false);
}

function isEntryExamQuestionItem_(item) {
  if (!item) return false;
  switch (item.getType()) {
    case FormApp.ItemType.MULTIPLE_CHOICE:
    case FormApp.ItemType.CHECKBOX:
    case FormApp.ItemType.LIST:
    case FormApp.ItemType.TEXT:
    case FormApp.ItemType.PARAGRAPH_TEXT:
    case FormApp.ItemType.SCALE:
    case FormApp.ItemType.GRID:
    case FormApp.ItemType.CHECKBOX_GRID:
    case FormApp.ItemType.DATE:
    case FormApp.ItemType.DATETIME:
    case FormApp.ItemType.DURATION:
    case FormApp.ItemType.TIME:
    case FormApp.ItemType.FILE_UPLOAD:
      return true;
    default:
      return false;
  }
}


function getEntryExamInvitationRelevantChanges_(beforeGroup, afterGroup) {
  if (!beforeGroup || !afterGroup) return [];

  const fields = [
    ["group name", beforeGroup.groupName, afterGroup.groupName],
    ["exam grade", beforeGroup.examGrade, afterGroup.examGrade],
    ["exam date", beforeGroup.examDate, afterGroup.examDate],
    ["start time", beforeGroup.startTime, afterGroup.startTime],
    ["end time", beforeGroup.endTime, afterGroup.endTime],
    ["Meet link", beforeGroup.meetLink, afterGroup.meetLink],
    ["quiz form", beforeGroup.quizFormId, afterGroup.quizFormId]
  ];

  return fields
    .filter(item => (item[1] || "").toString().trim() !== (item[2] || "").toString().trim())
    .map(item => item[0]);
}


function invalidateEntryExamInvitationsForGroup_(ss, applicantsSheet, groupId, actorEmail, reason) {
  const normalizedGroupId = (groupId || "").toString().trim();
  if (!normalizedGroupId || !applicantsSheet || applicantsSheet.getLastRow() < 2) return 0;

  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const groupIndex = requireHeaderIndex_(headerInfo, "Exam Group");
  const stageIndex = requireHeaderIndex_(headerInfo, "Current Stage");
  const sentAtIndex = requireHeaderIndex_(headerInfo, "Exam Invitation Sent At");
  const sentGroupIndex = requireHeaderIndex_(headerInfo, "Exam Invitation Group");
  const applicantIdIndex = requireHeaderIndex_(headerInfo, "Applicant ID");

  const data = applicantsSheet
    .getRange(2, 1, applicantsSheet.getLastRow() - 1, headerInfo.headers.length)
    .getValues();

  const affected = [];
  data.forEach((row, offset) => {
    const currentGroupId = (row[groupIndex] || "").toString().trim();
    const currentStage = normalizeWorkflowStage_(row[stageIndex]);
    const inviteAt = row[sentAtIndex];
    const inviteGroup = (row[sentGroupIndex] || "").toString().trim();

    if (currentGroupId !== normalizedGroupId || currentStage !== STAGES.ENTRY_EXAM) return;
    if (!inviteAt && !inviteGroup) return;
    if (inviteGroup && inviteGroup !== normalizedGroupId) return;

    affected.push({
      row: offset + 2,
      applicantId: (row[applicantIdIndex] || "").toString().trim()
    });
  });

  if (!affected.length) return 0;

  const now = new Date();
  affected.forEach(item => {
    updateRowFields_(applicantsSheet, item.row, {
      "Exam Invitation Sent At": "",
      "Exam Invitation Group": "",
      "Exam Prefilled URL": "",
      "Updated At": now
    });
  });

  appendAuditLog_(
    requireSheet_(ss, SHEETS.AUDIT_LOG),
    "",
    actorEmail || "SYSTEM",
    "ENTRY_EXAM_INVITATIONS_INVALIDATED",
    normalizedGroupId,
    normalizedGroupId,
    `${affected.length} invitation(s) marked for resend because ${reason || "exam group details changed"}.`
  );

  return affected.length;
}


function saveExamGroup(groupData) {
  const admin = requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const schema = getEntryExamSchemaFast_(ss);
  const sheet = schema.examGroupsSheet;
  const applicantsSheet = schema.applicantsSheet;

  const data = groupData || {};
  const groupId = (data.groupId || "").toString().trim();
  const groupName = (data.groupName || "").toString().trim();
  const examGrade = normalizeEntryExamGrade_(data.examGrade);
  const examDate = normalizeIsoDate_(data.examDate);
  const startTime = normalizeClockTime_(data.startTime);
  const endTime = normalizeClockTime_(data.endTime);
  const manualMeetLink = (data.meetLink || data.examLink || "").toString().trim();
  const assignedExamReviewers = normalizeInterviewGroupInterviewers_(
    data.assignedExamReviewers, data.assignedExamReviewer
  );
  const assignedExamReviewer = assignedExamReviewers[0] || "";
  const quizTemplateId = extractGoogleFileId_(data.quizTemplateId || "");
  const notes = (data.notes || "").toString().trim();
  const active = normalizeUpper_(data.active) === "NO" ? "NO" : "YES";
  const capacity = Number(data.capacity);
  const passMarkText = data.passMark === null || data.passMark === undefined
    ? ""
    : data.passMark.toString().trim();
  const passMark = passMarkText === "" ? "" : Number(passMarkText);

  if (!groupName) throw new Error("Enter an exam group name.");
  if (!examGrade || !isActiveAdmissionsGrade_(examGrade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);
  if (!examDate) throw new Error("Enter a valid exam date.");
  if (!startTime || !endTime) throw new Error("Enter valid start and end times.");
  if (endTime <= startTime) throw new Error("End time must be later than start time.");
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new Error("Capacity must be a whole number greater than zero.");
  }
  if (passMark === "" || !Number.isFinite(passMark) || passMark < 0 || passMark > 100) {
    throw new Error("Enter a pass mark between 0 and 100 percent.");
  }
  if (!assignedExamReviewers.length) {
    throw new Error("Select at least one reviewer to supervise this Entry Exam group.");
  }
  const activeExamReviewers = new Set(getActiveReviewers_().map(item => normalizeEmail_(item.email)));

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Entry Exam module is currently being updated. Please try again.");
  }

  try {
    selectionFenceSnapshot_(ss,true);
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId,examGrade);
    const now = new Date();
    const normalizedGroupName = groupName.replace(/\s+/g, " ").trim().toLowerCase();
    // An old fast-schema cache may predate this column; ensure on every save.
    ensureHeadersOnSheet_(sheet, ["Assigned Exam Reviewers"]);
    const existingGroups = Object.values(getExamGroupMap_(sheet));
    const duplicateGroup = existingGroups.find(group =>
      group.groupId !== groupId &&
      (group.groupName || "").toString().replace(/\s+/g, " ").trim().toLowerCase() === normalizedGroupName
    );
    if (duplicateGroup) {
      throw new Error(`An exam group named "${groupName}" already exists (${duplicateGroup.groupId}). Group names must be unique.`);
    }

    if (groupId) {
      const row = findRowByHeaderValue_(sheet, "Exam Group ID", groupId);
      if (!row) throw new Error("The exam group could not be found.");

      const existing = getRowObject_(sheet, row);
      const existingGroup = getExamGroupRecordById_(sheet, groupId);
      if (assignedExamReviewers.some(email => !activeExamReviewers.has(email)) &&
          !sameInterviewerSet_(getAssignedExamReviewersForGroup_(existingGroup), assignedExamReviewers)) {
        throw new Error("New exam reviewer assignments must use active reviewer accounts.");
      }
      const assignedCount = countApplicantsInExamGroup_(applicantsSheet, groupId);

      if (existingGroup && existingGroup.calendarEventId && manualMeetLink && manualMeetLink !== existingGroup.meetLink) {
        throw new Error("This exam group is connected to a Google Calendar event. Its Meet link cannot be replaced manually because the Calendar event would still point to the original meeting.");
      }

      if (existingGroup && existingGroup.quizStatus !== ENTRY_EXAM_QUIZ_STATUS.CLOSED) {
        const lockedChanges = [];
        if (existingGroup.examGrade !== examGrade) lockedChanges.push("grade");
        if (existingGroup.examDate !== examDate) lockedChanges.push("date");
        if (existingGroup.startTime !== startTime) lockedChanges.push("start time");
        if (existingGroup.endTime !== endTime) lockedChanges.push("end time");
        if (Number(existingGroup.passMark) !== Number(passMark)) lockedChanges.push("pass mark");
        if (!sameInterviewerSet_(getAssignedExamReviewersForGroup_(existingGroup), assignedExamReviewers)) lockedChanges.push("reviewers");
        if ((existingGroup.quizTemplateId || "") !== (quizTemplateId || "")) lockedChanges.push("quiz template");
        if (manualMeetLink && existingGroup.meetLink !== manualMeetLink) lockedChanges.push("Meet link");
        if (lockedChanges.length) {
          throw new Error(
            `This exam group is ${existingGroup.quizStatus}. ${lockedChanges.join(", ")} cannot be changed after the quiz has started.`
          );
        }
      }

      if (assignedCount > 0 && normalizeEntryExamGrade_(existing["Exam Grade"]) !== examGrade) {
        throw new Error("The grade cannot be changed after applicants have been assigned to this group.");
      }
      if (capacity < assignedCount) {
        throw new Error(`Capacity cannot be lower than the ${assignedCount} applicant(s) already assigned to this group.`);
      }

      const updates = {
        "Group Name": groupName,
        "Exam Grade": examGrade,
        "Exam Date": examDate,
        "Start Time": startTime,
        "End Time": endTime,
        "Capacity": capacity,
        "Pass Mark": passMark,
        "Assigned Exam Reviewer": assignedExamReviewer,
        "Assigned Exam Reviewers": JSON.stringify(assignedExamReviewers),
        "Quiz Template ID": quizTemplateId,
        "Active": active,
        "Notes": notes,
        "Updated At": now
      };

      if (manualMeetLink) {
        updates["Meet Link"] = manualMeetLink;
        updates["Exam Link"] = manualMeetLink;
      }

      updateRowFields_(sheet, row, updates);

      let calendarWarning = "";
      const refreshedGroup = getExamGroupRecordById_(sheet, groupId);
      if (refreshedGroup && refreshedGroup.calendarEventId) {
        try {
          syncEntryExamCalendarEvent_(refreshedGroup);
        } catch (err) {
          calendarWarning = err && err.message ? err.message : String(err);
        }
      }

      const invitationChanges = getEntryExamInvitationRelevantChanges_(existingGroup, refreshedGroup);
      const invitationsInvalidated = invitationChanges.length
        ? invalidateEntryExamInvitationsForGroup_(
            ss,
            applicantsSheet,
            groupId,
            admin.email,
            `${invitationChanges.join(", ")} changed`
          )
        : 0;

      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        "",
        admin.email,
        "ENTRY_EXAM_GROUP_UPDATED",
        groupId,
        groupId,
        `${groupName}; reviewers ${assignedExamReviewers.join(", ")}; pass mark ${passMark}%.${invitationChanges.length ? ` Invitation-related changes: ${invitationChanges.join(", ")}.` : ""}${invitationsInvalidated ? ` ${invitationsInvalidated} invitation(s) marked for resend.` : ""}${calendarWarning ? ` Calendar warning: ${calendarWarning}` : ""}`
      );

      return {
        success: true,
        groupId,
        updated: true,
        calendarWarning,
        invitationsInvalidated,
        invitationChanges
      };
    }

    if (assignedExamReviewers.some(email => !activeExamReviewers.has(email))) {
      throw new Error("Select active exam reviewer accounts.");
    }
    const newGroupId = getNextSequenceId_(sheet, "Exam Group ID", "EXG-");
    appendRecordByHeaders_(sheet, {
      "Exam Group ID": newGroupId,
      "Group Name": groupName,
      "Exam Grade": examGrade,
      "Exam Date": examDate,
      "Start Time": startTime,
      "End Time": endTime,
      "Exam Link": manualMeetLink,
      "Meet Link": manualMeetLink,
      "Capacity": capacity,
      "Pass Mark": passMark,
      "Assigned Exam Reviewer": assignedExamReviewer,
      "Assigned Exam Reviewers": JSON.stringify(assignedExamReviewers),
      "Quiz Template ID": quizTemplateId,
      "Quiz Status": ENTRY_EXAM_QUIZ_STATUS.CLOSED,
      "Active": active,
      "Notes": notes,
      "Created At": now,
      "Updated At": now
    });

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "ENTRY_EXAM_GROUP_CREATED",
      "",
      newGroupId,
      `${groupName}; reviewers ${assignedExamReviewers.join(", ")}; pass mark ${passMark}%.`
    );

    return { success: true, groupId: newGroupId, updated: false };
  } finally {
    lock.releaseLock();
  }
}
function createEntryExamMeet(groupId) {
  const admin = requireRole_("ADMIN");
  const normalizedGroupId = (groupId || "").toString().trim();
  if (!normalizedGroupId) throw new Error("Save the exam group before creating a Meet link.");

  if (typeof Calendar === "undefined" || !Calendar.Events) {
    throw new Error("Google Calendar API is not enabled in this Apps Script project. In Apps Script, open Services (+), add Calendar API, save, and try again.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Entry Exam module is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
    const schema = getEntryExamSchemaFast_(ss);
    const groupRow = findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", normalizedGroupId);
    if (!groupRow) throw new Error("The exam group could not be found.");

    const group = getExamGroupRecordById_(schema.examGroupsSheet, normalizedGroupId);
    if (!getAssignedExamReviewersForGroup_(group).length) {
      throw new Error("Assign at least one exam reviewer before creating the Calendar event and Meet link.");
    }

    let event = null;
    let meetLink = group.meetLink || "";

    // Recover an existing Calendar event first. This prevents duplicate orphan
    // events when Meet generation was slow on a previous attempt.
    if (group.calendarEventId) {
      try {
        event = Calendar.Events.get("primary", group.calendarEventId);
        meetLink = extractCalendarMeetLink_(event) || meetLink;
      } catch (err) {
        throw new Error(
          `The saved Calendar event (${group.calendarEventId}) could not be opened. Verify it in Google Calendar before creating another event. ${err.message || err}`
        );
      }

      if (!meetLink) {
        try {
          event = Calendar.Events.patch(
            buildEntryExamCalendarEventResource_(group, true),
            "primary",
            group.calendarEventId,
            { conferenceDataVersion:1, sendUpdates:"all" }
          );
        } catch (_) {}
      }
    } else {
      try {
        event = Calendar.Events.insert(
          buildEntryExamCalendarEventResource_(group, true),
          "primary",
          { conferenceDataVersion:1, sendUpdates:"all" }
        );
      } catch (err) {
        throw new Error(`Google Calendar could not create the exam event. ${err.message || err}`);
      }

      if (!event || !event.id) {
        throw new Error("Google Calendar created the event but did not return an Event ID.");
      }

      // Persist the external object immediately, even before Meet finishes
      // generating, so a retry cannot create a duplicate Calendar event.
      updateRowFields_(schema.examGroupsSheet, groupRow, {
        "Calendar Event ID": event.id,
        "Calendar Event Link": event.htmlLink || "",
        "Updated At": new Date()
      });
    }

    if (!event || !event.id) {
      throw new Error("The Calendar event could not be resolved.");
    }

    meetLink = extractCalendarMeetLink_(event) || meetLink;
    for (let attempt = 0; attempt < 5 && !meetLink; attempt++) {
      Utilities.sleep(700);
      try {
        event = Calendar.Events.get("primary", event.id);
        meetLink = extractCalendarMeetLink_(event);
      } catch (_) {}
    }

    const updates = {
      "Calendar Event ID": event.id,
      "Calendar Event Link": event.htmlLink || group.calendarEventLink || "",
      "Updated At": new Date()
    };

    if (meetLink) {
      updates["Meet Link"] = meetLink;
      updates["Exam Link"] = meetLink;
      updates["Meet Space Name"] = "";
    }
    updateRowFields_(schema.examGroupsSheet, groupRow, updates);

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      meetLink ? "ENTRY_EXAM_CALENDAR_MEET_CREATED" : "ENTRY_EXAM_CALENDAR_CREATED_MEET_PENDING",
      "",
      normalizedGroupId,
      meetLink
        ? `Calendar event ${event.id}; Meet ${meetLink}; reviewer attendees ${getAssignedExamReviewersForGroup_(group).join(", ")}.`
        : `Calendar event ${event.id} saved; Google Meet link is still pending.`
    );

    return {
      success: true,
      groupId: normalizedGroupId,
      calendarEventId: event.id,
      calendarEventLink: event.htmlLink || group.calendarEventLink || "",
      meetLink: meetLink || "",
      pendingMeet: !meetLink
    };
  } finally {
    lock.releaseLock();
  }
}

function buildEntryExamCalendarEventResource_(group, includeConferenceRequest) {
  const timeZone = ADMISSIONS_SCHEDULING_TIME_ZONE;
  const description = [
    "DD Classroom Entry Exam",
    `Exam Group: ${group.groupName} (${group.groupId})`,
    `Grade: ${group.examGrade || ""}`,
    "This event is managed by the DD Classroom Admissions system."
  ].join("\n");

  const event = {
    summary: `DD Classroom Entry Exam – ${group.groupName}`,
    description,
    start: {
      dateTime: `${group.examDate}T${group.startTime}:00`,
      timeZone
    },
    end: {
      dateTime: `${group.examDate}T${group.endTime}:00`,
      timeZone
    },
    attendees: getAssignedExamReviewersForGroup_(group).map(email => ({ email }))
  };

  if (includeConferenceRequest) {
    event.conferenceData = {
      createRequest: {
        requestId: `dd-${group.groupId}-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        conferenceSolutionKey: { type: "hangoutsMeet" }
      }
    };
  }
  return event;
}

function extractCalendarMeetLink_(event) {
  if (!event) return "";
  if (event.hangoutLink) return event.hangoutLink;
  const entryPoints = event.conferenceData && event.conferenceData.entryPoints;
  if (!Array.isArray(entryPoints)) return "";
  const video = entryPoints.find(item => item && item.entryPointType === "video" && item.uri);
  return video ? video.uri : "";
}

function syncEntryExamCalendarEvent_(group) {
  if (!group || !group.calendarEventId) return { updated: false };
  if (typeof Calendar === "undefined" || !Calendar.Events) {
    throw new Error("Calendar API is not enabled, so the existing exam Calendar event could not be updated.");
  }
  const patch = buildEntryExamCalendarEventResource_(group, false);
  const event = Calendar.Events.patch(patch, "primary", group.calendarEventId, {
    conferenceDataVersion: 1,
    sendUpdates: "all"
  });
  return { updated: true, event };
}

function createEntryExamQuiz(groupId) {
  const admin = requireRole_("ADMIN");
  const normalizedGroupId = (groupId || "").toString().trim();
  if (!normalizedGroupId) throw new Error("Save the exam group before creating the quiz.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
    const schema = getEntryExamSchemaFast_(ss);
    const groupRow = findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", normalizedGroupId);
    if (!groupRow) throw new Error("The exam group could not be found.");

    const group = getExamGroupRecordById_(schema.examGroupsSheet, normalizedGroupId);
    if (group.quizFormId) {
      throw new Error("This group already has an Entry Exam quiz. Open the existing quiz instead.");
    }
    const simulationHistoryCount = getEntryExamSimulationRecords_(schema.examSimulationSheet, normalizedGroupId, false).length;
    if (simulationHistoryCount > 0) {
      throw new Error("This group already contains internal/simulated Entry Exam history. To prevent mixing test and Google Form workflows, use a new group or reset the test data before creating a Google Forms quiz.");
    }

    const title = `DD Classroom Entry Exam 2027 - ${group.groupName} (${normalizedGroupId})`;
    const templateId = group.quizTemplateId || extractGoogleFileId_(getSetting_("ENTRY_EXAM_QUIZ_TEMPLATE_ID"));

    let form;
    if (templateId) {
      const copy = DriveApp.getFileById(templateId).makeCopy(title);
      form = FormApp.openById(copy.getId());
      form.setTitle(title);
    } else {
      form = FormApp.create(title, false);
    }

    configureEntryExamQuizForm_(form, group);
    syncEntryExamRespondersUnlocked_(ss, group, form);

    updateRowFields_(schema.examGroupsSheet, groupRow, {
      "Quiz Form ID": form.getId(),
      "Quiz Edit URL": form.getEditUrl(),
      "Quiz URL": form.getPublishedUrl(),
      "Quiz Status": ENTRY_EXAM_QUIZ_STATUS.CLOSED,
      "Quiz Template ID": templateId || "",
      "Quiz Opened At": "",
      "Quiz Closed At": "",
      "Last Score Sync At": "",
      "Updated At": new Date()
    });

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "ENTRY_EXAM_QUIZ_CREATED",
      "",
      normalizedGroupId,
      `${title}; form ${form.getId()}.`
    );

    return {
      success: true,
      groupId: normalizedGroupId,
      quizFormId: form.getId(),
      quizEditUrl: form.getEditUrl(),
      quizUrl: form.getPublishedUrl(),
      copiedFromTemplate: Boolean(templateId)
    };
  } finally {
    lock.releaseLock();
  }
}

function syncEntryExamResponders(groupId) {
  const admin = requireRole_("ADMIN");
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(1000)) throw new Error("The Entry Exam module is busy.");
  try {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
  const schema = getEntryExamSchemaFast_(ss);
  const group = getExamGroupRecordById_(schema.examGroupsSheet, (groupId || "").toString().trim());
  if (!group) throw new Error("The exam group could not be found.");
  if (!group.quizFormId) throw new Error("Create the group quiz before syncing responders.");

  const form = FormApp.openById(group.quizFormId);
  const result = syncEntryExamRespondersUnlocked_(ss, group, form);
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "ENTRY_EXAM_RESPONDERS_SYNCED", "", group.groupId, `${result.allowed} responder(s) authorized.`);
  return Object.assign({ success: true }, result);
  } finally {lock.releaseLock();}
}

function openEntryExamQuiz(groupId) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Entry Exam module is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
    const schema = getEntryExamSchemaFast_(ss);
    const group = getExamGroupRecordById_(schema.examGroupsSheet, (groupId || "").toString().trim());
    if (!group) throw new Error("The exam group could not be found.");
    const user = requireEntryExamGroupController_(group);
    if (!group.quizFormId) throw new Error("Create the group quiz before opening it.");
    if (group.quizStatus === ENTRY_EXAM_QUIZ_STATUS.COMPLETED) {
      throw new Error("This quiz has already been completed and finalized. It cannot be reopened from the reviewer controls.");
    }
    if (group.quizStatus === ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW) {
      throw new Error("This exam is in Manual Review. Finish grading and finalize the results instead of reopening the quiz.");
    }

    const form = FormApp.openById(group.quizFormId);
    prepareEntryExamIdentityFields_(form);
    syncEntryExamRespondersUnlocked_(ss, group, form);
    if (form.supportsAdvancedResponderPermissions && form.supportsAdvancedResponderPermissions()) {
      form.setPublished(true);
    }
    form.setAcceptingResponses(true);

    const row = findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", group.groupId);
    const now = new Date();
    updateRowFields_(schema.examGroupsSheet, row, {
      "Quiz Status":ENTRY_EXAM_QUIZ_STATUS.OPEN,
      "Quiz Opened At":now,
      "Quiz Closed At":"",
      "Updated At":now
    });

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      user.email,
      "ENTRY_EXAM_QUIZ_OPENED",
      "",
      group.groupId,
      `${group.groupName} opened for responses.`
    );
    return {
      success:true,
      groupId:group.groupId,
      quizStatus:ENTRY_EXAM_QUIZ_STATUS.OPEN,
      quizUrl:form.getPublishedUrl()
    };
  } finally {
    lock.releaseLock();
  }
}

function syncEntryExamScores(groupId) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Entry Exam module is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
    const schema = getEntryExamSchemaFast_(ss);
    const group = getExamGroupRecordById_(schema.examGroupsSheet, (groupId || "").toString().trim());
    if (!group) throw new Error("The exam group could not be found.");
    const user = requireEntryExamGroupController_(group);
    const summary = syncEntryExamScoresUnlocked_(ss, schema, group, user.email, false);
    return Object.assign({ success:true }, summary);
  } finally {
    lock.releaseLock();
  }
}


/** Only assigned active reviewers receive Google Forms editor access for grading.
 * Google Forms does not support a grade-only collaborator role: editor access
 * includes viewing/changing questions and responses. Treat with care.
 * This function is run only after submissions are closed.
 */
function grantEntryExamGradingEditors_(group) {
  if (!group || !group.quizFormId) return {granted:0,failed:[]};
  const approved=new Set(getActiveReviewers_().map(item=>normalizeEmail_(item.email)));
  const emails=getAssignedExamReviewersForGroup_(group).filter(email=>approved.has(email));
  const file=FormApp.openById(group.quizFormId);
  const failures=[];
  let granted=0;
  emails.forEach(email=>{
    try { file.addEditor(email); granted++; }
    catch(err){failures.push(`${email}: ${err && err.message ? err.message : err}`);}
  });
  return {granted,failed:failures};
}

function closeEntryExamQuiz(groupId) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
    const schema = getEntryExamSchemaFast_(ss);
    const group = getExamGroupRecordById_(schema.examGroupsSheet, (groupId || "").toString().trim());
    if (!group) throw new Error("The exam group could not be found.");
    const user = requireEntryExamGroupController_(group);
    if(group._simulationPending)throw new Error("Finish or reconcile the interrupted simulation request before closing the exam.");
    const simulationHistory = getEntryExamSimulationRecords_(schema.examSimulationSheet, group.groupId, false);
    if (!group.quizFormId && !simulationHistory.length) {
      throw new Error("This group has neither a Google Forms quiz nor an internal simulation session to close.");
    }
    if (group.quizStatus !== ENTRY_EXAM_QUIZ_STATUS.OPEN) {
      throw new Error("The exam must be OPEN before it can be closed.");
    }

    let form = null;
    if (group.quizFormId) {
      form = FormApp.openById(group.quizFormId);
      form.setAcceptingResponses(false);
    }

    // Closing the exam must not depend on whether the quiz already has graded
    // questions. This lets a reviewer stop submissions even when the connected
    // form is still a template or contains descriptive questions awaiting manual
    // grading. Score synchronization happens separately through Sync Grades.
    const googleFormResponseCount = form ? form.getResponses().length : 0;
    const simulatedResponseCount = getEntryExamSimulationRecords_(schema.examSimulationSheet, group.groupId, true).length;
    const responseCount = googleFormResponseCount + simulatedResponseCount;
    const row = findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", group.groupId);
    const now = new Date();
    updateRowFields_(schema.examGroupsSheet, row, {
      "Quiz Status": ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW,
      "Quiz Closed At": now,
      "Updated At": now
    });

    // Form sharing failure must not falsely report that quiz closure failed after
    // the responder window and stored group status have already changed.
    let gradingAccess = {granted:0,failed:[]};
    if (group.quizFormId) {
      try { gradingAccess = grantEntryExamGradingEditors_(group); }
      catch (err) { gradingAccess.failed.push(err && err.message ? err.message : String(err)); }
    }
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", user.email, "ENTRY_EXAM_QUIZ_CLOSED", ENTRY_EXAM_QUIZ_STATUS.OPEN, ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW,
      `${group.groupName} closed with ${responseCount} response(s). Grading editors added: ${gradingAccess.granted}. Failures: ${gradingAccess.failed.join(' | ') || 'none'}.`);
    return {
      success: true,
      groupId: group.groupId,
      quizStatus: ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW,
      responseCount,
      googleFormResponseCount,
      simulatedResponseCount,
      passed: 0,
      didNotPass: 0,
      absent: 0,
      needsReview: responseCount,
      invalid: 0,
      imported: 0,
      gradingAccess
    };
  } finally {
    lock.releaseLock();
  }
}



function revokeEntryExamGradingEditors_(group) {
  if(!group || !group.quizFormId)return {revoked:0,failed:[]};
  const file=FormApp.openById(group.quizFormId);
  const emails=getAssignedExamReviewersForGroup_(group);
  const failed=[];let revoked=0;
  emails.forEach(email=>{
    try {file.removeEditor(email);revoked++;}
    catch(err){failed.push(`${email}: ${err&&err.message?err.message:err}`);}
  });
  return {revoked,failed};
}

function retryEntryExamGradingAccess(groupId) {
  const user=requireRole_("ADMIN");
  const fenceLock=LockService.getScriptLock();
  if (!fenceLock.tryLock(1000)) throw new Error("The Entry Exam module is busy.");
  try {
  const ss=SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
  const schema=getEntryExamSchemaFast_(ss);
  const group=getExamGroupRecordById_(schema.examGroupsSheet,(groupId||'').toString().trim());
  if(!group || !group.quizFormId)throw new Error('Create a group quiz first.');
  if(group.quizStatus!==ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW)throw new Error('Grading editor access is available only after closing the exam and before finalizing it.');
  const result=grantEntryExamGradingEditors_(group);
  appendAuditLog_(requireSheet_(ss,SHEETS.AUDIT_LOG), '',user.email,'ENTRY_EXAM_GRADING_ACCESS_SYNCED','',String(result.granted),
    `${group.groupId}: ${result.failed.length} grant failures. ${result.failed.join(' | ')}`);
  return Object.assign({success:result.failed.length===0},result);
  } finally {fenceLock.releaseLock();}
}

function finalizeEntryExamResults(groupId) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
    const schema = getEntryExamSchemaFast_(ss);
    const group = getExamGroupRecordById_(schema.examGroupsSheet, (groupId || "").toString().trim());
    if (!group) throw new Error("The exam group could not be found.");
    const user = requireEntryExamGroupController_(group);
    const simulationHistory = getEntryExamSimulationRecords_(schema.examSimulationSheet, group.groupId, false);
    if (!group.quizFormId && !simulationHistory.length) {
      throw new Error("This group has neither a Google Forms quiz nor internal simulation history to finalize.");
    }
    if (group.quizStatus !== ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW) {
      throw new Error("Close the exam first. Results can only be finalized after the group enters Manual Review.");
    }

    // First sync without finalizing so incomplete manual grading can be detected safely.
    const reviewSummary = syncEntryExamScoresUnlocked_(ss, schema, group, user.email, false);
    if (reviewSummary.needsReview > 0) {
      const guidance = group.quizFormId
        ? "Finish grading in Google Forms or resolve the identity issue, click Sync Grades, and then finalize again."
        : "Resolve the simulated manual-review/identity cases, click Sync Results, and then finalize again.";
      throw new Error(`${reviewSummary.needsReview} applicant response(s) still require manual grading or identity review. ${guidance}`);
    }

    const summary = syncEntryExamScoresUnlocked_(ss, schema, group, user.email, true);
    const row = findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", group.groupId);
    const now = new Date();
    updateRowFields_(schema.examGroupsSheet, row, {
      "Quiz Status": ENTRY_EXAM_QUIZ_STATUS.COMPLETED,
      "Last Score Sync At": now,
      "Updated At": now
    });

    let editorCleanup={revoked:0,failed:[]};
    if(group.quizFormId){
      try{editorCleanup=revokeEntryExamGradingEditors_(group);}
      catch(err){editorCleanup.failed.push(err&&err.message?err.message:String(err));}
    }
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", user.email, "ENTRY_EXAM_RESULTS_FINALIZED", ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW, ENTRY_EXAM_QUIZ_STATUS.COMPLETED,
      `${group.groupName} results finalized. Passed ${summary.passed}; did not pass ${summary.didNotPass}; absent ${summary.absent}. Grading editor removals ${editorCleanup.revoked}; warnings ${editorCleanup.failed.join(' | ')||'none'}.`);
    return Object.assign({ success: true, groupId: group.groupId, quizStatus: ENTRY_EXAM_QUIZ_STATUS.COMPLETED, gradingEditorCleanup:editorCleanup }, summary);
  } finally {
    lock.releaseLock();
  }
}


function getEffectiveExamAccessEmail_(applicant) {
  return normalizeEmail_(applicant && applicant["Exam Access Email"]) ||
    normalizeEmail_(applicant && applicant["Email"]);
}

function getExamAccessEmailConflict_(applicantsSheet, groupId, email, excludeApplicantId) {
  const targetGroup = (groupId || "").toString().trim();
  const targetEmail = normalizeEmail_(email);
  const excludeId = (excludeApplicantId || "").toString().trim();
  if (!targetGroup || !targetEmail || applicantsSheet.getLastRow() < 2) return null;

  const h = getSheetHeaderMap_(applicantsSheet);
  const reader = getSheetProjectionReader_(applicantsSheet,
    ["Applicant ID", "Exam Group", "Exam Access Email", "Email"]);
  for (let i = 0; i < reader.count; i++) {
    const applicantId = (reader.valueAt("Applicant ID", i) || "").toString().trim();
    if (!applicantId || applicantId === excludeId) continue;
    if ((reader.valueAt("Exam Group", i) || "").toString().trim() !== targetGroup) continue;

    const accessEmail = normalizeEmail_(reader.valueAt("Exam Access Email", i)) || normalizeEmail_(reader.valueAt("Email", i));
    if (accessEmail === targetEmail) {
      return { applicantId, row: i + 2 };
    }
  }

  return null;
}

function assertUniqueExamAccessEmailsForAssignment_(applicantsSheet, groupId, candidateRows) {
  const targetGroup = (groupId || "").toString().trim();
  const candidateIds = new Set((candidateRows || []).map(item => item.applicantId));
  const owners = {};

  if (applicantsSheet.getLastRow() >= 2) {
    const h = getSheetHeaderMap_(applicantsSheet);
    const count = applicantsSheet.getLastRow() - 1;
    const read = name => applicantsSheet.getRange(2, requireHeaderIndex_(h, name) + 1, count, 1).getDisplayValues().flat();
    const applicantIds = read("Applicant ID");
    const groups = read("Exam Group");
    const accessEmails = read("Exam Access Email");
    const emails = read("Email");

    for (let i = 0; i < count; i++) {
      const applicantId = (applicantIds[i] || "").toString().trim();
      if (!applicantId || candidateIds.has(applicantId)) continue;
      if ((groups[i] || "").toString().trim() !== targetGroup) continue;
      const accessEmail = normalizeEmail_(accessEmails[i]) || normalizeEmail_(emails[i]);
      if (accessEmail) owners[accessEmail] = applicantId;
    }
  }

  (candidateRows || []).forEach(item => {
    const accessEmail = getEffectiveExamAccessEmail_(item.applicant);
    if (!accessEmail) {
      throw new Error(`${item.applicantId} does not have an email address for Entry Exam access.`);
    }
    if (owners[accessEmail] && owners[accessEmail] !== item.applicantId) {
      throw new Error(
        `${item.applicantId} and ${owners[accessEmail]} use the same Entry Exam access email (${accessEmail}). Each applicant in the same exam group must use a different Google Account.`
      );
    }
    owners[accessEmail] = item.applicantId;
  });
}
function updateApplicantExamAccessEmail(applicantId, email) {
  const admin = requireRole_("ADMIN");
  const normalizedApplicantId = (applicantId || "").toString().trim();
  const normalizedEmail = normalizeEmail_(email);
  if (!normalizedApplicantId) throw new Error("Applicant ID is required.");
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Enter a valid Google Account email address for exam access.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Entry Exam module is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const schema = getEntryExamSchemaFast_(ss);
    const row = findApplicantRow_(schema.applicantsSheet, normalizedApplicantId);
    if (!row) throw new Error("Applicant was not found.");

    const applicant = getRowObject_(schema.applicantsSheet, row);
    const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
    if (stage !== STAGES.ENTRY_EXAM) {
      throw new Error("The Entry Exam access email can only be changed while the applicant is in the Entry Exam stage.");
    }

    const previous = getEffectiveExamAccessEmail_(applicant);
    const groupId = (applicant["Exam Group"] || "").toString().trim();
    let form = null;

    if (groupId) {
      const conflict = getExamAccessEmailConflict_(
        schema.applicantsSheet,
        groupId,
        normalizedEmail,
        normalizedApplicantId
      );
      if (conflict) {
        throw new Error(
          `${normalizedEmail} is already used by ${conflict.applicantId} in this exam group. Each applicant must use a different Google Account.`
        );
      }

      const group = getExamGroupRecordById_(schema.examGroupsSheet, groupId);
      if (group && group.quizStatus !== ENTRY_EXAM_QUIZ_STATUS.CLOSED) {
        throw new Error("Quiz access identity is locked after the exam opens. Do not reassign a Google Account while responses are being collected or graded.");
      }
      if (group && group.quizFormId) {
        form = FormApp.openById(group.quizFormId);
        try {
          form.addPublishedReader(normalizedEmail);
        } catch (err) {
          throw new Error(
            `Google Forms could not authorize ${normalizedEmail}. The applicant record was not changed. Confirm that this address is a Google Account. ${err.message || err}`
          );
        }
      }
    }

    updateRowFields_(schema.applicantsSheet, row, {
      "Exam Access Email": normalizedEmail,
      "Exam Prefilled URL": "",
      "Exam Invitation Sent At": "",
      "Exam Invitation Group": "",
      "Updated At": new Date()
    });

    if (groupId) {
      skipPendingWorkflowQueue_(
        ss,
        normalizedApplicantId,
        "ENTRY_EXAM",
        groupId,
        "Entry Exam access email changed before invitation delivery."
      );
    }

    if (form && previous && previous !== normalizedEmail) {
      const otherOwner = getExamAccessEmailConflict_(
        schema.applicantsSheet,
        groupId,
        previous,
        normalizedApplicantId
      );
      if (!otherOwner) {
        try { form.removePublishedReader(previous); } catch (_) {}
      }
    }

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      normalizedApplicantId,
      admin.email,
      "ENTRY_EXAM_ACCESS_EMAIL_UPDATED",
      previous,
      normalizedEmail,
      "Entry Exam access email changed by Admin. Existing invitation state was reset."
    );

    return {
      success: true,
      applicantId: normalizedApplicantId,
      examAccessEmail: normalizedEmail
    };
  } finally {
    lock.releaseLock();
  }
}

function updateApplicantEntryExamGradeLevel(applicantId, gradeValue) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!id) throw new Error("Applicant ID is required.");
  if (!grade || !isActiveAdmissionsGrade_(grade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Entry Exam module is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss,gradeValue);
    selectionFenceApplicants_(ss,[applicantId]);
    const schema = getEntryExamSchemaFast_(ss);
    const row = findApplicantRow_(schema.applicantsSheet, id);
    if (!row) throw new Error("Applicant was not found.");

    const applicant = getRowObject_(schema.applicantsSheet, row);
    if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.ENTRY_EXAM) {
      throw new Error("Grade level can only be changed while the applicant is in the Entry Exam stage.");
    }

    const result = normalizeUpper_(applicant["Exam Result"]) || ENTRY_EXAM_RESULTS.PENDING;
    if (result === ENTRY_EXAM_RESULTS.PASSED || result === ENTRY_EXAM_RESULTS.DID_NOT_PASS) {
      throw new Error("Grade level cannot be changed after a final Entry Exam result has been recorded.");
    }

    const groupId = (applicant["Exam Group"] || "").toString().trim();
    if (groupId) {
      const group = getExamGroupRecordById_(schema.examGroupsSheet, groupId);
      if (group && group.examGrade !== grade) {
        throw new Error(
          `This applicant is assigned to ${group.groupName} (${group.examGrade}). Remove the applicant from that group before changing the Entry Exam grade.`
        );
      }
    }

    const previous = normalizeEntryExamGrade_(applicant["Entry Exam Grade"]) ||
      (applicant["Entry Exam Grade"] || "").toString().trim();

    updateRowFields_(schema.applicantsSheet, row, {
      "Entry Exam Grade": grade,
      "Updated At": new Date()
    });

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      id,
      admin.email,
      "ENTRY_EXAM_GRADE_UPDATED",
      previous,
      grade,
      "Entry Exam grade level updated by Admin."
    );

    return { success:true, applicantId:id, entryExamGrade:grade };
  } finally {
    lock.releaseLock();
  }
}


function assignApplicantsToExamGroup(applicantIds, groupId) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(id => (id || "").toString().trim()).filter(Boolean))];
  const normalizedGroupId = (groupId || "").toString().trim();
  if (!ids.length) throw new Error("Select at least one applicant.");
  if (!normalizedGroupId) throw new Error("Select an exam group.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,applicantIds);
    const schema = getEntryExamSchemaFast_(ss);
    const applicantsSheet = schema.applicantsSheet;
    const group = getExamGroupRecordById_(schema.examGroupsSheet, normalizedGroupId);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

    if (!group) throw new Error("The selected exam group could not be found.");
    if (group.active !== "YES") throw new Error("Applicants can only be assigned to an active exam group.");
    if (group.quizStatus !== ENTRY_EXAM_QUIZ_STATUS.CLOSED) {
      throw new Error(`Applicants cannot be assigned while this exam group is ${group.quizStatus}. Use a group whose quiz is still Closed / not started.`);
    }

    const existingCount = countApplicantsInExamGroup_(applicantsSheet, normalizedGroupId);
    let additionalSeats = 0;
    const rows = [];
    const previousGroupsToSync = {};
    const selectedSlice = getApplicantRowsByIds_(applicantsSheet, ids);
    const selectedById = {};
    selectedSlice.rows.forEach(entry => {
      const applicant = rowToObject_(selectedSlice.headerInfo.headers, entry.values);
      const applicantId = (applicant["Applicant ID"] || "").toString().trim();
      if (applicantId) selectedById[applicantId] = { row:entry.row, applicant };
    });

    ids.forEach(applicantId => {
      const selected = selectedById[applicantId];
      if (!selected) throw new Error(`Applicant ${applicantId} could not be found.`);
      const row = selected.row;
      const applicant = selected.applicant;
      const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
      const examGrade = normalizeEntryExamGrade_(applicant["Entry Exam Grade"]);
      const currentGroup = (applicant["Exam Group"] || "").toString().trim();
      const currentResult = normalizeUpper_(applicant["Exam Result"]) || ENTRY_EXAM_RESULTS.PENDING;

      if (stage !== STAGES.ENTRY_EXAM) throw new Error(`${applicantId} is no longer in the Entry Exam stage.`);
      if (!examGrade || examGrade !== group.examGrade) {
        throw new Error(`${applicantId} is assigned to ${examGrade || "no Entry Exam Grade"} and cannot be placed in ${group.examGrade}.`);
      }
      if (currentResult === ENTRY_EXAM_RESULTS.PASSED || currentResult === ENTRY_EXAM_RESULTS.DID_NOT_PASS) {
        throw new Error(`${applicantId} already has a final entry exam result.`);
      }
      if (currentGroup !== normalizedGroupId) {
        additionalSeats++;
        if (currentGroup) previousGroupsToSync[currentGroup] = true;
      }
      rows.push({ applicantId, row, applicant, currentGroup });
    });

    if (existingCount + additionalSeats > group.capacity) {
      throw new Error(`This assignment would exceed the capacity of ${group.capacity}. ${Math.max(0, group.capacity - existingCount)} seat(s) remain.`);
    }

    assertUniqueExamAccessEmailsForAssignment_(applicantsSheet, normalizedGroupId, rows);

    const now = new Date();
    rows.forEach(item => {
      const accessEmail = normalizeEmail_(item.applicant["Exam Access Email"]) || normalizeEmail_(item.applicant["Email"]);
      const updates = {
        "Exam Group": normalizedGroupId,
        "Exam Result": ENTRY_EXAM_RESULTS.PENDING,
        "Exam Access Email": accessEmail,
        "Updated At": now
      };
      if (item.currentGroup !== normalizedGroupId) {
        updates["Exam Invitation Sent At"] = "";
        updates["Exam Invitation Group"] = "";
        updates["Exam Prefilled URL"] = "";
      }
      updateRowFields_(applicantsSheet, item.row, updates);
      appendAuditLog_(auditSheet, item.applicantId, admin.email, "ENTRY_EXAM_GROUP_ASSIGNED", item.currentGroup, normalizedGroupId, `Assigned to ${group.groupName} (${group.examGrade}) on ${group.examDate} ${group.startTime}-${group.endTime}.`);
    });

    rows.forEach(item => {
      if (item.currentGroup && item.currentGroup !== normalizedGroupId) {
        skipPendingEntryExamQueueForGroupChange_(
          ss,
          item.applicantId,
          item.currentGroup,
          `Applicant reassigned from ${item.currentGroup} to ${normalizedGroupId} before delivery.`
        );
      }
    });

    // Revoke access from previous group quiz forms so an old invitation link
    // cannot still be used after the applicant is moved to a new group.
    Object.keys(previousGroupsToSync).forEach(previousGroupId => {
      const previousGroup = getExamGroupRecordById_(schema.examGroupsSheet, previousGroupId);
      if (previousGroup && previousGroup.quizFormId) {
        syncEntryExamRespondersUnlocked_(ss, previousGroup, FormApp.openById(previousGroup.quizFormId));
      }
    });

    // Grant/refresh responder access for the new group.
    if (group.quizFormId) {
      syncEntryExamRespondersUnlocked_(ss, group, FormApp.openById(group.quizFormId));
    }

    return {
      success: true,
      count: rows.length,
      groupId: normalizedGroupId,
      previousGroupsUpdated: Object.keys(previousGroupsToSync).length
    };
  } finally {
    lock.releaseLock();
  }
}

function removeApplicantsFromExamGroup(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(id => (id || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one applicant.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,applicantIds);
    const schema = getEntryExamSchemaFast_(ss);
    const applicantsSheet = schema.applicantsSheet;
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const now = new Date();
    const touchedGroups = {};
    const rows = [];
    const selectedSlice = getApplicantRowsByIds_(applicantsSheet, ids);
    const selectedById = {};
    selectedSlice.rows.forEach(entry => {
      const applicant = rowToObject_(selectedSlice.headerInfo.headers, entry.values);
      const applicantId = (applicant["Applicant ID"] || "").toString().trim();
      if (applicantId) selectedById[applicantId] = { row:entry.row, applicant };
    });

    // Validate the entire selection before changing anything.
    ids.forEach(applicantId => {
      const selected = selectedById[applicantId];
      if (!selected) throw new Error(`Applicant ${applicantId} could not be found.`);
      const row = selected.row;
      const applicant = selected.applicant;
      const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
      const currentGroup = (applicant["Exam Group"] || "").toString().trim();
      const currentResult = normalizeUpper_(applicant["Exam Result"]) || ENTRY_EXAM_RESULTS.PENDING;

      if (stage !== STAGES.ENTRY_EXAM) throw new Error(`${applicantId} is no longer in the Entry Exam stage.`);
      if (!currentGroup) throw new Error(`${applicantId} is not assigned to an exam group.`);
      if (currentResult === ENTRY_EXAM_RESULTS.PASSED || currentResult === ENTRY_EXAM_RESULTS.DID_NOT_PASS) {
        throw new Error(`${applicantId} already has a final entry exam result.`);
      }

      touchedGroups[currentGroup] = true;
      rows.push({ applicantId, row, applicant, currentGroup });
    });

    rows.forEach(item => {
      updateRowFields_(applicantsSheet, item.row, {
        "Exam Group": "",
        "Exam Result": ENTRY_EXAM_RESULTS.PENDING,
        "Exam Invitation Sent At": "",
        "Exam Invitation Group": "",
        "Exam Prefilled URL": "",
        "Updated At": now
      });

      skipPendingEntryExamQueueForGroupChange_(
        ss,
        item.applicantId,
        item.currentGroup,
        `Applicant removed from ${item.currentGroup} before delivery.`
      );

      appendAuditLog_(
        auditSheet,
        item.applicantId,
        admin.email,
        "ENTRY_EXAM_GROUP_REMOVED",
        item.currentGroup,
        "",
        "Applicant removed from the entry exam group. Previous quiz responder access was revoked where applicable."
      );
    });

    // Commit the row updates before responder synchronization or any immediate
    // client refresh. This prevents a just-removed group assignment from being
    // read back from a stale spreadsheet state.
    SpreadsheetApp.flush();

    Object.keys(touchedGroups).forEach(groupId => {
      const group = getExamGroupRecordById_(schema.examGroupsSheet, groupId);
      if (group && group.quizFormId) {
        syncEntryExamRespondersUnlocked_(ss, group, FormApp.openById(group.quizFormId));
      }
    });

    return { success: true, count: rows.length };
  } finally {
    lock.releaseLock();
  }
}

function sendEntryExamInvitation(applicantId, resend, requestId) {
  const admin = requireRole_("ADMIN");
  if (resend && !/^[A-Za-z0-9:_-]{8,128}$/.test(String(requestId || ""))) throw new Error("A stable resend request ID is required. Refresh the interface before resending.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    return sendEntryExamInvitationUnlocked_(buildEntryExamEmailContext_(ss), (applicantId || "").toString().trim(), Boolean(resend), admin.email, requestId);
  } finally {
    lock.releaseLock();
  }
}

function sendEntryExamInvitations(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(id => (id || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one applicant.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const result = queueEntryExamInvitationsUnlocked_(ss, ids, admin.email, "");
    result.workerScheduled = result.queued.length ? ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS) : false;
    return result;
  } finally {
    lock.releaseLock();
  }
}

function sendEntryExamGroupInvitations(groupId) {
  const admin = requireRole_("ADMIN");
  const normalizedGroupId = (groupId || "").toString().trim();
  if (!normalizedGroupId) throw new Error("Exam Group ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const schema = getEntryExamSchemaFast_(ss);
    const group = getExamGroupRecordById_(schema.examGroupsSheet, normalizedGroupId);
    if (!group) throw new Error("The exam group could not be found.");
    if (group.active !== "YES") throw new Error("Only active exam groups can send invitations.");
    if (!group.meetLink) throw new Error("Create the group's Google Meet link before sending invitations.");
    if (!group.quizFormId) throw new Error("Create or connect the group's Google Forms quiz before sending invitations.");

    const applicants = getApplicantsForExamGroup_(ss, normalizedGroupId);
    if (!applicants.length) throw new Error("There are no Entry Exam applicants assigned to this group.");

    const result = queueEntryExamInvitationsUnlocked_(ss, applicants.map(item => item.applicantId), admin.email, normalizedGroupId);
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "ENTRY_EXAM_GROUP_INVITATIONS_QUEUED", "", normalizedGroupId, `Group invitation queue: queued ${result.queued.length}; skipped ${result.skipped.length}; invalid ${result.failed.length}.`);
    result.workerScheduled = result.queued.length ? ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS) : false;
    result.groupId = normalizedGroupId;
    return result;
  } finally {
    lock.releaseLock();
  }
}

function queueEntryExamInvitationsUnlocked_(ss, applicantIds, requestedBy, requiredGroupId) {
  selectionFenceApplicants_(ss,applicantIds);
  const schema = getEntryExamSchemaFast_(ss);
  const queueSheet = ensureEmailQueueSchema_(ss);
  const applicantsSheet = schema.applicantsSheet;
  const groupsSheet = schema.examGroupsSheet;
  const queuePending = getPendingEmailQueueKeyMap_(queueSheet);
  const rows = [];
  const queued = [];
  const skipped = [];
  const failed = [];
  const remainingQuota = getRemainingEmailQuotaSafe_();

  applicantIds.forEach(applicantId => {
    try {
      const row = findApplicantRow_(applicantsSheet, applicantId);
      if (!row) throw new Error(`Applicant ${applicantId} could not be found.`);
      const applicant = getRowObject_(applicantsSheet, row);
      const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
      const groupId = (applicant["Exam Group"] || "").toString().trim();
      const inviteAt = applicant["Exam Invitation Sent At"];
      const inviteGroup = (applicant["Exam Invitation Group"] || "").toString().trim();
      if (stage !== STAGES.ENTRY_EXAM) throw new Error("Applicant is no longer in Entry Exam.");
      if (!groupId) throw new Error("Applicant is not assigned to an exam group.");
      if (requiredGroupId && groupId !== requiredGroupId) throw new Error("Applicant is not assigned to the selected exam group.");

      const group = getExamGroupRecordById_(groupsSheet, groupId);
      if (!group) throw new Error("Exam group could not be found.");
      if (group.active !== "YES") throw new Error("Exam group is inactive.");
      if (!group.meetLink || !group.quizFormId) throw new Error("Create the Meet and quiz before queueing invitations.");
      if (!getEffectiveExamAccessEmail_(applicant)) throw new Error("Applicant does not have an Entry Exam access email.");

      const alreadySent = Boolean(inviteAt && inviteGroup === groupId);
      if (alreadySent) {
        skipped.push({ applicantId, message: "Invitation already sent for this group." });
        return;
      }

      const key = applicantId + "|ENTRY_EXAM|" + groupId;
      if (queuePending[key]) {
        skipped.push({ applicantId, message: "Invitation is already queued." });
        return;
      }

      const now = new Date();
      rows.push({
        "Queue ID": makeEmailQueueId_(),
        "Applicant ID": applicantId,
        "Email Type": "ENTRY_EXAM",
        "Exam Group ID": groupId,
        "Resend": "NO",
        "Requested By": requestedBy,
        "Requested At": now,
        "Status": EMAIL_QUEUE_STATUSES.QUEUED,
        "Attempts": 0,
        "Last Attempt At": "",
        "Sent At": "",
        "Error Message": ""
      });
      queued.push(applicantId);
      queuePending[key] = true;
    } catch (err) {
      failed.push({ applicantId, message: err && err.message ? err.message : String(err) });
    }
  });

  if (rows.length) appendEmailQueueRecords_(queueSheet, rows);
  const quotaWarning = remainingQuota >= 0 && rows.length > remainingQuota
    ? `${rows.length} invitation(s) were queued, but only ${remainingQuota} email recipient(s) remain in today's Apps Script quota. The remaining queue will continue automatically after quota becomes available.`
    : "";

  return {
    success: failed.length === 0,
    queued,
    skipped,
    failed,
    remainingDailyQuota: remainingQuota,
    quotaWarning,
    batchSize: EMAIL_QUEUE_BATCH_SIZE
  };
}

function processEmailQueue() {
  requireRole_("ADMIN");
  return processEmailQueueWorker_();
}

function resumeEmailQueue() {
  requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const queueSheet = ss && ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  const queued = queueSheet ? getQueuedEmailQueueRows_(queueSheet).length : 0;
  if (!queued) return { success: true, queued: 0, scheduled: false };
  const scheduled = ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
  return { success: true, queued, scheduled };
}

function diagnoseEmailQueue() {
  requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Could not access the admissions spreadsheet.");
  const queueSheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  const queuedRows = queueSheet ? getQueuedEmailQueueRows_(queueSheet) : [];
  const quota = getRemainingEmailQuotaSafe_();
  const triggers = ScriptApp.getProjectTriggers().map(trigger =>
    trigger.getHandlerFunction ? trigger.getHandlerFunction() : ""
  );
  const result = {
    queueSheetExists: Boolean(queueSheet),
    queued: queuedRows.length,
    firstQueuedApplicant: queuedRows.length ? queuedRows[0].applicantId : "",
    remainingDailyQuota: quota,
    quotaReadable: quota >= 0,
    workerTriggerPresent: triggers.includes(EMAIL_QUEUE_WORKER_HANDLER),
    triggerHandlers: triggers
  };
  console.log(JSON.stringify(result));
  return result;
}

// Authorized manual compatibility entry; native triggers use the private worker.
function processEmailQueueWorker(e) {
  return processEmailQueue();
}

function processEmailQueueWorker_(e) {
  const lock = LockService.getScriptLock();
  let acquired = false;
  try {
    acquired = lock.tryLock(5000);
    if (!acquired) {
      ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
      return { skippedBecauseLocked: true };
    }
    // Remove current and legacy one-time handlers before scheduling follow-up.
    clearEmailQueueWorkerTriggers_();

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      throw new Error("Email queue worker could not access the admissions spreadsheet.");
    }

    const queueSheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
    if (!queueSheet || queueSheet.getLastRow() < 2) return { processed: 0, remaining: 0 };

    recoverStaleEmailQueueItems_(queueSheet);
    let quota = getRemainingEmailQuotaSafe_();
    const quotaKnown = quota >= 0;
    const pendingRows = getQueuedEmailQueueRows_(queueSheet);
    if (!pendingRows.length) return { processed: 0, remaining: 0 };

    // -1 means the quota lookup failed (for example because the MailApp
    // permission was not granted). Do not treat that as "zero quota" or the
    // queue can remain QUEUED forever with no visible execution error.
    if (quotaKnown && quota <= 0) {
      ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_QUOTA_RECHECK_MS);
      return { processed: 0, remaining: pendingRows.length, quotaBlocked: true, quota };
    }
    if (!quotaKnown) {
      console.warn("Email quota could not be read. Processing the queue anyway; GmailApp will report a real send/quota error if sending is blocked.");
    }

    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    let entryExamContext = null;
    let interviewContext = null;
    const limit = Math.min(EMAIL_QUEUE_BATCH_SIZE, quotaKnown ? quota : EMAIL_QUEUE_BATCH_SIZE, pendingRows.length);
    let quotaBlocked = false;
    let processed = 0;
    let selectionDeferred = 0;
    const selectionFence=selectionFenceSnapshot_(ss);
    let selectionAllowed=null;
    if (selectionFence.state?.claim) {
      selectionAllowed=new Set();
      const reader=getSheetProjectionReader_(applicantsSheet,["Applicant ID","Entry Exam Grade","Applied Grade","Interview Selection Draw ID"]);
      for (let row=0;row<reader.count;row++) {
        const id=String(reader.valueAt("Applicant ID",row) || "").trim();
        const grade=normalizeEntryExamGrade_(reader.valueAt("Entry Exam Grade",row)) || normalizeEntryExamGrade_(reader.valueAt("Applied Grade",row));
        const draw=String(reader.valueAt("Interview Selection Draw ID",row) || "").trim();
        if (id && grade && grade!==selectionFence.state.claim.intent.grade && draw!==selectionFence.state.claim.drawId) selectionAllowed.add(id);
      }
    }

    for (let i = 0; i < pendingRows.length && processed < limit; i++) {
      const item = pendingRows[i];
      // Defer before PROCESSING/Attempts/Last Attempt. A stale queued message
      // must not become a delivery attempt while its admissions state is fenced.
      if (selectionAllowed && !selectionAllowed.has(item.applicantId)) {selectionDeferred++;continue;}
      const attempts = Number(item.attempts || 0) + 1;
      updateEmailQueueRow_(queueSheet, item.row, {
        "Status": EMAIL_QUEUE_STATUSES.PROCESSING,
        "Attempts": attempts,
        "Last Attempt At": new Date(),
        "Error Message": ""
      });

      try {
        const applicantRow = findApplicantRow_(applicantsSheet, item.applicantId);
        const queuedApplicant = applicantRow ? getRowObject_(applicantsSheet, applicantRow) : null;
        let currentGroupId = "";
        if (queuedApplicant) {
          if (item.emailType === "APPLICATION_INVITATION") {
            const stillApproved = normalizeUpper_(queuedApplicant["Current Stage"]) === STAGES.PRE_APPLICATION_REVIEW &&
              normalizeUpper_(queuedApplicant["Pre-Application Decision"]) === PREAPP_DECISIONS.APPROVED &&
              normalizeEmail_(queuedApplicant["Assigned Reviewer"]) === normalizeEmail_(item.requestedBy);
            currentGroupId = stillApproved ? normalizeUpper_(queuedApplicant["Review Batch"]) : "";
          } else if (item.emailType === "ENTRY_EXAM") currentGroupId = (queuedApplicant["Exam Group"] || "").toString().trim();
          else if (item.emailType === "INTERVIEW") currentGroupId = (queuedApplicant["Interview Group"] || "").toString().trim();
          else if (item.emailType === "CODE_OF_CONDUCT") currentGroupId = (queuedApplicant["Enrollment Cohort ID"] || "").toString().trim();
          else if (item.emailType === "WAITLIST_INTERVIEW" || item.emailType === "WAITLIST_ENROLLMENT") {
            const expectedType = item.emailType === "WAITLIST_INTERVIEW" ? WAITLIST_TYPES.INTERVIEW : WAITLIST_TYPES.ENROLLMENT;
            const active = normalizeUpper_(queuedApplicant["Waitlist Status"]) === WAITLIST_STATUSES.ACTIVE;
            const currentType = normalizeUpper_(queuedApplicant["Waitlist Type"]);
            currentGroupId = active && currentType === expectedType
              ? (queuedApplicant["Waitlist Source ID"] || "").toString().trim()
              : "";
          }
        }

        if (!queuedApplicant || currentGroupId !== item.groupId) {
          updateEmailQueueRow_(queueSheet, item.row, {
            "Status": EMAIL_QUEUE_STATUSES.SKIPPED,
            "Error Message": queuedApplicant
              ? `Skipped because the applicant's current workflow group is ${currentGroupId || "none"}, not ${item.groupId}.`
              : "Skipped because the applicant could not be found."
          });
          processed++;
          continue;
        }

        if (item.emailType === "APPLICATION_INVITATION") {
          sendApplicantInvitationUnlocked_(ss, item.applicantId, false, item.requestedBy || "SYSTEM",item.queueId);
        } else if (item.emailType === "ENTRY_EXAM") {
          if (!entryExamContext) entryExamContext = buildEntryExamEmailContext_(ss);
          sendEntryExamInvitationUnlocked_(entryExamContext, item.applicantId, item.resend === "YES", item.requestedBy || "SYSTEM",item.queueId);
        } else if (item.emailType === "INTERVIEW") {
          if (!interviewContext) interviewContext = buildInterviewEmailContext_(ss);
          sendInterviewInvitationUnlocked_(interviewContext, item.applicantId, item.resend === "YES", item.requestedBy || "SYSTEM",item.queueId);
        } else if (item.emailType === "CODE_OF_CONDUCT") {
          sendCodeOfConductEmailUnlocked_(ss, item.applicantId, item.requestedBy || "SYSTEM");
        } else if (item.emailType === "WAITLIST_INTERVIEW") {
          sendWaitlistEmailUnlocked_(ss, item.applicantId, WAITLIST_TYPES.INTERVIEW, item.requestedBy || "SYSTEM");
        } else if (item.emailType === "WAITLIST_ENROLLMENT") {
          sendWaitlistEmailUnlocked_(ss, item.applicantId, WAITLIST_TYPES.ENROLLMENT, item.requestedBy || "SYSTEM");
        } else {
          throw new Error(`Unsupported queued email type: ${item.emailType}`);
        }
        updateEmailQueueRow_(queueSheet, item.row, {
          "Status": EMAIL_QUEUE_STATUSES.SENT,
          "Sent At": new Date(),
          "Error Message": ""
        });
        if (quotaKnown) quota = Math.max(0, quota - 1);
        processed++;
      } catch (err) {
        const message = err && err.message ? err.message : String(err);
        if (/^Email delivery outcome is uncertain\./.test(message)) {
          updateEmailQueueRow_(queueSheet,item.row,{"Status":EMAIL_QUEUE_STATUSES.FAILED,"Error Message":message});
          processed++;continue;
        }
        if (/already.*sent|already.*invited/i.test(message)) {
          updateEmailQueueRow_(queueSheet, item.row, {
            "Status": EMAIL_QUEUE_STATUSES.SKIPPED,
            "Error Message": message
          });
          processed++;
          continue;
        }

        if (isEmailQuotaError_(message)) {
          updateEmailQueueRow_(queueSheet, item.row, {
            "Status": EMAIL_QUEUE_STATUSES.QUEUED,
            "Error Message": "Paused because the daily email quota is currently unavailable."
          });
          quotaBlocked = true;
          break;
        }

        if (attempts < EMAIL_QUEUE_MAX_ATTEMPTS && isRetryableEmailQueueError_(message)) {
          updateEmailQueueRow_(queueSheet, item.row, {
            "Status": EMAIL_QUEUE_STATUSES.QUEUED,
            "Error Message": `Attempt ${attempts} failed and will retry: ${message}`
          });
        } else {
          updateEmailQueueRow_(queueSheet, item.row, {
            "Status": EMAIL_QUEUE_STATUSES.FAILED,
            "Error Message": message
          });
          processed++;
        }
      }
    }

    const remaining = getQueuedEmailQueueRows_(queueSheet).length;
    if (remaining > 0) {
      ensureEmailQueueWorkerScheduled_(quotaBlocked || (quotaKnown && quota <= 0) ? EMAIL_QUEUE_QUOTA_RECHECK_MS : EMAIL_QUEUE_RETRY_DELAY_MS);
    }

    return { processed, remaining, quotaBlocked, quotaKnown, selectionDeferred, remainingDailyQuota: quotaKnown ? quota : -1 };
  } catch (err) {
    console.error("Email queue worker failed:", err && err.stack ? err.stack : err);
    try {
      ensureEmailQueueWorkerScheduled_(5 * 60 * 1000);
    } catch (scheduleErr) {
      console.error("Could not reschedule email queue worker:", scheduleErr);
    }
    throw err;
  } finally {
    if (acquired) lock.releaseLock();
  }
}

function ensureEmailQueueSchema_(ss) {
  return ensureSheetWithHeaders_(ss, SHEETS.EMAIL_QUEUE, [
    "Queue ID",
    "Applicant ID",
    "Email Type",
    "Exam Group ID",
    "Resend",
    "Requested By",
    "Requested At",
    "Status",
    "Attempts",
    "Last Attempt At",
    "Sent At",
    "Error Message"
  ]);
}

function appendEmailQueueRecords_(sheet, records) {
  if (!records || !records.length) return;
  const headerInfo = getSheetHeaderMap_(sheet);
  const values = records.map(record => headerInfo.headers.map(header => Object.prototype.hasOwnProperty.call(record, header) ? record[header] : ""));
  sheet.getRange(sheet.getLastRow() + 1, 1, values.length, headerInfo.headers.length).setValues(values);
}

function makeEmailQueueId_() {
  return "QUE-" + Utilities.formatDate(new Date(), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyyMMddHHmmss") + "-" + Utilities.getUuid().slice(0, 8).toUpperCase();
}

function skipPendingEntryExamQueueForGroupChange_(ss, applicantId, groupId, reason) {
  const normalizedApplicantId = (applicantId || "").toString().trim();
  const normalizedGroupId = (groupId || "").toString().trim();
  if (!normalizedApplicantId || !normalizedGroupId) return 0;

  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return 0;

  const h = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getDisplayValues();
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const ti = requireHeaderIndex_(h, "Email Type");
  const gi = requireHeaderIndex_(h, "Exam Group ID");
  const si = requireHeaderIndex_(h, "Status");
  let changed = 0;

  data.forEach((row, index) => {
    if ((row[ai] || "").toString().trim() !== normalizedApplicantId) return;
    if (normalizeUpper_(row[ti]) !== "ENTRY_EXAM") return;
    if ((row[gi] || "").toString().trim() !== normalizedGroupId) return;

    const status = normalizeUpper_(row[si]);
    if (status !== EMAIL_QUEUE_STATUSES.QUEUED && status !== EMAIL_QUEUE_STATUSES.PROCESSING) return;

    updateEmailQueueRow_(sheet, index + 2, {
      "Status": EMAIL_QUEUE_STATUSES.SKIPPED,
      "Error Message": reason || "Applicant's exam group changed before this invitation was delivered."
    });
    changed++;
  });

  return changed;
}


function getPendingEmailQueueKeyMap_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const h = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getDisplayValues();
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const ti = requireHeaderIndex_(h, "Email Type");
  const gi = requireHeaderIndex_(h, "Exam Group ID");
  const si = requireHeaderIndex_(h, "Status");
  data.forEach(row => {
    const status = normalizeUpper_(row[si]);
    if (status !== EMAIL_QUEUE_STATUSES.QUEUED && status !== EMAIL_QUEUE_STATUSES.PROCESSING) return;
    const key = (row[ai] || "").toString().trim() + "|" + normalizeUpper_(row[ti]) + "|" + (row[gi] || "").toString().trim();
    if (key) map[key] = status;
  });
  return map;
}

function getQueuedEmailQueueRows_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const qi = requireHeaderIndex_(h,"Queue ID");
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const ti = requireHeaderIndex_(h, "Email Type");
  const gi = requireHeaderIndex_(h, "Exam Group ID");
  const ri = requireHeaderIndex_(h, "Resend");
  const bi = requireHeaderIndex_(h, "Requested By");
  const si = requireHeaderIndex_(h, "Status");
  const ati = requireHeaderIndex_(h, "Attempts");
  return data.map((row, index) => ({
    row: index + 2,
    queueId:String(row[qi] || "").trim(),
    applicantId: (row[ai] || "").toString().trim(),
    emailType: normalizeUpper_(row[ti]),
    groupId: (row[gi] || "").toString().trim(),
    resend: normalizeUpper_(row[ri]),
    requestedBy: normalizeEmail_(row[bi]) || (row[bi] || "").toString().trim(),
    status: normalizeUpper_(row[si]),
    attempts: Number(row[ati] || 0)
  })).filter(item =>
    item.applicantId &&
    ["APPLICATION_INVITATION", "ENTRY_EXAM", "INTERVIEW", "CODE_OF_CONDUCT", "WAITLIST_INTERVIEW", "WAITLIST_ENROLLMENT"].includes(item.emailType) &&
    item.status === EMAIL_QUEUE_STATUSES.QUEUED
  );
}

function updateEmailQueueRow_(sheet, row, updates) {
  updateRowFields_(sheet, row, updates);
}

function recoverStaleEmailQueueItems_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return;
  const h = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const si = requireHeaderIndex_(h, "Status");
  const li = requireHeaderIndex_(h, "Last Attempt At");
  const cutoff = Date.now() - 10 * 60 * 1000;
  data.forEach((row, index) => {
    if (normalizeUpper_(row[si]) !== EMAIL_QUEUE_STATUSES.PROCESSING) return;
    const last = row[li] instanceof Date ? row[li].getTime() : new Date(row[li]).getTime();
    if (!last || last < cutoff) {
      updateEmailQueueRow_(sheet, index + 2, {
        "Status": EMAIL_QUEUE_STATUSES.FAILED,
        "Error Message": "Email delivery outcome is uncertain. Interrupted worker requires administrator reconciliation before any further delivery."
      });
    }
  });
}

function getSystemEmailDeliverySummary_(ss) {
  const timezone = ADMISSIONS_SCHEDULING_TIME_ZONE;
  const today = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd");
  const summary = {
    remainingDailyQuota: getRemainingEmailQuotaSafe_(),
    sentToday: 0,
    totalSent: 0,
    failedToday: 0,
    queued: 0,
    processing: 0,
    queueFailed: 0,
    pending: 0
  };

  const emailLogSheet = ss.getSheetByName(SHEETS.EMAIL_LOG);
  if (emailLogSheet && emailLogSheet.getLastRow() >= 2) {
    const projection = getSheetProjectionReader_(emailLogSheet, ["Status", "Sent At"]);
    for (let i = 0; i < projection.count; i++) {
      const status = normalizeUpper_(projection.valueAt("Status", i));
      const sentAt = projection.valueAt("Sent At", i);
      let day = "";
      if (sentAt) {
        const date = sentAt instanceof Date ? sentAt : new Date(sentAt);
        if (!isNaN(date.getTime())) day = Utilities.formatDate(date, timezone, "yyyy-MM-dd");
      }

      if (status === EMAIL_STATUSES.SUCCESS) {
        summary.totalSent++;
        if (day === today) summary.sentToday++;
      } else if (status === EMAIL_STATUSES.FAILED && day === today) {
        summary.failedToday++;
      }
    }
  }

  const queueSheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (queueSheet && queueSheet.getLastRow() >= 2) {
    const projection = getSheetProjectionReader_(queueSheet, ["Status"]);
    for (let i = 0; i < projection.count; i++) {
      const status = normalizeUpper_(projection.valueAt("Status", i));
      if (status === EMAIL_QUEUE_STATUSES.QUEUED) summary.queued++;
      if (status === EMAIL_QUEUE_STATUSES.PROCESSING) summary.processing++;
      if (status === EMAIL_QUEUE_STATUSES.FAILED) summary.queueFailed++;
    }
  }

  summary.pending = summary.queued + summary.processing;
  return summary;
}


function getSystemEmailDeliveryStats() {
  requireRole_("ADMIN");
  return getSystemEmailDeliverySummary_(SpreadsheetApp.getActiveSpreadsheet());
}


function getEmailQueueSummary_(ss) {
  const summary = {
    remainingDailyQuota: getRemainingEmailQuotaSafe_(),
    queued: 0,
    processing: 0,
    failed: 0,
    sentToday: 0,
    pending: 0,
    applicantStatus: {},
    groupStatus: {}
  };
  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return summary;

  const projection = getSheetProjectionReader_(sheet,
    ["Applicant ID", "Email Type", "Exam Group ID", "Status", "Sent At"]);
  const today = Utilities.formatDate(new Date(), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM-dd");

  for (let i = 0; i < projection.count; i++) {
    if (normalizeUpper_(projection.valueAt("Email Type", i)) !== "ENTRY_EXAM") continue;
    const applicantId = (projection.valueAt("Applicant ID", i) || "").toString().trim();
    const groupId = (projection.valueAt("Exam Group ID", i) || "").toString().trim();
    const status = normalizeUpper_(projection.valueAt("Status", i));
    if (!summary.groupStatus[groupId]) summary.groupStatus[groupId] = { queued: 0, processing: 0, sent: 0, failed: 0, skipped: 0 };
    const group = summary.groupStatus[groupId];
    if (status === EMAIL_QUEUE_STATUSES.QUEUED) { summary.queued++; group.queued++; }
    if (status === EMAIL_QUEUE_STATUSES.PROCESSING) { summary.processing++; group.processing++; }
    if (status === EMAIL_QUEUE_STATUSES.FAILED) { summary.failed++; group.failed++; }
    if (status === EMAIL_QUEUE_STATUSES.SENT) group.sent++;
    if (status === EMAIL_QUEUE_STATUSES.SKIPPED) group.skipped++;
    const applicantKey = applicantId + "|" + groupId;
    if (applicantKey) summary.applicantStatus[applicantKey] = status;
    const sentAt = projection.valueAt("Sent At", i);
    if (status === EMAIL_QUEUE_STATUSES.SENT && sentAt) {
      const day = Utilities.formatDate(sentAt instanceof Date ? sentAt : new Date(sentAt), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM-dd");
      if (day === today) summary.sentToday++;
    }
  }
  summary.pending = summary.queued + summary.processing;
  return summary;
}

function getRemainingEmailQuotaSafe_() {
  try {
    return MailApp.getRemainingDailyQuota();
  } catch (err) {
    console.warn("Could not read MailApp daily quota:", err && err.message ? err.message : err);
    return -1;
  }
}

function isEmailQuotaError_(message) {
  return /quota|too many times|daily limit|service invoked too many/i.test(message || "");
}

function isRetryableEmailQueueError_(message) {
  return /temporar|internal error|timeout|timed out|service unavailable|try again|rate/i.test(message || "");
}

function clearEmailQueueWorkerTriggers_() {
  ScriptApp.getProjectTriggers().forEach(trigger => {
    if (!trigger.getHandlerFunction) return;
    const handler = trigger.getHandlerFunction();
    if (handler === EMAIL_QUEUE_WORKER_HANDLER || handler === EMAIL_QUEUE_LEGACY_WORKER_HANDLER) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}

function ensureEmailQueueWorkerScheduled_(delayMs) {
  // A coordinated, approved rollout replaces the legacy public clock handler.
  // Never infer trigger authorization from an event supplied by a browser.
  ScriptApp.getProjectTriggers().forEach(trigger => {
    if (trigger.getHandlerFunction && trigger.getHandlerFunction() === EMAIL_QUEUE_LEGACY_WORKER_HANDLER) {
      try { ScriptApp.deleteTrigger(trigger); } catch (_) {}
    }
  });

  const exists = ScriptApp.getProjectTriggers().some(trigger =>
    trigger.getHandlerFunction && trigger.getHandlerFunction() === EMAIL_QUEUE_WORKER_HANDLER
  );
  if (exists) return false;

  ScriptApp.newTrigger(EMAIL_QUEUE_WORKER_HANDLER)
    .timeBased()
    .after(Math.max(60 * 1000, Number(delayMs) || EMAIL_QUEUE_RETRY_DELAY_MS))
    .create();
  return true;
}

function deleteExamGroup(groupId) {
  const admin = requireRole_("ADMIN");
  const normalizedGroupId = (groupId || "").toString().trim();
  if (!normalizedGroupId) throw new Error("Exam Group ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
    const schema = getEntryExamSchemaFast_(ss);
    const row = findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", normalizedGroupId);
    if (!row) throw new Error("The exam group could not be found.");
    const group = getExamGroupRecordById_(schema.examGroupsSheet, normalizedGroupId);
    const assignedCount = countApplicantsInExamGroup_(schema.applicantsSheet, normalizedGroupId);
    if (assignedCount > 0) {
      throw new Error(`Remove the ${assignedCount} assigned applicant(s) from this group before deleting it.`);
    }

    if (schema.examResultsSheet.getLastRow() >= 2) {
      const headerInfo = getSheetHeaderMap_(schema.examResultsSheet);
      const groupIndex = requireHeaderIndex_(headerInfo, "Exam Group ID");
      const historicalCount = schema.examResultsSheet
        .getRange(2, groupIndex + 1, schema.examResultsSheet.getLastRow() - 1, 1)
        .getDisplayValues()
        .flat()
        .filter(value => (value || "").toString().trim() === normalizedGroupId)
        .length;
      if (historicalCount > 0) {
        throw new Error(`This group has ${historicalCount} historical exam result record(s), so it cannot be deleted. Set it to Inactive instead.`);
      }
    }

    if (group.quizStatus === ENTRY_EXAM_QUIZ_STATUS.OPEN || group.quizStatus === ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW || group.quizStatus === ENTRY_EXAM_QUIZ_STATUS.COMPLETED) {
      throw new Error("A group that has started its exam workflow cannot be deleted. Set it to Inactive instead.");
    }

    schema.examGroupsSheet.deleteRow(row);
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "ENTRY_EXAM_GROUP_DELETED", normalizedGroupId, "", `${group.groupName} deleted from the admissions system. Any external Calendar event or Google Form was left unchanged.`);
    return { success: true, groupId: normalizedGroupId, groupName: group.groupName };
  } finally {
    lock.releaseLock();
  }
}

function restoreArchivedExamGroup(groupId) {
  const admin = requireRole_("ADMIN");
  const normalizedGroupId = (groupId || "").toString().trim();
  if (!normalizedGroupId) throw new Error("Exam Group ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Entry Exam module is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
    const schema = getEntryExamSchemaFast_(ss);
    const row = findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", normalizedGroupId);
    if (!row) throw new Error("The archived exam group could not be found.");

    const group = getExamGroupRecordById_(schema.examGroupsSheet, normalizedGroupId);
    if (!group) throw new Error("The archived exam group could not be loaded.");
    if (normalizeUpper_(group.active) === "YES") {
      return {
        success: true,
        groupId: normalizedGroupId,
        groupName: group.groupName,
        message: `${group.groupName || normalizedGroupId} is already Active.`
      };
    }

    // Restoring is intentionally limited to the Active flag. It must never
    // reopen a quiz, change schedules/resources, reset scores, or rewrite results.
    updateRowFields_(schema.examGroupsSheet, row, {
      "Active": "YES",
      "Updated At": new Date()
    });

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "ENTRY_EXAM_GROUP_RESTORED",
      normalizedGroupId,
      "YES",
      `${group.groupName || normalizedGroupId} restored from archive to Active. Quiz status, resources, invitations, and historical results were left unchanged.`
    );

    const notes = [];
    if (normalizeUpper_(group.quizStatus) === ENTRY_EXAM_QUIZ_STATUS.COMPLETED) {
      notes.push("The quiz remains completed.");
    }
    if (group.examDate) notes.push(`Saved exam date: ${group.examDate}.`);

    return {
      success: true,
      groupId: normalizedGroupId,
      groupName: group.groupName,
      quizStatus: group.quizStatus,
      examDate: group.examDate,
      message: `${group.groupName || normalizedGroupId} restored to Active. Historical results and resources were not changed.${notes.length ? " " + notes.join(" ") : ""}`
    };
  } finally {
    lock.releaseLock();
  }
}

function recordEntryExamResult(applicantId, score, result, notes) {
  const admin = requireRole_("ADMIN");
  const normalizedApplicantId = (applicantId || "").toString().trim();
  let normalizedResult = normalizeUpper_(result);
  const normalizedNotes = (notes || "").toString().trim();
  const scoreText = score === null || score === undefined ? "" : score.toString().trim();

  if (!normalizedApplicantId) throw new Error("Applicant ID is required.");
  if (!Object.values(ENTRY_EXAM_RESULTS).includes(normalizedResult)) throw new Error("Select a valid Entry Exam result.");

  let normalizedScore = "";
  if (scoreText !== "") {
    normalizedScore = Number(scoreText);
    if (!Number.isFinite(normalizedScore) || normalizedScore < 0 || normalizedScore > 100) {
      throw new Error("Exam score must be between 0 and 100 percent.");
    }
  }

  if (
    (normalizedResult === ENTRY_EXAM_RESULTS.PASSED || normalizedResult === ENTRY_EXAM_RESULTS.DID_NOT_PASS) &&
    normalizedScore === ""
  ) {
    throw new Error("A score is required when the result is Passed or Did Not Pass.");
  }
  if (normalizedResult === ENTRY_EXAM_RESULTS.ABSENT && normalizedScore !== "") {
    throw new Error("An Absent result cannot have a score.");
  }
  if (normalizedResult === ENTRY_EXAM_RESULTS.PENDING && normalizedScore === "" && !normalizedNotes) {
    throw new Error("Nothing to save yet. Choose a result or add a note for a Pending case.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const schema = getEntryExamSchemaFast_(ss);
    const applicantsSheet = schema.applicantsSheet;
    const resultsSheet = schema.examResultsSheet;
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const applicantRow = findApplicantRow_(applicantsSheet, normalizedApplicantId);
    if (!applicantRow) throw new Error("Applicant was not found.");

    const applicant = getRowObject_(applicantsSheet, applicantRow);
    const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
    const groupId = (applicant["Exam Group"] || "").toString().trim();
    const previousResult = normalizeUpper_(applicant["Exam Result"]) || ENTRY_EXAM_RESULTS.PENDING;
    if (stage !== STAGES.ENTRY_EXAM) throw new Error("Only applicants currently in the Entry Exam stage can have an entry exam result recorded here.");
    if (!groupId) throw new Error("Assign the applicant to an exam group before recording the result.");

    const group = getExamGroupRecordById_(schema.examGroupsSheet, groupId);
    if (!group) throw new Error("The applicant's exam group could not be found.");

    const inviteAt = applicant["Exam Invitation Sent At"];
    const inviteGroup = (applicant["Exam Invitation Group"] || "").toString().trim();
    const openSimulationIssue = getEntryExamSimulationRecords_(schema.examSimulationSheet, groupId, true).find(record =>
      record.applicantId === normalizedApplicantId &&
      (record.simulationOutcome === ENTRY_EXAM_SIMULATION_OUTCOMES.IDENTITY_MISMATCH ||
       record.simulationOutcome === ENTRY_EXAM_SIMULATION_OUTCOMES.PENDING_GRADING)
    ) || null;
    if ((!inviteAt || inviteGroup !== groupId) && !openSimulationIssue) {
      throw new Error("Send the current exam group invitation before recording a result.");
    }

    const quizStatus = normalizeUpper_(group.quizStatus);
    if (quizStatus !== ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW && quizStatus !== ENTRY_EXAM_QUIZ_STATUS.COMPLETED) {
      throw new Error("Record results after the exam has been closed.");
    }

    if (normalizedScore !== "") {
      if (group.passMark === "" || !Number.isFinite(Number(group.passMark))) throw new Error("Set the exam group's pass mark before saving a score-based result.");
      normalizedResult = normalizedScore >= Number(group.passMark) ? ENTRY_EXAM_RESULTS.PASSED : ENTRY_EXAM_RESULTS.DID_NOT_PASS;
    }

    const now = new Date();
    if (quizStatus === ENTRY_EXAM_QUIZ_STATUS.COMPLETED) {
      const groupRow = findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", groupId);
      if (!groupRow) throw new Error("The exam group could not be found.");
      updateRowFields_(schema.examGroupsSheet, groupRow, { "Quiz Status":ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW, "Updated At":now });
    }
    const examResultId = getNextSequenceId_(resultsSheet, "Exam Result ID", "EXR-");
    appendRecordByHeaders_(resultsSheet, {
      "Exam Result ID": examResultId,
      "Applicant ID": normalizedApplicantId,
      "Exam Group ID": groupId,
      "Exam Score": normalizedScore,
      "Pass Mark": group.passMark,
      "Exam Result": normalizedResult,
      "Entered By": admin.email,
      "Entered At": now,
      "Notes": normalizedNotes,
      "Verification Status": "MANUAL",
      "Synced At": now,
      "Updated At": now
    });

    // Manual grading/resolution records the result now, but stage movement is
    // intentionally deferred until the whole exam group is finalized. This keeps
    // manual resolutions consistent with synchronized Google Form/simulation results.
    const nextStage = STAGES.ENTRY_EXAM;

    updateRowFields_(applicantsSheet, applicantRow, {
      "Exam Result": normalizedResult,
      "Current Stage": STAGES.ENTRY_EXAM,
      "Updated At": now
    });
    const resolvedSimulationIssues = normalizedResult === ENTRY_EXAM_RESULTS.PENDING
      ? 0
      : resolveEntryExamSimulationForApplicant_(schema.examSimulationSheet, groupId, normalizedApplicantId, admin.email);
    appendAuditLog_(auditSheet, normalizedApplicantId, admin.email, "ENTRY_EXAM_RESULT_RECORDED", `${previousResult} / ${STAGES.ENTRY_EXAM}`, `${normalizedResult} / ${nextStage}`, [
      `Exam group: ${group.groupName} (${groupId})`,
      normalizedScore !== "" ? `Score: ${normalizedScore}%` : "",
      group.passMark !== "" ? `Pass mark: ${group.passMark}%` : "",
      normalizedNotes ? `Notes: ${normalizedNotes}` : "",
      quizStatus === ENTRY_EXAM_QUIZ_STATUS.COMPLETED ? "Completed group returned to Manual Review for this accepted late correction." : "",
      openSimulationIssue && (!inviteAt || inviteGroup !== groupId) ? `Simulation-only manual resolution permitted for ${openSimulationIssue.simulationOutcome}.` : "",
      resolvedSimulationIssues ? `Resolved ${resolvedSimulationIssues} simulated manual-review response(s).` : ""
    ].filter(Boolean).join("\n"));

    return { success: true, applicantId: normalizedApplicantId, examResult: normalizedResult, passMark: group.passMark, currentStage: nextStage, examResultId };
  } finally {
    lock.releaseLock();
  }
}

function buildEntryExamEmailContext_(ss) {
  const schema = getEntryExamSchemaFast_(ss);
  return {
    ss,
    applicantsSheet: schema.applicantsSheet,
    groupsSheet: schema.examGroupsSheet,
    emailLogSheet: requireSheet_(ss, SHEETS.EMAIL_LOG),
    auditSheet: requireSheet_(ss, SHEETS.AUDIT_LOG),
    template: getEmailTemplate_("TPL-ENTRY-EXAM"),
    systemName: getSetting_("SYSTEM_NAME") || "DD Classroom Admissions"
  };
}

function sendEntryExamInvitationUnlocked_(context, applicantId, resend, adminEmail, deliveryRequestId) {
  if (resend && !/^[A-Za-z0-9:_-]{8,128}$/.test(String(deliveryRequestId || ""))) throw new Error("A stable resend request ID is required. Refresh the interface before resending.");
  if (!applicantId) throw new Error("Applicant ID is required.");
  const row = findApplicantRow_(context.applicantsSheet, applicantId);
  if (!row) throw new Error(`Applicant ${applicantId} could not be found.`);

  const applicant = getRowObject_(context.applicantsSheet, row);
  selectionFenceApplicants_(context.ss,[applicant]);
  const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
  const groupId = (applicant["Exam Group"] || "").toString().trim();
  const inviteAt = applicant["Exam Invitation Sent At"];
  const inviteGroup = (applicant["Exam Invitation Group"] || "").toString().trim();
  if (stage !== STAGES.ENTRY_EXAM) throw new Error(`${applicantId} is no longer in the Entry Exam stage.`);
  if (!groupId) throw new Error(`${applicantId} is not assigned to an exam group.`);

  const group = getExamGroupRecordById_(context.groupsSheet, groupId);
  if (!group) throw new Error(`The exam group for ${applicantId} could not be found.`);
  if (group.active !== "YES") throw new Error(`${group.groupName} is inactive.`);
  if (!group.meetLink) throw new Error(`${group.groupName} does not have a Meet link. Create the Meet space first.`);
  if (!group.quizFormId) throw new Error(`${group.groupName} does not have a quiz. Create the Google Forms quiz first.`);

  const alreadySentForCurrentGroup = Boolean(inviteAt && inviteGroup === groupId);
  if (resend && !alreadySentForCurrentGroup) throw new Error("An entry exam invitation can only be resent after the current group invitation has been sent successfully.");
  if (!resend && alreadySentForCurrentGroup) throw new Error("The entry exam invitation has already been sent for the current group. Use Resend instead.");

  // Exam invitations must reach the Google Account authorized to open the quiz.
  // The original application email is retained for other admissions notifications.
  const examAccessEmail = getEffectiveExamAccessEmail_(applicant);
  if (!examAccessEmail) throw new Error(`${applicantId} does not have an Entry Exam access email.`);
  const recipientEmail = examAccessEmail;

  const form = FormApp.openById(group.quizFormId);
  prepareEntryExamIdentityFields_(form);
  try {
    form.addPublishedReader(examAccessEmail);
  } catch (err) {
    throw new Error(`Google Forms could not authorize ${examAccessEmail} as a responder. Confirm that it is a Google Account. ${err.message || err}`);
  }

  const quizLink = buildApplicantPrefilledQuizUrl_(form, applicantId, groupId);
  const variables = {
    name: applicant["Full Name"] || "",
    applicantId: applicant["Applicant ID"] || "",
    entryExamGrade: normalizeEntryExamGrade_(applicant["Entry Exam Grade"]) || applicant["Entry Exam Grade"] || "",
    entryExamGradeDari: formatAdmissionsGradeDari_(applicant["Entry Exam Grade"]),
    examGroup: group.groupName,
    examDate: formatEntryExamDate_(group.examDate),
    startTime: formatEntryExamTime_(group.startTime),
    endTime: formatEntryExamTime_(group.endTime),
    afghanistanDate: formatEntryExamInTimeZone_(group.examDate, group.startTime, "Asia/Kabul", "MMMM d, yyyy"),
    afghanistanSolarHijriDate: formatEntryExamSolarHijriDate_(group.examDate, group.startTime),
    afghanistanSolarHijriDateDari: formatEntryExamSolarHijriDateDari_(group.examDate, group.startTime),
    afghanistanStartTime: formatEntryExamInTimeZone_(group.examDate, group.startTime, "Asia/Kabul", "h:mm a"),
    afghanistanEndTime: formatEntryExamInTimeZone_(group.examDate, group.endTime, "Asia/Kabul", "h:mm a"),
    meetLink: group.meetLink,
    quizLink,
    examLink: group.meetLink,
    examAccessEmail
  };

  const renderedEmail = renderBilingualEmailTemplate_(context.template, variables);
  const subject = renderedEmail.subject;
  const htmlBody = renderedEmail.htmlBody;
  const plainBody = renderedEmail.plainBody;
  const emailAttempt = createEmailAttempt_(context.emailLogSheet, applicantId, "ENTRY_EXAM", context.template.templateId, recipientEmail, subject, adminEmail, JSON.stringify(["ENTRY_EXAM",group.groupId,resend ? deliveryRequestId : "INITIAL"]));

  try {
    deliverEmailAttempt_(context.emailLogSheet,emailAttempt,recipientEmail,subject,plainBody,{htmlBody,name:context.systemName});
  } catch (err) {

    appendAuditLog_(context.auditSheet, applicantId, adminEmail, resend ? "ENTRY_EXAM_INVITATION_RESEND_FAILED" : "ENTRY_EXAM_INVITATION_SEND_FAILED", "", EMAIL_STATUSES.FAILED, err.message);
    throw err;
  }


  const now = emailAttempt.reconciled ? new Date(emailAttempt.sentAt) : new Date();
  updateRowFields_(context.applicantsSheet, row, {
    "Exam Invitation Sent At": now,
    "Exam Invitation Group": groupId,
    "Exam Access Email": examAccessEmail,
    "Exam Prefilled URL": quizLink,
    "Updated At": now
  });

  appendAuditLog_(context.auditSheet, applicantId, adminEmail, resend ? "ENTRY_EXAM_INVITATION_RESENT" : "ENTRY_EXAM_INVITATION_SENT", "", groupId, `${group.groupName} invitation sent to ${recipientEmail}. Quiz access ${examAccessEmail}. Email ${emailAttempt.emailId}.`);
  return { success: true, applicantId, recipientEmail, examAccessEmail, groupId, sentAt: formatDateForWeb_(now), resent: Boolean(resend) };
}

function getEntryExamSchemaFast_(ss) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(ENTRY_EXAM_SCHEMA_CACHE_KEY);
  if (cached === "1" || selectionFenceSnapshot_(ss).state?.claim) {
    return {
      applicantsSheet: requireSheet_(ss, SHEETS.APPLICANTS),
      examGroupsSheet: requireSheet_(ss, SHEETS.EXAM_GROUPS),
      examResultsSheet: requireSheet_(ss, SHEETS.EXAM_RESULTS),
      examSimulationSheet: requireSheet_(ss, SHEETS.EXAM_SIMULATIONS),
      entryExamTemplatesSheet: requireSheet_(ss, SHEETS.ENTRY_EXAM_TEMPLATES)
    };
  }

  const schema = ensureEntryExamSchema_(ss);
  try {
    cache.put(ENTRY_EXAM_SCHEMA_CACHE_KEY, "1", CACHE_TTL_SECONDS);
  } catch (_) {}
  return schema;
}

function ensureEntryExamSchema_(ss) {
  return selectionFenceMaintenance_(ss, () => {
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  ensureHeadersOnSheet_(applicantsSheet, [
    "Exam Invitation Sent At",
    "Exam Invitation Group",
    "Exam Access Email",
    "Exam Prefilled URL"
  ]);

  const examGroupsSheet = ensureSheetWithHeaders_(ss, SHEETS.EXAM_GROUPS, [
    "Exam Group ID",
    "Group Name",
    "Exam Grade",
    "Exam Date",
    "Start Time",
    "End Time",
    "Exam Link",
    "Meet Link",
    "Meet Space Name",
    "Calendar Event ID",
    "Calendar Event Link",
    "Capacity",
    "Pass Mark",
    "Assigned Exam Reviewer",
    "Assigned Exam Reviewers",
    "Quiz Template ID",
    "Quiz Form ID",
    "Quiz Edit URL",
    "Quiz URL",
    "Quiz Status",
    "Quiz Opened At",
    "Quiz Closed At",
    "Last Score Sync At",
    "Active",
    "Notes",
    "Created At",
    "Updated At"
  ]);

  const examResultsSheet = ensureSheetWithHeaders_(ss, SHEETS.EXAM_RESULTS, [
    "Exam Result ID",
    "Applicant ID",
    "Exam Group ID",
    "Exam Score",
    "Pass Mark",
    "Exam Result",
    "Form Response ID",
    "Respondent Email",
    "Score Earned",
    "Score Possible",
    "Verification Status",
    "Entered By",
    "Entered At",
    "Synced At",
    "Notes",
    "Updated At"
  ]);

  const examSimulationSheet = ensureSheetWithHeaders_(ss, SHEETS.EXAM_SIMULATIONS, [
    "Simulation Response ID",
    "Applicant ID",
    "Exam Group ID",
    "Respondent Email",
    "Submitted Unique Code",
    "Score Percent",
    "Simulation Outcome",
    "Submitted At",
    "Active",
    "Resolution Status",
    "Notes",
    "Created By",
    "Created At",
    "Updated At"
  ]);

  const entryExamTemplatesSheet = ensureSheetWithHeaders_(ss, SHEETS.ENTRY_EXAM_TEMPLATES, [
    "Template ID",
    "Template Name",
    "Exam Grade",
    "Form ID",
    "Edit URL",
    "Item Count",
    "Total Points",
    "Validation Status",
    "Active",
    "Notes",
    "Last Validated At",
    "Created At",
    "Updated At"
  ]);

  ensureEntryExamTemplate_(ss);
  return { applicantsSheet, examGroupsSheet, examResultsSheet, examSimulationSheet, entryExamTemplatesSheet };
  });
}

function ensureEntryExamTemplate_(ss) {
  const sheet = requireSheet_(ss, SHEETS.EMAIL_TEMPLATES);
  const headerInfo = getSheetHeaderMap_(sheet);
  const idIndex = requireHeaderIndex_(headerInfo, "Template ID");
  let rowNumber = null;

  if (sheet.getLastRow() >= 2) {
    const ids = sheet.getRange(2, idIndex + 1, sheet.getLastRow() - 1, 1).getDisplayValues().flat();
    const offset = ids.findIndex(value => (value || "").toString().trim() === "TPL-ENTRY-EXAM");
    if (offset >= 0) rowNumber = offset + 2;
  }

  const previousDefaultSubject = "DD Classroom Entry Exam Invitation – {{examDate}}";
  const defaultSubject = "DD Classroom Entry Exam Invitation – {{afghanistanDate}}";
  const oldDefaultBody = [
    "<p>Dear {{name}},</p>",
    "<p>You have been invited to take the DD Classroom entry exam for <strong>{{entryExamGrade}}</strong>.</p>",
    "<p><strong>Exam group:</strong> {{examGroup}}<br>",
    "<strong>Date:</strong> {{examDate}}<br>",
    "<strong>Time:</strong> {{startTime}} – {{endTime}}</p>",
    "<p><strong>Exam link:</strong><br><a href=\"{{examLink}}\">{{examLink}}</a></p>",
    "<p>Applicant ID: <strong>{{applicantId}}</strong></p>",
    "<p>Please join on time and use a reliable internet connection.</p>",
    "<p>Thank you,<br>DD Classroom Admissions Team</p>"
  ].join("");
  const previousSystemDefaultBody = [
    "<p>Dear {{name}},</p>",
    "<p>You have been invited to take the DD Classroom entry exam for <strong>{{entryExamGrade}}</strong>.</p>",
    "<p><strong>Exam group:</strong> {{examGroup}}<br>",
    "<strong>Date:</strong> {{examDate}}<br>",
    "<strong>Time:</strong> {{startTime}} – {{endTime}}</p>",
    "<p><strong>Google Meet:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>",
    "<p><strong>Your personal quiz link:</strong><br><a href=\"{{quizLink}}\">Open Entry Exam Quiz</a></p>",
    "<p>Please open the quiz while signed in with <strong>{{examAccessEmail}}</strong>. The Applicant ID and Exam Group will be pre-filled. You will also be asked to enter the unique application code you received earlier.</p>",
    "<p>Applicant ID: <strong>{{applicantId}}</strong></p>",
    "<p>Please join the Meet on time. The quiz will remain closed until the exam reviewer opens it.</p>",
    "<p>Thank you,<br>DD Classroom Admissions Team</p>"
  ].join("");
  const previousSystemDefaultBodyV2 = [
    "<p>Dear {{name}},</p>",
    "<p>You have been invited to take the DD Classroom entry exam for <strong>{{entryExamGrade}}</strong>.</p>",
    "<p><strong>Exam group:</strong> {{examGroup}}<br>",
    "<strong>Date:</strong> {{examDate}}<br>",
    "<strong>Time:</strong> {{startTime}} – {{endTime}} (America/Edmonton)<br>",
    "<strong>Afghanistan time:</strong> {{afghanistanDate}}, {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>",
    "<p><strong>Google Meet:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>",
    "<p><strong>Your personal quiz link:</strong><br><a href=\"{{quizLink}}\">Open Entry Exam Quiz</a></p>",
    "<p>Please open the quiz while signed in with <strong>{{examAccessEmail}}</strong>. The Applicant ID and Exam Group will be pre-filled. You will also be asked to enter the unique application code you received earlier.</p>",
    "<p>Applicant ID: <strong>{{applicantId}}</strong></p>",
    "<p>Please join the Meet on time. The quiz will remain closed until the exam reviewer opens it.</p>",
    "<p>Thank you,<br>DD Classroom Admissions Team</p>"
  ].join("");
  const previousSystemDefaultBodyV3 = [
    "<p>Dear {{name}},</p>",
    "<p>You have been invited to take the DD Classroom entry exam for <strong>{{entryExamGrade}}</strong>.</p>",
    "<p><strong>Exam group:</strong> {{examGroup}}<br>",
    "<strong>Date:</strong> {{examDate}}<br>",
    "<strong>Time:</strong> {{startTime}} – {{endTime}} (America/Edmonton)<br>",
    "<strong>Afghanistan time:</strong> {{afghanistanDate}}, {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>",
    "<p><strong>Google Meet:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>",
    "<p><strong>Entry Exam quiz:</strong><br><a href=\"{{quizLink}}\">Open Entry Exam Quiz</a></p>",
    "<p>Please open the quiz while signed in with <strong>{{examAccessEmail}}</strong>.</p>",
    "<p><strong>Important:</strong> When the quiz opens, please enter the unique application code you received earlier. Your signed-in email address and unique code will be used together to verify your exam submission.</p>",
    "<p>Please join the Meet on time. The quiz will remain closed until the exam reviewer opens it.</p>",
    "<p>Thank you,<br>DD Classroom Admissions Team</p>"
  ].join("");
  const defaultBody = [
    "<p>Dear {{name}},</p>",
    "<p>You have been invited to take the DD Classroom entry exam for <strong>{{entryExamGrade}}</strong>.</p>",
    "<p><strong>Exam group:</strong> {{examGroup}}</p>",
    "<p><strong>Exam date (Afghanistan):</strong> {{afghanistanDate}}<br>",
    "<strong>Hijri Shamsi:</strong> {{afghanistanSolarHijriDate}}<br>",
    "<strong>Time (Afghanistan):</strong> {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>",
    "<p><strong>Google Meet:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>",
    "<p><strong>Entry Exam quiz:</strong><br><a href=\"{{quizLink}}\">Open Entry Exam Quiz</a></p>",
    "<p>Please open the quiz while signed in with <strong>{{examAccessEmail}}</strong>.</p>",
    "<p><strong>Important:</strong> When the quiz opens, please enter the unique application code you received earlier. Your signed-in email address and unique code will be used together to verify your exam submission.</p>",
    "<p>Please join the Meet on time. The quiz will remain closed until the exam reviewer opens it.</p>",
    "<p>Thank you,<br>DD Classroom Admissions Team</p>"
  ].join("");
  if (!rowNumber) {
    appendRecordByHeaders_(sheet, {
      "Template ID": "TPL-ENTRY-EXAM",
      "Template Name": "Entry Exam Invitation",
      "Email Type": "ENTRY_EXAM",
      "Subject": defaultSubject,
      "Body": defaultBody,
      "Active": "YES",
      "Updated At": new Date()
    });
    CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
    return;
  }

  const existing = getRowObject_(sheet, rowNumber);
  const updates = {};
  const existingSubject = (existing["Subject"] || "").toString().trim();
  const existingBody = (existing["Body"] || "").toString().trim();
  if (!existingSubject || existingSubject === previousDefaultSubject) updates["Subject"] = defaultSubject;
  if (!existingBody || existingBody === oldDefaultBody || existingBody === previousSystemDefaultBody || existingBody === previousSystemDefaultBodyV2 || existingBody === previousSystemDefaultBodyV3) updates["Body"] = defaultBody;
  if (!(existing["Template Name"] || "").toString().trim()) updates["Template Name"] = "Entry Exam Invitation";
  if (!(existing["Email Type"] || "").toString().trim()) updates["Email Type"] = "ENTRY_EXAM";
  if (!(existing["Active"] || "").toString().trim()) updates["Active"] = "YES";
  if (Object.keys(updates).length) {
    updates["Updated At"] = new Date();
    updateRowFields_(sheet, rowNumber, updates);
    CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
  }
}

function configureEntryExamQuizForm_(form, group) {
  form.setIsQuiz(true);
  form.setCollectEmail(true);
  form.setLimitOneResponsePerUser(true);
  form.setAllowResponseEdits(false);
  form.setShowLinkToRespondAgain(false);
  form.setConfirmationMessage("Your DD Classroom Entry Exam has been submitted successfully.");

  prepareEntryExamIdentityFields_(form);

  if (form.supportsAdvancedResponderPermissions && form.supportsAdvancedResponderPermissions()) {
    form.setPublished(true);
  }
  form.setAcceptingResponses(false);
}

function prepareEntryExamIdentityFields_(form) {
  // The group is already known from the Google Form itself, and the signed-in
  // responder email identifies the account being used. To keep the student
  // experience simple, only Unique Code is shown on the quiz.
  ENTRY_EXAM_LEGACY_FORM_TITLES.forEach(title => {
    form.getItems().slice().forEach(item => {
      if ((item.getTitle() || "").toString().trim() === title) {
        try { form.deleteItem(item); } catch (_) {}
      }
    });
  });

  const codeItem = ensureEntryExamTextItem_(
    form,
    ENTRY_EXAM_FORM_TITLES.UNIQUE_CODE,
    "Enter the unique application code you received earlier. Your signed-in email and this code are used to verify your submission."
  );
  codeItem.setRequired(true);
  return codeItem;
}

function ensureEntryExamTextItem_(form, title, helpText) {
  const existing = form.getItems(FormApp.ItemType.TEXT)
    .map(item => item.asTextItem())
    .find(item => (item.getTitle() || "").toString().trim() === title);
  if (existing) return existing;
  return form.addTextItem().setTitle(title).setHelpText(helpText || "").setRequired(true);
}

function buildApplicantPrefilledQuizUrl_(form, applicantId, groupId) {
  // Kept under the same function name for backward compatibility with the
  // invitation workflow. Applicant ID and Exam Group ID are no longer exposed
  // to students, so every authorized member of the group receives the regular
  // group quiz URL and enters only their Unique Code.
  prepareEntryExamIdentityFields_(form);
  return form.getPublishedUrl();
}

function getEntryExamIdentityItems_(form) {
  const textItems = form.getItems(FormApp.ItemType.TEXT).map(item => item.asTextItem());
  const uniqueCode = textItems.find(item =>
    (item.getTitle() || "").toString().trim() === ENTRY_EXAM_FORM_TITLES.UNIQUE_CODE
  );
  if (!uniqueCode) {
    throw new Error("The Entry Exam form must contain a required text question titled Unique Code.");
  }
  return { uniqueCode };
}

function syncEntryExamRespondersUnlocked_(ss, group, form) {
  const applicants = getApplicantsForExamGroup_(ss, group.groupId);
  selectionFenceApplicants_(ss,applicants.map(item=>item.applicantId));
  const desiredEmails = [...new Set(applicants.map(item => item.examAccessEmail).filter(Boolean))];
  const desiredSet = {};
  desiredEmails.forEach(email => desiredSet[email] = true);

  if (!(form.supportsAdvancedResponderPermissions && form.supportsAdvancedResponderPermissions())) {
    throw new Error("This Google Form does not support granular responder permissions. Create a new quiz with the system or use a modern Google Form that supports publishing.");
  }

  const existing = form.getPublishedReaders();
  // Forms removePublishedReader also removes editor permission. Preserve
  // explicitly assigned exam graders while the group is in Manual Review.
  const gradingReviewers = new Set(group.quizStatus === ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW
    ? getAssignedExamReviewersForGroup_(group) : []);
  existing.forEach(user => {
    const email = normalizeEmail_(user.getEmail());
    if (email && !desiredSet[email] && !gradingReviewers.has(email)) {
      try { form.removePublishedReader(user); } catch (_) {}
    }
  });

  const failures = [];
  desiredEmails.forEach(email => {
    try { form.addPublishedReader(email); }
    catch (err) { failures.push({ email, message: err.message || String(err) }); }
  });

  if (failures.length) {
    throw new Error(`Google Forms could not authorize ${failures.length} responder(s). Confirm their Exam Access Email is a Google Account. First issue: ${failures[0].email} — ${failures[0].message}`);
  }

  return { allowed: desiredEmails.length, emails: desiredEmails };
}

function getApplicantsForExamGroupAllStages_(ss, groupId) {
  const sheet = requireSheet_(ss, SHEETS.APPLICANTS);
  if (sheet.getLastRow() < 2) return [];
  const targetGroup = (groupId || "").toString().trim();
  if (!targetGroup) return [];

  const reader = getSheetProjectionReader_(sheet, [
    "Applicant ID",
    "Email",
    "Exam Access Email",
    "Exam Group",
    "Current Stage",
    "Unique Code",
    "Exam Result",
    "Exam Invitation Sent At",
    "Exam Invitation Group"
  ]);
  const result = [];
  for (let offset = 0; offset < reader.count; offset++) {
    const rowGroup = (reader.valueAt("Exam Group", offset) || "").toString().trim();
    if (rowGroup !== targetGroup) continue;
    const applicantId = (reader.valueAt("Applicant ID", offset) || "").toString().trim();
    if (!applicantId) continue;
    const email = normalizeEmail_(reader.valueAt("Email", offset));
    result.push({
      row: offset + 2,
      applicantId,
      email,
      examAccessEmail: normalizeEmail_(reader.valueAt("Exam Access Email", offset)) || email,
      examGroupId: rowGroup,
      currentStage: normalizeWorkflowStage_(reader.valueAt("Current Stage", offset)),
      uniqueCode: normalizeUniqueCode_(reader.valueAt("Unique Code", offset)),
      examResult: normalizeUpper_(reader.valueAt("Exam Result", offset)) || ENTRY_EXAM_RESULTS.PENDING,
      invitationSentAt: reader.valueAt("Exam Invitation Sent At", offset) || "",
      invitationGroup: (reader.valueAt("Exam Invitation Group", offset) || "").toString().trim()
    });
  }
  return result;
}


function getApplicantsForExamGroup_(ss, groupId) {
  return getApplicantsForExamGroupAllStages_(ss, groupId)
    .filter(item => item.currentStage === STAGES.ENTRY_EXAM);
}


function getEntryExamSimulationRecords_(sheet, groupId, activeOnly) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const targetGroup = (groupId || "").toString().trim();
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const idx = name => requireHeaderIndex_(h, name);
  return rows.map((row, i) => ({
    row: i + 2,
    simulationResponseId: (row[idx("Simulation Response ID")] || "").toString().trim(),
    applicantId: (row[idx("Applicant ID")] || "").toString().trim(),
    examGroupId: (row[idx("Exam Group ID")] || "").toString().trim(),
    respondentEmail: normalizeEmail_(row[idx("Respondent Email")]),
    submittedUniqueCode: normalizeUniqueCode_(row[idx("Submitted Unique Code")]),
    scorePercent: (row[idx("Score Percent")] === "" || row[idx("Score Percent")] == null) ? "" : Number(row[idx("Score Percent")]),
    simulationOutcome: normalizeUpper_(row[idx("Simulation Outcome")]),
    submittedAt: row[idx("Submitted At")] instanceof Date ? row[idx("Submitted At")] : new Date(row[idx("Submitted At")] || Date.now()),
    active: normalizeUpper_(row[idx("Active")]) === "NO" ? "NO" : "YES",
    resolutionStatus: (row[idx("Resolution Status")] || "").toString().trim(),
    notes: (row[idx("Notes")] || "").toString().trim()
  })).filter(item => item.simulationResponseId && (!targetGroup || item.examGroupId === targetGroup) && (!activeOnly || item.active === "YES"));
}

function getEntryExamSimulationData() {
  const admin = requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getEntryExamSchemaFast_(ss);
  const groupMap = getExamGroupMap_(schema.examGroupsSheet);
  const groupIds=Object.keys(groupMap),applicantsByGroup=Object.create(null),simulationsByGroup=Object.create(null);
  if(groupIds.length) {
    const slice=getApplicantProjectionRowsForStages_(schema.applicantsSheet,[STAGES.ENTRY_EXAM],["Applicant ID","Exam Group","Exam Result"]);
    // Retain the original group reader's schema checks without rereading its
    // unused identity/invitation columns once for every group.
    if(slice.totalRows)["Applicant ID","Email","Exam Access Email","Exam Group","Current Stage","Unique Code","Exam Result","Exam Invitation Sent At","Exam Invitation Group"].forEach(field=>requireHeaderIndex_(slice.headerInfo,field));
    slice.rows.forEach(row=>{
      const id=(row["Applicant ID"] || "").toString().trim(),group=(row["Exam Group"] || "").toString().trim();
      if(!id || !Object.prototype.hasOwnProperty.call(groupMap,group))return;
      if(!applicantsByGroup[group])applicantsByGroup[group]=[];
      applicantsByGroup[group].push({applicantId:id,examResult:normalizeUpper_(row["Exam Result"]) || ENTRY_EXAM_RESULTS.PENDING});
    });
    getEntryExamSimulationRecords_(schema.examSimulationSheet,"",true).forEach(record=>{
      if(!Object.prototype.hasOwnProperty.call(groupMap,record.examGroupId))return;
      if(!simulationsByGroup[record.examGroupId])simulationsByGroup[record.examGroupId]=[];
      simulationsByGroup[record.examGroupId].push(record);
    });
  }
  const groups = groupIds.map(groupId => {
    const group = groupMap[groupId];
    const applicants = applicantsByGroup[groupId] || [];
    const eligible = applicants.filter(item =>
      item.examResult === ENTRY_EXAM_RESULTS.PENDING
    );
    const activeSimulations = simulationsByGroup[groupId] || [];
    if(!applicants.length && !activeSimulations.length)return null;
    const simulatedApplicantIds = new Set(activeSimulations.map(item => item.applicantId));
    const availableForSimulationCount = eligible.filter(item => !simulatedApplicantIds.has(item.applicantId)).length;
    const openSimulationIssues = activeSimulations
      .filter(item => item.simulationOutcome === ENTRY_EXAM_SIMULATION_OUTCOMES.IDENTITY_MISMATCH || item.simulationOutcome === ENTRY_EXAM_SIMULATION_OUTCOMES.PENDING_GRADING)
      .map(item => ({ applicantId:item.applicantId, outcome:item.simulationOutcome }));
    let realResponseCount = 0;
    if (group.quizFormId) {
      try { realResponseCount = FormApp.openById(group.quizFormId).getResponses().length; }
      catch (_) { realResponseCount = -1; }
    }
    const commonSimulationBlockers = [];
    if (![ENTRY_EXAM_QUIZ_STATUS.CLOSED, ENTRY_EXAM_QUIZ_STATUS.OPEN].includes(group.quizStatus)) {
      commonSimulationBlockers.push(`exam status is ${group.quizStatus || "unknown"} (must be CLOSED or OPEN)`);
    }
    if (group.passMark === "" || !Number.isFinite(Number(group.passMark))) commonSimulationBlockers.push("the group pass mark has not been set");
    if (!availableForSimulationCount) commonSimulationBlockers.push("no pending applicants are available for a new simulated submission");
    if (realResponseCount > 0) commonSimulationBlockers.push(`the Google Form already has ${realResponseCount} real response(s)`);
    if (realResponseCount < 0) commonSimulationBlockers.push("the Google Form could not be inspected");

    const internalSimulationBlockers = commonSimulationBlockers.slice();
    const formSimulationBlockers = commonSimulationBlockers.slice();
    if (!group.quizFormId) formSimulationBlockers.unshift("the group does not have a Google Forms quiz yet — create the group quiz first");

    return {
      groupId,
      groupName: group.groupName,
      examGrade: group.examGrade,
      quizStatus: group.quizStatus,
      passMark: group.passMark,
      quizCreated: Boolean(group.quizFormId),
      assignedCount: applicants.length,
      eligibleCount: eligible.length,
      availableForSimulationCount,
      activeSimulationCount: activeSimulations.length,
      openSimulationIssues,
      realResponseCount,
      internalSimulationBlockers,
      formSimulationBlockers,
      canSimulateInternal: internalSimulationBlockers.length === 0,
      canSimulateForm: formSimulationBlockers.length === 0,
      // Backward-compatible fields for older front ends.
      simulationBlockers: formSimulationBlockers,
      canSimulate: formSimulationBlockers.length === 0
    };
  }).filter(Boolean);

  return {
    success:true,
    requestedBy:admin.email,
    groups,
    instructions:[
      "Internal Test mode does not require a Google Forms quiz. Quiz-backed Test mode keeps the existing Google Form prerequisite.",
      "Always use a dedicated test exam group with zero real Google Form responses.",
      "Do not use the normal Open Quiz action for simulation groups. Creating simulated responses opens only the admissions workflow state.",
      "After simulation is created, use the normal Close Exam, Sync Results, manual-review resolution, and Finalize Results controls.",
      "Applicants with no valid simulated submission are handled as Absent during finalization."
    ]
  };
  });
}

function getDeterministicSimulationScore_(index, minScore, maxScore) {
  const min = Math.max(0, Math.min(100, Math.ceil(Number(minScore) || 0)));
  const max = Math.max(min, Math.min(100, Math.floor(Number(maxScore) || min)));
  const span = max - min + 1;
  return min + ((index * 17 + 11) % span);
}

function simulateEntryExamResponses(options) {
  const admin = requireRole_("SUPER_ADMIN");
  const data = options || {};
  const groupId = (data.groupId || "").toString().trim();
  const passedCount = Math.max(0, Math.floor(Number(data.passedCount) || 0));
  const failedCount = Math.max(0, Math.floor(Number(data.failedCount) || 0));
  const identityIssueCount = Math.max(0, Math.floor(Number(data.identityIssueCount) || 0));
  const pendingGradingCount = Math.max(0, Math.floor(Number(data.pendingGradingCount) || 0));
  const simulationMode = normalizeUpper_(data.simulationMode) === ENTRY_EXAM_SIMULATION_MODES.INTERNAL_TEST
    ? ENTRY_EXAM_SIMULATION_MODES.INTERNAL_TEST
    : ENTRY_EXAM_SIMULATION_MODES.QUIZ_BACKED_TEST;
  if (!groupId) throw new Error("Select an Entry Exam group.");
  const requestId=(data.requestId || "").toString().trim();
  if(requestId && !/^[A-Za-z0-9:_-]{8,128}$/.test(requestId))throw new Error("Invalid simulation request ID.");
  [passedCount, failedCount, identityIssueCount, pendingGradingCount].forEach(value => {
    if (!Number.isInteger(value) || value < 0) throw new Error("Simulation counts must be whole numbers of zero or more.");
  });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
    const schema = getEntryExamSchemaFast_(ss);
    const group = getExamGroupRecordById_(schema.examGroupsSheet, groupId);
    if (!group) throw new Error("The Entry Exam group could not be found.");
    const groupRow=findRowByHeaderValue_(schema.examGroupsSheet,"Exam Group ID",groupId);
    const groupRecord=getRowObject_(schema.examGroupsSheet,groupRow);
    let state=null;
    if(groupRecord["Simulation State"]) {
      let saved;try {saved=JSON.parse(groupRecord["Simulation State"]);} catch (_) {throw new Error("Simulation checkpoint is damaged; reconcile it before retrying.");}
      const {hash,...body}=saved;
      if(hash!==selectionJournalHash_(body) || body.groupId!==groupId)throw new Error("Simulation checkpoint does not match this group.");
      if(body.phase!=="COMMITTED" || requestId && requestId===body.key) {
        if(requestId && requestId!==body.key || body.actor!==admin.email || JSON.stringify(body.counts)!==JSON.stringify([passedCount,failedCount,identityIssueCount,pendingGradingCount]) || body.mode!==simulationMode)throw new Error("Finish the existing simulation request before starting a different one.");
        if(body.phase==="COMMITTED")return body.reply;
        state=body;
      }
    }
    if (simulationMode === ENTRY_EXAM_SIMULATION_MODES.QUIZ_BACKED_TEST && !group.quizFormId) {
      throw new Error("Quiz-backed simulation requires the group's Google Forms quiz. Choose Internal Test mode to simulate without a Google Form.");
    }
    if (![ENTRY_EXAM_QUIZ_STATUS.CLOSED, ENTRY_EXAM_QUIZ_STATUS.OPEN].includes(group.quizStatus)) {
      throw new Error("Simulation can only start while the exam group is CLOSED or already OPEN. Finish or reset any Manual Review/Completed group first.");
    }
    if (group.passMark === "" || !Number.isFinite(Number(group.passMark))) throw new Error("Set the group's pass mark first.");

    let form = null;
    let realResponseCount = 0;
    if (group.quizFormId) {
      form = FormApp.openById(group.quizFormId);
      realResponseCount = form.getResponses().length;
      if (realResponseCount > 0) {
        throw new Error("This group already has real Google Form responses. Use a separate test exam group for simulation so real and simulated submissions cannot conflict.");
      }
    }

    // Validate the frozen input and counts before changing either resource.
    const applicants = getApplicantsForExamGroup_(ss, groupId)
      .filter(item => item.examResult === ENTRY_EXAM_RESULTS.PENDING)
      .sort((a, b) => a.applicantId.localeCompare(b.applicantId));
    const simHeader=getSheetHeaderMap_(schema.examSimulationSheet),lastSimRow=schema.examSimulationSheet.getLastRow();
    const stored=lastSimRow<2?[]:schema.examSimulationSheet.getRange(2,1,lastSimRow-1,simHeader.headers.length).getValues().map((values,index)=>({...rowToObject_(simHeader.headers,values),row:index+2}));
    const activeSimulationRows=stored.filter(row=>row["Exam Group ID"]===groupId && normalizeUpper_(row.Active)!=="NO");
    const seed=state?state.seed:Utilities.getUuid();
    const responseId = id => {const hex=selectionJournalHash_([seed,id]).slice(0,32);return `SIMR-${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;};
    const previous=activeSimulationRows.filter(row=>!state || row["Simulation Response ID"]!==responseId(row["Applicant ID"]));
    const alreadySimulated=new Set(previous.map(row=>row["Applicant ID"]).filter(Boolean));
    const eligible=applicants.filter(item=>!alreadySimulated.has(item.applicantId));
    const requested=passedCount+failedCount+identityIssueCount+pendingGradingCount;
    if(requested<1)throw new Error("Enter at least one simulated submission.");
    if(requested>eligible.length)throw new Error(`You requested ${requested} simulated submissions, but only ${eligible.length} pending applicant(s) are available in this group.`);
    const passMark=Number(group.passMark);
    if(failedCount>0 && passMark<=0)throw new Error("This exam group's pass mark is 0%, so a score-based failing response cannot be simulated. Increase the pass mark or set Failed Responses to 0.");
    const sourceHash=selectionJournalHash_([groupId,group.quizFormId,passMark,eligible.map(item=>[item.applicantId,item.uniqueCode,item.examAccessEmail]),previous.map(row=>row["Simulation Response ID"])]);
    if(state && state.sourceHash!==sourceHash)throw new Error("Simulation inputs changed during an interrupted request; reconcile it before retrying.");
    if(!state)state={v:1,key:requestId || Utilities.getUuid(),groupId,actor:admin.email,counts:[passedCount,failedCount,identityIssueCount,pendingGradingCount],mode:simulationMode,seed,sourceHash,at:new Date().toISOString(),opened:group.quizStatus===ENTRY_EXAM_QUIZ_STATUS.CLOSED,phase:"PREPARED"};
    const seal = () => JSON.stringify({...state,hash:selectionJournalHash_(state)});
    if(form)form.setAcceptingResponses(false); // Do not hide an uncertain Forms close.
    ensureHeadersOnSheet_(schema.examGroupsSheet,["Simulation State"]);
    if(!groupRecord["Simulation State"] || groupRecord["Simulation State"]!==seal()) {
      updateRowFields_(schema.examGroupsSheet,groupRow,{"Simulation State":seal()});SpreadsheetApp.flush();
      if(getRowObject_(schema.examGroupsSheet,groupRow)["Simulation State"]!==seal())throw new Error("Simulation preparation could not be verified.");
    }

    // Simulation-only opening: keep any linked Google Form closed and do not try to
    // authorize synthetic +alias addresses as Google responders. We only move the
    // admissions workflow state to OPEN so the existing Close -> Sync -> Finalize
    // production path can be exercised after synthetic responses are created.
    let simulationOpenedGroup = false;
    if (group.quizStatus === ENTRY_EXAM_QUIZ_STATUS.CLOSED) {
      const openedAt = new Date();
      updateRowFields_(schema.examGroupsSheet, groupRow, {
        "Quiz Status": ENTRY_EXAM_QUIZ_STATUS.OPEN,
        "Quiz Opened At": openedAt,
        "Quiz Closed At": "",
        "Updated At": openedAt
      });
      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        "",
        admin.email,
        "ENTRY_EXAM_SIMULATION_SESSION_OPENED",
        ENTRY_EXAM_QUIZ_STATUS.CLOSED,
        ENTRY_EXAM_QUIZ_STATUS.OPEN,
        `${group.groupName} opened in ${simulationMode === ENTRY_EXAM_SIMULATION_MODES.INTERNAL_TEST ? "internal test" : "quiz-backed test"} simulation mode. ${form ? "Google Form remained closed; " : "No Google Form was required; "}responder authorization was intentionally skipped for synthetic test accounts.`
      );
      simulationOpenedGroup = true;
    }

    const passMin = Math.min(100, Math.max(Math.ceil(passMark), 65));
    const failMax = Math.max(0, Math.min(99, Math.ceil(passMark) - 1));
    const now = new Date(state.at);
    const rows = [];
    let cursor = 0;

    function addSimulation(applicant, outcome, score, respondentEmail, notes) {
      const submittedAt = new Date(now.getTime() + (rows.length * 1000));
      rows.push({
        "Simulation Response ID": responseId(applicant.applicantId),
        "Applicant ID": applicant.applicantId,
        "Exam Group ID": groupId,
        "Respondent Email": respondentEmail,
        "Submitted Unique Code": applicant.uniqueCode,
        "Score Percent": score,
        "Simulation Outcome": outcome,
        "Submitted At": submittedAt,
        "Active": "YES",
        "Resolution Status": "OPEN",
        "Notes": notes,
        "Created By": state.actor,
        "Created At": now,
        "Updated At": now
      });
    }

    for (let i = 0; i < passedCount; i++) {
      const applicant = eligible[cursor++];
      addSimulation(applicant, ENTRY_EXAM_SIMULATION_OUTCOMES.VALID_PASS, getDeterministicSimulationScore_(i, passMin, 100), applicant.examAccessEmail, `${simulationMode}: simulated valid graded response for deep workflow testing.`);
    }
    for (let i = 0; i < failedCount; i++) {
      const applicant = eligible[cursor++];
      addSimulation(applicant, ENTRY_EXAM_SIMULATION_OUTCOMES.VALID_FAIL, getDeterministicSimulationScore_(i, 0, failMax), applicant.examAccessEmail, `${simulationMode}: simulated valid graded response below the pass mark.`);
    }
    for (let i = 0; i < identityIssueCount; i++) {
      const applicant = eligible[cursor++];
      addSimulation(applicant, ENTRY_EXAM_SIMULATION_OUTCOMES.IDENTITY_MISMATCH, "", `identity-mismatch-${String(i + 1).padStart(3, "0")}@example.invalid`, `${simulationMode}: simulated signed-in account / Unique Code identity mismatch. Resolve manually before finalization.`);
    }
    for (let i = 0; i < pendingGradingCount; i++) {
      const applicant = eligible[cursor++];
      addSimulation(applicant, ENTRY_EXAM_SIMULATION_OUTCOMES.PENDING_GRADING, "", applicant.examAccessEmail, `${simulationMode}: simulated response with incomplete manual grading. Resolve manually before finalization.`);
    }

    const stable=value=>value instanceof Date?value.toISOString():value;
    const storedById=new Map();stored.forEach(record=>{const id=record["Simulation Response ID"];if(!storedById.has(id))storedById.set(id,[]);storedById.get(id).push(record);});
    const missing=[];
    rows.forEach(record=>{
      const matches=storedById.get(record["Simulation Response ID"]) || [];
      if(matches.length>1)throw new Error("Duplicate simulation identities require reconciliation.");
      if(matches.length) {
        const previous=matches[0];
        if(Object.entries(record).some(([field,value])=>previous[field]!=="" && stable(previous[field])!==stable(value)))throw new Error("Stored simulation record conflicts with the frozen request.");
        if(Object.entries(record).some(([field,value])=>stable(previous[field])!==stable(value)))updateRowFields_(schema.examSimulationSheet,previous.row,record);
      }else missing.push(record);
    });
    // Keep writes bounded and retain the frozen identities/verification below.
    for(let offset=0;offset<missing.length;offset+=500)appendRecordsByHeaders_(schema.examSimulationSheet,missing.slice(offset,offset+500));
    SpreadsheetApp.flush();
    const verified=schema.examSimulationSheet.getRange(2,1,schema.examSimulationSheet.getLastRow()-1,simHeader.headers.length).getValues();
    const verifiedById=new Map();verified.forEach(values=>{const record=rowToObject_(simHeader.headers,values),id=record["Simulation Response ID"];if(!verifiedById.has(id))verifiedById.set(id,[]);verifiedById.get(id).push(record);});
    rows.forEach(record=>{const matches=verifiedById.get(record["Simulation Response ID"]) || [];if(matches.length!==1 || Object.entries(record).some(([field,value])=>stable(matches[0][field])!==stable(value)))throw new Error("Simulation records could not be verified.");});
    const noSubmissionCount = applicants.length - alreadySimulated.size - requested;
    const auditSheet=requireSheet_(ss,SHEETS.AUDIT_LOG),auditHeader=getSheetHeaderMap_(auditSheet),auditKey=`Simulation request ${state.key}.`;
    const auditMatches=auditSheet.getLastRow()<2?[]:auditSheet.getRange(2,requireHeaderIndex_(auditHeader,"Details")+1,auditSheet.getLastRow()-1,1).createTextFinder(auditKey).matchEntireCell(false).findAll();
    const logged=readSheetRowsByNumber_(auditSheet,auditHeader,auditMatches.map(match=>match.getRow())).map(row=>rowToObject_(auditHeader.headers,row.values));
    if(logged.length>1 || logged.some(row=>row.Action!=="ENTRY_EXAM_SIMULATION_CREATED" || row["New Value"]!==groupId))throw new Error("Simulation acknowledgement history is inconsistent.");
    if(!logged.length)appendAuditLog_(auditSheet, "", admin.email, "ENTRY_EXAM_SIMULATION_CREATED", "", groupId,
      `${auditKey} Created ${requested} simulated response(s) for ${group.groupName} in ${simulationMode}: pass ${passedCount}; fail ${failedCount}; identity issue ${identityIssueCount}; pending grading ${pendingGradingCount}; ${Math.max(0, noSubmissionCount)} pending applicant(s) left without a simulated submission. Simulation-only open: ${state.opened ? "YES" : "NO"}.`);

    const reply = {
      success:true,
      groupId,
      groupName:group.groupName,
      passMark,
      created:requested,
      passedCount,
      failedCount,
      identityIssueCount,
      pendingGradingCount,
      noSubmissionCount:Math.max(0, noSubmissionCount),
      activeSimulationCount:previous.length + requested,
      simulationOpenedGroup:state.opened,
      simulationMode,
      quizCreated:Boolean(group.quizFormId),
      quizStatus: ENTRY_EXAM_QUIZ_STATUS.OPEN,
      googleFormAcceptingResponses: group.quizFormId ? false : null
    };
    state.phase="COMMITTED";state.reply=reply;
    updateRowFields_(schema.examGroupsSheet,groupRow,{"Simulation State":seal()});SpreadsheetApp.flush();
    return reply;
  } finally {
    lock.releaseLock();
  }
}

function clearEntryExamSimulationResponses(groupId) {
  const admin = requireRole_("SUPER_ADMIN");
  const normalizedGroupId = (groupId || "").toString().trim();
  if (!normalizedGroupId) throw new Error("Select an Entry Exam group.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.EXAM_GROUPS,groupId);
    const schema = getEntryExamSchemaFast_(ss);
    const group = getExamGroupRecordById_(schema.examGroupsSheet, normalizedGroupId);
    if (!group) throw new Error("The Entry Exam group could not be found.");
    if (group.quizStatus !== ENTRY_EXAM_QUIZ_STATUS.OPEN) throw new Error("Simulated responses can only be cleared while the quiz is still OPEN.");
    if (group.quizFormId && FormApp.openById(group.quizFormId).getResponses().length > 0) {
      throw new Error("This group has real Google Form responses. Simulation reset is blocked to protect the mixed test history.");
    }
    const records = getEntryExamSimulationRecords_(schema.examSimulationSheet, normalizedGroupId, true);
    const importedResponseIds = getImportedExamResponseIdMap_(schema.examResultsSheet);
    const alreadySynced = records.filter(record => importedResponseIds[record.simulationResponseId]);
    if (alreadySynced.length) {
      throw new Error(`${alreadySynced.length} simulated response(s) have already been synced into Exam Results. They cannot be cleared from this control because that would leave historical results behind. Use the normal workflow to continue, or Reset Test Data for a full restart.`);
    }
    const now = new Date();
    records.forEach(record => updateRowFields_(schema.examSimulationSheet, record.row, {
      "Active":"NO",
      "Resolution Status":"CLEARED",
      "Updated At":now
    }));
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "ENTRY_EXAM_SIMULATION_CLEARED", normalizedGroupId, "", `Cleared ${records.length} active simulated response(s) for ${group.groupName}.`);
    return { success:true, groupId:normalizedGroupId, cleared:records.length };
  } finally {
    lock.releaseLock();
  }
}

function resolveEntryExamSimulationForApplicant_(simulationSheet, groupId, applicantId, actorEmail) {
  if (!simulationSheet) return 0;
  const records = getEntryExamSimulationRecords_(simulationSheet, groupId, true).filter(item =>
    item.applicantId === applicantId &&
    (item.simulationOutcome === ENTRY_EXAM_SIMULATION_OUTCOMES.IDENTITY_MISMATCH || item.simulationOutcome === ENTRY_EXAM_SIMULATION_OUTCOMES.PENDING_GRADING)
  );
  const now = new Date();
  records.forEach(record => updateRowFields_(simulationSheet, record.row, {
    "Active":"NO",
    "Resolution Status":"MANUALLY_RESOLVED",
    "Notes": [record.notes, `Resolved manually by ${actorEmail}.`].filter(Boolean).join(" "),
    "Updated At":now
  }));
  return records.length;
}

function syncEntryExamScoresUnlocked_(ss, schema, group, actorEmail, finalize) {
  selectionFenceGuard_(ss,group.examGrade || group.grade);
  if(group._simulationPending)throw new Error("Finish or reconcile the interrupted simulation request before syncing or finalizing results.");
  if (group.passMark === "" || !Number.isFinite(Number(group.passMark))) throw new Error("Set the group pass mark before syncing scores.");

  const simulationHistory = getEntryExamSimulationRecords_(schema.examSimulationSheet, group.groupId, false);
  const simulationResponses = simulationHistory.filter(item => item.active === "YES");
  if (!group.quizFormId && !simulationHistory.length) {
    throw new Error("This group has neither a Google Forms quiz nor internal simulation history to sync.");
  }

  let form = null;
  let possiblePoints = 100;
  let responses = [];
  if (group.quizFormId) {
    form = FormApp.openById(group.quizFormId);
    responses = form.getResponses().slice().sort((a, b) => a.getTimestamp() - b.getTimestamp());
    if (responses.length > 0) {
      possiblePoints = getEntryExamPossiblePoints_(form);
      if (!(possiblePoints > 0)) throw new Error("The quiz currently has no gradable questions with points. Add answer keys and point values in Google Forms before syncing real Google Forms responses.");
    }
  }

  const applicants = getApplicantsForExamGroup_(ss, group.groupId);
  selectionFenceApplicants_(ss,applicants.map(item=>item.applicantId));
  const applicantMap = {};
  const applicantsByEmail = {};
  const applicantsByCode = {};
  applicants.forEach(item => {
    applicantMap[item.applicantId] = item;
    if (item.examAccessEmail) {
      if (!applicantsByEmail[item.examAccessEmail]) applicantsByEmail[item.examAccessEmail] = [];
      applicantsByEmail[item.examAccessEmail].push(item);
    }
    if (item.uniqueCode) applicantsByCode[item.uniqueCode] = item;
  });
  const importedResponseIds = getImportedExamResponseIdMap_(schema.examResultsSheet);
  const importedResponseRows = getImportedExamResponseIdRowMap_(schema.examResultsSheet);
  const latestValidByApplicant = {};
  const unresolvedSubmissionApplicants = {};
  let invalid = 0;
  let imported = 0;

  responses.forEach(response => {
    const responseId = (response.getId() || "").toString();
    const answers = mapFormResponseAnswers_(response);
    const submittedCode = normalizeUniqueCode_(answers[ENTRY_EXAM_FORM_TITLES.UNIQUE_CODE]);
    const respondentEmail = normalizeEmail_(response.getRespondentEmail());
    const emailCandidates = respondentEmail ? (applicantsByEmail[respondentEmail] || []) : [];
    const codeApplicant = submittedCode ? applicantsByCode[submittedCode] : null;
    const applicant = emailCandidates.find(item => item.uniqueCode && item.uniqueCode === submittedCode) || null;
    const possibleApplicant = applicant || (emailCandidates.length === 1 ? emailCandidates[0] : codeApplicant);
    const applicantId = possibleApplicant ? possibleApplicant.applicantId : "";

    let invalidReason = "";
    if (!respondentEmail) invalidReason = "The Google Form did not provide a signed-in responder email.";
    else if (!submittedCode) invalidReason = "Unique Code is missing.";
    else if (!applicant) {
      if (!emailCandidates.length) invalidReason = "Signed-in Google account is not assigned to this exam group.";
      else if (codeApplicant && codeApplicant.examAccessEmail !== respondentEmail) invalidReason = "Signed-in Google account does not match the applicant for this Unique Code.";
      else invalidReason = "Unique Code does not match the signed-in applicant.";
    }

    if (invalidReason) {
      invalid++;
      // If either the email or unique code lets us identify the intended applicant,
      // keep them out of the automatic ABSENT path and flag the submission for review.
      if (possibleApplicant) unresolvedSubmissionApplicants[possibleApplicant.applicantId] = Math.max(unresolvedSubmissionApplicants[possibleApplicant.applicantId] || 0, toTimestamp_(response.getTimestamp()) ?? Infinity);
      if (!importedResponseIds[responseId]) {
        appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), applicantId, actorEmail, "ENTRY_EXAM_RESPONSE_REJECTED", "", responseId, `${group.groupId}: ${invalidReason} Respondent ${respondentEmail || "unknown"}.`);
      }
      return;
    }

    const scoreInfo = calculateEntryExamResponseScore_(response, possiblePoints);
    if (!scoreInfo.complete) {
      invalid++;
      unresolvedSubmissionApplicants[applicantId] = Math.max(unresolvedSubmissionApplicants[applicantId] || 0, toTimestamp_(response.getTimestamp()) ?? Infinity);
      if (!importedResponseIds[responseId]) {
        appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), applicantId, actorEmail, "ENTRY_EXAM_RESPONSE_PENDING_GRADING", "", responseId, `${group.groupId}: one or more gradable answers do not yet have a score.`);
      }
      return;
    }

    latestValidByApplicant[applicantId] = { response, responseId, respondentEmail, scoreInfo, submittedAt:response.getTimestamp(), source:"GOOGLE_FORMS" };
    delete unresolvedSubmissionApplicants[applicantId];
  });

  simulationResponses
    .slice()
    .sort((a, b) => a.submittedAt - b.submittedAt)
    .forEach(simulation => {
    const responseId = simulation.simulationResponseId;
    const submittedCode = simulation.submittedUniqueCode;
    const respondentEmail = simulation.respondentEmail;
    const emailCandidates = respondentEmail ? (applicantsByEmail[respondentEmail] || []) : [];
    const codeApplicant = submittedCode ? applicantsByCode[submittedCode] : null;
    const applicant = emailCandidates.find(item => item.uniqueCode && item.uniqueCode === submittedCode) || null;
    const possibleApplicant = applicant || (emailCandidates.length === 1 ? emailCandidates[0] : codeApplicant);
    const applicantId = possibleApplicant ? possibleApplicant.applicantId : simulation.applicantId || "";

    let invalidReason = "";
    if (!respondentEmail) invalidReason = "The simulated submission did not provide a signed-in responder email.";
    else if (!submittedCode) invalidReason = "Unique Code is missing.";
    else if (!applicant) {
      if (!emailCandidates.length) invalidReason = "Signed-in Google account is not assigned to this exam group.";
      else if (codeApplicant && codeApplicant.examAccessEmail !== respondentEmail) invalidReason = "Signed-in Google account does not match the applicant for this Unique Code.";
      else invalidReason = "Unique Code does not match the signed-in applicant.";
    }

    if (invalidReason) {
      invalid++;
      if (possibleApplicant) unresolvedSubmissionApplicants[possibleApplicant.applicantId] = Math.max(unresolvedSubmissionApplicants[possibleApplicant.applicantId] || 0, toTimestamp_(simulation.submittedAt) ?? Infinity);
      if (!importedResponseIds[responseId]) {
        appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), applicantId, actorEmail, "ENTRY_EXAM_SIMULATION_RESPONSE_REJECTED", "", responseId, `${group.groupId}: ${invalidReason} Simulated respondent ${respondentEmail || "unknown"}.`);
      }
      return;
    }

    if (simulation.simulationOutcome === ENTRY_EXAM_SIMULATION_OUTCOMES.PENDING_GRADING) {
      invalid++;
      unresolvedSubmissionApplicants[applicantId] = Math.max(unresolvedSubmissionApplicants[applicantId] || 0, toTimestamp_(simulation.submittedAt) ?? Infinity);
      if (!importedResponseIds[responseId]) {
        appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), applicantId, actorEmail, "ENTRY_EXAM_SIMULATION_PENDING_GRADING", "", responseId, `${group.groupId}: simulated response requires manual grading.`);
      }
      return;
    }

    const scorePercent = Number(simulation.scorePercent);
    if (!Number.isFinite(scorePercent) || scorePercent < 0 || scorePercent > 100) {
      invalid++;
      unresolvedSubmissionApplicants[applicantId] = Math.max(unresolvedSubmissionApplicants[applicantId] || 0, toTimestamp_(simulation.submittedAt) ?? Infinity);
      return;
    }

    latestValidByApplicant[applicantId] = {
      response:null,
      responseId,
      respondentEmail,
      scoreInfo:{ earned:scorePercent, possible:100, complete:true },
      submittedAt:simulation.submittedAt,
      source:"SIMULATION"
    };
    delete unresolvedSubmissionApplicants[applicantId];
  });

  let passed = 0;
  let didNotPass = 0;
  let absent = 0;
  // A retained invalid submission must not undo a later, audited Admin resolution.
  // Read scoped history only for unresolved applicants with a matching result.
  Object.keys(unresolvedSubmissionApplicants).forEach(id => {
    const applicant = applicantMap[id];
    if (!applicant || ![ENTRY_EXAM_RESULTS.PASSED,ENTRY_EXAM_RESULTS.DID_NOT_PASS,ENTRY_EXAM_RESULTS.ABSENT].includes(applicant.examResult)) return;
    const manual = getHistoryRowsForApplicant_(schema.examResultsSheet,id).filter(row => {
      const result = normalizeUpper_(row["Exam Result"]), score = row["Exam Score"];
      return row["Exam Group ID"] === group.groupId && normalizeUpper_(row["Verification Status"]) === "MANUAL" &&
        result === applicant.examResult && normalizeEmail_(row["Entered By"]) &&
        toTimestamp_(row["Entered At"]) > unresolvedSubmissionApplicants[id] &&
        (result === ENTRY_EXAM_RESULTS.ABSENT ? score === "" : score !== "" && Number.isFinite(Number(score)) && Number(score) >= 0 && Number(score) <= 100 &&
          (Number(score) >= Number(group.passMark) ? ENTRY_EXAM_RESULTS.PASSED : ENTRY_EXAM_RESULTS.DID_NOT_PASS) === result);
    }).sort((a,b) => toTimestamp_(b["Entered At"]) - toTimestamp_(a["Entered At"]))[0];
    if (!manual) return;
    const audited = getHistoryRowsForApplicant_(requireSheet_(ss,SHEETS.AUDIT_LOG),id).some(row =>
      row["Action"] === "ENTRY_EXAM_RESULT_RECORDED" && normalizeEmail_(row["User Email"]) === normalizeEmail_(manual["Entered By"]) &&
      row["New Value"] === `${applicant.examResult} / ${STAGES.ENTRY_EXAM}` && toTimestamp_(row["Timestamp"]) >= toTimestamp_(manual["Entered At"]) &&
      String(row["Details"] || "").includes(`(${group.groupId})`));
    if (audited) delete unresolvedSubmissionApplicants[id];
  });
  let needsReview = Object.keys(unresolvedSubmissionApplicants).length;
  const countedResultApplicantIds = new Set();
  const now = new Date();

  Object.keys(latestValidByApplicant).forEach(applicantId => {
    const item = latestValidByApplicant[applicantId];
    const applicant = applicantMap[applicantId];
    const scorePercent = Math.round((item.scoreInfo.earned / item.scoreInfo.possible) * 10000) / 100;
    const examResult = scorePercent >= Number(group.passMark) ? ENTRY_EXAM_RESULTS.PASSED : ENTRY_EXAM_RESULTS.DID_NOT_PASS;

    if (!importedResponseIds[item.responseId]) {
      const examResultId = getNextSequenceId_(schema.examResultsSheet, "Exam Result ID", "EXR-");
      appendRecordByHeaders_(schema.examResultsSheet, {
        "Exam Result ID": examResultId,
        "Applicant ID": applicantId,
        "Exam Group ID": group.groupId,
        "Exam Score": scorePercent,
        "Pass Mark": group.passMark,
        "Exam Result": examResult,
        "Form Response ID": item.responseId,
        "Respondent Email": item.respondentEmail,
        "Score Earned": item.scoreInfo.earned,
        "Score Possible": item.scoreInfo.possible,
        "Verification Status": item.source === "SIMULATION" ? "TEST_SIMULATED_VERIFIED" : "VERIFIED",
        "Entered By": actorEmail,
        "Entered At": item.submittedAt,
        "Synced At": now,
        "Notes": item.source === "SIMULATION" ? "Imported from Super Admin simulated Entry Exam response for testing." : "Automatically imported from Google Forms quiz.",
        "Updated At": now
      });
      imported++;
    } else {
      // Google Forms manual grading can change scores after an earlier sync.
      // Keep the same response row current; don't leave History with stale grades.
      const resultRow = importedResponseRows[item.responseId];
      if (resultRow) {
        const previous = getRowObject_(schema.examResultsSheet, resultRow);
        if (Number(previous["Exam Score"]) !== scorePercent ||
            normalizeUpper_(previous["Exam Result"]) !== examResult) {
          updateRowFields_(schema.examResultsSheet, resultRow, {
            "Exam Score":scorePercent, "Exam Result":examResult,
            "Score Earned":item.scoreInfo.earned,
            "Score Possible":item.scoreInfo.possible,
            "Synced At":now, "Updated At":now
          });
        }
      }
    }

    if (finalize) {
      const updates = {
        "Exam Result": examResult,
        "Current Stage": examResult === ENTRY_EXAM_RESULTS.PASSED ? STAGES.INTERVIEW_SELECTION : STAGES.FINAL_DECISION,
        "Updated At": now
      };
      updateRowFields_(schema.applicantsSheet, applicant.row, updates);
    }

    if (examResult === ENTRY_EXAM_RESULTS.PASSED) passed++;
    else didNotPass++;
    countedResultApplicantIds.add(applicantId);
  });

  if (finalize) {
    applicants.forEach(applicant => {
      if (latestValidByApplicant[applicant.applicantId]) return;
      if (applicant.examResult === ENTRY_EXAM_RESULTS.PASSED || applicant.examResult === ENTRY_EXAM_RESULTS.DID_NOT_PASS) {
        // A result may have been recorded manually during Manual Review. Keep it
        // in Entry Exam until this group-wide finalization, then advance it here.
        const manualNextStage = applicant.examResult === ENTRY_EXAM_RESULTS.PASSED
          ? STAGES.INTERVIEW_SELECTION
          : STAGES.FINAL_DECISION;
        updateRowFields_(schema.applicantsSheet, applicant.row, {
          "Current Stage": manualNextStage,
          "Updated At": now
        });
        if (applicant.examResult === ENTRY_EXAM_RESULTS.PASSED) passed++;
        else didNotPass++;
        countedResultApplicantIds.add(applicant.applicantId);
        return;
      }
      if (unresolvedSubmissionApplicants[applicant.applicantId]) {
        updateRowFields_(schema.applicantsSheet, applicant.row, {
          "Exam Result": ENTRY_EXAM_RESULTS.PENDING,
          "Updated At": now
        });
        return;
      }
      if (applicant.examResult !== ENTRY_EXAM_RESULTS.ABSENT) {
        const absentKey=`ABSENT:${group.groupId}:${applicant.applicantId}`;
        const existingAbsent=importedResponseRows[absentKey];
        if(existingAbsent) {
          const previous=getRowObject_(schema.examResultsSheet,existingAbsent);
          if(previous["Applicant ID"]!==applicant.applicantId || previous["Exam Group ID"]!==group.groupId || previous["Exam Result"]!==ENTRY_EXAM_RESULTS.ABSENT || previous["Verification Status"]!=="NO_VALID_SUBMISSION")throw new Error("The existing absent-result identity is inconsistent; reconcile it before finalizing.");
        }
        const examResultId = existingAbsent ? "" : getNextSequenceId_(schema.examResultsSheet, "Exam Result ID", "EXR-");
        if(!existingAbsent)appendRecordByHeaders_(schema.examResultsSheet, {
          "Exam Result ID": examResultId,
          "Applicant ID": applicant.applicantId,
          "Exam Group ID": group.groupId,
          "Form Response ID":absentKey,
          "Exam Score": "",
          "Pass Mark": group.passMark,
          "Exam Result": ENTRY_EXAM_RESULTS.ABSENT,
          "Verification Status": "NO_VALID_SUBMISSION",
          "Entered By": actorEmail,
          "Entered At": now,
          "Synced At": now,
          "Notes": group.quizFormId
            ? "No valid Google Forms submission was found when the exam was closed."
            : "No valid internal test submission was found when the simulated exam was closed.",
          "Updated At": now
        });
        updateRowFields_(schema.applicantsSheet, applicant.row, { "Exam Result": ENTRY_EXAM_RESULTS.ABSENT, "Updated At": now });
      }
      absent++;
    });
  }

  if (finalize) {
    // Backward compatibility for results manually resolved under an earlier build
    // that advanced the applicant before group finalization. Do not move them
    // again; include them in the final group totals so the summary remains exact.
    getApplicantsForExamGroupAllStages_(ss, group.groupId)
      .filter(item =>
        item.currentStage !== STAGES.ENTRY_EXAM &&
        (item.examResult === ENTRY_EXAM_RESULTS.PASSED || item.examResult === ENTRY_EXAM_RESULTS.DID_NOT_PASS)
      )
      .forEach(item => {
        // Newly advanced applicants were already counted above. Keep only the
        // legacy results that have not contributed to this call's totals yet.
        if (countedResultApplicantIds.has(item.applicantId)) return;
        if (item.examResult === ENTRY_EXAM_RESULTS.PASSED) passed++;
        else didNotPass++;
        countedResultApplicantIds.add(item.applicantId);
      });
  }

  const groupRow = findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", group.groupId);
  if (groupRow) updateRowFields_(schema.examGroupsSheet, groupRow, { "Last Score Sync At": now, "Updated At": now });
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", actorEmail, "ENTRY_EXAM_SCORES_SYNCED", "", group.groupId, `Imported ${imported}; passed ${passed}; did not pass ${didNotPass}; absent ${absent}; needs review ${needsReview}; invalid/pending ${invalid}; finalize ${Boolean(finalize)}.`);

  return { groupId: group.groupId, imported, passed, didNotPass, absent, needsReview, invalid, totalResponses: responses.length + simulationResponses.length, googleFormResponses:responses.length, simulatedResponses:simulationResponses.length, finalized: Boolean(finalize) };
}

function mapFormResponseAnswers_(response) {
  const map = {};
  response.getItemResponses().forEach(itemResponse => {
    const title = (itemResponse.getItem().getTitle() || "").toString().trim();
    if (title) map[title] = itemResponse.getResponse();
  });
  return map;
}

function calculateEntryExamResponseScore_(response, possiblePoints) {
  let earned = 0;
  let complete = true;
  response.getGradableItemResponses().forEach(itemResponse => {
    const score = itemResponse.getScore();
    if (score === null || score === undefined || score === "") {
      const points = getEntryExamItemPoints_(itemResponse.getItem());
      if (points > 0) complete = false;
      return;
    }
    earned += Number(score) || 0;
  });
  return { earned, possible: possiblePoints, complete };
}

function getEntryExamPossiblePoints_(form) {
  return form.getItems().reduce((sum, item) => sum + getEntryExamItemPoints_(item), 0);
}

function getEntryExamItemPoints_(item) {
  try {
    switch (item.getType()) {
      case FormApp.ItemType.MULTIPLE_CHOICE: return Number(item.asMultipleChoiceItem().getPoints()) || 0;
      case FormApp.ItemType.CHECKBOX: return Number(item.asCheckboxItem().getPoints()) || 0;
      case FormApp.ItemType.LIST: return Number(item.asListItem().getPoints()) || 0;
      case FormApp.ItemType.TEXT: return Number(item.asTextItem().getPoints()) || 0;
      case FormApp.ItemType.PARAGRAPH_TEXT: return Number(item.asParagraphTextItem().getPoints()) || 0;
      case FormApp.ItemType.SCALE: return Number(item.asScaleItem().getPoints()) || 0;
      case FormApp.ItemType.GRID: return Number(item.asGridItem().getPoints()) || 0;
      case FormApp.ItemType.CHECKBOX_GRID: return Number(item.asCheckboxGridItem().getPoints()) || 0;
      case FormApp.ItemType.DATE: return Number(item.asDateItem().getPoints()) || 0;
      case FormApp.ItemType.DATETIME: return Number(item.asDateTimeItem().getPoints()) || 0;
      case FormApp.ItemType.DURATION: return Number(item.asDurationItem().getPoints()) || 0;
      case FormApp.ItemType.TIME: return Number(item.asTimeItem().getPoints()) || 0;
      default: return 0;
    }
  } catch (_) {
    return 0;
  }
}

function getImportedExamResponseIdRowMap_(sheet) {
  const rows = {};
  if (!sheet || sheet.getLastRow() < 2) return rows;
  const h = getSheetHeaderMap_(sheet);
  const column = h.map["Form Response ID"];
  if (column === undefined) return rows;
  sheet.getRange(2, column + 1, sheet.getLastRow() - 1, 1).getDisplayValues().flat()
    .forEach((value, offset) => { const id = (value || "").toString().trim(); if (id) rows[id] = offset + 2; });
  return rows;
}

function getImportedExamResponseIdMap_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const headerInfo = getSheetHeaderMap_(sheet);
  const idx = headerInfo.map["Form Response ID"];
  if (idx === undefined) return map;
  sheet.getRange(2, idx + 1, sheet.getLastRow() - 1, 1).getDisplayValues().flat().forEach(value => {
    const id = (value || "").toString().trim();
    if (id) map[id] = true;
  });
  return map;
}

function requireEntryExamGroupController_(group) {
  const user = getCurrentUserRecord_();
  if (!user || user.active !== "YES") throw new Error("You are not authorized to control this exam group.");
  if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") return user;
  if (user.role === "REVIEWER" && isAssignedExamReviewerForGroup_(group, user.email)) return user;
  throw new Error("You are not the assigned exam reviewer for this group.");
}

function extractGoogleFileId_(value) {
  const text = (value || "").toString().trim();
  if (!text) return "";
  const match = text.match(/\/d\/([a-zA-Z0-9_-]+)/) || text.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  return /^[a-zA-Z0-9_-]{20,}$/.test(text) ? text : "";
}


/**
 * Repairs duplicate schema-managed header columns without discarding data.
 * The left-most occurrence remains canonical. Duplicate columns are deleted
 * only when their values are blank or can be merged into the canonical column
 * without conflicts. A conflicting duplicate is renamed so the original data
 * remains visible for manual review instead of being silently discarded.
 *
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet Target sheet.
 * @param {string[]} managedHeaders Headers owned by this schema.
 */
function repairDuplicateManagedHeaders_(sheet, managedHeaders) {
  if (!sheet || sheet.getLastColumn() < 2 || sheet.getLastRow() < 1) return;

  const managed = {};
  (managedHeaders || []).forEach(header => {
    const name = (header || "").toString().trim();
    if (name) managed[name] = true;
  });
  if (!Object.keys(managed).length) return;

  const clearHeaderCache = () => {
    try {
      CacheService.getScriptCache().remove(getSheetHeaderCacheKey_(sheet));
    } catch (_) {}
  };

  let headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0]
    .map(value => (value || "").toString().trim());

  const occurrences = {};
  headers.forEach((header, index) => {
    if (!header || !managed[header]) return;
    if (!occurrences[header]) occurrences[header] = [];
    occurrences[header].push(index + 1); // 1-based column number.
  });

  // Work right-to-left so column deletion never invalidates columns still queued.
  const duplicateJobs = [];
  Object.keys(occurrences).forEach(header => {
    const columns = occurrences[header];
    if (columns.length < 2) return;
    const canonicalColumn = columns[0];
    columns.slice(1).forEach(column => duplicateJobs.push({ header, canonicalColumn, column }));
  });
  duplicateJobs.sort((a, b) => b.column - a.column);

  if (!duplicateJobs.length) return;

  duplicateJobs.forEach(job => {
    const lastRow = sheet.getLastRow();
    const rowCount = Math.max(0, lastRow - 1);
    let canonicalValues = [];
    let duplicateValues = [];

    if (rowCount) {
      canonicalValues = sheet.getRange(2, job.canonicalColumn, rowCount, 1).getValues();
      duplicateValues = sheet.getRange(2, job.column, rowCount, 1).getValues();
    }

    let hasConflict = false;
    let needsCanonicalWrite = false;
    for (let i = 0; i < rowCount; i++) {
      const canonicalValue = canonicalValues[i][0];
      const duplicateValue = duplicateValues[i][0];
      const canonicalText = canonicalValue === null || canonicalValue === undefined ? "" : canonicalValue.toString().trim();
      const duplicateText = duplicateValue === null || duplicateValue === undefined ? "" : duplicateValue.toString().trim();

      if (!duplicateText) continue;
      if (!canonicalText) {
        canonicalValues[i][0] = duplicateValue;
        needsCanonicalWrite = true;
        continue;
      }
      if (canonicalText !== duplicateText) {
        hasConflict = true;
        break;
      }
    }

    if (hasConflict) {
      // Preserve both datasets. Rename the duplicate so header parsing can proceed
      // and the conflicting legacy data remains inspectable instead of being lost.
      const suffix = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "Etc/UTC", "yyyyMMdd-HHmmss");
      sheet.getRange(1, job.column).setValue(`${job.header} (Legacy Duplicate ${suffix})`);
      clearHeaderCache();
      return;
    }

    if (needsCanonicalWrite && rowCount) {
      sheet.getRange(2, job.canonicalColumn, rowCount, 1).setValues(canonicalValues);
    }
    sheet.deleteColumn(job.column);
    clearHeaderCache();
  });
}

function ensureSheetWithHeaders_(ss, sheetName, requiredHeaders) {
  let sheet = ss.getSheetByName(sheetName);
  if ((!sheet || !sheet.getLastRow()) && [SHEETS.APPLICANTS,SHEETS.INTERVIEW_SELECTION_DRAWS,SHEETS.INTERVIEW_SELECTION_RESULTS,SHEETS.WAITING_LIST,SHEETS.AUDIT_LOG].includes(sheetName)) selectionFenceGuard_(ss);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  if (sheet.getLastColumn() < 1 || sheet.getLastRow() < 1) {
    sheet.getRange(1, 1, 1, requiredHeaders.length).setValues([requiredHeaders]);
    return sheet;
  }
  const firstRow = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const hasAnyHeader = firstRow.some(value => (value || "").toString().trim());
  if (!hasAnyHeader) {
    sheet.getRange(1, 1, 1, requiredHeaders.length).setValues([requiredHeaders]);
    return sheet;
  }
  ensureHeadersOnSheet_(sheet, requiredHeaders);
  return sheet;
}

function ensureHeadersOnSheet_(sheet, headers) {
  const assertMutable = () => {
    if ([SHEETS.APPLICANTS,SHEETS.INTERVIEW_SELECTION_DRAWS,SHEETS.INTERVIEW_SELECTION_RESULTS,SHEETS.WAITING_LIST,SHEETS.AUDIT_LOG].includes(sheet.getName())) selectionFenceGuard_(sheet.getParent());
  };
  const clearHeaderCache = () => {
    try {
      CacheService.getScriptCache().remove(getSheetHeaderCacheKey_(sheet));
    } catch (_) {
      // Header cache invalidation is best-effort only.
    }
  };

  // A newly inserted Google Sheet can be completely blank. In that state
  // getSheetHeaderMap_() correctly throws, so initialize the header row first.
  if (sheet.getLastColumn() < 1 || sheet.getLastRow() < 1) {
    assertMutable();
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    clearHeaderCache();
    return;
  }

  const firstRow = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  const hasAnyHeader = firstRow.some(value => (value || "").toString().trim());
  if (!hasAnyHeader) {
    assertMutable();
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    clearHeaderCache();
    return;
  }

  const headerInfo = getSheetHeaderMap_(sheet);
  const missing = headers.filter(header => headerInfo.map[header] === undefined);
  if (!missing.length) return;
  assertMutable();

  const startColumn = sheet.getLastColumn() + 1;
  sheet.getRange(1, startColumn, 1, missing.length).setValues([missing]);

  // getSheetHeaderMap_() is cached for performance. Once we add columns, that
  // cache must be invalidated immediately or the next call can still see the
  // old header map and incorrectly report that the new column is missing.
  clearHeaderCache();
}

/** Entry Exam staff list, backward compatible with pre-Release-C single reviewer groups. */
function getAssignedExamReviewersForGroup_(group) {
  if (!group) return [];
  // Shared validator/parser also supports the older primary reviewer column.
  return normalizeInterviewGroupInterviewers_(group.assignedExamReviewers, group.assignedExamReviewer);
}

function isAssignedExamReviewerForGroup_(group, email) {
  const normalized = normalizeEmail_(email);
  return Boolean(normalized && getAssignedExamReviewersForGroup_(group).includes(normalized));
}

function getExamGroupMap_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const headerInfo = getSheetHeaderMap_(sheet);
  const range = sheet.getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length);
  const data = range.getValues();
  const displayData = range.getDisplayValues();
  const idx = name => headerInfo.map[name];

  data.forEach((row, rowIndex) => {
    const displayRow = displayData[rowIndex];
    const groupId = (row[requireHeaderIndex_(headerInfo, "Exam Group ID")] || "").toString().trim();
    if (!groupId) return;
    const meetLink = idx("Meet Link") !== undefined ? (row[idx("Meet Link")] || "").toString().trim() : "";
    const legacyExamLink = idx("Exam Link") !== undefined ? (row[idx("Exam Link")] || "").toString().trim() : "";
    map[groupId] = {
      groupId,
      groupName: (row[requireHeaderIndex_(headerInfo, "Group Name")] || "").toString().trim(),
      examGrade: normalizeEntryExamGrade_(row[idx("Exam Grade")]) || (row[idx("Exam Grade")] || "").toString().trim(),
      examDate: normalizeIsoDate_(row[requireHeaderIndex_(headerInfo, "Exam Date")]) || (row[requireHeaderIndex_(headerInfo, "Exam Date")] || "").toString().trim(),
      startTime: normalizeClockTime_(displayRow[requireHeaderIndex_(headerInfo, "Start Time")]) || normalizeClockTime_(row[requireHeaderIndex_(headerInfo, "Start Time")]) || "",
      endTime: normalizeClockTime_(displayRow[requireHeaderIndex_(headerInfo, "End Time")]) || normalizeClockTime_(row[requireHeaderIndex_(headerInfo, "End Time")]) || "",
      meetLink: meetLink || legacyExamLink,
      examLink: meetLink || legacyExamLink,
      meetSpaceName: idx("Meet Space Name") === undefined ? "" : (row[idx("Meet Space Name")] || "").toString().trim(),
      calendarEventId: idx("Calendar Event ID") === undefined ? "" : (row[idx("Calendar Event ID")] || "").toString().trim(),
      calendarEventLink: idx("Calendar Event Link") === undefined ? "" : (row[idx("Calendar Event Link")] || "").toString().trim(),
      capacity: Math.max(0, Number(row[requireHeaderIndex_(headerInfo, "Capacity")]) || 0),
      passMark: idx("Pass Mark") === undefined || (row[idx("Pass Mark")] || "").toString().trim() === "" ? "" : Number(row[idx("Pass Mark")]),
      assignedExamReviewer: idx("Assigned Exam Reviewer") === undefined ? "" : normalizeEmail_(row[idx("Assigned Exam Reviewer")]),
      assignedExamReviewers: normalizeInterviewGroupInterviewers_(
        idx("Assigned Exam Reviewers") === undefined ? [] : row[idx("Assigned Exam Reviewers")],
        idx("Assigned Exam Reviewer") === undefined ? "" : row[idx("Assigned Exam Reviewer")]
      ),
      quizTemplateId: idx("Quiz Template ID") === undefined ? "" : (row[idx("Quiz Template ID")] || "").toString().trim(),
      quizFormId: idx("Quiz Form ID") === undefined ? "" : (row[idx("Quiz Form ID")] || "").toString().trim(),
      quizEditUrl: idx("Quiz Edit URL") === undefined ? "" : (row[idx("Quiz Edit URL")] || "").toString().trim(),
      quizUrl: idx("Quiz URL") === undefined ? "" : (row[idx("Quiz URL")] || "").toString().trim(),
      quizStatus: idx("Quiz Status") === undefined ? ENTRY_EXAM_QUIZ_STATUS.CLOSED : normalizeUpper_(row[idx("Quiz Status")]) || ENTRY_EXAM_QUIZ_STATUS.CLOSED,
      quizOpenedAt: idx("Quiz Opened At") === undefined ? "" : formatDateForWeb_(row[idx("Quiz Opened At")]),
      quizClosedAt: idx("Quiz Closed At") === undefined ? "" : formatDateForWeb_(row[idx("Quiz Closed At")]),
      lastScoreSyncAt: idx("Last Score Sync At") === undefined ? "" : formatDateForWeb_(row[idx("Last Score Sync At")]),
      active: normalizeUpper_(row[requireHeaderIndex_(headerInfo, "Active")]) || "YES",
      notes: (row[requireHeaderIndex_(headerInfo, "Notes")] || "").toString().trim()
    };
    // Server-only write fence, using the group row already read. Do not expose
    // the checkpoint or add another read to ordinary page responses.
    let simulationPending=false;
    if(idx("Simulation State")!==undefined && row[idx("Simulation State")]) {
      try {const {hash,...state}=JSON.parse(row[idx("Simulation State")]);simulationPending=hash!==selectionJournalHash_(state) || state.phase!=="COMMITTED";}
      catch (_) {simulationPending=true;}
    }
    Object.defineProperty(map[groupId],"_simulationPending",{value:simulationPending});
  });
  return map;
}

function getExamGroupRecordById_(sheet, groupId) {
  return getExamGroupMap_(sheet)[(groupId || "").toString().trim()] || null;
}

function countApplicantsInExamGroup_(applicantsSheet, groupId) {
  if (applicantsSheet.getLastRow() < 2) return 0;
  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const groupIndex = requireHeaderIndex_(headerInfo, "Exam Group");
  return applicantsSheet.getRange(2, groupIndex + 1, applicantsSheet.getLastRow() - 1, 1).getDisplayValues().flat().filter(value => (value || "").toString().trim() === groupId).length;
}
function getLatestExamResultMap_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;

  const headerInfo = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length).getValues();
  const applicantIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const groupIndex = requireHeaderIndex_(headerInfo, "Exam Group ID");
  const scoreIndex = requireHeaderIndex_(headerInfo, "Exam Score");
  const resultIndex = requireHeaderIndex_(headerInfo, "Exam Result");
  const notesIndex = requireHeaderIndex_(headerInfo, "Notes");
  const enteredByIndex = requireHeaderIndex_(headerInfo, "Entered By");
  const enteredAtIndex = requireHeaderIndex_(headerInfo, "Entered At");

  data.forEach((row, rowIndex) => {
    const applicantId = (row[applicantIndex] || "").toString().trim();
    if (!applicantId) return;

    const timestamp = toTimestamp_(row[enteredAtIndex]);
    const order = timestamp === null ? rowIndex : timestamp;
    const existing = map[applicantId];
    if (existing && existing._order > order) return;

    map[applicantId] = {
      examGroupId: (row[groupIndex] || "").toString().trim(),
      examScore: row[scoreIndex] === null || row[scoreIndex] === undefined ? "" : row[scoreIndex],
      examResult: normalizeUpper_(row[resultIndex]) || ENTRY_EXAM_RESULTS.PENDING,
      notes: (row[notesIndex] || "").toString().trim(),
      enteredBy: normalizeEmail_(row[enteredByIndex]),
      enteredAt: formatDateForWeb_(row[enteredAtIndex]),
      _order: order
    };
  });

  Object.keys(map).forEach(key => delete map[key]._order);
  return map;
}

function getSuccessfulEmailMapByType_(sheet, emailType) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const headerInfo = getSheetHeaderMap_(sheet);
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, headerInfo.headers.length).getValues();
  const applicantIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const typeIndex = requireHeaderIndex_(headerInfo, "Email Type");
  const sentAtIndex = requireHeaderIndex_(headerInfo, "Sent At");
  const statusIndex = requireHeaderIndex_(headerInfo, "Status");
  data.forEach(row => {
    if (normalizeUpper_(row[typeIndex]) !== normalizeUpper_(emailType)) return;
    if (normalizeUpper_(row[statusIndex]) !== EMAIL_STATUSES.SUCCESS) return;
    const applicantId = (row[applicantIndex] || "").toString().trim();
    if (!applicantId) return;
    map[applicantId] = { sentAt: formatDateForWeb_(row[sentAtIndex]) };
  });
  return map;
}

function findRowByHeaderValue_(sheet, headerName, value) {
  if (sheet.getLastRow() < 2) return null;
  const headerInfo = getSheetHeaderMap_(sheet);
  const index = requireHeaderIndex_(headerInfo, headerName);
  const values = sheet.getRange(2, index + 1, sheet.getLastRow() - 1, 1).getDisplayValues().flat();
  const target = (value || "").toString().trim();
  const offset = values.findIndex(item => (item || "").toString().trim() === target);
  return offset >= 0 ? offset + 2 : null;
}

function normalizeIsoDate_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM-dd");
  }
  const text = (value || "").toString().trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return "";
  const [year, month, day] = text.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return "";
  return text;
}

function normalizeClockTime_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, ADMISSIONS_SCHEDULING_TIME_ZONE, "HH:mm");
  }
  const text = (value || "").toString().trim();
  const match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([AP]M))?$/i);
  if (!match) return "";
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const ampm = (match[3] || "").toUpperCase();
  if (minute < 0 || minute > 59) return "";
  if (ampm) {
    if (hour < 1 || hour > 12) return "";
    if (ampm === "PM" && hour !== 12) hour += 12;
    if (ampm === "AM" && hour === 12) hour = 0;
  } else if (hour < 0 || hour > 23) return "";
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function formatEntryExamInTimeZone_(dateValue, timeValue, targetTimeZone, pattern) {
  const dateText = normalizeIsoDate_(dateValue);
  const timeText = normalizeClockTime_(timeValue);
  if (!dateText || !timeText) return "";
  const [year, month, day] = dateText.split("-").map(Number);
  const [hour, minute] = timeText.split(":").map(Number);
  // Construct in the script timezone, then format in the requested timezone.
  const scriptTz = ADMISSIONS_SCHEDULING_TIME_ZONE;
  const localText = `${dateText} ${timeText}:00`;
  const millis = parseDateTimeInTimeZone_(localText, scriptTz);
  if (!millis) return "";
  return Utilities.formatDate(new Date(millis), targetTimeZone, pattern || "MMMM d, yyyy h:mm a");
}

function parseDateTimeInTimeZone_(dateTimeText, timeZone) {
  const match = (dateTimeText || "").toString().match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!match) return null;
  const desired = {
    y: Number(match[1]), m: Number(match[2]), d: Number(match[3]),
    h: Number(match[4]), min: Number(match[5]), s: Number(match[6])
  };
  let guess = Date.UTC(desired.y, desired.m - 1, desired.d, desired.h, desired.min, desired.s);
  for (let i = 0; i < 3; i++) {
    const parts = Utilities.formatDate(new Date(guess), timeZone, "yyyy-MM-dd HH:mm:ss").match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
    if (!parts) break;
    const actual = Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), Number(parts[4]), Number(parts[5]), Number(parts[6]));
    const wanted = Date.UTC(desired.y, desired.m - 1, desired.d, desired.h, desired.min, desired.s);
    const delta = wanted - actual;
    if (!delta) break;
    guess += delta;
  }
  return guess;
}


function formatEntryExamSolarHijriDate_(dateValue, timeValue) {
  const kabulDate = formatEntryExamInTimeZone_(dateValue, timeValue, "Asia/Kabul", "yyyy-MM-dd");
  const match = (kabulDate || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const solar = gregorianToSolarHijri_(Number(match[1]), Number(match[2]), Number(match[3]));
  const monthNames = ["Hamal", "Sawr", "Jawza", "Saratan", "Asad", "Sunbula", "Mizan", "Aqrab", "Qaws", "Jadi", "Dalwa", "Hut"];
  return `${solar.day} ${monthNames[solar.month - 1]} ${solar.year}`;
}

function toPersianDigits_(value) {
  return String(value == null ? "" : value).replace(/\d/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

function formatAdmissionsGradeDari_(value) {
  const normalized = normalizeEntryExamGrade_(value) || (value || "").toString().trim();
  const match = normalized.match(/(\d{1,2})/);
  return match ? `صنف ${toPersianDigits_(match[1])}` : normalized;
}

function formatEntryExamSolarHijriDateDari_(dateValue, timeValue) {
  const kabulDate = formatEntryExamInTimeZone_(dateValue, timeValue, "Asia/Kabul", "yyyy-MM-dd");
  const match = (kabulDate || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const solar = gregorianToSolarHijri_(Number(match[1]), Number(match[2]), Number(match[3]));
  const monthNames = ["حمل", "ثور", "جوزا", "سرطان", "اسد", "سنبله", "میزان", "عقرب", "قوس", "جدی", "دلو", "حوت"];
  return `${toPersianDigits_(solar.day)} ${monthNames[solar.month - 1]} ${toPersianDigits_(solar.year)}`;
}

function gregorianToSolarHijri_(gy, gm, gd) {
  const gDayOffsets = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy;
  if (gy > 1600) {
    jy = 979;
    gy -= 1600;
  } else {
    jy = 0;
    gy -= 621;
  }

  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 365 * gy
    + Math.floor((gy2 + 3) / 4)
    - Math.floor((gy2 + 99) / 100)
    + Math.floor((gy2 + 399) / 400)
    - 80
    + gd
    + gDayOffsets[gm - 1];

  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;

  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }

  let jm;
  let jd;
  if (days < 186) {
    jm = 1 + Math.floor(days / 31);
    jd = 1 + (days % 31);
  } else {
    jm = 7 + Math.floor((days - 186) / 30);
    jd = 1 + ((days - 186) % 30);
  }
  return { year: jy, month: jm, day: jd };
}

function formatEntryExamDate_(value) {
  const text = (value || "").toString().trim();
  const normalized = normalizeIsoDate_(text);
  if (!normalized) return text;
  const [year, month, day] = normalized.split("-").map(Number);
  return Utilities.formatDate(new Date(year, month - 1, day), ADMISSIONS_SCHEDULING_TIME_ZONE, "MMMM d, yyyy");
}

function formatEntryExamTime_(value) {
  const normalized = normalizeClockTime_(value);
  if (!normalized) return (value || "").toString().trim();
  const [hourText, minute] = normalized.split(":");
  let hour = Number(hourText);
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${minute} ${suffix}`;
}


// ============================================================================
// INTERVIEW + FINAL ENROLLMENT
// ============================================================================

function getInterviewSchemaFast_(ss) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(INTERVIEW_SCHEMA_CACHE_KEY);
  const preparing = Boolean(selectionFenceSnapshot_(ss).state?.claim);
  if (cached === "1" || preparing) {
    // Keep email-template initialization self-healing even when the sheet schema is cached.
    if (!preparing) ensureInterviewEmailTemplates_(ss);
    return {
      applicantsSheet: requireSheet_(ss, SHEETS.APPLICANTS),
      examResultsSheet: requireSheet_(ss, SHEETS.EXAM_RESULTS),
      interviewGroupsSheet: requireSheet_(ss, SHEETS.INTERVIEW_GROUPS),
      interviewRecordsSheet: requireSheet_(ss, SHEETS.INTERVIEW_RECORDS),
      interviewSelectionDrawsSheet: requireSheet_(ss, SHEETS.INTERVIEW_SELECTION_DRAWS),
      interviewSelectionResultsSheet: requireSheet_(ss, SHEETS.INTERVIEW_SELECTION_RESULTS),
      cohortsSheet: requireSheet_(ss, SHEETS.COHORTS),
      waitingListSheet: requireSheet_(ss, SHEETS.WAITING_LIST)
    };
  }
  const schema = ensureInterviewSchema_(ss);
  try { cache.put(INTERVIEW_SCHEMA_CACHE_KEY, "1", CACHE_TTL_SECONDS); } catch (_) {}
  return schema;
}

function ensureInterviewSchema_(ss) {
  return selectionFenceMaintenance_(ss, () => {
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  ensureHeadersOnSheet_(applicantsSheet, [
    "Admissions Cycle",
    "Interview Selection Status",
    "Interview Selection Method",
    "Interview Selection Draw ID",
    "Interview Selection Rank",
    "Interview Selection Lottery Order",
    "Interview Selection At",
    "Interview Group",
    "Interview Result",
    "Interview Participation",
    "Interview Participation Reason",
    "Interview Participation Updated At",
    "Interview Participation Updated By",
    "Interview Invitation Sent At",
    "Interview Invitation Group",
    "Enrollment Cohort",
    "Enrollment Cohort ID",
    "Code of Conduct Sent At",
    "Code of Conduct Accepted At",
    "Code of Conduct File ID Sent",
    "Moodle Exported At",
    "Moodle Exported Cohort ID",
    "Enrollment Completed At",
    "Final Decision",
    "Waitlist Type",
    "Waitlist Status",
    "Waitlist Position",
    "Waitlist Source ID",
    "Waitlist Entered At",
    "Waitlist Email Sent At",
    "Waitlist Promoted At",
    "Waitlist Exit At",
    "Waitlist Exit Reason",
    "Enrollment Seat Status",
    "Enrollment Seat Occupied At",
    "Enrollment Seat Released At",
    "Enrollment Seat Release Reason"
  ]);

  const interviewGroupsSheet = ensureSheetWithHeaders_(ss, SHEETS.INTERVIEW_GROUPS, [
    "Interview Group ID",
    "Group Name",
    "Grade",
    "Interview Date",
    "Start Time",
    "End Time",
    "Meet Link",
    "Calendar Event ID",
    "Calendar Event Link",
    "Capacity",
    "Assigned Interviewer",
    "Assigned Interviewers",
    "Interview Started At",
    "Interview Started By",
    "Active",
    "Notes",
    "Created At",
    "Updated At"
  ]);

  migrateInterviewGroupGrades_(interviewGroupsSheet, applicantsSheet);

  const interviewRecordsSheet = ensureSheetWithHeaders_(ss, SHEETS.INTERVIEW_RECORDS, [
    "Interview Record ID",
    "Applicant ID",
    "Interview Group ID",
    "Attendance",
    "Interview Result",
    "Score",
    "Interviewer Notes",
    "Follow-up Required",
    "Entered By",
    "Entered At",
    "Updated At"
  ]);

  const interviewSelectionDrawHeaders = [
    "Draw ID",
    "Draw Seed",
    "Grade",
    "Round",
    "Enrollment Target",
    "Occupied Seats At Draw",
    "Remaining Seats At Draw",
    "Direct Percent",
    "Lottery Overbook Percent",
    "Selection Rule Version",
    "Interview Invite Buffer Percent",
    "Interview Invite Target",
    "Total Invite Percent",
    "Eligible Count",
    "Direct Count",
    "Lottery Selected Count",
    "Reserve Count",
    "Status",
    "Created By",
    "Created At",
    "Finalized At",
    "Reset By",
    "Reset At",
    "Notes",
    "Updated At"
  ];

  // V11 migration: an earlier schema migration could append a managed header
  // twice when the sheet-header cache was stale. Repair that safely before the
  // normal header validator runs, then ensure all required columns exist.
  const existingInterviewSelectionDrawsSheet = ss.getSheetByName(SHEETS.INTERVIEW_SELECTION_DRAWS);
  if (existingInterviewSelectionDrawsSheet) {
    repairDuplicateManagedHeaders_(existingInterviewSelectionDrawsSheet, interviewSelectionDrawHeaders);
  }
  const interviewSelectionDrawsSheet = ensureSheetWithHeaders_(
    ss,
    SHEETS.INTERVIEW_SELECTION_DRAWS,
    interviewSelectionDrawHeaders
  );

  const interviewSelectionResultsSheet = ensureSheetWithHeaders_(ss, SHEETS.INTERVIEW_SELECTION_RESULTS, [
    "Selection Result ID",
    "Draw ID",
    "Applicant ID",
    "Grade",
    "Exam Score",
    "Rank",
    "Selection Method",
    "Selection Status",
    "Lottery Order",
    "Created At",
    "Promoted At",
    "Updated At"
  ]);

  const cohortsSheet = ensureSheetWithHeaders_(ss, SHEETS.COHORTS, [
    "Cohort ID",
    "Cohort Name",
    "Grade",
    "Moodle Cohort ID",
    "Capacity",
    "Active",
    "Notes",
    "Created At",
    "Updated At"
  ]);

  const waitingListSheet = ensureSheetWithHeaders_(ss, SHEETS.WAITING_LIST, [
    "Waitlist Record ID",
    "Applicant ID",
    "Waitlist Type",
    "Grade",
    "Position",
    "Source ID",
    "Status",
    "Entered At",
    "Email Sent At",
    "Promoted At",
    "Exited At",
    "Exit Reason",
    "Updated At"
  ]);

  ensureInterviewEmailTemplates_(ss);
  return { applicantsSheet, examResultsSheet: requireSheet_(ss, SHEETS.EXAM_RESULTS), interviewGroupsSheet, interviewRecordsSheet, interviewSelectionDrawsSheet, interviewSelectionResultsSheet, cohortsSheet, waitingListSheet };
  });
}

function ensureInterviewEmailTemplates_(ss) {
  const sheet = requireSheet_(ss, SHEETS.EMAIL_TEMPLATES);
  const defaults = [
    {
      id: "TPL-INTERVIEW",
      name: "Interview Invitation",
      type: "INTERVIEW",
      subject: "DD Classroom Interview Invitation – {{afghanistanDate}}",
      body: [
        "<p>Dear {{name}},</p>",
        "<p>You have been invited to a DD Classroom admissions interview.</p>",
        "<p><strong>Interview group:</strong> {{interviewGroup}}</p>",
        "<p><strong>Date (Afghanistan):</strong> {{afghanistanDate}}<br>",
        "<strong>Hijri Shamsi:</strong> {{afghanistanSolarHijriDate}}<br>",
        "<strong>Time (Afghanistan):</strong> {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>",
        "<p><strong>Google Meet:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>",
        "<p>Please join the meeting on time and use your full name when joining.</p>",
        "<p>Thank you,<br>DD Classroom Admissions Team</p>"
      ].join("")
    },
    {
      id: "TPL-CODE-OF-CONDUCT",
      name: "Code of Conduct",
      type: "CODE_OF_CONDUCT",
      subject: "DD Classroom Code of Conduct – {{cohortName}}",
      body: [
        "<p>Dear {{name}},</p>",
        "<p>Congratulations on progressing to final enrollment for DD Classroom.</p>",
        "<p>Your assigned cohort is <strong>{{cohortName}}</strong>.</p>",
        "<p>The DD Classroom Code of Conduct is attached to this email.</p>",
        "<p>Please read the attached document carefully and keep this email for your records.</p>",
        "<p>Thank you,<br>DD Classroom Admissions Team</p>"
      ].join("")
    },
    {
      id: "TPL-WAITLIST-INTERVIEW",
      name: "Interview Waiting List",
      type: "WAITLIST_INTERVIEW",
      subject: "DD Classroom Admissions – Interview Waiting List",
      body: [
        "<p>Dear {{name}},</p>",
        "<p>You have successfully passed the DD Classroom Entry Exam.</p>",
        "<p>Because the number of applicants is higher than the number of available Interview places, your application has been placed on the <strong>Interview Waiting List</strong> for {{grade}}.</p>",
        "<p>If an Interview place becomes available, the admissions team will contact you with the next steps.</p>",
        "<p>Please keep an eye on your email. Being placed on the waiting list does not guarantee an Interview place.</p>",
        "<p>Thank you,<br>DD Classroom Admissions Team</p>"
      ].join("")
    },
    {
      id: "TPL-WAITLIST-ENROLLMENT",
      name: "Enrollment Waiting List",
      type: "WAITLIST_ENROLLMENT",
      subject: "DD Classroom Admissions – Enrollment Waiting List",
      body: [
        "<p>Dear {{name}},</p>",
        "<p>You have successfully passed the DD Classroom admissions Interview.</p>",
        "<p>All currently available enrollment seats for {{grade}} are occupied, so your application has been placed on the <strong>Enrollment Waiting List</strong>.</p>",
        "<p>If a seat becomes available because another selected student withdraws, declines, or leaves, the admissions team may contact you to continue the enrollment process.</p>",
        "<p>Please keep an eye on your email. Being placed on the waiting list does not guarantee enrollment.</p>",
        "<p>Thank you,<br>DD Classroom Admissions Team</p>"
      ].join("")
    }
  ];

  const h = getSheetHeaderMap_(sheet);
  const idIndex = requireHeaderIndex_(h, "Template ID");
  const ids = sheet.getLastRow() >= 2
    ? sheet.getRange(2, idIndex + 1, sheet.getLastRow() - 1, 1).getDisplayValues().flat()
    : [];
  let changed = false;
  defaults.forEach(t => {
    const offset = ids.findIndex(value => (value || "").toString().trim() === t.id);
    if (offset >= 0) {
      // Upgrade the original system-generated Code of Conduct link template to
      // the attachment wording without overwriting a genuinely customized template.
      if (t.id === "TPL-CODE-OF-CONDUCT") {
        const rowNumber = offset + 2;
        const existing = getRowObject_(sheet, rowNumber);
        const existingBody = (existing["Body"] || "").toString().trim();
        if (existingBody.includes("{{codeOfConductUrl}}") && existingBody.includes("Open Code of Conduct")) {
          updateRowFields_(sheet, rowNumber, { "Body": t.body, "Updated At": new Date() });
          changed = true;
        }
      }
      return;
    }
    appendRecordByHeaders_(sheet, {
      "Template ID": t.id,
      "Template Name": t.name,
      "Email Type": t.type,
      "Subject": t.subject,
      "Body": t.body,
      "Active": "YES",
      "Updated At": new Date()
    });
    changed = true;
  });
  if (changed) CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
}

/**
 * Interview group staffing (Release B): legacy groups store one interviewer in
 * "Assigned Interviewer". New groups also store a JSON array in
 * "Assigned Interviewers". Keep the old single-email field for compatibility
 * with historical records and integrations, but use the array for permissions.
 */
function normalizeInterviewGroupInterviewers_(interviewers, legacyInterviewer) {
  let raw = interviewers;
  if (typeof raw === "string") {
    const value = raw.trim();
    if (value.startsWith("[")) {
      try { raw = JSON.parse(value); }
      catch (_) { raw = []; }
    } else {
      // A single plain email is tolerated as a backward-compatible input.
      raw = value ? [value] : [];
    }
  }
  if (!Array.isArray(raw)) raw = [];
  const emails = [];
  const seen = new Set();
  raw.concat(legacyInterviewer ? [legacyInterviewer] : []).forEach(item => {
    const email = normalizeEmail_(item);
    if (!email || seen.has(email)) return;
    seen.add(email);
    emails.push(email);
  });
  return emails;
}

function getAssignedInterviewersForGroup_(group) {
  if (!group) return [];
  return normalizeInterviewGroupInterviewers_(group.assignedInterviewers, group.assignedInterviewer);
}

function isAssignedInterviewerForGroup_(group, email) {
  const normalized = normalizeEmail_(email);
  return Boolean(normalized && getAssignedInterviewersForGroup_(group).includes(normalized));
}

function sameInterviewerSet_(a, b) {
  const sorted = arr => [...new Set(arr)].sort().join("\n");
  return sorted(a) === sorted(b);
}

function getInterviewGroupMap_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const h = getSheetHeaderMap_(sheet);
  const range = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length);
  const rows = range.getValues();
  const display = range.getDisplayValues();
  const idx = name => requireHeaderIndex_(h, name);
  rows.forEach((row, i) => {
    const groupId = (row[idx("Interview Group ID")] || "").toString().trim();
    if (!groupId) return;
    const legacyInterviewer = normalizeEmail_(row[idx("Assigned Interviewer")]);
    // Older deployments may have populated the schema cache before this
    // column was introduced. They still load as single-interviewer groups.
    const groupInterviewersIndex = h.map["Assigned Interviewers"];
    const assignedInterviewers = normalizeInterviewGroupInterviewers_(
      groupInterviewersIndex === undefined ? [] : row[groupInterviewersIndex],
      legacyInterviewer
    );
    map[groupId] = {
      groupId,
      groupName: (row[idx("Group Name")] || "").toString().trim(),
      grade: normalizeEntryExamGrade_(row[idx("Grade")]) || (row[idx("Grade")] || "").toString().trim(),
      interviewDate: normalizeIsoDate_(row[idx("Interview Date")]) || (row[idx("Interview Date")] || "").toString().trim(),
      startTime: normalizeClockTime_(display[i][idx("Start Time")]) || normalizeClockTime_(row[idx("Start Time")]) || "",
      endTime: normalizeClockTime_(display[i][idx("End Time")]) || normalizeClockTime_(row[idx("End Time")]) || "",
      meetLink: (row[idx("Meet Link")] || "").toString().trim(),
      calendarEventId: (row[idx("Calendar Event ID")] || "").toString().trim(),
      calendarEventLink: (row[idx("Calendar Event Link")] || "").toString().trim(),
      capacity: Math.max(0, Number(row[idx("Capacity")]) || 0),
      assignedInterviewer: legacyInterviewer || assignedInterviewers[0] || "",
      assignedInterviewers,
      interviewStartedAt: formatDateForWeb_(row[idx("Interview Started At")]),
      interviewStartedAtMillis: row[idx("Interview Started At")] instanceof Date ? row[idx("Interview Started At")].getTime() : 0,
      interviewStartedBy: normalizeEmail_(row[idx("Interview Started By")]),
      active: normalizeUpper_(row[idx("Active")]) || "YES",
      notes: (row[idx("Notes")] || "").toString().trim()
    };
  });
  return map;
}

function getInterviewGroupAssignedGrades_(applicantsSheet, groupId) {
  const id = (groupId || "").toString().trim();
  if (!id || !applicantsSheet || applicantsSheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(applicantsSheet);
  const count = applicantsSheet.getLastRow() - 1;
  const groupIndex = requireHeaderIndex_(h, "Interview Group");
  const entryIndex = requireHeaderIndex_(h, "Entry Exam Grade");
  const appliedIndex = requireHeaderIndex_(h, "Applied Grade");
  const groups = applicantsSheet.getRange(2, groupIndex + 1, count, 1).getDisplayValues().flat();
  const entryGrades = applicantsSheet.getRange(2, entryIndex + 1, count, 1).getDisplayValues().flat();
  const appliedGrades = applicantsSheet.getRange(2, appliedIndex + 1, count, 1).getDisplayValues().flat();
  const grades = new Set();
  for (let i = 0; i < count; i++) {
    if ((groups[i] || "").toString().trim() !== id) continue;
    const grade = normalizeEntryExamGrade_(entryGrades[i]) || normalizeEntryExamGrade_(appliedGrades[i]);
    if (grade) grades.add(grade);
  }
  return [...grades];
}

function migrateInterviewGroupGrades_(interviewGroupsSheet, applicantsSheet) {
  if (!interviewGroupsSheet || interviewGroupsSheet.getLastRow() < 2) return 0;
  const h = getSheetHeaderMap_(interviewGroupsSheet);
  const rows = interviewGroupsSheet.getRange(2, 1, interviewGroupsSheet.getLastRow() - 1, h.headers.length).getValues();
  const idIndex = requireHeaderIndex_(h, "Interview Group ID");
  const gradeIndex = requireHeaderIndex_(h, "Grade");
  let migrated = 0;
  rows.forEach((row, index) => {
    const groupId = (row[idIndex] || "").toString().trim();
    if (!groupId || normalizeEntryExamGrade_(row[gradeIndex])) return;
    const grades = getInterviewGroupAssignedGrades_(applicantsSheet, groupId);
    if (grades.length !== 1) return;
    updateRowFields_(interviewGroupsSheet, index + 2, { "Grade":grades[0], "Updated At":new Date() });
    migrated++;
  });
  return migrated;
}

function validateInterviewApplicantMatchesGroupGrade_(applicant, group, applicantId) {
  if (!group || !group.grade) throw new Error("This interview group does not have a Grade. Edit the group and select its grade before assigning or inviting applicants.");
  const applicantGrade = getApplicantAdmissionsGrade_(applicant);
  if (!applicantGrade) throw new Error(`${applicantId || applicant["Applicant ID"] || "Applicant"} does not have a valid admissions grade.`);
  if (applicantGrade !== group.grade) {
    throw new Error(`${applicantId || applicant["Applicant ID"] || "Applicant"} is ${applicantGrade} and cannot be assigned to ${group.groupName}, which is a ${group.grade} interview group.`);
  }
  return applicantGrade;
}

function getInterviewGroupRecordById_(sheet, groupId) {
  return getInterviewGroupMap_(sheet)[(groupId || "").toString().trim()] || null;
}
function getInterviewGroupStartMillis_(group) {
  if (!group) return null;
  const dateText = normalizeIsoDate_(group.interviewDate);
  const timeText = normalizeClockTime_(group.startTime);
  if (!dateText || !timeText) return null;
  return parseDateTimeInTimeZone_(`${dateText} ${timeText}:00`, ADMISSIONS_SCHEDULING_TIME_ZONE);
}

function hasInterviewGroupStarted_(group, nowMillis) {
  const startsAtMillis = getInterviewGroupStartMillis_(group);
  if (!startsAtMillis) return false;
  const now = Number.isFinite(nowMillis) ? nowMillis : Date.now();
  return now >= startsAtMillis;
}

function interviewGroupHasRecords_(recordsSheet, groupId) {
  const id = (groupId || "").toString().trim();
  if (!id || !recordsSheet || recordsSheet.getLastRow() < 2) return false;
  const h = getSheetHeaderMap_(recordsSheet);
  const gi = requireHeaderIndex_(h, "Interview Group ID");
  return recordsSheet.getRange(2, gi + 1, recordsSheet.getLastRow() - 1, 1)
    .getDisplayValues().flat().some(value => (value || "").toString().trim() === id);
}

function getInterviewGroupSessionState_(group, nowMillis, hasInterviewRecords) {
  if (!group) return { assignmentOpen:false, sessionStatus:"UNAVAILABLE", startsAtMillis:null, started:false, manuallyStarted:false };
  const startsAtMillis = getInterviewGroupStartMillis_(group);
  const explicitStartedAtMillis = Number(group.interviewStartedAtMillis || 0) || 0;
  const manuallyStarted = explicitStartedAtMillis > 0;
  const started = manuallyStarted || Boolean(hasInterviewRecords) || hasInterviewGroupStarted_(group, nowMillis);
  const active = normalizeUpper_(group.active) === "YES";
  if (!startsAtMillis && !hasInterviewRecords && !manuallyStarted) return { assignmentOpen:false, sessionStatus:active ? "UNSCHEDULED" : "INACTIVE", startsAtMillis:null, started:false, manuallyStarted:false };
  if (!active) return { assignmentOpen:false, sessionStatus:started ? "INACTIVE_STARTED" : "INACTIVE", startsAtMillis, started, manuallyStarted, explicitStartedAtMillis };
  if (started) return { assignmentOpen:false, sessionStatus:"STARTED", startsAtMillis, started:true, manuallyStarted, explicitStartedAtMillis };
  return { assignmentOpen:true, sessionStatus:"UPCOMING", startsAtMillis, started:false, manuallyStarted:false, explicitStartedAtMillis:0 };
}

function addInterviewHistoricalMembershipFromAudit_(auditSheet, membershipMap) {
  if (!auditSheet || auditSheet.getLastRow() < 2) return;
  const h = getSheetHeaderMap_(auditSheet);
  const count = auditSheet.getLastRow() - 1;
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const actioni = requireHeaderIndex_(h, "Action");
  const newi = requireHeaderIndex_(h, "New Value");

  // Only three audit columns are needed here. Avoid materializing every audit
  // detail column on operational page loads.
  const applicantIds = auditSheet.getRange(2, ai + 1, count, 1).getDisplayValues().flat();
  const actions = auditSheet.getRange(2, actioni + 1, count, 1).getDisplayValues().flat();
  const newValues = auditSheet.getRange(2, newi + 1, count, 1).getDisplayValues().flat();

  for (let i = 0; i < count; i++) {
    const applicantId = (applicantIds[i] || "").toString().trim();
    if (!applicantId) continue;
    const action = normalizeUpper_(actions[i]);
    if (!["INTERVIEW_INVITATION_SENT", "INTERVIEW_INVITATION_RESENT"].includes(action)) continue;
    const groupId = (newValues[i] || "").toString().trim();
    if (!groupId || !membershipMap[groupId]) continue;
    membershipMap[groupId].add(applicantId);
  }
}

function getInterviewGroupHistoricalMemberIds_(ss, schema, groupId) {
  const id = (groupId || "").toString().trim();
  const members = new Set();
  if (!id) return members;

  const applicantsSheet = schema.applicantsSheet;
  if (applicantsSheet && applicantsSheet.getLastRow() >= 2) {
    const h = getSheetHeaderMap_(applicantsSheet);
    const count = applicantsSheet.getLastRow() - 1;
    const ai = requireHeaderIndex_(h, "Applicant ID");
    const gi = requireHeaderIndex_(h, "Interview Group");
    const applicantIds = applicantsSheet.getRange(2, ai + 1, count, 1).getDisplayValues().flat();
    const groupIds = applicantsSheet.getRange(2, gi + 1, count, 1).getDisplayValues().flat();
    for (let i = 0; i < count; i++) {
      if ((groupIds[i] || "").toString().trim() !== id) continue;
      const applicantId = (applicantIds[i] || "").toString().trim();
      if (applicantId) members.add(applicantId);
    }
  }

  const recordsSheet = schema.interviewRecordsSheet;
  if (recordsSheet && recordsSheet.getLastRow() >= 2) {
    const h = getSheetHeaderMap_(recordsSheet);
    const count = recordsSheet.getLastRow() - 1;
    const ai = requireHeaderIndex_(h, "Applicant ID");
    const gi = requireHeaderIndex_(h, "Interview Group ID");
    const applicantIds = recordsSheet.getRange(2, ai + 1, count, 1).getDisplayValues().flat();
    const groupIds = recordsSheet.getRange(2, gi + 1, count, 1).getDisplayValues().flat();
    for (let i = 0; i < count; i++) {
      if ((groupIds[i] || "").toString().trim() !== id) continue;
      const applicantId = (applicantIds[i] || "").toString().trim();
      if (applicantId) members.add(applicantId);
    }
  }

  const auditSheet = ss.getSheetByName(SHEETS.AUDIT_LOG);
  if (auditSheet && auditSheet.getLastRow() >= 2) {
    const h = getSheetHeaderMap_(auditSheet);
    const count = auditSheet.getLastRow() - 1;
    const ai = requireHeaderIndex_(h, "Applicant ID");
    const actioni = requireHeaderIndex_(h, "Action");
    const newi = requireHeaderIndex_(h, "New Value");
    const applicantIds = auditSheet.getRange(2, ai + 1, count, 1).getDisplayValues().flat();
    const actions = auditSheet.getRange(2, actioni + 1, count, 1).getDisplayValues().flat();
    const newValues = auditSheet.getRange(2, newi + 1, count, 1).getDisplayValues().flat();
    for (let i = 0; i < count; i++) {
      const action = normalizeUpper_(actions[i]);
      if (!["INTERVIEW_INVITATION_SENT", "INTERVIEW_INVITATION_RESENT"].includes(action)) continue;
      if ((newValues[i] || "").toString().trim() !== id) continue;
      const applicantId = (applicantIds[i] || "").toString().trim();
      if (applicantId) members.add(applicantId);
    }
  }
  return members;
}

function getInterviewGroupHistoricalAssignedGrades_(ss, schema, groupId) {
  const memberIds = getInterviewGroupHistoricalMemberIds_(ss, schema, groupId);
  if (!memberIds.size || !schema.applicantsSheet || schema.applicantsSheet.getLastRow() < 2) return [];
  const slice = getApplicantRowsByIds_(schema.applicantsSheet, [...memberIds]);
  const h = slice.headerInfo;
  const grades = new Set();
  slice.rows.forEach(entry => {
    const applicant = rowToObject_(h.headers, entry.values);
    const grade = getApplicantAdmissionsGrade_(applicant);
    if (grade) grades.add(grade);
  });
  return [...grades];
}

function getInterviewGroupMemberDetails(groupId) {
  requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Interview Group ID is required.");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getInterviewSchemaFast_(ss);
  const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
  if (!group) throw new Error("Interview group could not be found.");

  const historicalIds = getInterviewGroupHistoricalMemberIds_(ss, schema, id);
  const recordMap = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  const groupMap = getInterviewGroupMap_(schema.interviewGroupsSheet);
  const currentMembers = [];
  const pastMembers = [];

  if (schema.applicantsSheet.getLastRow() >= 2 && historicalIds.size) {
    const memberSlice = getApplicantRowsByIds_(schema.applicantsSheet, [...historicalIds]);
    const h = memberSlice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    memberSlice.rows.forEach(entry => {
      const row = entry.values;
      const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId || !historicalIds.has(applicantId)) return;
      const currentGroupId = (row[idx("Interview Group")] || "").toString().trim();
      const currentStage = normalizeWorkflowStage_(row[idx("Current Stage")]);
      const record = recordMap[`${applicantId}|${id}`] || null;
      const stillInThisGroup = currentGroupId === id;
      const member = {
        applicantId,
        fullName: row[idx("Full Name")] || "",
        email: row[idx("Email")] || "",
        grade: normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) || normalizeEntryExamGrade_(row[idx("Applied Grade")]) || "",
        currentStage,
        currentGroupId,
        currentGroupName: currentGroupId && groupMap[currentGroupId] ? groupMap[currentGroupId].groupName : "",
        interviewResult: record ? record.result : (stillInThisGroup ? (normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING) : ""),
        attendance: record ? record.attendance : "",
        score: record ? record.score : "",
        followUpRequired: record ? record.followUpRequired : "NO",
        enteredAt: record ? record.enteredAt : "",
        notes: record ? record.notes : ""
      };
      if (currentStage === STAGES.INTERVIEW && currentGroupId === id) currentMembers.push(member);
      else pastMembers.push(member);
    });
  }

  currentMembers.sort((a,b) => a.applicantId.localeCompare(b.applicantId));
  pastMembers.sort((a,b) => a.applicantId.localeCompare(b.applicantId));
  const hasRecords = [...historicalIds].some(applicantId => !!recordMap[`${applicantId}|${id}`]);
  const state = getInterviewGroupSessionState_(group, undefined, hasRecords);
  return {
    group: Object.assign({}, group, {
      assignmentOpen: state.assignmentOpen,
      sessionStatus: state.sessionStatus,
      historicalAssignedCount: historicalIds.size,
      currentMemberCount: currentMembers.length,
      pastMemberCount: pastMembers.length,
      remainingCapacity: state.assignmentOpen ? Math.max(0, Number(group.capacity || 0) - currentMembers.length) : 0
    }),
    currentMembers,
    pastMembers
  };
  });
}

function getInterviewInvitationArchiveMap_(auditSheet) {
  const map = {};
  if (!auditSheet || auditSheet.getLastRow() < 2) return map;
  const h = getSheetHeaderMap_(auditSheet);
  const rows = auditSheet.getRange(2, 1, auditSheet.getLastRow() - 1, h.headers.length).getValues();
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const actioni = requireHeaderIndex_(h, "Action");
  const newi = requireHeaderIndex_(h, "New Value");
  const ti = requireHeaderIndex_(h, "Timestamp");
  rows.forEach((row, rowIndex) => {
    const action = normalizeUpper_(row[actioni]);
    if (!["INTERVIEW_INVITATION_SENT", "INTERVIEW_INVITATION_RESENT"].includes(action)) return;
    const applicantId = (row[ai] || "").toString().trim();
    const groupId = (row[newi] || "").toString().trim();
    if (!applicantId || !groupId) return;
    const key = `${applicantId}|${groupId}`;
    const timestamp = toTimestamp_(row[ti]);
    const order = timestamp === null ? rowIndex : timestamp;
    const existing = map[key];
    if (existing && existing._order > order) return;
    map[key] = {
      sentAt: row[ti] ? formatDateForWeb_(row[ti]) : "",
      action,
      _order: order
    };
  });
  Object.keys(map).forEach(key => delete map[key]._order);
  return map;
}

function getInterviewArchiveData() {
  const admin = requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getInterviewSchemaFast_(ss);
  const groupMap = getInterviewGroupMap_(schema.interviewGroupsSheet);
  const groups = Object.values(groupMap);
  const applicantsById = {};
  const currentMemberCounts = {};
  const historicalMemberSets = {};
  groups.forEach(group => {
    currentMemberCounts[group.groupId] = 0;
    historicalMemberSets[group.groupId] = new Set();
  });

  const applicantsSheet = schema.applicantsSheet;
  if (applicantsSheet.getLastRow() >= 2) {
    const archiveSlice = getApplicantRowsByCheapFilter_(
      applicantsSheet,
      ["Interview Group"],
      light => Boolean((light["Interview Group"] || "").toString().trim())
    );
    const h = archiveSlice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    archiveSlice.rows.forEach(entry => {
      const row = entry.values;
      const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId) return;
      const interviewGroupId = (row[idx("Interview Group")] || "").toString().trim();
      const currentStage = normalizeWorkflowStage_(row[idx("Current Stage")]);
      const applicant = {
        applicantId,
        fullName: row[idx("Full Name")] || "",
        email: normalizeEmail_(row[idx("Email")]),
        grade: normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) || normalizeEntryExamGrade_(row[idx("Applied Grade")]) || "",
        currentStage,
        currentGroupId: interviewGroupId,
        currentGroupName: interviewGroupId && groupMap[interviewGroupId] ? groupMap[interviewGroupId].groupName : "",
        interviewResult: normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING,
        interviewParticipation: normalizeUpper_(row[idx("Interview Participation")]) || INTERVIEW_PARTICIPATION.ACTIVE,
        interviewParticipationReason: (row[idx("Interview Participation Reason")] || "").toString().trim(),
        interviewParticipationUpdatedAt: row[idx("Interview Participation Updated At")] ? formatDateForWeb_(row[idx("Interview Participation Updated At")]) : "",
        interviewParticipationUpdatedBy: normalizeEmail_(row[idx("Interview Participation Updated By")]),
        invitationSentAt: row[idx("Interview Invitation Sent At")] ? formatDateForWeb_(row[idx("Interview Invitation Sent At")]) : "",
        invitationGroup: (row[idx("Interview Invitation Group")] || "").toString().trim()
      };
      applicantsById[applicantId] = applicant;
      if (interviewGroupId && historicalMemberSets[interviewGroupId]) {
        historicalMemberSets[interviewGroupId].add(applicantId);
        if (currentStage === STAGES.INTERVIEW) currentMemberCounts[interviewGroupId]++;
      }
    });
  }

  const recordByGroupMap = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  const groupsWithRecords = new Set();
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    if (!groupId) return;
    groupsWithRecords.add(groupId);
    if (historicalMemberSets[groupId] && applicantId) historicalMemberSets[groupId].add(applicantId);
  });

  const auditSheet = ss.getSheetByName(SHEETS.AUDIT_LOG);
  addInterviewHistoricalMembershipFromAudit_(auditSheet, historicalMemberSets);
  const invitationMap = getInterviewInvitationArchiveMap_(auditSheet);

  const finalResults = new Set([
    INTERVIEW_RESULTS.PASSED,
    INTERVIEW_RESULTS.DID_NOT_PASS,
    INTERVIEW_RESULTS.ABSENT,
    INTERVIEW_RESULTS.RESCHEDULED
  ]);
  const interviewHistory = [];
  const historyKeys = new Set();

  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    const record = recordByGroupMap[key];
    const result = normalizeUpper_(record && record.result) || INTERVIEW_RESULTS.PENDING;
    const attendance = normalizeUpper_(record && record.attendance) || INTERVIEW_ATTENDANCE.PENDING;
    const attendanceOutcome = attendance === INTERVIEW_ATTENDANCE.ABSENT || attendance === INTERVIEW_ATTENDANCE.RESCHEDULED;
    if (!finalResults.has(result) && !attendanceOutcome) return;
    const applicant = applicantsById[applicantId] || {
      applicantId, fullName:"", email:"", grade:"", currentStage:"", currentGroupId:"", currentGroupName:"", interviewResult:result, invitationSentAt:"", invitationGroup:""
    };
    const group = groupMap[groupId] || null;
    const invitation = invitationMap[key] || null;
    const fallbackInvitation = applicant.invitationGroup === groupId ? applicant.invitationSentAt : "";
    interviewHistory.push({
      applicantId,
      fullName: applicant.fullName || "",
      email: applicant.email || "",
      grade: (group && group.grade) || applicant.grade || "",
      interviewGroupId: groupId,
      interviewGroupName: (group && group.groupName) || groupId,
      interviewDate: (group && group.interviewDate) || "",
      startTime: (group && group.startTime) || "",
      endTime: (group && group.endTime) || "",
      assignedInterviewer: group ? (group.assignedInterviewer || "") : "",
      assignedInterviewers: group ? getAssignedInterviewersForGroup_(group) : [],
      groupActive: group ? (normalizeUpper_(group.active) || "YES") : "NO",
      invitationSentAt: invitation ? invitation.sentAt : (fallbackInvitation || ""),
      historyType: "INTERVIEW_RECORD",
      outcome: result !== INTERVIEW_RESULTS.PENDING ? result : (attendanceOutcome ? attendance : INTERVIEW_RESULTS.PENDING),
      participationStatus: applicant.interviewParticipation || INTERVIEW_PARTICIPATION.ACTIVE,
      attendance,
      result,
      score: record.score,
      notes: record.notes || "",
      followUpRequired: record.followUpRequired === "YES" ? "YES" : "NO",
      enteredBy: record.enteredBy || "",
      enteredAt: record.enteredAt || "",
      currentStage: applicant.currentStage || "",
      currentGroupId: applicant.currentGroupId || "",
      currentGroupName: applicant.currentGroupName || ""
    });
    historyKeys.add(key);
  });

  // Backward compatibility for legacy final Interview Result values that predate
  // the Interview Records sheet. Keep them visible when the applicant still has
  // the historical group reference.
  Object.values(applicantsById).forEach(applicant => {
    const groupId = applicant.currentGroupId || "";
    const result = normalizeUpper_(applicant.interviewResult) || INTERVIEW_RESULTS.PENDING;
    const key = `${applicant.applicantId}|${groupId}`;
    if (!groupId || !finalResults.has(result) || historyKeys.has(key)) return;
    const group = groupMap[groupId] || null;
    const invitation = invitationMap[key] || null;
    interviewHistory.push({
      applicantId: applicant.applicantId,
      fullName: applicant.fullName || "",
      email: applicant.email || "",
      grade: (group && group.grade) || applicant.grade || "",
      interviewGroupId: groupId,
      interviewGroupName: (group && group.groupName) || groupId,
      interviewDate: (group && group.interviewDate) || "",
      startTime: (group && group.startTime) || "",
      endTime: (group && group.endTime) || "",
      assignedInterviewer: group ? (group.assignedInterviewer || "") : "",
      assignedInterviewers: group ? getAssignedInterviewersForGroup_(group) : [],
      groupActive: group ? (normalizeUpper_(group.active) || "YES") : "NO",
      invitationSentAt: invitation ? invitation.sentAt : (applicant.invitationGroup === groupId ? applicant.invitationSentAt : ""),
      historyType: "INTERVIEW_RECORD",
      outcome: result,
      participationStatus: applicant.interviewParticipation || INTERVIEW_PARTICIPATION.ACTIVE,
      attendance: result === INTERVIEW_RESULTS.ABSENT ? INTERVIEW_ATTENDANCE.ABSENT : (result === INTERVIEW_RESULTS.RESCHEDULED ? INTERVIEW_ATTENDANCE.RESCHEDULED : INTERVIEW_ATTENDANCE.PRESENT),
      result,
      score: "",
      notes: "",
      followUpRequired: "NO",
      enteredBy: "",
      enteredAt: "",
      currentStage: applicant.currentStage || "",
      currentGroupId: applicant.currentGroupId || "",
      currentGroupName: applicant.currentGroupName || ""
    });
  });

  // Participation closure is a lifecycle outcome, not a committee Interview result.
  Object.values(applicantsById).forEach(applicant => {
    const participation = normalizeUpper_(applicant.interviewParticipation) || INTERVIEW_PARTICIPATION.ACTIVE;
    if (participation === INTERVIEW_PARTICIPATION.ACTIVE) return;
    const legacyClosureReason = participation === INTERVIEW_PARTICIPATION.DECLINED
      ? "Declined interview"
      : participation === INTERVIEW_PARTICIPATION.WITHDRAWN
        ? "No longer interested"
        : participation === INTERVIEW_PARTICIPATION.NO_SHOW_CLOSED
          ? "Repeated absence / no response"
          : "Closed";
    const closureReason = applicant.interviewParticipationReason || legacyClosureReason;

    const groupId = applicant.currentGroupId || "";
    const group = groupId ? (groupMap[groupId] || null) : null;
    const key = groupId ? `${applicant.applicantId}|${groupId}` : "";
    const record = key ? (recordByGroupMap[key] || null) : null;
    const invitation = key ? (invitationMap[key] || null) : null;

    interviewHistory.push({
      applicantId: applicant.applicantId,
      fullName: applicant.fullName || "",
      email: applicant.email || "",
      grade: (group && group.grade) || applicant.grade || "",
      interviewGroupId: groupId,
      interviewGroupName: (group && group.groupName) || groupId || "Not assigned",
      interviewDate: (group && group.interviewDate) || "",
      startTime: (group && group.startTime) || "",
      endTime: (group && group.endTime) || "",
      assignedInterviewer: group ? (group.assignedInterviewer || "") : "",
      assignedInterviewers: group ? getAssignedInterviewersForGroup_(group) : [],
      groupActive: group ? (normalizeUpper_(group.active) || "YES") : "NO",
      invitationSentAt: invitation ? invitation.sentAt : (applicant.invitationGroup === groupId ? applicant.invitationSentAt : ""),
      historyType: "PARTICIPATION",
      outcome: INTERVIEW_PARTICIPATION.CLOSED,
      participationStatus: INTERVIEW_PARTICIPATION.CLOSED,
      attendance: record ? (normalizeUpper_(record.attendance) || INTERVIEW_ATTENDANCE.PENDING) : INTERVIEW_ATTENDANCE.PENDING,
      result: "",
      score: record ? record.score : "",
      notes: closureReason,
      followUpRequired: "NO",
      enteredBy: applicant.interviewParticipationUpdatedBy || "",
      enteredAt: applicant.interviewParticipationUpdatedAt || "",
      currentStage: applicant.currentStage || "",
      currentGroupId: applicant.currentGroupId || "",
      currentGroupName: applicant.currentGroupName || ""
    });
  });

  interviewHistory.sort((a, b) => {
    const dateCompare = (b.interviewDate || "").localeCompare(a.interviewDate || "");
    if (dateCompare) return dateCompare;
    const groupCompare = (a.interviewGroupName || "").localeCompare(b.interviewGroupName || "", undefined, { sensitivity:"base" });
    if (groupCompare) return groupCompare;
    return (a.applicantId || "").localeCompare(b.applicantId || "");
  });

  const resultSummaryByGroup = {};
  interviewHistory.forEach(item => {
    if (item.historyType === "PARTICIPATION" || !item.interviewGroupId) return;
    if (!resultSummaryByGroup[item.interviewGroupId]) resultSummaryByGroup[item.interviewGroupId] = { total:0, passed:0, didNotPass:0, absent:0, rescheduled:0 };
    const summary = resultSummaryByGroup[item.interviewGroupId];
    const outcome = normalizeUpper_(item.outcome || item.result);
    summary.total++;
    if (outcome === INTERVIEW_RESULTS.PASSED) summary.passed++;
    else if (outcome === INTERVIEW_RESULTS.DID_NOT_PASS) summary.didNotPass++;
    else if (outcome === INTERVIEW_ATTENDANCE.ABSENT) summary.absent++;
    else if (outcome === INTERVIEW_ATTENDANCE.RESCHEDULED) summary.rescheduled++;
  });

  groups.forEach(group => {
    const historicalCount = historicalMemberSets[group.groupId] ? historicalMemberSets[group.groupId].size : 0;
    const currentCount = currentMemberCounts[group.groupId] || 0;
    group.historicalAssignedCount = historicalCount;
    group.currentMemberCount = currentCount;
    group.pastMemberCount = Math.max(0, historicalCount - currentCount);
    group.overCapacityBy = Math.max(0, historicalCount - Number(group.capacity || 0));
    group.resultSummary = resultSummaryByGroup[group.groupId] || { total:0, passed:0, didNotPass:0, absent:0, rescheduled:0 };
    const state = getInterviewGroupSessionState_(group, undefined, groupsWithRecords.has(group.groupId));
    group.assignmentOpen = state.assignmentOpen;
    group.sessionStatus = state.sessionStatus;
    group.remainingCapacity = state.assignmentOpen ? Math.max(0, Number(group.capacity || 0) - currentCount) : 0;
  });
  groups.sort((a, b) => {
    const dateCompare = (b.interviewDate || "").localeCompare(a.interviewDate || "");
    if (dateCompare) return dateCompare;
    return (a.groupName || "").localeCompare(b.groupName || "", undefined, { sensitivity:"base" });
  });

  const admissionsConfig = getAdmissionsConfiguration_();
  return {
    currentUser: admin.email,
    activeGrades: admissionsConfig.activeGrades,
    interviewHistory,
    groups
  };
  });
}

function archiveInterviewGroup(groupId) {
  const admin = requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Interview Group ID is required.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    if (!group) throw new Error("Interview group could not be found.");
    if (normalizeUpper_(group.active) === "NO") {
      return { success:true, groupId:id, message:`${group.groupName} is already archived.` };
    }
    const row = findRowByHeaderValue_(schema.interviewGroupsSheet, "Interview Group ID", id);
    if (!row) throw new Error("Interview group could not be found.");
    updateRowFields_(schema.interviewGroupsSheet, row, { "Active":"NO", "Updated At":new Date() });
    const skippedQueuedInvitations = skipPendingWorkflowQueueForGroup_(
      ss,
      "INTERVIEW",
      id,
      "Interview Group was archived before invitation delivery."
    );
    const hasRecords = interviewGroupHasRecords_(schema.interviewRecordsSheet, id);
    const state = getInterviewGroupSessionState_(Object.assign({}, group, { active:"NO" }), undefined, hasRecords);
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_GROUP_ARCHIVED", "YES", "NO", `${group.groupName}; session ${state.sessionStatus}; skipped ${skippedQueuedInvitations} queued invitation(s). Historical members, records, and external Calendar/Meet resources were preserved.`);
    const queueNote = skippedQueuedInvitations ? ` ${skippedQueuedInvitations} queued invitation(s) were cancelled.` : "";
    return { success:true, groupId:id, sessionStatus:state.sessionStatus, skippedQueuedInvitations, message:`${group.groupName} was archived. Historical members and interview records were preserved.${queueNote}` };
  } finally {
    lock.releaseLock();
  }
}

function restoreArchivedInterviewGroup(groupId) {
  const admin = requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Interview Group ID is required.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    if (!group) throw new Error("Interview group could not be found.");
    if (normalizeUpper_(group.active) === "YES") {
      return { success:true, groupId:id, message:`${group.groupName} is already Active.` };
    }
    const row = findRowByHeaderValue_(schema.interviewGroupsSheet, "Interview Group ID", id);
    if (!row) throw new Error("Interview group could not be found.");
    updateRowFields_(schema.interviewGroupsSheet, row, { "Active":"YES", "Updated At":new Date() });
    const hasRecords = interviewGroupHasRecords_(schema.interviewRecordsSheet, id);
    const state = getInterviewGroupSessionState_(Object.assign({}, group, { active:"YES" }), undefined, hasRecords);
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_GROUP_RESTORED", "NO", "YES", `${group.groupName}; session ${state.sessionStatus}.`);
    const message = state.assignmentOpen
      ? `${group.groupName} was restored to Active and is available for eligible assignments.`
      : `${group.groupName} was restored to Active. Its historical session remains closed to new assignments.`;
    const restoredGroup = Object.assign({}, group, {
      active:"YES",
      assignmentOpen:state.assignmentOpen,
      sessionStatus:state.sessionStatus
    });
    return { success:true, groupId:id, assignmentOpen:state.assignmentOpen, sessionStatus:state.sessionStatus, group:restoredGroup, message };
  } finally {
    lock.releaseLock();
  }
}

function getLatestInterviewRecordMap_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;

  const h = getSheetHeaderMap_(sheet);
  const width=h.headers.length-(h.headers[h.headers.length-1]==="Save State"?1:0);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues();
  const idx = name => requireHeaderIndex_(h, name);

  rows.forEach((row, rowIndex) => {
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    if (!applicantId) return;

    const timestamp = toTimestamp_(row[idx("Entered At")]);
    const order = timestamp === null ? rowIndex : timestamp;
    const existing = map[applicantId];
    if (existing && existing._order > order) return;

    map[applicantId] = {
      recordId: (row[idx("Interview Record ID")] || "").toString().trim(),
      groupId: (row[idx("Interview Group ID")] || "").toString().trim(),
      attendance: normalizeUpper_(row[idx("Attendance")]) || INTERVIEW_ATTENDANCE.PENDING,
      result: normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING,
      score: (row[idx("Score")] === "" || row[idx("Score")] == null) ? "" : Number(row[idx("Score")]),
      notes: (row[idx("Interviewer Notes")] || "").toString().trim(),
      followUpRequired: normalizeUpper_(row[idx("Follow-up Required")]) === "YES" ? "YES" : "NO",
      enteredBy: normalizeEmail_(row[idx("Entered By")]),
      enteredAt: formatDateForWeb_(row[idx("Entered At")]),
      _order: order
    };
  });

  Object.keys(map).forEach(key => delete map[key]._order);
  return map;
}

function getLatestInterviewRecordByGroupMap_(sheet, notesHistoryMap) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;

  const h = getSheetHeaderMap_(sheet);
  const width=h.headers.length-(h.headers[h.headers.length-1]==="Save State"?1:0);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues();
  const idx = name => requireHeaderIndex_(h, name);

  rows.forEach((row, rowIndex) => {
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    const groupId = (row[idx("Interview Group ID")] || "").toString().trim();
    if (!applicantId || !groupId) return;

    const key = `${applicantId}|${groupId}`;
    // Reuse the same Interview Records scan to expose each interviewer's
    // original observations. No second full-sheet query is needed.
    if (notesHistoryMap) {
      const noteText = (row[idx("Interviewer Notes")] || "").toString().trim();
      if (noteText) {
        if (!notesHistoryMap[key]) notesHistoryMap[key] = [];
        notesHistoryMap[key].push({
          notes:noteText,
          enteredBy:normalizeEmail_(row[idx("Entered By")]),
          enteredAt:formatDateForWeb_(row[idx("Entered At")]),
          recordId:(row[idx("Interview Record ID")] || "").toString().trim()
        });
      }
    }
    const timestamp = toTimestamp_(row[idx("Entered At")]);
    const order = timestamp === null ? rowIndex : timestamp;
    const existing = map[key];
    if (existing && existing._order > order) return;

    map[key] = {
      recordId: (row[idx("Interview Record ID")] || "").toString().trim(),
      groupId,
      attendance: normalizeUpper_(row[idx("Attendance")]) || INTERVIEW_ATTENDANCE.PENDING,
      result: normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING,
      score: (row[idx("Score")] === "" || row[idx("Score")] == null) ? "" : Number(row[idx("Score")]),
      notes: (row[idx("Interviewer Notes")] || "").toString().trim(),
      followUpRequired: normalizeUpper_(row[idx("Follow-up Required")]) === "YES" ? "YES" : "NO",
      enteredBy: normalizeEmail_(row[idx("Entered By")]),
      enteredAt: formatDateForWeb_(row[idx("Entered At")]),
      _order: order
    };
  });

  Object.keys(map).forEach(key => delete map[key]._order);
  return map;
}

function getCohortMap_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const idx = name => requireHeaderIndex_(h, name);
  rows.forEach(row => {
    const cohortId = (row[idx("Cohort ID")] || "").toString().trim();
    if (!cohortId) return;
    map[cohortId] = {
      cohortId,
      cohortName: (row[idx("Cohort Name")] || "").toString().trim(),
      grade: (row[idx("Grade")] || "").toString().trim(),
      moodleCohortId: (row[idx("Moodle Cohort ID")] || "").toString().trim(),
      capacity: Math.max(0, Number(row[idx("Capacity")]) || 0),
      active: normalizeUpper_(row[idx("Active")]) || "YES",
      notes: (row[idx("Notes")] || "").toString().trim()
    };
  });
  return map;
}

function getWorkflowEmailQueueSummary_(ss, emailType) {
  const type = normalizeUpper_(emailType);
  const summary = { queued:0, processing:0, failed:0, sentToday:0, pending:0, applicantStatus:{}, groupStatus:{} };
  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return summary;
  const h = getSheetHeaderMap_(sheet);
  const count = sheet.getLastRow() - 1;
  const readDisplay = name => sheet.getRange(2, requireHeaderIndex_(h, name) + 1, count, 1).getDisplayValues().flat();
  const applicants = readDisplay("Applicant ID");
  const types = readDisplay("Email Type");
  const groups = readDisplay("Exam Group ID");
  const statuses = readDisplay("Status");
  const sentIndex = requireHeaderIndex_(h, "Sent At");
  const sentValues = sheet.getRange(2, sentIndex + 1, count, 1).getValues().flat();
  const today = Utilities.formatDate(new Date(), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM-dd");
  for (let i = 0; i < count; i++) {
    if (normalizeUpper_(types[i]) !== type) continue;
    const applicantId = (applicants[i] || "").toString().trim();
    const groupId = (groups[i] || "").toString().trim();
    const status = normalizeUpper_(statuses[i]);
    if (!summary.groupStatus[groupId]) summary.groupStatus[groupId] = { queued:0, processing:0, sent:0, failed:0, skipped:0 };
    const g = summary.groupStatus[groupId];
    if (status === EMAIL_QUEUE_STATUSES.QUEUED) { summary.queued++; g.queued++; }
    if (status === EMAIL_QUEUE_STATUSES.PROCESSING) { summary.processing++; g.processing++; }
    if (status === EMAIL_QUEUE_STATUSES.FAILED) { summary.failed++; g.failed++; }
    if (status === EMAIL_QUEUE_STATUSES.SENT) g.sent++;
    if (status === EMAIL_QUEUE_STATUSES.SKIPPED) g.skipped++;
    summary.applicantStatus[applicantId + "|" + groupId] = status;
    const sentAt = sentValues[i];
    if (status === EMAIL_QUEUE_STATUSES.SENT && sentAt) {
      const d = sentAt instanceof Date ? sentAt : new Date(sentAt);
      if (!isNaN(d.getTime()) && Utilities.formatDate(d, ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM-dd") === today) summary.sentToday++;
    }
  }
  summary.pending = summary.queued + summary.processing;
  return summary;
}


/**
 * Lightweight Interview-only dashboard payload.
 *
 * This intentionally excludes Final Enrollment/cohort/seat/Code-of-Conduct data so
 * Interview actions do not pay the cost of rebuilding the entire downstream module.
 */
function getInterviewWorkspaceData() {
  const admin = requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getInterviewSchemaFast_(ss);
  const groupMap = getInterviewGroupMap_(schema.interviewGroupsSheet);
  const recordMap = getLatestInterviewRecordMap_(schema.interviewRecordsSheet);
  const recordByGroupMap = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  const interviewQueue = getWorkflowEmailQueueSummary_(ss, "INTERVIEW");
  const groups = Object.values(groupMap);
  const assignedCounts = {};
  const historicalMemberSets = {};
  groups.forEach(group => {
    assignedCounts[group.groupId] = 0;
    historicalMemberSets[group.groupId] = new Set();
  });

  const applicants = [];
  const sheet = schema.applicantsSheet;
  const slice = getApplicantRowsForStages_(sheet, [STAGES.INTERVIEW]);
  if (slice.rows.length) {
    const h = slice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    slice.rows.forEach(entry => {
      const row = entry.values;
      const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId) return;
      const stage = normalizeWorkflowStage_(row[idx("Current Stage")]);
      const interviewGroupId = (row[idx("Interview Group")] || "").toString().trim();
      const interviewResult = normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING;

      if (interviewGroupId && historicalMemberSets[interviewGroupId]) {
        historicalMemberSets[interviewGroupId].add(applicantId);
      }
      if (interviewGroupId && assignedCounts[interviewGroupId] !== undefined) assignedCounts[interviewGroupId]++;

      const invitationSentAt = formatDateForWeb_(row[idx("Interview Invitation Sent At")]);
      const invitationGroup = (row[idx("Interview Invitation Group")] || "").toString().trim();
      applicants.push({
        row: entry.row,
        applicantId,
        fullName: row[idx("Full Name")] || "",
        email: row[idx("Email")] || "",
        appliedGrade: row[idx("Applied Grade")] || "",
        entryExamGrade: row[idx("Entry Exam Grade")] || "",
        admissionsGrade: normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) || normalizeEntryExamGrade_(row[idx("Applied Grade")]) || "",
        assignedReviewer: normalizeEmail_(row[idx("Assigned Reviewer")]),
        interviewSelectionStatus: normalizeUpper_(row[idx("Interview Selection Status")]) || "",
        interviewSelectionMethod: normalizeUpper_(row[idx("Interview Selection Method")]) || "",
        interviewParticipation: normalizeUpper_(row[idx("Interview Participation")]) || INTERVIEW_PARTICIPATION.ACTIVE,
        interviewParticipationReason: (row[idx("Interview Participation Reason")] || "").toString().trim(),
        currentStage: stage,
        interviewGroupId,
        interviewGroupName: interviewGroupId && groupMap[interviewGroupId] ? groupMap[interviewGroupId].groupName : "",
        interviewResult,
        invitationSentAt,
        invitationGroup,
        invitationCurrent: Boolean(invitationSentAt && invitationGroup === interviewGroupId),
        invitationQueueStatus: interviewGroupId ? (interviewQueue.applicantStatus[applicantId + "|" + interviewGroupId] || "") : "",
        latestInterview: interviewGroupId
          ? (recordByGroupMap[`${applicantId}|${interviewGroupId}`] || null)
          : (recordMap[applicantId] || null)
      });
    });
  }

  const groupsWithInterviewRecords = new Set();
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    if (groupId) groupsWithInterviewRecords.add(groupId);
    if (historicalMemberSets[groupId] && applicantId) historicalMemberSets[groupId].add(applicantId);
  });
  addInterviewHistoricalMembershipFromAudit_(ss.getSheetByName(SHEETS.AUDIT_LOG), historicalMemberSets);

  groups.forEach(group => {
    group.assignedCount = assignedCounts[group.groupId] || 0;
    group.activeAssignedCount = group.assignedCount;
    group.historicalAssignedCount = historicalMemberSets[group.groupId] ? historicalMemberSets[group.groupId].size : 0;
    group.pastMemberCount = Math.max(0, group.historicalAssignedCount - group.activeAssignedCount);
    const session = getInterviewGroupSessionState_(group, undefined, groupsWithInterviewRecords.has(group.groupId));
    group.assignmentOpen = session.assignmentOpen;
    group.sessionStatus = session.sessionStatus;
    group.remainingCapacity = session.assignmentOpen ? Math.max(0, Number(group.capacity || 0) - group.activeAssignedCount) : 0;
    group.emailQueue = interviewQueue.groupStatus[group.groupId] || { queued:0, processing:0, sent:0, failed:0, skipped:0 };
  });

  groups.sort((a,b) => `${a.interviewDate} ${a.startTime} ${a.groupName}`.localeCompare(`${b.interviewDate} ${b.startTime} ${b.groupName}`));
  applicants.sort((a,b) => a.applicantId.localeCompare(b.applicantId));
  const admissionsConfig = getAdmissionsConfiguration_();

  return {
    currentUser: admin.email,
    activeGrades: admissionsConfig.activeGrades,
    admissionsConfig,
    reviewers: getActiveReviewers_(),
    groups,
    applicants,
    stats: {
      interviewTotal: applicants.length,
      interviewUnassigned: applicants.filter(a => !a.interviewGroupId).length,
      interviewInvitationPending: applicants.filter(a => a.interviewGroupId && !a.invitationCurrent).length,
      interviewAwaitingResult: applicants.filter(a => !a.interviewResult || a.interviewResult === INTERVIEW_RESULTS.PENDING || a.interviewResult === INTERVIEW_RESULTS.RESCHEDULED || a.interviewResult === INTERVIEW_RESULTS.ABSENT).length
    }
  };
  });
}

function getInterviewAdminData() {
  const admin = requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getInterviewSchemaFast_(ss);
  const groupMap = getInterviewGroupMap_(schema.interviewGroupsSheet);
  const recordMap = getLatestInterviewRecordMap_(schema.interviewRecordsSheet);
  const recordByGroupMap = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  const cohortMap = getCohortMap_(schema.cohortsSheet);
  const interviewQueue = getWorkflowEmailQueueSummary_(ss, "INTERVIEW");
  const cocQueue = getWorkflowEmailQueueSummary_(ss, "CODE_OF_CONDUCT");
  const groups = Object.values(groupMap);
  const cohorts = Object.values(cohortMap);
  const assignedCounts = {};
  const historicalMemberSets = {};
  const cohortCounts = {};
  groups.forEach(g => {
    assignedCounts[g.groupId] = 0;
    historicalMemberSets[g.groupId] = new Set();
  });
  cohorts.forEach(c => cohortCounts[c.cohortId] = 0);

  const applicants = [];
  const enrollmentApplicants = [];
  const seatOccupiedCounts = {};
  const sheet = schema.applicantsSheet;
  const slice = getApplicantRowsForStages_(sheet, [STAGES.INTERVIEW, STAGES.FINAL_DECISION, STAGES.COMPLETED]);
  if (slice.rows.length) {
    const h = slice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    slice.rows.forEach(entry => {
      const row = entry.values;
      const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId) return;
      const stage = normalizeWorkflowStage_(row[idx("Current Stage")]);
      const interviewGroupId = (row[idx("Interview Group")] || "").toString().trim();
      const interviewResult = normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING;
      const cohortId = (row[idx("Enrollment Cohort ID")] || "").toString().trim();
      const admissionsGrade = normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) || normalizeEntryExamGrade_(row[idx("Applied Grade")]) || "";
      const base = {
        row: entry.row,
        applicantId,
        fullName: row[idx("Full Name")] || "",
        email: row[idx("Email")] || "",
        appliedGrade: row[idx("Applied Grade")] || "",
        entryExamGrade: row[idx("Entry Exam Grade")] || "",
        admissionsGrade,
        assignedReviewer: normalizeEmail_(row[idx("Assigned Reviewer")]),
        interviewSelectionStatus: normalizeUpper_(row[idx("Interview Selection Status")]) || "",
        interviewSelectionMethod: normalizeUpper_(row[idx("Interview Selection Method")]) || "",
        interviewParticipation: normalizeUpper_(row[idx("Interview Participation")]) || INTERVIEW_PARTICIPATION.ACTIVE,
        interviewParticipationReason: (row[idx("Interview Participation Reason")] || "").toString().trim(),
        currentStage: stage,
        interviewGroupId,
        interviewGroupName: interviewGroupId && groupMap[interviewGroupId] ? groupMap[interviewGroupId].groupName : "",
        interviewResult,
        invitationSentAt: formatDateForWeb_(row[idx("Interview Invitation Sent At")]),
        invitationGroup: (row[idx("Interview Invitation Group")] || "").toString().trim(),
        latestInterview: interviewGroupId ? (recordByGroupMap[`${applicantId}|${interviewGroupId}`] || null) : (recordMap[applicantId] || null),
        enrollmentCohortId: cohortId,
        enrollmentCohortName: (row[idx("Enrollment Cohort")] || "").toString().trim(),
        codeOfConductSentAt: formatDateForWeb_(row[idx("Code of Conduct Sent At")]),
        codeOfConductAcceptedAt: formatDateForWeb_(row[idx("Code of Conduct Accepted At")]),
        codeOfConductFileIdSent: (row[idx("Code of Conduct File ID Sent")] || "").toString().trim(),
        moodleExportedAt: formatDateForWeb_(row[idx("Moodle Exported At")]),
        moodleExportedCohortId: (row[idx("Moodle Exported Cohort ID")] || "").toString().trim(),
        enrollmentCompletedAt: formatDateForWeb_(row[idx("Enrollment Completed At")]),
        finalDecision: normalizeUpper_(row[idx("Final Decision")]),
        waitlistType: normalizeUpper_(row[idx("Waitlist Type")]) || "",
        waitlistStatus: normalizeUpper_(row[idx("Waitlist Status")]) || "",
        waitlistPosition: row[idx("Waitlist Position")] === "" ? "" : Number(row[idx("Waitlist Position")]),
        waitlistEnteredAt: formatDateForWeb_(row[idx("Waitlist Entered At")]),
        waitlistEmailSentAt: formatDateForWeb_(row[idx("Waitlist Email Sent At")]),
        waitlistPromotedAt: formatDateForWeb_(row[idx("Waitlist Promoted At")]),
        enrollmentSeatStatus: normalizeUpper_(row[idx("Enrollment Seat Status")]) || "",
        enrollmentSeatOccupiedAt: formatDateForWeb_(row[idx("Enrollment Seat Occupied At")]),
        enrollmentSeatReleasedAt: formatDateForWeb_(row[idx("Enrollment Seat Released At")]),
        enrollmentSeatReleaseReason: (row[idx("Enrollment Seat Release Reason")] || "").toString().trim()
      };

      if (interviewGroupId && historicalMemberSets[interviewGroupId]) historicalMemberSets[interviewGroupId].add(applicantId);
      if (stage === STAGES.INTERVIEW) {
        if (interviewGroupId && assignedCounts[interviewGroupId] !== undefined) assignedCounts[interviewGroupId]++;
        base.invitationCurrent = Boolean(base.invitationSentAt && base.invitationGroup === interviewGroupId);
        base.invitationQueueStatus = interviewGroupId ? (interviewQueue.applicantStatus[applicantId + "|" + interviewGroupId] || "") : "";
        applicants.push(base);
      }
      if ((stage === STAGES.FINAL_DECISION || stage === STAGES.COMPLETED) && interviewResult === INTERVIEW_RESULTS.PASSED) {
        if (cohortId && cohortCounts[cohortId] !== undefined) cohortCounts[cohortId]++;
        base.codeOfConductQueueStatus = cocQueue.applicantStatus[applicantId + "|" + cohortId] || "";
        enrollmentApplicants.push(base);

        let occupies = base.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.OCCUPIED;
        if (base.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.WAITLISTED || base.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.RELEASED) {
          occupies = false;
        } else if (!base.enrollmentSeatStatus) {
          occupies =
            (base.finalDecision === FINAL_DECISIONS.PENDING_ENROLLMENT || base.finalDecision === FINAL_DECISIONS.ACCEPTED);
        }
        if (occupies && admissionsGrade) seatOccupiedCounts[admissionsGrade] = (seatOccupiedCounts[admissionsGrade] || 0) + 1;
      }
    });
  }

  const groupsWithInterviewRecords = new Set();
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    if (groupId) groupsWithInterviewRecords.add(groupId);
    if (historicalMemberSets[groupId] && applicantId) historicalMemberSets[groupId].add(applicantId);
  });
  addInterviewHistoricalMembershipFromAudit_(ss.getSheetByName(SHEETS.AUDIT_LOG), historicalMemberSets);

  groups.forEach(group => {
    group.assignedCount = assignedCounts[group.groupId] || 0; // Current Interview-stage applicants.
    group.activeAssignedCount = group.assignedCount;
    group.historicalAssignedCount = historicalMemberSets[group.groupId] ? historicalMemberSets[group.groupId].size : 0;
    group.pastMemberCount = Math.max(0, group.historicalAssignedCount - group.activeAssignedCount);
    const session = getInterviewGroupSessionState_(group, undefined, groupsWithInterviewRecords.has(group.groupId));
    group.assignmentOpen = session.assignmentOpen;
    group.sessionStatus = session.sessionStatus;
    group.remainingCapacity = session.assignmentOpen ? Math.max(0, Number(group.capacity || 0) - group.activeAssignedCount) : 0;
    group.emailQueue = interviewQueue.groupStatus[group.groupId] || { queued:0, processing:0, sent:0, failed:0, skipped:0 };
  });
  cohorts.forEach(cohort => {
    cohort.assignedCount = cohortCounts[cohort.cohortId] || 0;
    cohort.remainingCapacity = Math.max(0, cohort.capacity - cohort.assignedCount);
  });
  groups.sort((a,b) => `${a.interviewDate} ${a.startTime} ${a.groupName}`.localeCompare(`${b.interviewDate} ${b.startTime} ${b.groupName}`));
  cohorts.sort((a,b) => a.cohortName.localeCompare(b.cohortName));
  applicants.sort((a,b) => a.applicantId.localeCompare(b.applicantId));
  enrollmentApplicants.sort((a,b) => {
    const waitA = a.waitlistType === WAITLIST_TYPES.ENROLLMENT && a.waitlistStatus === WAITLIST_STATUSES.ACTIVE;
    const waitB = b.waitlistType === WAITLIST_TYPES.ENROLLMENT && b.waitlistStatus === WAITLIST_STATUSES.ACTIVE;
    if (waitA !== waitB) return waitA ? 1 : -1;
    if (waitA && waitB) {
      const posA = Number(a.waitlistPosition) || Number.MAX_SAFE_INTEGER;
      const posB = Number(b.waitlistPosition) || Number.MAX_SAFE_INTEGER;
      if (posA !== posB) return posA - posB;
    }
    return a.applicantId.localeCompare(b.applicantId);
  });

  const seatStats = {};
  getActiveGrades_().forEach(grade => {
    const target = getEnrollmentSeatTargetForGrade_(schema, grade);
    const occupied = Number(seatOccupiedCounts[grade] || 0);
    const enrollmentWaitlisted = enrollmentApplicants.filter(a =>
      (normalizeEntryExamGrade_(a.entryExamGrade) || normalizeEntryExamGrade_(a.appliedGrade)) === grade &&
      a.waitlistType === WAITLIST_TYPES.ENROLLMENT &&
      a.waitlistStatus === WAITLIST_STATUSES.ACTIVE
    ).length;
    seatStats[grade] = {
      grade,
      target,
      occupied,
      available:target > 0 ? Math.max(0, target - occupied) : 0,
      enrollmentWaitlisted
    };
  });

  const admissionsConfig = getAdmissionsConfiguration_();
  return {
    currentUser: admin.email,
    activeGrades: admissionsConfig.activeGrades,
    admissionsConfig,
    reviewers: getActiveReviewers_(),
    groups,
    applicants,
    cohorts,
    enrollmentApplicants,
    seatStats,
    codeOfConductFile: getCodeOfConductFileInfo_(),
    stats: {
      interviewTotal: applicants.length,
      interviewUnassigned: applicants.filter(a => !a.interviewGroupId).length,
      interviewInvitationPending: applicants.filter(a => a.interviewGroupId && !a.invitationCurrent).length,
      interviewAwaitingResult: applicants.filter(a => !a.interviewResult || a.interviewResult === INTERVIEW_RESULTS.PENDING || a.interviewResult === INTERVIEW_RESULTS.RESCHEDULED || a.interviewResult === INTERVIEW_RESULTS.ABSENT).length,
      enrollmentReady: enrollmentApplicants.filter(a =>
        a.currentStage === STAGES.FINAL_DECISION &&
        a.finalDecision === FINAL_DECISIONS.PENDING_ENROLLMENT &&
        a.enrollmentSeatStatus !== ENROLLMENT_SEAT_STATUSES.WAITLISTED
      ).length,
      enrollmentWaitlisted: enrollmentApplicants.filter(a =>
        a.waitlistType === WAITLIST_TYPES.ENROLLMENT &&
        a.waitlistStatus === WAITLIST_STATUSES.ACTIVE
      ).length,
      seatOccupied: enrollmentApplicants.filter(a =>
        a.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.OCCUPIED ||
        (!a.enrollmentSeatStatus &&
          (a.finalDecision === FINAL_DECISIONS.PENDING_ENROLLMENT || a.finalDecision === FINAL_DECISIONS.ACCEPTED))
      ).length,
      cohortAssigned: enrollmentApplicants.filter(a => !!a.enrollmentCohortId).length,
      codeOfConductSent: enrollmentApplicants.filter(a => !!a.codeOfConductSentAt).length,
      moodleExported: enrollmentApplicants.filter(a => !!a.moodleExportedAt).length,
      enrolled: enrollmentApplicants.filter(a => a.currentStage === STAGES.COMPLETED).length
    }
  };
  });
}


function getInterviewSelectionDraws_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const idx = name => requireHeaderIndex_(h, name);

  const chronological = rows
    .filter(row => (row[idx("Draw ID")] || "").toString().trim())
    .map((row, sourceIndex) => ({
      drawId: (row[idx("Draw ID")] || "").toString().trim(),
      drawSeed: (row[idx("Draw Seed")] || "").toString().trim(),
      grade: normalizeEntryExamGrade_(row[idx("Grade")]) || (row[idx("Grade")] || "").toString().trim(),
      round: Number(row[idx("Round")]) || 0,
      enrollmentTarget: Number(row[idx("Enrollment Target")]) || 0,
      occupiedSeatsAtDraw: Number(row[idx("Occupied Seats At Draw")]) || 0,
      remainingSeatsAtDraw: Number(row[idx("Remaining Seats At Draw")]) || 0,
      directPercent: Number(row[idx("Direct Percent")]) || 0,
      lotteryOverbookPercent: Number(row[idx("Lottery Overbook Percent")]) || 0,
      ruleVersion: (row[idx("Selection Rule Version")] || "").toString().trim() || "SEAT_OVERBOOK_V1",
      interviewInviteBufferPercent: Number(row[idx("Interview Invite Buffer Percent")]) || 0,
      interviewInviteTarget: Number(row[idx("Interview Invite Target")]) || 0,
      totalInvitePercent: Number(row[idx("Total Invite Percent")]) || 0,
      eligibleCount: Number(row[idx("Eligible Count")]) || 0,
      directCount: Number(row[idx("Direct Count")]) || 0,
      lotterySelectedCount: Number(row[idx("Lottery Selected Count")]) || 0,
      reserveCount: Number(row[idx("Reserve Count")]) || 0,
      status: normalizeUpper_(row[idx("Status")]) || "",
      createdBy: normalizeEmail_(row[idx("Created By")]),
      createdAt: formatDateForWeb_(row[idx("Created At")]),
      finalizedAt: formatDateForWeb_(row[idx("Finalized At")]),
      resetBy: normalizeEmail_(row[idx("Reset By")]),
      resetAt: formatDateForWeb_(row[idx("Reset At")]),
      notes: (row[idx("Notes")] || "").toString().trim(),
      sourceIndex
    }));

  const roundCounters = {};
  chronological.forEach(draw => {
    roundCounters[draw.grade] = (roundCounters[draw.grade] || 0) + 1;
    if (!draw.round) draw.round = roundCounters[draw.grade];
  });

  return chronological.reverse();
}

function getActiveInterviewSelectionDrawForGrade_(sheet, grade) {
  const normalizedGrade = normalizeEntryExamGrade_(grade);
  return getInterviewSelectionDraws_(sheet).find(draw =>
    draw.grade === normalizedGrade && draw.status === "FINALIZED"
  ) || null;
}

function getNextInterviewSelectionRound_(sheet, gradeValue, verifiedDraws) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  const gradeDraws = (verifiedDraws || getInterviewSelectionDraws_(sheet)).filter(draw => draw.grade === grade);
  if (!gradeDraws.length) return 1;
  return Math.max(...gradeDraws.map(draw => Number(draw.round || 0)), gradeDraws.length) + 1;
}

function getActiveInterviewReserveRowsForGrade_(schema, gradeValue, candidateRows) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return [];
  return (candidateRows || getInterviewSelectionApplicantRows_(schema, grade))
    .filter(item =>
      item.selectionStatus === INTERVIEW_SELECTION_STATUSES.RESERVE &&
      item.currentStage === STAGES.INTERVIEW_SELECTION &&
      item.waitlistType === WAITLIST_TYPES.INTERVIEW &&
      item.waitlistStatus === WAITLIST_STATUSES.ACTIVE
    )
    .sort((a, b) => {
      const drawCompare = String(a.selectionDrawId || "").localeCompare(String(b.selectionDrawId || ""));
      if (drawCompare) return drawCompare;
      return Number(a.waitlistPosition || a.lotteryOrder || Number.MAX_SAFE_INTEGER) -
        Number(b.waitlistPosition || b.lotteryOrder || Number.MAX_SAFE_INTEGER);
    });
}

function getUnresolvedInterviewCandidatesForGrade_(schema, gradeValue, candidateRows) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return [];
  return (candidateRows || getInterviewSelectionApplicantRows_(schema, grade))
    .filter(item =>
      item.currentStage === STAGES.INTERVIEW &&
      Boolean(item.selectionDrawId)
    );
}

function getActiveEnrollmentWaitlistRowsForGrade_(schema, gradeValue, candidateRows) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return [];
  return (candidateRows || getInterviewSelectionApplicantRows_(schema, grade))
    .filter(item =>
      item.currentStage === STAGES.FINAL_DECISION &&
      item.waitlistType === WAITLIST_TYPES.ENROLLMENT &&
      item.waitlistStatus === WAITLIST_STATUSES.ACTIVE
    );
}

function interviewSelectionRandomKey_(drawSeed, applicantId) {
  const source = `${drawSeed}|${applicantId}`;
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    source,
    Utilities.Charset.UTF_8
  );
  return digest
    .map(byte => ((byte + 256) % 256).toString(16).padStart(2, "0"))
    .join("");
}

function getInterviewSelectionApplicantRows_(schema, gradeFilter) {
  const grade = normalizeEntryExamGrade_(gradeFilter);
  const applicantsSheet = schema.applicantsSheet;
  const examResults = getLatestExamResultMap_(schema.examResultsSheet);
  if (applicantsSheet.getLastRow() < 2) return [];

  // Interview Selection only needs applicants still in Entry Exam (for the
  // deferred count) or applicants who have already passed Entry Exam. Avoid
  // loading full rows for thousands of unrelated Pre-Applications/failures.
  const slice = getApplicantRowsByCheapFilter_(
    applicantsSheet,
    ["Current Stage", "Exam Result"],
    light => {
      const stage = normalizeWorkflowStage_(light["Current Stage"]);
      const examResult = normalizeUpper_(light["Exam Result"]);
      return stage === STAGES.ENTRY_EXAM || examResult === ENTRY_EXAM_RESULTS.PASSED;
    }
  );
  const h = slice.headerInfo;
  const idx = name => requireHeaderIndex_(h, name);

  return slice.rows.map(entry => {
    const row = entry.values;
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    if (!applicantId) return null;

    const currentStage = normalizeWorkflowStage_(row[idx("Current Stage")]);
    const examResult = normalizeUpper_(row[idx("Exam Result")]);
    const entryExamGrade =
      normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) ||
      (row[idx("Entry Exam Grade")] || "").toString().trim();

    if (grade && entryExamGrade !== grade) return null;

    const latestExam = examResults[applicantId] || {};
    const rawScore = latestExam.examScore;
    const examScore =
      rawScore === "" || rawScore === null || rawScore === undefined
        ? ""
        : Number(rawScore);

    return {
      row: entry.row,
      applicantId,
      fullName: row[idx("Full Name")] || "",
      email: row[idx("Email")] || "",
      appliedGrade: row[idx("Applied Grade")] || "",
      entryExamGrade,
      currentStage,
      examResult,
      examScore,
      selectionStatus:
        normalizeUpper_(row[idx("Interview Selection Status")]) ||
        INTERVIEW_SELECTION_STATUSES.PENDING,
      selectionMethod:
        normalizeUpper_(row[idx("Interview Selection Method")]) || "",
      selectionDrawId:
        (row[idx("Interview Selection Draw ID")] || "").toString().trim(),
      selectionRank:
        row[idx("Interview Selection Rank")] === ""
          ? ""
          : Number(row[idx("Interview Selection Rank")]),
      lotteryOrder:
        row[idx("Interview Selection Lottery Order")] === ""
          ? ""
          : Number(row[idx("Interview Selection Lottery Order")]),
      selectionAt: formatDateForWeb_(row[idx("Interview Selection At")]),
      waitlistType: normalizeUpper_(row[idx("Waitlist Type")]) || "",
      waitlistStatus: normalizeUpper_(row[idx("Waitlist Status")]) || "",
      waitlistPosition:
        row[idx("Waitlist Position")] === ""
          ? ""
          : Number(row[idx("Waitlist Position")]),
      waitlistEmailSentAt: formatDateForWeb_(row[idx("Waitlist Email Sent At")]),
      interviewGroupId:
        (row[idx("Interview Group")] || "").toString().trim(),
      interviewInvitationSentAt: formatDateForWeb_(row[idx("Interview Invitation Sent At")])
    };
  }).filter(Boolean);
}

function migrateLegacyPassedApplicantsToInterviewSelection_(ss, schema, actorEmail) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return 0;

  try {
    if (selectionFenceSnapshot_(ss,true).state?.claim) return 0;
    const sheet = schema.applicantsSheet;
    if (!sheet || sheet.getLastRow() < 2) return 0;

    // Legacy migration only concerns applicants currently marked Interview.
    // Stage-first loading makes the normal no-legacy path cheap on large data.
    const slice = getApplicantRowsForStages_(sheet, [STAGES.INTERVIEW], [
      "Applicant ID","Exam Result","Interview Selection Status","Interview Group","Interview Invitation Sent At"
    ]);
    if (!slice.rows.length) return 0;

    const recordApplicants = {};
    if (schema.interviewRecordsSheet && schema.interviewRecordsSheet.getLastRow() >= 2) {
      const recordHeaders = getSheetHeaderMap_(schema.interviewRecordsSheet);
      const applicantIndex = requireHeaderIndex_(recordHeaders, "Applicant ID");
      schema.interviewRecordsSheet
        .getRange(2, applicantIndex + 1, schema.interviewRecordsSheet.getLastRow() - 1, 1)
        .getDisplayValues()
        .flat()
        .forEach(value => {
          const id = (value || "").toString().trim();
          if (id) recordApplicants[id] = true;
        });
    }

    const h = slice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    const now = new Date();
    const updates = [];

    slice.rows.forEach(entry => {
      const row = entry.values;
      const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId) return;

      const examResult = normalizeUpper_(row[idx("Exam Result")]);
      const selectionStatus = normalizeUpper_(row[idx("Interview Selection Status")]) || "";
      const interviewGroup = (row[idx("Interview Group")] || "").toString().trim();
      const invitationSentAt = row[idx("Interview Invitation Sent At")];

      if (
        examResult !== ENTRY_EXAM_RESULTS.PASSED ||
        selectionStatus ||
        interviewGroup ||
        invitationSentAt ||
        recordApplicants[applicantId]
      ) return;

      updates.push({ row: entry.row, applicantId });
    });

    if (!updates.length) return 0;
    batchUpdateRowsByFields_(sheet, updates.map(item => ({
      row:item.row,
      updates:{
        "Current Stage": STAGES.INTERVIEW_SELECTION,
        "Interview Selection Status": INTERVIEW_SELECTION_STATUSES.PENDING,
        "Updated At": now
      }
    })));

    updates.forEach(item => {
      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        item.applicantId,
        actorEmail || "SYSTEM",
        "INTERVIEW_SELECTION_LEGACY_MIGRATION",
        STAGES.INTERVIEW,
        STAGES.INTERVIEW_SELECTION,
        "Passed Entry Exam applicant had not started the Interview workflow and was moved into the new Interview Selection stage."
      );
    });

    return updates.length;
  } finally {
    lock.releaseLock();
  }
}

function getInterviewSelectionResultRecords_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const idx = name => requireHeaderIndex_(h, name);
  return rows
    .filter(row => (row[idx("Selection Result ID")] || "").toString().trim())
    .map(row => ({
      selectionResultId:(row[idx("Selection Result ID")] || "").toString().trim(),
      drawId:(row[idx("Draw ID")] || "").toString().trim(),
      applicantId:(row[idx("Applicant ID")] || "").toString().trim(),
      grade:normalizeEntryExamGrade_(row[idx("Grade")]) || (row[idx("Grade")] || "").toString().trim(),
      examScore:row[idx("Exam Score")] === "" ? "" : Number(row[idx("Exam Score")]),
      rank:row[idx("Rank")] === "" ? "" : Number(row[idx("Rank")]),
      selectionMethod:normalizeUpper_(row[idx("Selection Method")]) || "",
      selectionStatus:normalizeUpper_(row[idx("Selection Status")]) || "",
      lotteryOrder:row[idx("Lottery Order")] === "" ? "" : Number(row[idx("Lottery Order")]),
      createdAt:formatDateForWeb_(row[idx("Created At")]),
      promotedAt:formatDateForWeb_(row[idx("Promoted At")])
    }));
}

function getInterviewSelectionAdminData() {
  const admin = requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (selectionRecoveryEnabled_() && selectionFenceSnapshot_(ss).state?.claim) return {selectionRecoveryEnabled:true,recoveryOnly:true};
  return selectionFenceRead_(ss, () => {
  const schema = getInterviewSchemaFast_(ss);
  const migrated = migrateLegacyPassedApplicantsToInterviewSelection_(ss, schema, admin.email);
  if (migrated) SpreadsheetApp.flush();

  const draws = getInterviewSelectionDraws_(schema.interviewSelectionDrawsSheet);
  const allApplicantRows = getInterviewSelectionApplicantRows_(schema, "");
  const liveApplicants = allApplicantRows.filter(item => item.examResult === ENTRY_EXAM_RESULTS.PASSED);
  const liveById = {};
  liveApplicants.forEach(item => liveById[item.applicantId] = item);

  const historyRecords = getInterviewSelectionResultRecords_(schema.interviewSelectionResultsSheet);
  const currentHistory = historyRecords
    .filter(record => record.selectionStatus !== "RESET")
    .map(record => {
      const live = liveById[record.applicantId] || {};
      return Object.assign({}, live, {
        applicantId:record.applicantId,
        fullName:live.fullName || record.applicantId,
        email:live.email || "",
        entryExamGrade:record.grade,
        examResult:live.examResult || ENTRY_EXAM_RESULTS.PASSED,
        examScore:record.examScore,
        selectionStatus:live.selectionStatus || record.selectionStatus,
        selectionMethod:live.selectionMethod || record.selectionMethod,
        selectionDrawId:live.selectionDrawId || record.drawId,
        selectionRank:live.selectionRank === "" || live.selectionRank == null ? record.rank : live.selectionRank,
        lotteryOrder:live.lotteryOrder === "" || live.lotteryOrder == null ? record.lotteryOrder : live.lotteryOrder,
        historicalSelection:true
      });
    });

  const currentByApplicant = {};
  currentHistory.forEach(item => { currentByApplicant[item.applicantId] = item; });
  const selectedApplicants = Object.values(currentByApplicant);
  const selectedIds = new Set(selectedApplicants.map(item => item.applicantId));
  const pendingApplicants = liveApplicants.filter(item =>
    !selectedIds.has(item.applicantId) &&
    item.currentStage === STAGES.INTERVIEW_SELECTION &&
    (!item.selectionStatus || item.selectionStatus === INTERVIEW_SELECTION_STATUSES.PENDING)
  );
  const applicants = selectedApplicants.concat(pendingApplicants);

  const admissionsConfig = getAdmissionsConfiguration_();
  const grades = admissionsConfig.activeGrades.slice();
  const gradeStats = {};
  const occupiedSeatCounts = getOccupiedEnrollmentSeatCountsByGrade_(schema.applicantsSheet);

  grades.forEach(grade => {
    const rows = applicants.filter(item => item.entryExamGrade === grade);
    const operationalRows = allApplicantRows.filter(item => item.entryExamGrade === grade);
    const pendingRows = operationalRows.filter(item =>
      item.examResult === ENTRY_EXAM_RESULTS.PASSED &&
      item.currentStage === STAGES.INTERVIEW_SELECTION &&
      (!item.selectionStatus || item.selectionStatus === INTERVIEW_SELECTION_STATUSES.PENDING)
    );
    const latestDrawRecord = draws.find(draw => draw.grade === grade) || null;
    const latestDraw = draws.find(draw => draw.grade === grade && draw.status === "FINALIZED") || null;
    const activeReserves = operationalRows.filter(item =>
      item.selectionStatus === INTERVIEW_SELECTION_STATUSES.RESERVE &&
      item.currentStage === STAGES.INTERVIEW_SELECTION &&
      item.waitlistType === WAITLIST_TYPES.INTERVIEW &&
      item.waitlistStatus === WAITLIST_STATUSES.ACTIVE
    );
    const unresolvedInterview = operationalRows.filter(item =>
      item.currentStage === STAGES.INTERVIEW && Boolean(item.selectionDrawId)
    );
    const activeEnrollmentWaitlist = operationalRows.filter(item =>
      item.currentStage === STAGES.FINAL_DECISION &&
      item.waitlistType === WAITLIST_TYPES.ENROLLMENT &&
      item.waitlistStatus === WAITLIST_STATUSES.ACTIVE
    );
    const entryExamOpen = operationalRows.filter(item => item.currentStage === STAGES.ENTRY_EXAM).length;
    const missingScores = pendingRows.filter(item => item.examScore === "" || !Number.isFinite(Number(item.examScore))).length;
    const configured = admissionsConfig.gradeSettings[normalizeEntryExamGrade_(grade)] || {};
    const enrollmentTarget = Math.max(0, Number(configured.enrollmentTarget) || 0);
    const occupiedSeats = Number(occupiedSeatCounts[grade] || 0);
    const remainingSeats = Math.max(0, enrollmentTarget - occupiedSeats);
    const nextRound = getNextInterviewSelectionRound_(schema.interviewSelectionDrawsSheet, grade, draws);
    const finalizedRounds = draws.filter(draw => draw.grade === grade && draw.status === "FINALIZED").length;

    gradeStats[grade] = {
      grade,
      eligiblePending: pendingRows.length,
      entryExamOpen,
      missingScores,
      enrollmentTarget,
      occupiedSeats,
      remainingSeats,
      activeWaitlistCount: activeReserves.length,
      activeWaitlistDrawId: activeReserves.length ? activeReserves[0].selectionDrawId : "",
      unresolvedInterviewCount: unresolvedInterview.length,
      activeEnrollmentWaitlistCount: activeEnrollmentWaitlist.length,
      nextRound,
      finalizedRounds,
      selectionReady:
        pendingRows.length > 0 &&
        missingScores === 0 &&
        activeReserves.length === 0 &&
        unresolvedInterview.length === 0 &&
        activeEnrollmentWaitlist.length === 0 &&
        remainingSeats > 0,
      directSelected: rows.filter(item => item.selectionStatus === INTERVIEW_SELECTION_STATUSES.DIRECT_SELECTED).length,
      lotterySelected: rows.filter(item => item.selectionStatus === INTERVIEW_SELECTION_STATUSES.LOTTERY_SELECTED).length,
      reserve: activeReserves.length,
      promoted: rows.filter(item => item.selectionStatus === INTERVIEW_SELECTION_STATUSES.PROMOTED).length,
      latestDraw,
      latestDrawRecord,
      canResetLatestDraw:Boolean(latestDrawRecord && latestDrawRecord.status === "FINALIZED"),
      activeDraw: latestDraw
    };
  });

  applicants.sort((a, b) => {
    const gradeCompare = (a.entryExamGrade || "").localeCompare(b.entryExamGrade || "");
    if (gradeCompare) return gradeCompare;
    const drawCompare = String(a.selectionDrawId || "").localeCompare(String(b.selectionDrawId || ""));
    if (drawCompare) return drawCompare;
    const rankA = a.selectionRank === "" ? Number.MAX_SAFE_INTEGER : Number(a.selectionRank);
    const rankB = b.selectionRank === "" ? Number.MAX_SAFE_INTEGER : Number(b.selectionRank);
    if (rankA !== rankB) return rankA - rankB;
    const scoreA = a.examScore === "" ? -1 : Number(a.examScore);
    const scoreB = b.examScore === "" ? -1 : Number(b.examScore);
    if (scoreA !== scoreB) return scoreB - scoreA;
    return a.applicantId.localeCompare(b.applicantId);
  });

  return {
    currentUser: admin.email,
    defaultEnrollmentTarget: DEFAULT_GRADE_SETTINGS.enrollmentTarget,
    selectionRecoveryEnabled:selectionRecoveryEnabled_(),
    defaultDirectPercent: DEFAULT_GRADE_SETTINGS.directPercent,
    defaultInterviewInviteBufferPercent: DEFAULT_GRADE_SETTINGS.interviewInviteBufferPercent,
    activeGrades:grades,
    gradeSettings:admissionsConfig.gradeSettings,
    applicants,
    draws,
    selectionHistoryCount:historyRecords.length,
    drawHistoryCount:draws.length,
    gradeStats
  };
  });
}

function runInterviewSelection(
  gradeValue,
  enrollmentTargetValue,
  directPercentValue,
  interviewInviteBufferPercentValue
) {
  const admin = requireRole_("ADMIN");
  if (selectionRecoveryEnabled_()) selectionJournalFail_("RECOVERY_REQUIRED","use the recoverable Interview Selection controls.");
  const grade = validateActiveGrade_(gradeValue);
  const configuredRules = getConfiguredGradeSettings_(grade);
  const enrollmentTarget = configuredRules ? Number(configuredRules.enrollmentTarget) : Number(enrollmentTargetValue);
  const directPercent = configuredRules ? Number(configuredRules.directPercent) : Number(directPercentValue);
  const interviewInviteBufferPercent = configuredRules ? Number(configuredRules.interviewInviteBufferPercent) : Number(interviewInviteBufferPercentValue);
  if (!Number.isInteger(enrollmentTarget) || enrollmentTarget < 1) throw new Error("Enrollment Target must be a whole number greater than zero.");
  if (!Number.isFinite(directPercent) || directPercent < 0 || directPercent > 100) throw new Error("Direct Interview percentage must be between 0 and 100.");
  if (!Number.isFinite(interviewInviteBufferPercent) || interviewInviteBufferPercent < 0 || interviewInviteBufferPercent > 300) throw new Error("Interview invite buffer must be between 0 and 300 percent.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview Selection module is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss);
    const schema = getInterviewSchemaFast_(ss);
    const gradeRows = getInterviewSelectionApplicantRows_(schema, grade);
    const activeReserves = getActiveInterviewReserveRowsForGrade_(schema, grade, gradeRows);
    if (activeReserves.length) {
      throw new Error(`${grade} still has ${activeReserves.length} active applicant(s) on the Interview Waiting List from ${activeReserves[0].selectionDrawId || "the previous round"}. Promote/use or close that waiting list before starting a new draw.`);
    }

    const unresolvedInterview = getUnresolvedInterviewCandidatesForGrade_(schema, grade, gradeRows);
    if (unresolvedInterview.length) {
      throw new Error(`${grade} still has ${unresolvedInterview.length} applicant(s) from an earlier selection round actively in Interview. Finish, reschedule, or close those Interview cases before starting another draw.`);
    }

    const occupiedSeats = countOccupiedEnrollmentSeatsByGrade_(schema.applicantsSheet, grade);
    const remainingSeatNeed = Math.max(0, enrollmentTarget - occupiedSeats);
    if (remainingSeatNeed < 1) {
      throw new Error(`${grade} already has all ${enrollmentTarget} enrollment seat(s) occupied. A new Interview Selection round is not needed unless a seat is released.`);
    }

    const activeEnrollmentWaitlist = getActiveEnrollmentWaitlistRowsForGrade_(schema, grade, gradeRows);
    if (activeEnrollmentWaitlist.length) {
      throw new Error(`${grade} has ${activeEnrollmentWaitlist.length} applicant(s) who already passed Interview and are active on the Enrollment Waiting List. Promote them into the available seat(s) before inviting a new Interview round.`);
    }

    const pool = gradeRows.filter(item =>
      item.currentStage === STAGES.INTERVIEW_SELECTION &&
      item.examResult === ENTRY_EXAM_RESULTS.PASSED &&
      (!item.selectionStatus || item.selectionStatus === INTERVIEW_SELECTION_STATUSES.PENDING)
    );
    if (!pool.length) throw new Error(`There are no passed ${grade} applicants waiting for Interview Selection.`);

    const missingScores = pool.filter(item => item.examScore === "" || !Number.isFinite(Number(item.examScore)));
    if (missingScores.length) throw new Error(`${missingScores.length} passed applicant(s) do not have a usable Entry Exam score. Every applicant in this round needs a score before selection can run.`);

    const round = getNextInterviewSelectionRound_(schema.interviewSelectionDrawsSheet, grade);
    const drawId = getNextSequenceId_(schema.interviewSelectionDrawsSheet, "Draw ID", "ISD-");
    const drawSeed = Utilities.getUuid();
    pool.forEach(item => { item.randomKey = interviewSelectionRandomKey_(drawSeed, item.applicantId); });
    pool.sort((a, b) => {
      const scoreDifference = Number(b.examScore) - Number(a.examScore);
      if (scoreDifference) return scoreDifference;
      return a.randomKey.localeCompare(b.randomKey);
    });

    const eligibleCount = pool.length;
    const plannedDirectCount = Math.ceil(remainingSeatNeed * directPercent / 100);
    const directCount = Math.min(eligibleCount, plannedDirectCount);
    const plannedInterviewInviteTarget = Math.ceil(remainingSeatNeed * (100 + interviewInviteBufferPercent) / 100);
    const interviewInviteTarget = Math.min(eligibleCount, plannedInterviewInviteTarget);
    const lotterySelectedCount = Math.min(Math.max(0, eligibleCount - directCount), Math.max(0, interviewInviteTarget - directCount));

    pool.forEach((item, index) => { item.rank = index + 1; });
    const directApplicants = pool.slice(0, directCount);
    const lotteryPool = pool.slice(directCount).sort((a, b) => a.randomKey.localeCompare(b.randomKey));
    lotteryPool.forEach((item, index) => { item.lotteryOrder = index + 1; });
    const lotterySelectedApplicants = lotteryPool.slice(0, lotterySelectedCount);
    const reserveApplicants = lotteryPool.slice(lotterySelectedCount);
    const now = new Date();
    const selectionUpdates = [];

    directApplicants.forEach(item => selectionUpdates.push({ item, status:INTERVIEW_SELECTION_STATUSES.DIRECT_SELECTED, method:INTERVIEW_SELECTION_METHODS.DIRECT_SCORE, nextStage:STAGES.INTERVIEW, lotteryOrder:"" }));
    lotterySelectedApplicants.forEach(item => selectionUpdates.push({ item, status:INTERVIEW_SELECTION_STATUSES.LOTTERY_SELECTED, method:INTERVIEW_SELECTION_METHODS.LOTTERY, nextStage:STAGES.INTERVIEW, lotteryOrder:item.lotteryOrder }));
    reserveApplicants.forEach((item, reserveIndex) => {
      item.waitlistPosition = reserveIndex + 1;
      selectionUpdates.push({ item, status:INTERVIEW_SELECTION_STATUSES.RESERVE, method:INTERVIEW_SELECTION_METHODS.LOTTERY_RESERVE, nextStage:STAGES.INTERVIEW_SELECTION, lotteryOrder:item.lotteryOrder, waitlistPosition:item.waitlistPosition });
    });

    batchUpdateRowsByFields_(schema.applicantsSheet, selectionUpdates.map(entry => ({
      row:entry.item.row,
      updates:{
        "Current Stage":entry.nextStage,
        "Interview Selection Status":entry.status,
        "Interview Selection Method":entry.method,
        "Interview Selection Draw ID":drawId,
        "Interview Selection Rank":entry.item.rank,
        "Interview Selection Lottery Order":entry.lotteryOrder,
        "Interview Selection At":now,
        "Interview Group":"",
        "Interview Result":INTERVIEW_RESULTS.PENDING,
        "Interview Participation":entry.nextStage === STAGES.INTERVIEW ? INTERVIEW_PARTICIPATION.ACTIVE : "",
        "Interview Participation Reason":"",
        "Interview Participation Updated At":entry.nextStage === STAGES.INTERVIEW ? now : "",
        "Interview Participation Updated By":entry.nextStage === STAGES.INTERVIEW ? admin.email : "",
        "Interview Invitation Sent At":"",
        "Interview Invitation Group":"",
        "Waitlist Type":entry.status === INTERVIEW_SELECTION_STATUSES.RESERVE ? WAITLIST_TYPES.INTERVIEW : "",
        "Waitlist Status":entry.status === INTERVIEW_SELECTION_STATUSES.RESERVE ? WAITLIST_STATUSES.ACTIVE : "",
        "Waitlist Position":entry.status === INTERVIEW_SELECTION_STATUSES.RESERVE ? entry.waitlistPosition : "",
        "Waitlist Source ID":entry.status === INTERVIEW_SELECTION_STATUSES.RESERVE ? drawId : "",
        "Waitlist Entered At":entry.status === INTERVIEW_SELECTION_STATUSES.RESERVE ? now : "",
        "Waitlist Email Sent At":"",
        "Waitlist Promoted At":"",
        "Waitlist Exit At":"",
        "Waitlist Exit Reason":"",
        "Enrollment Seat Status":"",
        "Enrollment Seat Occupied At":"",
        "Enrollment Seat Released At":"",
        "Enrollment Seat Release Reason":"",
        "Updated At":now
      }
    })));

    const firstResultNumber = getNextSequenceNumber_(schema.interviewSelectionResultsSheet, "Selection Result ID", "ISR-");
    const resultRecords = selectionUpdates.map((entry, index) => ({
      "Selection Result ID":`ISR-${String(firstResultNumber + index).padStart(5, "0")}`,
      "Draw ID":drawId,
      "Applicant ID":entry.item.applicantId,
      "Grade":grade,
      "Exam Score":entry.item.examScore,
      "Rank":entry.item.rank,
      "Selection Method":entry.method,
      "Selection Status":entry.status,
      "Lottery Order":entry.lotteryOrder,
      "Created At":now,
      "Promoted At":"",
      "Updated At":now
    }));
    if (resultRecords.length) appendRecordsByHeaders_(schema.interviewSelectionResultsSheet, resultRecords);

    let waitlistEmailsQueued = 0;
    if (reserveApplicants.length) {
      const firstWaitlistNumber = getNextSequenceNumber_(schema.waitingListSheet, "Waitlist Record ID", "WLT-");
      appendRecordsByHeaders_(schema.waitingListSheet, reserveApplicants.map((item, index) => ({
        "Waitlist Record ID":`WLT-${String(firstWaitlistNumber + index).padStart(5, "0")}`,
        "Applicant ID":item.applicantId,
        "Waitlist Type":WAITLIST_TYPES.INTERVIEW,
        "Grade":grade,
        "Position":item.waitlistPosition,
        "Source ID":drawId,
        "Status":WAITLIST_STATUSES.ACTIVE,
        "Entered At":now,
        "Email Sent At":"",
        "Promoted At":"",
        "Exited At":"",
        "Exit Reason":"",
        "Updated At":now
      })));
    }

    appendRecordByHeaders_(schema.interviewSelectionDrawsSheet, {
      "Draw ID":drawId,
      "Draw Seed":drawSeed,
      "Grade":grade,
      "Round":round,
      "Enrollment Target":enrollmentTarget,
      "Occupied Seats At Draw":occupiedSeats,
      "Remaining Seats At Draw":remainingSeatNeed,
      "Direct Percent":directPercent,
      "Lottery Overbook Percent":"",
      "Selection Rule Version":"SEAT_BUFFER_ROUND_V3",
      "Interview Invite Buffer Percent":interviewInviteBufferPercent,
      "Interview Invite Target":interviewInviteTarget,
      "Total Invite Percent":remainingSeatNeed > 0 ? Math.round((interviewInviteTarget / remainingSeatNeed) * 10000) / 100 : 0,
      "Eligible Count":eligibleCount,
      "Direct Count":directApplicants.length,
      "Lottery Selected Count":lotterySelectedApplicants.length,
      "Reserve Count":reserveApplicants.length,
      "Status":"FINALIZED",
      "Created By":admin.email,
      "Created At":now,
      "Finalized At":now,
      "Reset By":"",
      "Reset At":"",
      "Notes":`Round ${round}: ${occupiedSeats}/${enrollmentTarget} seats were occupied, leaving ${remainingSeatNeed} seat(s) to fill. Top ${directPercent}% of remaining seat need selected directly by Entry Exam score; total Interview invitation target ${100 + interviewInviteBufferPercent}% of remaining seat need (${interviewInviteBufferPercent}% buffer). Applicants still in Entry Exam are intentionally deferred to a later round. Previous finalized draws remain immutable history.`,
      "Updated At":now
    });

    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_SELECTION_DRAW_FINALIZED", STAGES.INTERVIEW_SELECTION, drawId,
      `${grade}; round ${round}; occupied seats ${occupiedSeats}/${enrollmentTarget}; remaining seat need ${remainingSeatNeed}; eligible ${eligibleCount}; direct ${directApplicants.length}; lottery selected ${lotterySelectedApplicants.length}; interview waiting list ${reserveApplicants.length}.`);

    return {
      success:true, drawId, round, grade, enrollmentTarget, occupiedSeats, remainingSeatNeed,
      interviewInviteBufferPercent, eligibleCount, directCount:directApplicants.length,
      lotterySelectedCount:lotterySelectedApplicants.length, reserveCount:reserveApplicants.length,
      waitlistEmailsQueued, totalInvited:directApplicants.length + lotterySelectedApplicants.length
    };
  } finally {
    lock.releaseLock();
  }
}

function findInterviewSelectionResultRow_(
  sheet,
  drawId,
  applicantId
) {
  if (!sheet || sheet.getLastRow() < 2) return null;

  const h = getSheetHeaderMap_(sheet);
  const drawIndex = requireHeaderIndex_(h, "Draw ID");
  const applicantIndex = requireHeaderIndex_(h, "Applicant ID");
  const rows = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, h.headers.length)
    .getValues();

  for (let index = rows.length - 1; index >= 0; index--) {
    if (
      (rows[index][drawIndex] || "").toString().trim() === drawId &&
      (rows[index][applicantIndex] || "").toString().trim() ===
        applicantId
    ) {
      return index + 2;
    }
  }

  return null;
}

function promoteNextInterviewReserve(gradeValue) {
  const admin = requireRole_("ADMIN");
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade || !isActiveAdmissionsGrade_(grade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview Selection module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss,grade);
    const schema = getInterviewSchemaFast_(ss);
    const reserves = getActiveInterviewReserveRowsForGrade_(schema, grade);
    if (!reserves.length) throw new Error(`There are no remaining ${grade} applicants on the Interview Waiting List to promote.`);
    const selected = reserves[0];
    const drawId = selected.selectionDrawId;
    const now = new Date();

    updateRowFields_(schema.applicantsSheet, selected.row, {
      "Current Stage":STAGES.INTERVIEW,
      "Interview Selection Status":INTERVIEW_SELECTION_STATUSES.PROMOTED,
      "Interview Selection Method":INTERVIEW_SELECTION_METHODS.RESERVE_PROMOTION,
      "Interview Selection At":now,
      "Interview Participation":INTERVIEW_PARTICIPATION.ACTIVE,
      "Interview Participation Reason":"",
      "Interview Participation Updated At":now,
      "Interview Participation Updated By":admin.email,
      "Waitlist Status":WAITLIST_STATUSES.PROMOTED,
      "Waitlist Promoted At":now,
      "Updated At":now
    });

    const activeWaitlistRow = findActiveWaitlistRecordRow_(schema.waitingListSheet, selected.applicantId, WAITLIST_TYPES.INTERVIEW);
    if (activeWaitlistRow) updateRowFields_(schema.waitingListSheet, activeWaitlistRow, { "Status":WAITLIST_STATUSES.PROMOTED, "Promoted At":now, "Updated At":now });
    const resultRow = findInterviewSelectionResultRow_(schema.interviewSelectionResultsSheet, drawId, selected.applicantId);
    if (resultRow) updateRowFields_(schema.interviewSelectionResultsSheet, resultRow, {
      "Selection Method":INTERVIEW_SELECTION_METHODS.RESERVE_PROMOTION,
      "Selection Status":INTERVIEW_SELECTION_STATUSES.PROMOTED,
      "Promoted At":now,
      "Updated At":now
    });

    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), selected.applicantId, admin.email, "INTERVIEW_WAITLIST_PROMOTED", WAITLIST_STATUSES.ACTIVE, WAITLIST_STATUSES.PROMOTED,
      `${grade}; draw ${drawId}; interview waiting-list position ${selected.waitlistPosition || selected.lotteryOrder}; lottery order ${selected.lotteryOrder}.`);

    return { success:true, applicantId:selected.applicantId, fullName:selected.fullName, grade, drawId, lotteryOrder:selected.lotteryOrder, waitlistPosition:selected.waitlistPosition || selected.lotteryOrder };
  } finally { lock.releaseLock(); }
}

function closeInterviewWaitlistApplicant(applicantId, reasonValue) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  const reason = (reasonValue || "").toString().trim();
  if (!id) throw new Error("Applicant ID is required.");
  if (!reason) throw new Error("Enter a reason for closing this waiting-list case.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview Selection module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const schema = getInterviewSchemaFast_(ss);
    const row = findApplicantRow_(schema.applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");
    const applicant = getRowObject_(schema.applicantsSheet, row);
    if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW_SELECTION ||
        normalizeUpper_(applicant["Interview Selection Status"]) !== INTERVIEW_SELECTION_STATUSES.RESERVE ||
        normalizeUpper_(applicant["Waitlist Type"]) !== WAITLIST_TYPES.INTERVIEW ||
        normalizeUpper_(applicant["Waitlist Status"]) !== WAITLIST_STATUSES.ACTIVE) {
      throw new Error("This applicant is not currently active on the Interview Waiting List.");
    }
    const drawId = (applicant["Interview Selection Draw ID"] || applicant["Waitlist Source ID"] || "").toString().trim();
    const now = new Date();
    skipPendingWorkflowQueue_(ss, id, "WAITLIST_INTERVIEW", drawId, "Interview Waiting List case closed by staff.");
    exitApplicantWaitlist_(schema, row, applicant, WAITLIST_TYPES.INTERVIEW, reason, admin.email, now);
    updateRowFields_(schema.applicantsSheet, row, {
      "Current Stage":STAGES.FINAL_DECISION,
      "Final Decision":FINAL_DECISIONS.WITHDRAWN,
      "Updated At":now
    });
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), id, admin.email, "INTERVIEW_WAITLIST_CASE_CLOSED", drawId, "CLOSED", reason);
    return { success:true, applicantId:id, drawId, reason };
  } finally { lock.releaseLock(); }
}

function resetInterviewSelection(gradeValue) {
  const admin = requireRole_("ADMIN");
  if (selectionRecoveryEnabled_()) selectionJournalFail_("RECOVERY_REQUIRED","use the recoverable Interview Selection reset controls.");
  const grade = normalizeEntryExamGrade_(gradeValue);

  if (!grade || !isActiveAdmissionsGrade_(grade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error(
      "The Interview Selection module is currently being updated. Please try again."
    );
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss);
    const schema = getInterviewSchemaFast_(ss);
    const gradeDraws = getInterviewSelectionDraws_(schema.interviewSelectionDrawsSheet)
      .filter(item => item.grade === grade);
    const draw = gradeDraws.length ? gradeDraws[0] : null;

    if (!draw || draw.status !== "FINALIZED") {
      throw new Error(
        `${grade} does not have a latest finalized Interview Selection round that can be reset. Older rounds are preserved as immutable history.`
      );
    }
    if (selectionFenceSnapshot_(ss).state && selectionJournalFindOperation_(ss,op=>op.phase==="COMMITTED" && op.claim.drawId===draw.drawId)) {
      selectionJournalFail_("RESET_UNAVAILABLE","reset of a journaled selection requires the separately approved Step 6 engine.");
    }

    const selectedRows = getInterviewSelectionApplicantRows_(schema, grade)
      .filter(item => item.selectionDrawId === draw.drawId);

    const progressed = selectedRows.filter(
      item =>
        item.interviewGroupId ||
        item.interviewInvitationSentAt ||
        item.waitlistEmailSentAt
    );

    if (progressed.length) {
      throw new Error(
        `This draw cannot be reset because ${progressed.length} applicant(s) already received workflow communication or have an Interview Group. Use the waiting-list promotion workflow instead of rerunning the lottery.`
      );
    }

    const recordApplicantIds = {};

    if (schema.interviewRecordsSheet.getLastRow() >= 2) {
      const recordHeaders =
        getSheetHeaderMap_(schema.interviewRecordsSheet);
      const applicantIndex = requireHeaderIndex_(
        recordHeaders,
        "Applicant ID"
      );

      schema.interviewRecordsSheet
        .getRange(
          2,
          applicantIndex + 1,
          schema.interviewRecordsSheet.getLastRow() - 1,
          1
        )
        .getDisplayValues()
        .flat()
        .forEach(id => {
          recordApplicantIds[(id || "").toString().trim()] = true;
        });
    }

    const withRecords = selectedRows.filter(
      item => recordApplicantIds[item.applicantId]
    );

    if (withRecords.length) {
      throw new Error(
        `This draw cannot be reset because ${withRecords.length} applicant(s) already have Interview records.`
      );
    }

    const now = new Date();

    selectedRows.forEach(item => {
      const activeWaitlistRow = findActiveWaitlistRecordRow_(
        schema.waitingListSheet,
        item.applicantId,
        WAITLIST_TYPES.INTERVIEW
      );
      if (activeWaitlistRow) {
        updateRowFields_(schema.waitingListSheet, activeWaitlistRow, {
          "Status":WAITLIST_STATUSES.EXITED,
          "Exited At":now,
          "Exit Reason":"Interview Selection draw reset.",
          "Updated At":now
        });
      }
      skipPendingWorkflowQueue_(
        ss,
        item.applicantId,
        "WAITLIST_INTERVIEW",
        draw.drawId,
        "Interview Selection draw was reset before waiting-list email delivery."
      );

      updateRowFields_(schema.applicantsSheet, item.row, {
        "Current Stage": STAGES.INTERVIEW_SELECTION,
        "Interview Selection Status":
          INTERVIEW_SELECTION_STATUSES.PENDING,
        "Interview Selection Method": "",
        "Interview Selection Draw ID": "",
        "Interview Selection Rank": "",
        "Interview Selection Lottery Order": "",
        "Interview Selection At": "",
        "Waitlist Type":"",
        "Waitlist Status":"",
        "Waitlist Position":"",
        "Waitlist Source ID":"",
        "Waitlist Entered At":"",
        "Waitlist Email Sent At":"",
        "Waitlist Promoted At":"",
        "Waitlist Exit At":"",
        "Waitlist Exit Reason":"",
        "Updated At": now
      });

      const resultRow = findInterviewSelectionResultRow_(
        schema.interviewSelectionResultsSheet,
        draw.drawId,
        item.applicantId
      );

      if (resultRow) {
        updateRowFields_(
          schema.interviewSelectionResultsSheet,
          resultRow,
          {
            "Selection Status": "RESET",
            "Updated At": now
          }
        );
      }
    });

    const drawRow = findRowByHeaderValue_(
      schema.interviewSelectionDrawsSheet,
      "Draw ID",
      draw.drawId
    );

    if (drawRow) {
      updateRowFields_(schema.interviewSelectionDrawsSheet, drawRow, {
        "Status": "RESET",
        "Reset By": admin.email,
        "Reset At": now,
        "Updated At": now
      });
    }

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "INTERVIEW_SELECTION_DRAW_RESET",
      draw.drawId,
      "RESET",
      `${grade}; ${selectedRows.length} applicant selection records returned to pending.`
    );

    return {
      success: true,
      grade,
      drawId: draw.drawId,
      resetCount: selectedRows.length
    };
  } finally {
    lock.releaseLock();
  }
}

function saveInterviewGroup(groupData) {
  const admin = requireRole_("ADMIN");
  const data = groupData || {};
  const groupId = (data.groupId || "").toString().trim();
  const groupName = (data.groupName || "").toString().trim();
  const grade = validateActiveGrade_(data.grade);
  const interviewDate = normalizeIsoDate_(data.interviewDate);
  const startTime = normalizeClockTime_(data.startTime);
  const endTime = normalizeClockTime_(data.endTime);
  const meetLink = (data.meetLink || "").toString().trim();
  const capacity = Number(data.capacity);
  const assignedInterviewers = normalizeInterviewGroupInterviewers_(
    data.assignedInterviewers !== undefined ? data.assignedInterviewers : data.assignedInterviewer,
    ""
  );
  const assignedInterviewer = assignedInterviewers[0] || "";
  const active = normalizeUpper_(data.active) === "NO" ? "NO" : "YES";
  const notes = (data.notes || "").toString().trim();
  if (!groupName) throw new Error("Enter an interview group name.");
  if (!interviewDate) throw new Error("Enter a valid interview date.");
  if (!startTime || !endTime || endTime <= startTime) throw new Error("Enter a valid interview start and end time.");
  if (!Number.isInteger(capacity) || capacity < 1) throw new Error("Capacity must be a whole number greater than zero.");
  if (!assignedInterviewers.length) throw new Error("Select at least one active interviewer.");
  const activeReviewers = new Set(getActiveReviewers_().map(r => normalizeEmail_(r.email)));
  // New or changed assignments must use active reviewers. However, an admin
  // may still edit the NAME/NOTES of a historical group whose previously
  // assigned reviewer was subsequently deactivated.

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId,data.grade);
    const schema = getInterviewSchemaFast_(ss);
    const sheet = schema.interviewGroupsSheet;
    // Ensures the new column even if the old fast-schema cache is still live.
    ensureHeadersOnSheet_(sheet, ["Assigned Interviewers"]);
    const duplicate = Object.values(getInterviewGroupMap_(sheet)).find(g => g.groupId !== groupId && g.groupName.toLowerCase() === groupName.toLowerCase());
    if (duplicate) throw new Error(`An interview group named "${groupName}" already exists.`);
    const now = new Date();
    if (groupId) {
      const row = findRowByHeaderValue_(sheet, "Interview Group ID", groupId);
      if (!row) throw new Error("Interview group could not be found.");
      const old = getInterviewGroupRecordById_(sheet, groupId);
      if (assignedInterviewers.some(email => !activeReviewers.has(email)) &&
          !sameInterviewerSet_(getAssignedInterviewersForGroup_(old), assignedInterviewers)) {
        throw new Error("New interviewer assignments must use active reviewer accounts.");
      }
      const historicalMemberIds = getInterviewGroupHistoricalMemberIds_(ss, schema, groupId);
      const assigned = historicalMemberIds.size;
      const assignedGrades = getInterviewGroupHistoricalAssignedGrades_(ss, schema, groupId);
      if (assignedGrades.length > 1) throw new Error("This existing interview group contains historical members from more than one grade. Correct the historical data before editing the group grade.");
      if (assignedGrades.length === 1 && assignedGrades[0] !== grade) throw new Error(`This group already contains ${assignedGrades[0]} historical member(s), so its grade cannot be changed to ${grade}.`);
      if (old && old.grade && old.grade !== grade && assigned > 0) throw new Error(`This group already has historical members and must remain ${old.grade}.`);
      const currentAssigned = countCurrentInterviewApplicantsInGroup_(schema.applicantsSheet, groupId);
      const oldCapacity = Number(old && old.capacity || 0);
      // Historical members remain preserved, but before the session starts only CURRENT
      // active members consume capacity.
      if (capacity < currentAssigned && capacity !== oldCapacity) {
        throw new Error(`Capacity cannot be lower than the ${currentAssigned} current member(s) assigned to this session.`);
      }
      const oldSessionStarted = old && (hasInterviewGroupStarted_(old) || interviewGroupHasRecords_(schema.interviewRecordsSheet, groupId));
      if (oldSessionStarted) {
        const protectedChange =
          old.grade !== grade ||
          old.interviewDate !== interviewDate ||
          old.startTime !== startTime ||
          old.endTime !== endTime ||
          Number(old.capacity || 0) !== capacity ||
          !sameInterviewerSet_(getAssignedInterviewersForGroup_(old), assignedInterviewers);
        if (protectedChange) {
          throw new Error("This interview session has already started. Its grade, schedule, capacity, and interviewer are frozen for history. Create a new Interview Group for another session. You may still update the group name, status, notes, or recover its Meet link.");
        }
      }
      if (old && old.calendarEventId && meetLink && meetLink !== old.meetLink) {
        throw new Error("This interview group is connected to a Google Calendar event. Its Meet link cannot be replaced manually because the Calendar event would still point to the original meeting.");
      }
      updateRowFields_(sheet, row, {
        "Group Name": groupName,
        "Grade": grade,
        "Interview Date": interviewDate,
        "Start Time": startTime,
        "End Time": endTime,
        "Meet Link": meetLink || old.meetLink,
        "Capacity": capacity,
        "Assigned Interviewer": assignedInterviewer,
        "Assigned Interviewers": JSON.stringify(assignedInterviewers),
        "Active": active,
        "Notes": notes,
        "Updated At": now
      });
      const refreshed = getInterviewGroupRecordById_(sheet, groupId);
      let calendarWarning = "";
      if (refreshed.calendarEventId) {
        try { syncInterviewCalendarEvent_(refreshed); } catch (err) { calendarWarning = err.message || String(err); }
      }
      const invitationChanged = old.groupName !== groupName || old.grade !== grade || old.interviewDate !== interviewDate || old.startTime !== startTime || old.endTime !== endTime || (meetLink && old.meetLink !== meetLink);
      const invitationsReset = invitationChanged ? invalidateInterviewInvitationsForGroup_(ss, groupId) : 0;
      appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_GROUP_UPDATED", groupId, groupId, `${groupName}; grade ${grade}; interviewers ${assignedInterviewers.join(", ")}; schedule ${interviewDate} ${startTime}-${endTime}; reset ${invitationsReset} invitation(s).`);
      return { success:true, groupId, updated:true, invitationsReset, calendarWarning, group:refreshed };
    }
    if (assignedInterviewers.some(email => !activeReviewers.has(email))) {
      throw new Error("Select only active reviewer accounts for a new Interview Group.");
    }
    const newGroupId = getNextSequenceId_(sheet, "Interview Group ID", "INT-");
    appendRecordByHeaders_(sheet, {
      "Interview Group ID": newGroupId,
      "Group Name": groupName,
      "Grade": grade,
      "Interview Date": interviewDate,
      "Start Time": startTime,
      "End Time": endTime,
      "Meet Link": meetLink,
      "Capacity": capacity,
      "Assigned Interviewer": assignedInterviewer,
      "Assigned Interviewers": JSON.stringify(assignedInterviewers),
      "Active": active,
      "Notes": notes,
      "Created At": now,
      "Updated At": now
    });
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_GROUP_CREATED", "", newGroupId, `${groupName}; grade ${grade}; interviewers ${assignedInterviewers.join(", ")}.`);
    const createdGroup = {
      groupId:newGroupId,
      groupName,
      grade,
      interviewDate,
      startTime,
      endTime,
      meetLink,
      calendarEventId:"",
      calendarEventLink:"",
      capacity,
      assignedInterviewer,
      assignedInterviewers,
      active,
      notes,
      assignedCount:0,
      activeAssignedCount:0,
      historicalAssignedCount:0,
      pastMemberCount:0,
      remainingCapacity:capacity,
      emailQueue:{ queued:0, processing:0, sent:0, failed:0, skipped:0 }
    };
    const createdState = getInterviewGroupSessionState_(createdGroup, undefined, false);
    createdGroup.assignmentOpen = createdState.assignmentOpen;
    createdGroup.sessionStatus = createdState.sessionStatus;
    return { success:true, groupId:newGroupId, updated:false, invitationsReset:0, group:createdGroup };
  } finally { lock.releaseLock(); }
}

function countApplicantsInInterviewGroup_(sheet, groupId) {
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const h = getSheetHeaderMap_(sheet);
  const gi = requireHeaderIndex_(h, "Interview Group");
  return sheet.getRange(2, gi + 1, sheet.getLastRow() - 1, 1).getDisplayValues().flat().filter(v => (v || "").toString().trim() === groupId).length;
}
function getCurrentInterviewGroupMemberIds_(sheet, groupId) {
  const ids = new Set();
  if (!sheet || sheet.getLastRow() < 2) return ids;
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const gi = requireHeaderIndex_(h, "Interview Group");
  const si = requireHeaderIndex_(h, "Current Stage");
  const pi = requireHeaderIndex_(h, "Interview Participation");
  rows.forEach(row => {
    if ((row[gi] || "").toString().trim() !== groupId) return;
    if (normalizeWorkflowStage_(row[si]) !== STAGES.INTERVIEW) return;
    const participation = normalizeUpper_(row[pi]) || INTERVIEW_PARTICIPATION.ACTIVE;
    if (participation !== INTERVIEW_PARTICIPATION.ACTIVE) return;
    const applicantId = (row[ai] || "").toString().trim();
    if (applicantId) ids.add(applicantId);
  });
  return ids;
}

function countCurrentInterviewApplicantsInGroup_(sheet, groupId) {
  return getCurrentInterviewGroupMemberIds_(sheet, groupId).size;
}

function createInterviewMeet(groupId) {
  const admin = requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Save the interview group before creating a Meet link.");
  if (typeof Calendar === "undefined" || !Calendar.Events) {
    throw new Error("Google Calendar API is not enabled in this Apps Script project.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Interview module is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const row = findRowByHeaderValue_(schema.interviewGroupsSheet, "Interview Group ID", id);
    if (!row) throw new Error("Interview group could not be found.");

    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    if (hasInterviewGroupStarted_(group) || interviewGroupHasRecords_(schema.interviewRecordsSheet, id)) {
      throw new Error("This interview session has already started. Its Calendar/Meet resources are now historical; create a new Interview Group for a later session.");
    }
    let current = null;
    let meetLink = group.meetLink || "";

    if (group.calendarEventId) {
      try {
        current = Calendar.Events.get("primary", group.calendarEventId);
        meetLink = extractCalendarMeetLink_(current) || meetLink;
      } catch (err) {
        throw new Error(
          `The saved Calendar event (${group.calendarEventId}) could not be opened. Verify it in Google Calendar before creating another event. ${err.message || err}`
        );
      }

      if (!meetLink) {
        try {
          current = Calendar.Events.patch(
            buildInterviewCalendarEventResource_(group, true),
            "primary",
            group.calendarEventId,
            { conferenceDataVersion:1, sendUpdates:"all" }
          );
        } catch (_) {}
      }
    } else {
      current = Calendar.Events.insert(
        buildInterviewCalendarEventResource_(group, true),
        "primary",
        { conferenceDataVersion:1, sendUpdates:"all" }
      );
      if (!current || !current.id) {
        throw new Error("Google Calendar did not return an Event ID.");
      }

      updateRowFields_(schema.interviewGroupsSheet, row, {
        "Calendar Event ID": current.id,
        "Calendar Event Link": current.htmlLink || "",
        "Updated At": new Date()
      });
    }

    if (!current || !current.id) {
      throw new Error("The Calendar event could not be resolved.");
    }

    meetLink = extractCalendarMeetLink_(current) || meetLink;
    for (let i = 0; i < 5 && !meetLink; i++) {
      Utilities.sleep(700);
      try {
        current = Calendar.Events.get("primary", current.id);
        meetLink = extractCalendarMeetLink_(current);
      } catch (_) {}
    }

    const updates = {
      "Calendar Event ID": current.id,
      "Calendar Event Link": current.htmlLink || group.calendarEventLink || "",
      "Updated At": new Date()
    };
    if (meetLink) updates["Meet Link"] = meetLink;
    updateRowFields_(schema.interviewGroupsSheet, row, updates);

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      meetLink ? "INTERVIEW_CALENDAR_MEET_CREATED" : "INTERVIEW_CALENDAR_CREATED_MEET_PENDING",
      "",
      id,
      meetLink
        ? `Calendar event ${current.id}; Meet ${meetLink}.`
        : `Calendar event ${current.id} saved; Google Meet link is still pending.`
    );

    return {
      success:true,
      groupId:id,
      meetLink:meetLink || "",
      calendarEventLink:current.htmlLink || group.calendarEventLink || "",
      pendingMeet:!meetLink
    };
  } finally {
    lock.releaseLock();
  }
}

function buildInterviewCalendarEventResource_(group, includeConferenceRequest) {
  const tz = ADMISSIONS_SCHEDULING_TIME_ZONE;
  const event = {
    summary: `DD Classroom ${group.grade || ""} Interview – ${group.groupName}`.replace(/\s+/g, " ").trim(),
    description: [`DD Classroom Admissions Interview`, `Interview Group: ${group.groupName} (${group.groupId})`, group.grade ? `Grade: ${group.grade}` : "", `Managed by the DD Classroom Admissions system.`].filter(Boolean).join("\n"),
    start: { dateTime:`${group.interviewDate}T${group.startTime}:00`, timeZone:tz },
    end: { dateTime:`${group.interviewDate}T${group.endTime}:00`, timeZone:tz },
    attendees: getAssignedInterviewersForGroup_(group).map(email => ({ email }))
  };
  if (includeConferenceRequest) event.conferenceData = { createRequest:{ requestId:`dd-interview-${group.groupId}-${Date.now()}-${Math.floor(Math.random()*100000)}`, conferenceSolutionKey:{ type:"hangoutsMeet" } } };
  return event;
}

function syncInterviewCalendarEvent_(group) {
  if (!group || !group.calendarEventId) return { updated:false };
  if (typeof Calendar === "undefined" || !Calendar.Events) throw new Error("Calendar API is not enabled.");
  const event = Calendar.Events.patch(buildInterviewCalendarEventResource_(group, false), "primary", group.calendarEventId, { conferenceDataVersion:1, sendUpdates:"all" });
  return { updated:true, event };
}

function assignApplicantsToInterviewGroup(applicantIds, groupId) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  const targetId = (groupId || "").toString().trim();
  if (!ids.length) throw new Error("Select at least one applicant.");
  if (!targetId) throw new Error("Select an interview group.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,applicantIds);
    const schema = getInterviewSchemaFast_(ss);
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, targetId);
    if (!group || group.active !== "YES") throw new Error("Select an active interview group.");
    const session = getInterviewGroupSessionState_(group, undefined, interviewGroupHasRecords_(schema.interviewRecordsSheet, targetId));
    if (!session.assignmentOpen) {
      throw new Error("This interview session has already started and is closed to new assignments. Create a new Interview Group for the later session.");
    }
    const currentMemberIds = getCurrentInterviewGroupMemberIds_(schema.applicantsSheet, targetId);
    const existingCount = currentMemberIds.size;
    const selectedSlice = getApplicantRowsByIds_(schema.applicantsSheet, ids);
    const selectedById = {};
    selectedSlice.rows.forEach(entry => {
      const applicant = rowToObject_(selectedSlice.headerInfo.headers, entry.values);
      const id = (applicant["Applicant ID"] || "").toString().trim();
      if (id) selectedById[id] = { row:entry.row, applicant };
    });
    const rows = ids.map(id => {
      const selected = selectedById[id];
      if (!selected) throw new Error(`Applicant ${id} could not be found.`);
      const row = selected.row;
      const applicant = selected.applicant;
      if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW) throw new Error(`${id} is not currently in Interview.`);
      validateInterviewApplicantMatchesGroupGrade_(applicant, group, id);
      return { id, row, applicant, oldGroup:(applicant["Interview Group"] || "").toString().trim() };
    });
    const netNew = rows.filter(r => !currentMemberIds.has(r.id)).length;
    if (existingCount + netNew > group.capacity) throw new Error(`This assignment would exceed ${group.groupName}'s capacity of ${group.capacity}.`);
    const now = new Date();
    rows.forEach(item => {
      if (item.oldGroup && item.oldGroup !== targetId) skipPendingWorkflowQueue_(ss, item.id, "INTERVIEW", item.oldGroup, `Applicant moved to ${targetId} before interview invitation delivery.`);
      updateRowFields_(schema.applicantsSheet, item.row, {
        "Interview Group":targetId,
        "Interview Result":INTERVIEW_RESULTS.PENDING,
        "Interview Participation":INTERVIEW_PARTICIPATION.ACTIVE,
        "Interview Participation Reason":"",
        "Interview Participation Updated At":now,
        "Interview Participation Updated By":admin.email,
        "Interview Invitation Sent At":"",
        "Interview Invitation Group":"",
        "Updated At":now
      });
      appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), item.id, admin.email, "INTERVIEW_GROUP_ASSIGNED", item.oldGroup, targetId, `Assigned to ${group.groupName}.`);
    });
    return { success:true, count:rows.length, groupId:targetId };
  } finally { lock.releaseLock(); }
}

function removeApplicantsFromInterviewGroup(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one applicant.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,applicantIds);
    const schema = getInterviewSchemaFast_(ss);
    const selectedSlice = getApplicantRowsByIds_(schema.applicantsSheet, ids);
    const selectedById = {};
    selectedSlice.rows.forEach(entry => {
      const applicant = rowToObject_(selectedSlice.headerInfo.headers, entry.values);
      const id = (applicant["Applicant ID"] || "").toString().trim();
      if (id) selectedById[id] = { row:entry.row, applicant };
    });
    let count = 0;
    ids.forEach(id => {
      const selected = selectedById[id];
      if (!selected) return;
      const row = selected.row;
      const applicant = selected.applicant;
      if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW) return;
      const old = (applicant["Interview Group"] || "").toString().trim();
      if (!old) return;
      skipPendingWorkflowQueue_(ss, id, "INTERVIEW", old, "Applicant removed from interview group before delivery.");
      updateRowFields_(schema.applicantsSheet, row, { "Interview Group":"", "Interview Result":INTERVIEW_RESULTS.PENDING, "Interview Invitation Sent At":"", "Interview Invitation Group":"", "Updated At":new Date() });
      appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), id, admin.email, "INTERVIEW_GROUP_REMOVED", old, "", "Applicant removed from interview group.");
      count++;
    });
    return { success:true, count };
  } finally { lock.releaseLock(); }
}
function closeInterviewApplicantParticipation(applicantId, closureReasonValue, noteValue) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  const reasonCode = normalizeUpper_(closureReasonValue);
  const note = (noteValue || "").toString().trim();
  const reasonLabels = {
    NO_LONGER_INTERESTED: "No longer interested",
    DECLINED_INTERVIEW: "Declined interview",
    REPEATED_ABSENCE: "Repeated absence / no response",
    OTHER: "Other"
  };

  if (!id) throw new Error("Applicant ID is required.");
  if (!reasonLabels[reasonCode]) throw new Error("Select a valid closure reason.");
  if (reasonCode === "OTHER" && !note) throw new Error("Enter a note when Closure Reason is Other.");

  const reason = reasonLabels[reasonCode] + (note ? ` — ${note}` : "");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const schema = getInterviewSchemaFast_(ss);
    const row = findApplicantRow_(schema.applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");
    const applicant = getRowObject_(schema.applicantsSheet, row);
    if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW) throw new Error("This applicant is no longer in the Interview stage.");
    const currentResult = normalizeUpper_(applicant["Interview Result"]) || INTERVIEW_RESULTS.PENDING;
    if (currentResult === INTERVIEW_RESULTS.PASSED || currentResult === INTERVIEW_RESULTS.DID_NOT_PASS) throw new Error("This applicant already has a final Interview result.");

    const groupId = (applicant["Interview Group"] || "").toString().trim();
    if (groupId) skipPendingWorkflowQueue_(ss, id, "INTERVIEW", groupId, `Application closed before Interview invitation delivery. Reason: ${reason}`);
    const now = new Date();
    if (normalizeUpper_(applicant["Waitlist Type"]) === WAITLIST_TYPES.INTERVIEW) clearApplicantCurrentWaitlistFields_(schema, row, now);

    updateRowFields_(schema.applicantsSheet, row, {
      "Current Stage":STAGES.FINAL_DECISION,
      "Interview Result":INTERVIEW_RESULTS.PENDING,
      "Interview Participation":INTERVIEW_PARTICIPATION.CLOSED,
      "Interview Participation Reason":reason,
      "Interview Participation Updated At":now,
      "Interview Participation Updated By":admin.email,
      "Final Decision":FINAL_DECISIONS.CLOSED,
      "Interview Invitation Sent At":"",
      "Interview Invitation Group":"",
      "Enrollment Seat Status":"",
      "Updated At":now
    });

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      id,
      admin.email,
      "INTERVIEW_APPLICATION_CLOSED",
      INTERVIEW_PARTICIPATION.ACTIVE,
      INTERVIEW_PARTICIPATION.CLOSED,
      [groupId ? `Group: ${groupId}` : "", `Closure reason: ${reason}`, "Interview Result remains Pending.", "Interview Waiting List promotion remains manual."].filter(Boolean).join("\n")
    );
    return { success:true, applicantId:id, participation:INTERVIEW_PARTICIPATION.CLOSED, reason, reasonCode, groupId, vacancyCreated:Boolean(groupId) };
  } finally {
    lock.releaseLock();
  }
}

function invalidateInterviewInvitationsForGroup_(ss, groupId) {
  const schema = getInterviewSchemaFast_(ss);
  const sheet = schema.applicantsSheet;
  if (sheet.getLastRow() < 2) return 0;

  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const gi = requireHeaderIndex_(h, "Interview Group");
  const stagei = requireHeaderIndex_(h, "Current Stage");
  const si = requireHeaderIndex_(h, "Interview Invitation Sent At");
  const igi = requireHeaderIndex_(h, "Interview Invitation Group");
  const now = new Date();
  const updates = [];
  let count = 0;

  rows.forEach((row, i) => {
    if ((row[gi] || "").toString().trim() !== groupId) return;
    if (normalizeWorkflowStage_(row[stagei]) !== STAGES.INTERVIEW) return;

    const applicantId = (row[ai] || "").toString().trim();
    const inviteGroup = (row[igi] || "").toString().trim();
    if (inviteGroup && inviteGroup !== groupId) return;

    if (row[si] || inviteGroup) count++;
    updates.push({
      row: i + 2,
      updates: {
        "Interview Invitation Sent At": "",
        "Interview Invitation Group": "",
        "Updated At": now
      }
    });
    skipPendingWorkflowQueue_(
      ss,
      applicantId,
      "INTERVIEW",
      groupId,
      "Interview schedule/details changed before delivery."
    );
  });

  batchUpdateRowsByFields_(sheet, updates);
  return count;
}
function queueInterviewInvitations(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one applicant.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const result = queueInterviewInvitationsUnlocked_(ss, ids, admin.email, "");
    result.workerScheduled = result.queued.length
      ? ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS)
      : false;
    return result;
  } finally {
    lock.releaseLock();
  }
}
function sendInterviewGroupInvitations(groupId) {
  const admin = requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Interview Group ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    if (!group || group.active !== "YES") throw new Error("Interview group could not be found or is inactive.");
    if (!getInterviewGroupSessionState_(group, undefined, interviewGroupHasRecords_(schema.interviewRecordsSheet, id)).assignmentOpen) throw new Error("This interview session has already started. Create a new group for a later interview session instead of sending new invitations from this group.");
    if (!group.meetLink) throw new Error("Create the group's Meet link before sending invitations.");

    const applicants = getApplicantsForInterviewGroup_(ss, id, false);
    if (!applicants.length) throw new Error("No applicants are assigned to this interview group.");
    applicants.forEach(item => {
      const applicantRow = findApplicantRow_(schema.applicantsSheet, item.applicantId);
      const applicant = applicantRow ? getRowObject_(schema.applicantsSheet, applicantRow) : null;
      if (!applicant) throw new Error(`Applicant ${item.applicantId} could not be found.`);
      validateInterviewApplicantMatchesGroupGrade_(applicant, group, item.applicantId);
    });

    const result = queueInterviewInvitationsUnlocked_(
      ss,
      applicants.map(a => a.applicantId),
      admin.email,
      id
    );
    result.workerScheduled = result.queued.length
      ? ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS)
      : false;
    return result;
  } finally {
    lock.releaseLock();
  }
}

function queueInterviewInvitationsUnlocked_(ss, applicantIds, requestedBy, requiredGroupId) {
  selectionFenceApplicants_(ss,applicantIds);
  const schema = getInterviewSchemaFast_(ss);
  const queueSheet = ensureEmailQueueSchema_(ss);
  const pending = getPendingEmailQueueKeyMap_(queueSheet);
  const rows = [], queued = [], skipped = [], failed = [];
  applicantIds.forEach(id => {
    try {
      const row = findApplicantRow_(schema.applicantsSheet, id);
      if (!row) throw new Error(`Applicant ${id} could not be found.`);
      const applicant = getRowObject_(schema.applicantsSheet, row);
      if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW) throw new Error("Applicant is no longer in Interview.");
      const groupId = (applicant["Interview Group"] || "").toString().trim();
      if (!groupId) throw new Error("Applicant is not assigned to an interview group.");
      if (requiredGroupId && groupId !== requiredGroupId) throw new Error("Applicant is not assigned to the selected interview group.");
      const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, groupId);
      if (!group || group.active !== "YES" || !group.meetLink) throw new Error("Interview group is not ready to send invitations.");
      if (!getInterviewGroupSessionState_(group, undefined, interviewGroupHasRecords_(schema.interviewRecordsSheet, groupId)).assignmentOpen) throw new Error("This interview session has already started. Move the applicant to a new Interview Group for the later session.");
      validateInterviewApplicantMatchesGroupGrade_(applicant, group, id);
      const alreadySent = Boolean(applicant["Interview Invitation Sent At"] && (applicant["Interview Invitation Group"] || "").toString().trim() === groupId);
      if (alreadySent) { skipped.push({ applicantId:id, message:"Interview invitation already sent for this group." }); return; }
      const key = id + "|INTERVIEW|" + groupId;
      if (pending[key]) { skipped.push({ applicantId:id, message:"Interview invitation is already queued." }); return; }
      rows.push({ "Queue ID":makeEmailQueueId_(), "Applicant ID":id, "Email Type":"INTERVIEW", "Exam Group ID":groupId, "Resend":"NO", "Requested By":requestedBy, "Requested At":new Date(), "Status":EMAIL_QUEUE_STATUSES.QUEUED, "Attempts":0, "Last Attempt At":"", "Sent At":"", "Error Message":"" });
      queued.push(id); pending[key] = true;
    } catch (err) { failed.push({ applicantId:id, message:err.message || String(err) }); }
  });
  if (rows.length) appendEmailQueueRecords_(queueSheet, rows);
  return { success:failed.length === 0, queued, skipped, failed };
}
function sendInterviewInvitation(applicantId, resend, requestId) {
  const admin = requireRole_("ADMIN");
  if (resend && !/^[A-Za-z0-9:_-]{8,128}$/.test(String(requestId || ""))) throw new Error("A stable resend request ID is required. Refresh the interface before resending.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");
  try {
    const ss=SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    return sendInterviewInvitationUnlocked_(
      buildInterviewEmailContext_(ss),
      (applicantId || "").toString().trim(),
      Boolean(resend),
      admin.email, requestId
    );
  } finally {
    lock.releaseLock();
  }
}

function buildInterviewEmailContext_(ss) {
  const schema = getInterviewSchemaFast_(ss);
  // The template may be missing in projects upgraded from an earlier Interview build.
  // Verify/create it immediately before reading from the cached Email Templates registry.
  ensureInterviewEmailTemplates_(ss);
  return { ss, applicantsSheet:schema.applicantsSheet, groupsSheet:schema.interviewGroupsSheet, interviewRecordsSheet:schema.interviewRecordsSheet, emailLogSheet:requireSheet_(ss, SHEETS.EMAIL_LOG), auditSheet:requireSheet_(ss, SHEETS.AUDIT_LOG), template:getEmailTemplate_("TPL-INTERVIEW"), systemName:getSetting_("SYSTEM_NAME") || "DD Classroom Admissions" };
}

function sendInterviewInvitationUnlocked_(context, applicantId, resend, actorEmail, deliveryRequestId) {
  if (resend && !/^[A-Za-z0-9:_-]{8,128}$/.test(String(deliveryRequestId || ""))) throw new Error("A stable resend request ID is required. Refresh the interface before resending.");
  if (!applicantId) throw new Error("Applicant ID is required.");
  const row = findApplicantRow_(context.applicantsSheet, applicantId);
  if (!row) throw new Error("Applicant could not be found.");
  const applicant = getRowObject_(context.applicantsSheet, row);
  selectionFenceApplicants_(context.ss,[applicant]);
  if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW) throw new Error("Applicant is no longer in Interview.");
  const groupId = (applicant["Interview Group"] || "").toString().trim();
  const group = getInterviewGroupRecordById_(context.groupsSheet, groupId);
  if (!group) throw new Error("Interview group could not be found.");
  if (group.active !== "YES") throw new Error("Interview group is inactive.");
  if (!getInterviewGroupSessionState_(group, undefined, interviewGroupHasRecords_(context.interviewRecordsSheet, groupId)).assignmentOpen) throw new Error("This interview session has already started. For a later interview, move the applicant to a new Interview Group before sending an invitation.");
  if (!group.meetLink) throw new Error("Interview group does not have a Meet link.");
  validateInterviewApplicantMatchesGroupGrade_(applicant, group, applicantId);
  const sent = applicant["Interview Invitation Sent At"];
  const sentGroup = (applicant["Interview Invitation Group"] || "").toString().trim();
  const alreadySent = Boolean(sent && sentGroup === groupId);
  if (resend && !alreadySent) throw new Error("Interview invitation can only be resent after it has been sent successfully.");
  if (!resend && alreadySent) throw new Error("Interview invitation has already been sent for this group. Use Resend instead.");
  const recipient = normalizeEmail_(applicant["Email"]);
  if (!recipient) throw new Error("Applicant does not have an email address.");
  const variables = {
    name:applicant["Full Name"] || "",
    applicantId:applicant["Applicant ID"] || "",
    interviewGroup:group.groupName,
    afghanistanDate:formatEntryExamInTimeZone_(group.interviewDate, group.startTime, "Asia/Kabul", "MMMM d, yyyy"),
    afghanistanSolarHijriDate:formatEntryExamSolarHijriDate_(group.interviewDate, group.startTime),
    afghanistanSolarHijriDateDari:formatEntryExamSolarHijriDateDari_(group.interviewDate, group.startTime),
    afghanistanStartTime:formatEntryExamInTimeZone_(group.interviewDate, group.startTime, "Asia/Kabul", "h:mm a"),
    afghanistanEndTime:formatEntryExamInTimeZone_(group.interviewDate, group.endTime, "Asia/Kabul", "h:mm a"),
    meetLink:group.meetLink
  };
  const renderedEmail = renderBilingualEmailTemplate_(context.template, variables);
  const subject = renderedEmail.subject;
  const htmlBody = renderedEmail.htmlBody;
  const emailAttempt = createEmailAttempt_(context.emailLogSheet, applicantId, "INTERVIEW", context.template.templateId, recipient, subject, actorEmail, JSON.stringify(["INTERVIEW",group.groupId,resend ? deliveryRequestId : "INITIAL"]));
  deliverEmailAttempt_(context.emailLogSheet,emailAttempt,recipient,subject,htmlToPlainText_(htmlBody),{htmlBody,name:context.systemName});
  const now = emailAttempt.reconciled ? new Date(emailAttempt.sentAt) : new Date();
  updateRowFields_(context.applicantsSheet, row, { "Interview Invitation Sent At":now, "Interview Invitation Group":groupId, "Updated At":now });
  appendAuditLog_(context.auditSheet, applicantId, actorEmail, resend ? "INTERVIEW_INVITATION_RESENT" : "INTERVIEW_INVITATION_SENT", "", groupId, `${group.groupName} invitation sent to ${recipient}.`);
  return { success:true, applicantId, recipientEmail:recipient, groupId, resent:Boolean(resend), sentAt:formatDateForWeb_(now) };
}

function getApplicantsForInterviewGroup_(ss, groupId, includeCompleted) {
  const schema = getInterviewSchemaFast_(ss);
  const sheet = schema.applicantsSheet;
  if (sheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(sheet);
  const fields=["Applicant ID","Full Name","Email","Applied Grade","Current Stage","Interview Group","Interview Result"];
  const indexes=fields.map(field=>requireHeaderIndex_(h,field)),firstColumn=Math.min(...indexes),width=Math.max(...indexes)-firstColumn+1;
  // Keep the original single applicant snapshot; identity and membership must
  // remain aligned even if a manual sort occurs while the request is running.
  const rows = sheet.getRange(2, firstColumn+1, sheet.getLastRow()-1, width).getValues();
  const idx = name => requireHeaderIndex_(h, name)-firstColumn;
  const records = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  return rows.map((row, i) => {
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    const currentGroupId = (row[idx("Interview Group")] || "").toString().trim();
    const latestInterview = records[`${applicantId}|${groupId}`] || null;
    return {
      row:i+2,
      applicantId,
      fullName:row[idx("Full Name")] || "",
      email:row[idx("Email")] || "",
      appliedGrade:row[idx("Applied Grade")] || "",
      currentStage:normalizeWorkflowStage_(row[idx("Current Stage")]),
      groupId,
      currentGroupId,
      interviewResult:normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING,
      latestInterview
    };
  }).filter(a =>
    a.applicantId &&
    (a.currentGroupId === groupId || (includeCompleted && Boolean(a.latestInterview))) &&
    (includeCompleted || a.currentStage === STAGES.INTERVIEW)
  );
}


function allocateEnrollmentSeatAfterInterviewPass_(ss, schema, applicantRow, applicant, actorEmail, now) {
  selectionFenceApplicants_(ss,[applicant]);
  const grade = getApplicantAdmissionsGrade_(applicant);
  if (!grade) throw new Error("This applicant does not have a valid admissions grade.");

  const target = getEnrollmentSeatTargetForGrade_(schema, grade);
  const occupiedBefore = countOccupiedEnrollmentSeatsByGrade_(
    schema.applicantsSheet,
    grade,
    applicant["Applicant ID"]
  );

  // Close out the applicant's earlier Interview Waiting List state, if any.
  const previousWaitlistType = normalizeUpper_(applicant["Waitlist Type"]);
  if (
    previousWaitlistType === WAITLIST_TYPES.INTERVIEW &&
    normalizeUpper_(applicant["Waitlist Status"]) === WAITLIST_STATUSES.ACTIVE
  ) {
    exitApplicantWaitlist_(
      schema,
      applicantRow,
      applicant,
      WAITLIST_TYPES.INTERVIEW,
      "Interview completed.",
      actorEmail,
      now
    );
  }

  if (target > 0 && occupiedBefore >= target) {
    const draw = getActiveInterviewSelectionDrawForGrade_(
      schema.interviewSelectionDrawsSheet,
      grade
    );
    const sourceId = (applicant["Interview Selection Draw ID"] || "").toString().trim() || (draw ? draw.drawId : grade);
    const position = getNextWaitlistPosition_(
      schema.waitingListSheet,
      WAITLIST_TYPES.ENROLLMENT,
      grade
    );

    addApplicantToWaitlist_(
      schema,
      applicantRow,
      applicant,
      WAITLIST_TYPES.ENROLLMENT,
      grade,
      position,
      sourceId,
      now
    );

    updateRowFields_(schema.applicantsSheet, applicantRow, {
      "Interview Result":INTERVIEW_RESULTS.PASSED,
      "Current Stage":STAGES.FINAL_DECISION,
      "Final Decision":FINAL_DECISIONS.WAITLISTED,
      "Enrollment Seat Status":ENROLLMENT_SEAT_STATUSES.WAITLISTED,
      "Enrollment Seat Occupied At":"",
      "Enrollment Seat Released At":"",
      "Enrollment Seat Release Reason":"",
      "Enrollment Cohort":"",
      "Enrollment Cohort ID":"",
      "Code of Conduct Sent At":"",
      "Code of Conduct Accepted At":"",
      "Code of Conduct File ID Sent":"",
      "Moodle Exported At":"",
      "Moodle Exported Cohort ID":"",
      "Enrollment Completed At":"",
      "Updated At":now
    });

    let emailQueued = false;
    try {
      const queued = queueWaitlistEmailUnlocked_(
        ss,
        schema,
        applicant["Applicant ID"],
        WAITLIST_TYPES.ENROLLMENT,
        actorEmail
      );
      emailQueued = Boolean(queued && queued.queued);
      if (emailQueued) ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
    } catch (err) {
      console.warn(`Could not queue Enrollment Waiting List email for ${applicant["Applicant ID"]}: ${err && err.message ? err.message : err}`);
    }

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      applicant["Applicant ID"],
      actorEmail,
      "ENROLLMENT_WAITLIST_ADDED",
      `${occupiedBefore}/${target}`,
      `WAITLIST #${position}`,
      `${grade}; all ${target} enrollment seats were occupied when the applicant passed Interview.`
    );

    return {
      currentStage:STAGES.FINAL_DECISION,
      finalDecision:FINAL_DECISIONS.WAITLISTED,
      enrollmentSeatStatus:ENROLLMENT_SEAT_STATUSES.WAITLISTED,
      waitlistType:WAITLIST_TYPES.ENROLLMENT,
      waitlistPosition:position,
      enrollmentTarget:target,
      occupiedSeats:occupiedBefore,
      waitlistEmailQueued:emailQueued
    };
  }

  clearApplicantCurrentWaitlistFields_(schema, applicantRow, now);
  updateRowFields_(schema.applicantsSheet, applicantRow, {
    "Interview Result":INTERVIEW_RESULTS.PASSED,
    "Current Stage":STAGES.FINAL_DECISION,
    "Final Decision":FINAL_DECISIONS.PENDING_ENROLLMENT,
    "Enrollment Seat Status":ENROLLMENT_SEAT_STATUSES.OCCUPIED,
    "Enrollment Seat Occupied At":now,
    "Enrollment Seat Released At":"",
    "Enrollment Seat Release Reason":"",
    "Updated At":now
  });

  appendAuditLog_(
    requireSheet_(ss, SHEETS.AUDIT_LOG),
    applicant["Applicant ID"],
    actorEmail,
    "ENROLLMENT_SEAT_OCCUPIED",
    target > 0 ? `${occupiedBefore}/${target}` : String(occupiedBefore),
    target > 0 ? `${occupiedBefore + 1}/${target}` : String(occupiedBefore + 1),
    `${grade}; seat occupied automatically after Interview PASS.`
  );

  return {
    currentStage:STAGES.FINAL_DECISION,
    finalDecision:FINAL_DECISIONS.PENDING_ENROLLMENT,
    enrollmentSeatStatus:ENROLLMENT_SEAT_STATUSES.OCCUPIED,
    waitlistType:"",
    waitlistPosition:"",
    enrollmentTarget:target,
    occupiedSeats:occupiedBefore + 1,
    waitlistEmailQueued:false
  };
}

// Load notes only when a participant is opened. Never send other groups' notes
// or build the complete Interview Records history for a roster refresh.
function getInterviewApplicantNoteHistory(applicantId, groupId) {
  const user = getCurrentUserRecord_();
  if (!user || !["ADMIN", "SUPER_ADMIN", "REVIEWER"].includes(user.role)) {
    throw new Error("You are not authorized to view interview notes.");
  }
  const id = (applicantId || "").toString().trim();
  const group = (groupId || "").toString().trim();
  if (!id || !group) throw new Error("Applicant ID and Interview Group ID are required.");
  // A read must not initialize schemas or email templates as a side effect.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const schema = {
    applicantsSheet:requireSheet_(ss, SHEETS.APPLICANTS),
    interviewGroupsSheet:requireSheet_(ss, SHEETS.INTERVIEW_GROUPS),
    interviewRecordsSheet:requireSheet_(ss, SHEETS.INTERVIEW_RECORDS)
  };
  const interviewGroup = getInterviewGroupRecordById_(schema.interviewGroupsSheet, group);
  if (!interviewGroup) throw new Error("Interview group could not be found.");
  if (user.role === "REVIEWER" && !isAssignedInterviewerForGroup_(interviewGroup, user.email)) {
    throw new Error("You are not an assigned interviewer for this group.");
  }
  const applicant = getApplicantRowDataById_(schema.applicantsSheet, id);
  if (!applicant) throw new Error("Applicant could not be found.");
  const sheet = schema.interviewRecordsSheet;
  const lastRow = sheet.getLastRow();
  const entries = [];
  if (lastRow >= 2) {
    const h = getSheetHeaderMap_(sheet);
    const idx = name => requireHeaderIndex_(h, name);
    const numbers = sheet.getRange(2, idx("Applicant ID") + 1, lastRow - 1, 1)
      .createTextFinder(id).matchEntireCell(true).matchCase(false).useRegularExpression(false)
      .findAll().map(match => match.getRow()).sort((a, b) => a - b);
    // Coalesce adjacent matches without falling back to a full-table read.
    const runs = [];
    numbers.forEach(row => {
      const last = runs[runs.length - 1];
      if (last && row === last.end + 1) last.end = row;
      else runs.push({ start:row, end:row });
    });
    runs.forEach(run => {
      sheet.getRange(run.start, 1, run.end - run.start + 1, h.headers.length).getValues()
        .forEach((row, offset) => {
          if ((row[idx("Interview Group ID")] || "").toString().trim() !== group) return;
          entries.push({
            recordId:(row[idx("Interview Record ID")] || "").toString().trim(),
            notes:(row[idx("Interviewer Notes")] || "").toString(),
            enteredBy:normalizeEmail_(row[idx("Entered By")]),
            enteredAt:formatDateForWeb_(row[idx("Entered At")]),
            order:toTimestamp_(row[idx("Entered At")]),
            row:run.start + offset
          });
        });
    });
  }
  if ((applicant.rowData.object["Interview Group"] || "").toString().trim() !== group && !entries.length) {
    throw new Error("This applicant is not associated with the requested Interview group.");
  }
  // Undated legacy entries keep sheet order before dated entries; equal times
  // keep sheet order. Preserve duplicate legacy text and its stored attribution.
  entries.sort((a, b) => (a.order === null ? -Infinity : a.order) - (b.order === null ? -Infinity : b.order) || a.row - b.row);
  return { applicantId:id, groupId:group, notes:entries.filter(entry => entry.notes.trim()).map(entry => ({
    recordId:entry.recordId, notes:entry.notes, enteredBy:entry.enteredBy, enteredAt:entry.enteredAt
  })) };
}

function saveInterviewApplicantRecord(applicantId, payload) {
  const user = getCurrentUserRecord_();
  if (!user || (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN" && user.role !== "REVIEWER")) throw new Error("You are not authorized to record interview results.");
  const data = payload || {};
  const id = (applicantId || "").toString().trim();
  const attendance = normalizeUpper_(data.attendance) || INTERVIEW_ATTENDANCE.PENDING;
  let result = normalizeUpper_(data.result) || INTERVIEW_RESULTS.PENDING;
  const scoreText = data.score == null ? "" : data.score.toString().trim();
  const notes = (data.notes || "").toString().trim();
  const followUp = normalizeUpper_(data.followUpRequired) === "YES" ? "YES" : "NO";
  const expectedInterviewGroupId = (data.expectedInterviewGroupId || "").toString().trim();
  const requestId = (data.requestId || "").toString().trim();
  if(requestId && !/^[A-Za-z0-9:_-]{8,128}$/.test(requestId))throw new Error("Invalid Interview save request ID.");
  if (!id) throw new Error("Applicant ID is required.");
  if (!Object.values(INTERVIEW_ATTENDANCE).includes(attendance)) throw new Error("Select a valid attendance status.");
  if (!Object.values(INTERVIEW_RESULTS).includes(result)) throw new Error("Select a valid interview result.");
  let score = "";
  if (scoreText !== "") { score = Number(scoreText); if (!Number.isFinite(score) || score < 0 || score > 100) throw new Error("Interview score must be between 0 and 100."); }
  // Attendance and outcome are separate concepts. An applicant who was Absent,
  // Rescheduled, or is still Pending has not completed the interview, so the
  // result must remain Pending. Do not silently convert a conflicting choice.
  if (
    (attendance === INTERVIEW_ATTENDANCE.ABSENT || attendance === INTERVIEW_ATTENDANCE.RESCHEDULED || attendance === INTERVIEW_ATTENDANCE.PENDING) &&
    result !== INTERVIEW_RESULTS.PENDING
  ) {
    throw new Error("Interview Result must remain Pending until Attendance is Present.");
  }
  if ((result === INTERVIEW_RESULTS.PASSED || result === INTERVIEW_RESULTS.DID_NOT_PASS) && attendance !== INTERVIEW_ATTENDANCE.PRESENT) {
    throw new Error("Passed or Did Not Pass requires Attendance = Present.");
  }
  if (attendance !== INTERVIEW_ATTENDANCE.PRESENT && score !== "") {
    throw new Error("Interview Score can only be recorded when Attendance is Present.");
  }
  // Attendance is independently savable. An empty new-note field must stay
  // empty in the appended record, never copy an earlier interviewer's note.

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("Interview records are currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const schema = getInterviewSchemaFast_(ss);
    const applicantMatch = getApplicantRowDataById_(schema.applicantsSheet, id);
    if (!applicantMatch) throw new Error("Applicant could not be found.");
    const applicantRow = applicantMatch.row;
    const applicantRowData = applicantMatch.rowData;
    const applicant = applicantRowData.object;
    const groupId = (applicant["Interview Group"] || "").toString().trim();
    if (!groupId) throw new Error("Applicant is not assigned to an interview group.");
    if (user.role === "REVIEWER") {
      if (!expectedInterviewGroupId) throw new Error("Interview group context is required. Reopen the group and try again.");
    }
    if (expectedInterviewGroupId && expectedInterviewGroupId !== groupId) {
      throw new Error("This applicant is no longer assigned to the Interview group you opened. Refresh the group before recording an update.");
    }
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, groupId);
    if (!group) throw new Error("Interview group could not be found.");
    validateInterviewApplicantMatchesGroupGrade_(applicant, group, id);
    const invitationGroup = (applicant["Interview Invitation Group"] || "").toString().trim();
    if (!applicant["Interview Invitation Sent At"] || invitationGroup !== groupId) {
      throw new Error("Send the Interview invitation for this group before recording attendance, notes, or results.");
    }
    if (user.role === "REVIEWER" && !isAssignedInterviewerForGroup_(group, user.email)) {
      throw new Error("You are not an assigned interviewer for this group.");
    }
    if (user.role === "REVIEWER") {
      // Manual start or scheduled start can be validated without scanning the
      // Interview Records table. Only scan records for the legacy fallback case.
      let session = getInterviewGroupSessionState_(group, undefined, false);
      if (!session.started) {
        session = getInterviewGroupSessionState_(
          group,
          undefined,
          interviewGroupHasRecords_(schema.interviewRecordsSheet, groupId)
        );
      }
      if (!session.started) throw new Error("Start the Interview session before recording attendance, notes, or results.");
    }
    const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
    const recordsSheet=schema.interviewRecordsSheet;
    if(getSheetHeaderMap_(recordsSheet).map["Save State"]==null) {
      if(stage!==STAGES.INTERVIEW)throw new Error("This applicant is no longer in the Interview stage.");
      selectionFenceApplicants_(ss,[applicant]);
      ensureHeadersOnSheet_(recordsSheet,["Save State"]);
    }
    const digest=selectionJournalHash_([id,groupId,attendance,result,score,notes,followUp]);
    const stable = value => value instanceof Date ? value.toISOString() : value == null ? "" : value;
    const seal = state => JSON.stringify({...state,hash:selectionJournalHash_(state)});
    const history=getHistoryRowsForApplicant_(recordsSheet,id), saved=[];
    history.forEach(record=>{
      if(!record["Save State"]) {
        if(!record.Attendance && !record["Interview Result"] && !record["Interviewer Notes"] && record.Score!==0 && !record.Score)throw new Error("Incomplete Interview history requires reconciliation before another save.");
        return;
      }
      let parsed;try {parsed=JSON.parse(record["Save State"]);} catch (_) {throw new Error("Interview save checkpoint is damaged; reconcile it before retrying.");}
      const {hash,...state}=parsed;
      if(hash!==selectionJournalHash_(state) || state.recordId!==record["Interview Record ID"] || state.applicantId!==id || state.groupId!==record["Interview Group ID"])throw new Error("Interview save checkpoint does not match its record.");
      saved.push({record,state});
    });
    const pending=saved.filter(item=>item.state.phase!=="COMMITTED");
    if(pending.length>1)throw new Error("Conflicting unfinished Interview saves require reconciliation.");
    if(requestId && saved.filter(item=>item.state.key===requestId).length>1)throw new Error("Duplicate Interview request identities require reconciliation.");
    let prior=requestId?saved.find(item=>item.state.key===requestId):pending[0];
    if(prior && (prior.state.actor!==user.email || prior.state.digest!==digest || prior.state.groupId!==groupId))throw new Error("This Interview request belongs to a different assessment. Reopen the participant after reconciliation.");
    if(prior?.state.phase==="COMMITTED") {
      const record=prior.record;
      if(selectionJournalHash_([id,groupId,record.Attendance,record["Interview Result"],record.Score,record["Interviewer Notes"],record["Follow-up Required"]])!==digest || record["Entered By"]!==prior.state.actor || toTimestamp_(record["Entered At"])!==toTimestamp_(prior.state.at))throw new Error("The committed Interview record changed; reconcile it before acknowledging this request.");
      return {...prior.state.reply,notes:record["Interviewer Notes"]};
    }
    if(pending.length && prior!==pending[0])throw new Error("Finish the existing Interview save before recording another assessment.");
    if (stage !== STAGES.INTERVIEW && !prior) throw new Error("This applicant is no longer in the Interview stage.");
    if (result === INTERVIEW_RESULTS.PASSED && !getApplicantAdmissionsGrade_(applicant)) {
      throw new Error("This applicant does not have a valid admissions grade, so an enrollment seat cannot be allocated.");
    }
    selectionFenceApplicants_(ss,[applicant]);
    const now = prior ? new Date(prior.state.at) : new Date();
    const recordId = prior ? prior.state.recordId : getNextSequenceId_(recordsSheet, "Interview Record ID", "INR-");
    const affected=["Interview Result","Current Stage","Final Decision","Enrollment Seat Status","Enrollment Seat Occupied At","Enrollment Seat Released At","Enrollment Seat Release Reason","Enrollment Cohort","Enrollment Cohort ID","Code of Conduct Sent At","Code of Conduct Accepted At","Code of Conduct File ID Sent","Moodle Exported At","Moodle Exported Cohort ID","Enrollment Completed At","Waitlist Type","Waitlist Status","Waitlist Position","Waitlist Source ID","Waitlist Entered At","Waitlist Promoted At","Waitlist Exit At","Waitlist Exit Reason","Waitlist Email Sent At","Updated At"];
    const before=Object.fromEntries(affected.map(field=>[field,stable(applicant[field])]));
    const waitlistHash=selectionJournalHash_(getHistoryRowsForApplicant_(schema.waitingListSheet,id).map(record=>Object.fromEntries(Object.entries(record).map(([key,value])=>[key,stable(value)]))));
    const state=prior?prior.state:{v:1,key:requestId || Utilities.getUuid(),recordId,applicantId:id,actor:user.email,groupId,digest,at:now.toISOString(),before,waitlistHash,phase:"PREPARED"};
    if(!prior) {
      if(seal(state).length>45000)throw new Error("Interview checkpoint exceeds the safe record size.");
      // Save the identity/checkpoint first; a partial append cannot duplicate a note.
      appendRecordByHeaders_(recordsSheet,{"Interview Record ID":recordId,"Applicant ID":id,"Interview Group ID":groupId,"Save State":seal(state)});
      SpreadsheetApp.flush();
      const verified=getHistoryRowsForApplicant_(recordsSheet,id).filter(record=>record["Interview Record ID"]===recordId);
      if(verified.length!==1 || verified[0]["Save State"]!==seal(state))throw new Error("Interview save identity could not be verified.");
      prior={record:verified[0],state};
    }
    const recordRow=findRowByValue_(recordsSheet,"Interview Record ID",recordId);
    const recordFields={
      "Interview Record ID":recordId,
      "Applicant ID":id,
      "Interview Group ID":groupId,
      "Attendance":attendance,
      "Interview Result":result,
      "Score":score,
      "Interviewer Notes":notes,
      "Follow-up Required":followUp,
      "Entered By":user.email,
      "Entered At":now,
      "Updated At":now
    };
    if(state.phase==="PREPARED") {
      if(Object.entries(recordFields).some(([field,value])=>prior.record[field]!=="" && prior.record[field]!=null && stable(prior.record[field])!==stable(value)))throw new Error("Interview record changed during preparation; reconcile it before retrying.");
      updateRowFields_(recordsSheet,recordRow,recordFields);
      const verified=getRowObject_(recordsSheet,recordRow);
      if(Object.entries(recordFields).some(([field,value])=>stable(verified[field])!==stable(value)))throw new Error("Interview record preparation could not be verified.");
      state.phase="APPLYING";
      updateRowFields_(recordsSheet,recordRow,{"Save State":seal(state)});SpreadsheetApp.flush();
    } else if(Object.entries(recordFields).some(([field,value])=>stable(prior.record[field])!==stable(value)))throw new Error("Interview record changed after preparation; reconcile it before retrying.");
    const unchanged=selectionJournalHash_(before)===selectionJournalHash_(state.before) && waitlistHash===state.waitlistHash;
    const applied=toTimestamp_(applicant["Updated At"])===now.getTime() && normalizeUpper_(applicant["Interview Result"])===result &&
      (result===INTERVIEW_RESULTS.PASSED ? stage===STAGES.FINAL_DECISION && (normalizeUpper_(applicant["Enrollment Seat Status"])===ENROLLMENT_SEAT_STATUSES.OCCUPIED && normalizeUpper_(applicant["Final Decision"])===FINAL_DECISIONS.PENDING_ENROLLMENT || normalizeUpper_(applicant["Enrollment Seat Status"])===ENROLLMENT_SEAT_STATUSES.WAITLISTED && normalizeUpper_(applicant["Final Decision"])===FINAL_DECISIONS.WAITLISTED) : result===INTERVIEW_RESULTS.DID_NOT_PASS ? stage===STAGES.FINAL_DECISION && normalizeUpper_(applicant["Final Decision"])===FINAL_DECISIONS.NOT_SELECTED && !applicant["Enrollment Seat Status"] : stage===STAGES.INTERVIEW && stable(applicant["Final Decision"])===state.before["Final Decision"]);
    if(!unchanged && !applied)throw new Error("Interview application is partially applied or changed. Reconcile this record before retrying; no second assessment was created.");
    if(applied && result===INTERVIEW_RESULTS.PASSED) {
      const occupied=normalizeUpper_(applicant["Enrollment Seat Status"])===ENROLLMENT_SEAT_STATUSES.OCCUPIED;
      const cleared=occupied?affected.filter(field=>field.indexOf("Waitlist ")===0).concat(["Enrollment Seat Released At","Enrollment Seat Release Reason"]):["Enrollment Seat Occupied At","Enrollment Seat Released At","Enrollment Seat Release Reason","Enrollment Cohort","Enrollment Cohort ID","Code of Conduct Sent At","Code of Conduct Accepted At","Code of Conduct File ID Sent","Moodle Exported At","Moodle Exported Cohort ID","Enrollment Completed At"];
      if(cleared.some(field=>stable(applicant[field])!=="") || occupied && toTimestamp_(applicant["Enrollment Seat Occupied At"])!==now.getTime())throw new Error("Interview seat fields are partially applied; reconcile this record before retrying.");
    }
    let nextStage = STAGES.INTERVIEW;
    let finalDecision = (applicant["Final Decision"] || "").toString().trim();
    let seatOutcome = {
      currentStage:nextStage,
      finalDecision,
      enrollmentSeatStatus:normalizeUpper_(applicant["Enrollment Seat Status"]) || "",
      waitlistType:normalizeUpper_(applicant["Waitlist Type"]) || "",
      waitlistPosition:applicant["Waitlist Position"] || "",
      enrollmentTarget:0,
      occupiedSeats:0,
      waitlistEmailQueued:false
    };

    if(applied) {
      nextStage=stage;
      if(result===INTERVIEW_RESULTS.PASSED && seatOutcome.enrollmentSeatStatus===ENROLLMENT_SEAT_STATUSES.WAITLISTED) {
        const active=getHistoryRowsForApplicant_(schema.waitingListSheet,id).filter(row=>row["Waitlist Type"]===WAITLIST_TYPES.ENROLLMENT && row.Status===WAITLIST_STATUSES.ACTIVE);
        if(active.length!==1 || active[0].Position!==applicant["Waitlist Position"] || active[0]["Source ID"]!==applicant["Waitlist Source ID"])throw new Error("Interview waitlist application requires reconciliation.");
      }
      if(result===INTERVIEW_RESULTS.PASSED) {
        const audit=requireSheet_(ss,SHEETS.AUDIT_LOG),existing=getHistoryRowsForApplicant_(audit,id);
        if(!existing.some(row=>["ENROLLMENT_SEAT_OCCUPIED","ENROLLMENT_WAITLIST_ADDED","INTERVIEW_ALLOCATION_RECONCILED"].includes(row.Action) && toTimestamp_(row.Timestamp)>=now.getTime()))appendAuditLog_(audit,id,user.email,"INTERVIEW_ALLOCATION_RECONCILED",state.before["Enrollment Seat Status"],seatOutcome.enrollmentSeatStatus,`Record: ${recordId}. Reconciled persisted Interview allocation after interruption; original live seat-count summary is unavailable.`);
      }
    } else if (result === INTERVIEW_RESULTS.PASSED) {
      seatOutcome = allocateEnrollmentSeatAfterInterviewPass_(
        ss,
        schema,
        applicantRow,
        applicant,
        user.email,
        now
      );
      nextStage = seatOutcome.currentStage;
      finalDecision = seatOutcome.finalDecision;
    } else if (result === INTERVIEW_RESULTS.DID_NOT_PASS) {
      nextStage = STAGES.FINAL_DECISION;
      finalDecision = FINAL_DECISIONS.NOT_SELECTED;
      if (normalizeUpper_(applicant["Waitlist Type"]) === WAITLIST_TYPES.INTERVIEW) {
        clearApplicantCurrentWaitlistFields_(schema, applicantRow, now);
      }
      updateRowFields_(schema.applicantsSheet, applicantRow, {
        "Interview Result":result,
        "Current Stage":nextStage,
        "Final Decision":finalDecision,
        "Enrollment Seat Status":"",
        "Updated At":now
      });
    } else {
      updateRowFieldsFromData_(schema.applicantsSheet, applicantRow, applicantRowData, {
        "Interview Result":result,
        "Current Stage":nextStage,
        "Final Decision":finalDecision,
        "Updated At":now
      });
    }

    // PASS is persisted inside allocateEnrollmentSeatAfterInterviewPass_ so the
    // Applicants row does not need a second read/write here.

    const auditSheet=requireSheet_(ss, SHEETS.AUDIT_LOG),reference=`Record: ${recordId}`;
    const logged=getHistoryRowsForApplicant_(auditSheet,id).filter(row=>row.Action==="INTERVIEW_RECORD_SAVED" && String(row.Details || "").split("\n").includes(reference));
    if(logged.length>1 || logged.some(row=>row["New Value"]!==`${result} / ${nextStage}`))throw new Error("Interview acknowledgement history is inconsistent.");
    if(!logged.length)appendAuditLog_(
      auditSheet,
      id,
      user.email,
      "INTERVIEW_RECORD_SAVED",
      STAGES.INTERVIEW,
      `${result} / ${nextStage}`,
      [
        reference,
        `Group: ${group.groupName} (${groupId})`,
        `Attendance: ${attendance}`,
        score !== "" ? `Score: ${score}` : "",
        result === INTERVIEW_RESULTS.PASSED && seatOutcome.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.WAITLISTED
          ? `Enrollment Waiting List position: ${seatOutcome.waitlistPosition}`
          : "",
        result === INTERVIEW_RESULTS.PASSED && seatOutcome.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.OCCUPIED
          ? `Enrollment seat occupied${seatOutcome.enrollmentTarget ? ` (${seatOutcome.occupiedSeats}/${seatOutcome.enrollmentTarget})` : ""}`
          : "",
        notes ? `Notes: ${notes}` : "",
        followUp === "YES" ? "Follow-up required" : ""
      ].filter(Boolean).join("\n")
    );

    const reply = {
      success:true,
      applicantId:id,
      recordId,
      result,
      attendance,
      currentStage:nextStage,
      finalDecision,
      enrollmentSeatStatus:seatOutcome.enrollmentSeatStatus || "",
      waitlistType:seatOutcome.waitlistType || "",
      waitlistPosition:seatOutcome.waitlistPosition || "",
      enrollmentTarget:seatOutcome.enrollmentTarget || 0,
      occupiedSeats:seatOutcome.occupiedSeats || 0,
      waitlistEmailQueued:Boolean(seatOutcome.waitlistEmailQueued),
      groupId,
      score,
      notes,
      followUpRequired:followUp,
      enteredAt:formatDateForWeb_(now)
    };
    SpreadsheetApp.flush();
    const verifiedAudit=getHistoryRowsForApplicant_(auditSheet,id).filter(row=>row.Action==="INTERVIEW_RECORD_SAVED" && String(row.Details || "").split("\n").includes(reference));
    if(verifiedAudit.length!==1 || verifiedAudit[0]["New Value"]!==`${result} / ${nextStage}`)throw new Error("Interview acknowledgement could not be verified.");
    const {notes:storedNote,...acknowledgement}=reply; // Note text already lives in its immutable record.
    state.phase="COMMITTED";state.reply=acknowledgement;
    updateRowFields_(recordsSheet,recordRow,{"Save State":seal(state)});SpreadsheetApp.flush();
    return reply;
  } finally { lock.releaseLock(); }
}

function startReviewerInterviewGroup(groupId) {
  const reviewer = requireRole_("REVIEWER");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Interview Group ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview session is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    if (!group) throw new Error("Interview group could not be found.");
    if (!isAssignedInterviewerForGroup_(group, reviewer.email)) throw new Error("You are not an assigned interviewer for this group.");
    if (normalizeUpper_(group.active) !== "YES") throw new Error("This Interview group is inactive.");
    if (group.interviewStartedAtMillis) return { success:true, groupId:id, alreadyStarted:true, startedAt:group.interviewStartedAt };
    const currentRoster = getCurrentInterviewGroupMemberIds_(schema.applicantsSheet, id);
    if (!currentRoster.size) throw new Error("This Interview group has no active applicants to interview.");

    const row = findRowByHeaderValue_(schema.interviewGroupsSheet, "Interview Group ID", id);
    if (!row) throw new Error("Interview group could not be found.");
    const now = new Date();
    updateRowFields_(schema.interviewGroupsSheet, row, {
      "Interview Started At":now,
      "Interview Started By":reviewer.email,
      "Updated At":now
    });
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", reviewer.email, "INTERVIEW_GROUP_STARTED", "", id,
      `${group.groupName}; ${group.grade}; session started by assigned interviewer.`);
    return { success:true, groupId:id, alreadyStarted:false, startedAt:formatDateForWeb_(now) };
  } finally { lock.releaseLock(); }
}

function getReviewerInterviewGroups() {
  const reviewer = requireRole_("REVIEWER");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getInterviewSchemaFast_(ss);
  const reviewerEmail = reviewer.email;

  // Performance: load Groups, Interview Records, and Applicants once per request.
  // The previous implementation reread the full Applicants + Interview Records
  // tables once for every assigned group, which became very slow as data grew.
  const allGroups = Object.values(getInterviewGroupMap_(schema.interviewGroupsSheet));
  const groups = allGroups.filter(group => isAssignedInterviewerForGroup_(group, reviewerEmail));
  if (!groups.length) return { currentUser:reviewerEmail, groups:[] };

  const reviewerGroupIds = new Set(groups.map(group => group.groupId));
  const applicantsByGroup = {};
  const applicantIdsByGroup = {};
  groups.forEach(group => {
    applicantsByGroup[group.groupId] = [];
    applicantIdsByGroup[group.groupId] = new Set();
  });

  // Roster needs latest outcomes only. Complete notes load per opened participant.
  const recordByGroupMap = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  const groupsWithRecords = new Set();
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const groupId = key.slice(split + 1);
    if (reviewerGroupIds.has(groupId)) groupsWithRecords.add(groupId);
  });

  // Load current Interview applicants by stage first. Historical applicant rows
  // are fetched only for IDs that actually have records in this reviewer's groups.
  const applicantBaseById = {};
  const sheet = schema.applicantsSheet;
  const h = getSheetHeaderMap_(sheet);
  const idx = name => requireHeaderIndex_(h, name);
  const addBase = entry => {
    const row = entry.values;
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    if (!applicantId) return;
    const currentGroupId = (row[idx("Interview Group")] || "").toString().trim();
    const base = {
      row:entry.row,
      applicantId,
      fullName:row[idx("Full Name")] || "",
      email:row[idx("Email")] || "",
      appliedGrade:row[idx("Applied Grade")] || "",
      currentStage:normalizeWorkflowStage_(row[idx("Current Stage")]),
      currentGroupId,
      interviewResult:normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING,
      invitationCurrent:Boolean(row[idx("Interview Invitation Sent At")] &&
        (row[idx("Interview Invitation Group")] || "").toString().trim() === currentGroupId)
    };
    applicantBaseById[applicantId] = base;

    if (!reviewerGroupIds.has(currentGroupId)) return;
    applicantsByGroup[currentGroupId].push(Object.assign({}, base, {
      groupId:currentGroupId,
      latestInterview:recordByGroupMap[`${applicantId}|${currentGroupId}`] || null
    }));
    applicantIdsByGroup[currentGroupId].add(applicantId);
  };

  const currentSlice = getApplicantRowsForStages_(sheet, [STAGES.INTERVIEW]);
  currentSlice.rows.forEach(addBase);

  const historicalIds = new Set();
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    if (reviewerGroupIds.has(groupId) && !applicantBaseById[applicantId]) historicalIds.add(applicantId);
  });
  if (historicalIds.size) {
    getApplicantRowsByIds_(sheet, [...historicalIds]).rows.forEach(addBase);
  }

  // Add historical participants that have a record in an assigned group but
  // are no longer currently assigned to that group.
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    if (!reviewerGroupIds.has(groupId) || applicantIdsByGroup[groupId].has(applicantId)) return;
    const base = applicantBaseById[applicantId];
    if (!base) return;
    applicantsByGroup[groupId].push(Object.assign({}, base, {
      groupId,
      latestInterview:recordByGroupMap[key] || null
    }));
    applicantIdsByGroup[groupId].add(applicantId);
  });

  const nowMillis = Date.now();
  const resultGroups = groups.map(group => {
    const applicants = applicantsByGroup[group.groupId] || [];
    const session = getInterviewGroupSessionState_(group, nowMillis, groupsWithRecords.has(group.groupId));
    const activeApplicants = applicants.filter(app =>
      app.currentStage === STAGES.INTERVIEW && app.currentGroupId === group.groupId
    );
    const present = applicants.filter(app => normalizeUpper_(app.latestInterview && app.latestInterview.attendance) === INTERVIEW_ATTENDANCE.PRESENT).length;
    const absent = applicants.filter(app => normalizeUpper_(app.latestInterview && app.latestInterview.attendance) === INTERVIEW_ATTENDANCE.ABSENT).length;
    const rescheduled = applicants.filter(app => normalizeUpper_(app.latestInterview && app.latestInterview.attendance) === INTERVIEW_ATTENDANCE.RESCHEDULED).length;
    const passed = applicants.filter(app => normalizeUpper_(app.latestInterview && app.latestInterview.result) === INTERVIEW_RESULTS.PASSED).length;
    const didNotPass = applicants.filter(app => normalizeUpper_(app.latestInterview && app.latestInterview.result) === INTERVIEW_RESULTS.DID_NOT_PASS).length;
    const pending = activeApplicants.filter(app => {
      const latest = app.latestInterview || {};
      return (normalizeUpper_(latest.result) || INTERVIEW_RESULTS.PENDING) === INTERVIEW_RESULTS.PENDING;
    }).length;
    let reviewerStatus = session.sessionStatus;
    if (applicants.length && activeApplicants.length === 0) reviewerStatus = "COMPLETED";

    return Object.assign({}, group, {
      applicants:applicants.map(app => {
        const isCurrentMember = app.currentStage === STAGES.INTERVIEW && app.currentGroupId === group.groupId;
        return Object.assign({}, app, {
          isCurrentMember,
          isHistoricalMember:!isCurrentMember
        });
      }),
      reviewerStatus,
      sessionStarted:Boolean(session.started),
      assignmentOpen:Boolean(session.assignmentOpen),
      rosterCount:activeApplicants.length,
      historicalCount:applicants.length,
      presentCount:present,
      absentCount:absent,
      rescheduledCount:rescheduled,
      passedCount:passed,
      didNotPassCount:didNotPass,
      pendingCount:pending
    });
  });

  resultGroups.sort((a,b) => {
    const priority = status => status === "STARTED" ? 0 : (status === "UPCOMING" ? 1 : (status === "UNSCHEDULED" ? 2 : (status === "COMPLETED" ? 3 : 4)));
    const aStatus = normalizeUpper_(a.reviewerStatus || a.sessionStatus);
    const bStatus = normalizeUpper_(b.reviewerStatus || b.sessionStatus);
    const p = priority(aStatus) - priority(bStatus);
    if (p) return p;
    const aKey = `${a.interviewDate || '9999-99-99'} ${a.startTime || '99:99'}`;
    const bKey = `${b.interviewDate || '9999-99-99'} ${b.startTime || '99:99'}`;
    return aStatus === "COMPLETED" ? bKey.localeCompare(aKey) : aKey.localeCompare(bKey);
  });

  return { currentUser:reviewerEmail, groups:resultGroups };
  });
}

function deleteInterviewGroup(groupId) {
  const admin = requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Interview module is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const historicalMembers = getInterviewGroupHistoricalMemberIds_(ss, schema, id);
    if (historicalMembers.size > 0) {
      throw new Error(`This interview group has ${historicalMembers.size} historical member(s) and cannot be deleted. Set it to Inactive to preserve the session history.`);
    }

    const row = findRowByHeaderValue_(schema.interviewGroupsSheet, "Interview Group ID", id);
    if (!row) throw new Error("Interview group could not be found.");
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    schema.interviewGroupsSheet.deleteRow(row);
    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "INTERVIEW_GROUP_DELETED",
      id,
      "",
      `${group.groupName} deleted. External Calendar event was left unchanged.`
    );
    return { success:true };
  } finally {
    lock.releaseLock();
  }
}
function saveEnrollmentCohort(cohortData) {
  const admin = requireRole_("ADMIN");
  const data = cohortData || {};
  const cohortId = (data.cohortId || "").toString().trim();
  const cohortName = (data.cohortName || "").toString().trim();
  const grade = normalizeEntryExamGrade_(data.grade) || (data.grade || "").toString().trim();
  const moodleCohortId = (data.moodleCohortId || cohortName).toString().trim();
  const capacity = Number(data.capacity);
  const active = normalizeUpper_(data.active) === "NO" ? "NO" : "YES";
  const notes = (data.notes || "").toString().trim();

  if (!cohortName || !grade) throw new Error("Enter the cohort name and grade.");
  if (!isActiveAdmissionsGrade_(grade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new Error("Capacity must be a whole number greater than zero.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.COHORTS,cohortId,data.grade);
    const schema = getInterviewSchemaFast_(ss);
    const sheet = schema.cohortsSheet;
    const cohortMap = getCohortMap_(sheet);
    const duplicate = Object.values(cohortMap).find(
      c => c.cohortId !== cohortId && c.cohortName.toLowerCase() === cohortName.toLowerCase()
    );
    if (duplicate) throw new Error("A cohort with this name already exists.");

    const now = new Date();

    if (cohortId) {
      const row = findRowByHeaderValue_(sheet, "Cohort ID", cohortId);
      if (!row) throw new Error("Cohort could not be found.");

      const existingCohort = cohortMap[cohortId];
      const assigned = countApplicantsInCohort_(schema.applicantsSheet, cohortId);
      if (capacity < assigned) {
        throw new Error(`Capacity cannot be lower than the ${assigned} student(s) already assigned.`);
      }

      const existingGrade = normalizeEntryExamGrade_(existingCohort.grade) || existingCohort.grade;
      if (assigned > 0 && existingGrade.toLowerCase() !== grade.toLowerCase()) {
        throw new Error("Cohort grade cannot be changed after students have been assigned.");
      }

      if (existingCohort.moodleCohortId !== moodleCohortId && schema.applicantsSheet.getLastRow() >= 2) {
        const h = getSheetHeaderMap_(schema.applicantsSheet);
        const count = schema.applicantsSheet.getLastRow() - 1;
        const cohortIndex = requireHeaderIndex_(h, "Enrollment Cohort ID");
        const exportedIndex = requireHeaderIndex_(h, "Moodle Exported At");
        const cohortValues = schema.applicantsSheet.getRange(2, cohortIndex + 1, count, 1).getDisplayValues().flat();
        const exportedValues = schema.applicantsSheet.getRange(2, exportedIndex + 1, count, 1).getValues().flat();
        let exportedCount = 0;
        for (let i = 0; i < count; i++) {
          if ((cohortValues[i] || "").toString().trim() === cohortId && exportedValues[i]) exportedCount++;
        }
        if (exportedCount > 0) {
          throw new Error(
            `Moodle Cohort ID cannot be changed because ${exportedCount} assigned student(s) have already been exported to Moodle.`
          );
        }
      }

      updateRowFields_(sheet, row, {
        "Cohort Name":cohortName,
        "Grade":grade,
        "Moodle Cohort ID":moodleCohortId,
        "Capacity":capacity,
        "Active":active,
        "Notes":notes,
        "Updated At":now
      });

      if (existingCohort.cohortName !== cohortName && schema.applicantsSheet.getLastRow() >= 2) {
        const h = getSheetHeaderMap_(schema.applicantsSheet);
        const cohortIndex = requireHeaderIndex_(h, "Enrollment Cohort ID");
        const cohortValues = schema.applicantsSheet
          .getRange(2, cohortIndex + 1, schema.applicantsSheet.getLastRow() - 1, 1)
          .getDisplayValues().flat();
        const updates = [];
        cohortValues.forEach((value, i) => {
          if ((value || "").toString().trim() !== cohortId) return;
          updates.push({
            row:i + 2,
            updates:{
              "Enrollment Cohort":cohortName,
              "Updated At":now
            }
          });
        });
        batchUpdateRowsByFields_(schema.applicantsSheet, updates);
      }

      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        "",
        admin.email,
        "ENROLLMENT_COHORT_UPDATED",
        cohortId,
        cohortId,
        `${cohortName}; grade ${grade}; Moodle Cohort ID ${moodleCohortId}; capacity ${capacity}; active ${active}.`
      );

      return { success:true, cohortId, updated:true };
    }

    const newId = getNextSequenceId_(sheet, "Cohort ID", "COH-");
    appendRecordByHeaders_(sheet, {
      "Cohort ID":newId,
      "Cohort Name":cohortName,
      "Grade":grade,
      "Moodle Cohort ID":moodleCohortId,
      "Capacity":capacity,
      "Active":active,
      "Notes":notes,
      "Created At":now,
      "Updated At":now
    });
    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "ENROLLMENT_COHORT_CREATED",
      "",
      newId,
      cohortName
    );
    return { success:true, cohortId:newId, updated:false };
  } finally {
    lock.releaseLock();
  }
}

function countApplicantsInCohort_(sheet, cohortId) {
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const h = getSheetHeaderMap_(sheet);
  const ci = requireHeaderIndex_(h, "Enrollment Cohort ID");
  return sheet.getRange(2, ci+1, sheet.getLastRow()-1, 1).getDisplayValues().flat().filter(v => (v || "").toString().trim() === cohortId).length;
}
function assignApplicantsToCohort(applicantIds, cohortId) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  const target = (cohortId || "").toString().trim();
  if (!ids.length || !target) throw new Error("Select applicants and a cohort.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const schema = getInterviewSchemaFast_(ss);
    const cohort = getCohortMap_(schema.cohortsSheet)[target];
    if (!cohort || cohort.active !== "YES") throw new Error("Select an active cohort.");

    // Capacity needs only the cohort-ID column; full applicant rows are loaded
    // only for the selected IDs. This keeps cohort assignment responsive on a
    // large admissions sheet.
    const sheet = schema.applicantsSheet;
    if (sheet.getLastRow() < 2) throw new Error("No applicants are available for cohort assignment.");
    const selectedSlice = getApplicantRowsByIds_(sheet, ids);
    selectionFenceApplicants_(ss,selectedSlice.rows.map(entry=>rowToObject_(selectedSlice.headerInfo.headers,entry.values)));
    const h = selectedSlice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    const selected = {};
    const existing = countApplicantsInCohort_(sheet, target);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const trackingFields = ["Code of Conduct Sent At","Code of Conduct Accepted At","Code of Conduct File ID Sent","Moodle Exported At","Moodle Exported Cohort ID"];
    const stableValue = value => value instanceof Date ? value.toISOString() : value == null ? "" : value;

    selectedSlice.rows.forEach(entry => {
      const rowValues = entry.values;
      const applicantId = (rowValues[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId) return;
      const currentCohortId = (rowValues[idx("Enrollment Cohort ID")] || "").toString().trim();
      selected[applicantId] = {
        id:applicantId,
        row:entry.row,
        values:rowValues,
        applicant:rowToObject_(h.headers, rowValues),
        oldId:currentCohortId
      };
      const item=selected[applicantId], history=getHistoryRowsForApplicant_(auditSheet,applicantId);
      const pending=history.filter(record=>record.Action==="ENROLLMENT_COHORT_ASSIGNMENT_STARTED").filter(record=>{
        let intent;try {intent=JSON.parse(record.Details);} catch (_) {throw new Error("Cohort move history is incomplete; reconcile it before retrying.");}
        const {hash,...body}=intent;
        if (hash!==selectionJournalHash_(body) || body.applicantId!==applicantId || body.from!==record["Previous Value"] || body.to!==record["New Value"] || !body.before || !record["Audit ID"]) throw new Error("Cohort move history is damaged; reconcile it before retrying.");
        const finished=history.filter(log=>log.Action==="ENROLLMENT_COHORT_ASSIGNED" && log.Details===`Move ${record["Audit ID"]}. ${body.name}`);
        if(finished.length>1 || finished.some(log=>log["Previous Value"]!==body.from || log["New Value"]!==body.to)) throw new Error("Cohort move completion history is inconsistent.");
        if(finished.length)return false;
        if(history.some(log=>log.Action==="ENROLLMENT_COHORT_ASSIGNED" && log["Previous Value"]===body.from && log["New Value"]===body.to && !log.Details && toTimestamp_(log.Timestamp)>=toTimestamp_(record.Timestamp))) throw new Error("Cohort move completion is incomplete; reconcile it before retrying.");
        record.intent=intent;return true;
      });
      if(pending.length>1)throw new Error("Conflicting unfinished cohort moves require reconciliation.");
      if(pending.length) {
        item.intentRecord=pending[0];item.intent=pending[0].intent;
        if(item.intent.to!==target || ![item.intent.from,"",target].includes(currentCohortId)) throw new Error("Finish the existing cohort move before starting another one.");
        item.oldId=item.intent.from;
        if(currentCohortId!==target && trackingFields.some(field=>stableValue(item.applicant[field])!=="" && stableValue(item.applicant[field])!==item.intent.before[field])) throw new Error("Cohort tracking changed during an unfinished move; reconcile it before retrying.");
      }
      item.published=Boolean(item.intent && currentCohortId===target);
    });

    const rows = ids.map(id => {
      const item = selected[id];
      if (!item) throw new Error(`Applicant ${id} could not be found.`);
      const applicant = item.applicant;
      // A published move can finish its missing audit even after enrollment.
      // Never reset subsequently delivered materials or return the applicant.
      if(item.published)return item;
      if (normalizeUpper_(applicant["Interview Result"]) !== INTERVIEW_RESULTS.PASSED) {
        throw new Error(`${id} has not passed the interview.`);
      }
      if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.FINAL_DECISION) {
        throw new Error(`${id} is not ready for final enrollment.`);
      }
      const finalDecision = normalizeUpper_(applicant["Final Decision"]);
      const seatStatus = normalizeUpper_(applicant["Enrollment Seat Status"]);
      if (finalDecision === FINAL_DECISIONS.WAITLISTED || seatStatus === ENROLLMENT_SEAT_STATUSES.WAITLISTED) {
        throw new Error(`${id} is on the Enrollment Waiting List and must be promoted before cohort assignment.`);
      }
      if (finalDecision !== FINAL_DECISIONS.PENDING_ENROLLMENT && seatStatus !== ENROLLMENT_SEAT_STATUSES.OCCUPIED) {
        throw new Error(`${id} is not currently occupying an enrollment seat.`);
      }

      const applicantGrade =
        normalizeEntryExamGrade_(applicant["Entry Exam Grade"]) ||
        (applicant["Entry Exam Grade"] || applicant["Applied Grade"] || "").toString().trim();
      const cohortGrade = normalizeEntryExamGrade_(cohort.grade) || cohort.grade;
      if (applicantGrade && cohortGrade && applicantGrade.toLowerCase() !== cohortGrade.toLowerCase()) {
        throw new Error(`${id} is ${applicantGrade} and cannot be assigned to ${cohort.cohortName} (${cohortGrade}).`);
      }
      return item;
    });

    const netNew = rows.filter(r => (r.applicant["Enrollment Cohort ID"] || "") !== target).length;
    if (existing + netNew > cohort.capacity) {
      throw new Error(`This assignment would exceed ${cohort.cohortName}'s capacity of ${cohort.capacity}.`);
    }

    const now = new Date();
    rows.forEach(item=>{
      if(item.intent || item.oldId===target)return;
      const body={applicantId:item.id,from:item.oldId,to:target,name:cohort.cohortName,before:Object.fromEntries(trackingFields.map(field=>[field,stableValue(item.applicant[field])]))};
      const intent={...body,hash:selectionJournalHash_(body)};
      appendAuditLog_(auditSheet,item.id,admin.email,"ENROLLMENT_COHORT_ASSIGNMENT_STARTED",item.oldId,target,JSON.stringify(intent));
      SpreadsheetApp.flush();
      const saved=getHistoryRowsForApplicant_(auditSheet,item.id).filter(log=>log.Action==="ENROLLMENT_COHORT_ASSIGNMENT_STARTED" && log.Details===JSON.stringify(intent));
      if(saved.length!==1 || !saved[0]["Audit ID"] || saved[0]["Previous Value"]!==item.oldId || saved[0]["New Value"]!==target)throw new Error("Cohort move intent could not be verified. No applicant changes were authorized.");
      item.intent=intent;item.intentRecord=saved[0];
    });
    const trackingResets = [];
    rows.forEach(item => {
      const changingCohort = item.oldId !== target && !item.published;
      const fields = {
        "Enrollment Cohort":cohort.cohortName,
        "Enrollment Cohort ID":target,
        "Updated At":now
      };
      if (changingCohort) {
        trackingResets.push({row:item.row,updates:{
          "Code of Conduct Sent At":"", "Code of Conduct Accepted At":"", "Code of Conduct File ID Sent":"",
          "Moodle Exported At":"", "Moodle Exported Cohort ID":""
        }});
      }
      item.updates = fields;
    });

    // Existing enrollment/export/email guards reject an unassigned applicant.
    // Keep the cohort unpublished while scattered tracking fields are cleared.
    if (trackingResets.length) {
      batchUpdateRowsByFields_(sheet, trackingResets.map(item => ({row:item.row,updates:{"Enrollment Cohort ID":""}})), null, true);
      batchUpdateRowsByFields_(sheet, trackingResets, null, true);
    }
    batchUpdateRowsByFields_(sheet, rows.filter(item=>!item.published).map(item => ({ row:item.row, updates:item.updates })), null, true);
    // Do not discard the previous intent when the applicant write fails first.
    // The existing worker checks the current cohort before stale-job delivery.
    rows.forEach(item => {
      if (item.oldId && item.oldId !== target) skipPendingWorkflowQueue_(ss, item.id, "CODE_OF_CONDUCT", item.oldId,
        `Applicant moved from cohort ${item.oldId} to ${target} before Code of Conduct delivery.`);
    });

    const completing=rows.filter(item=>item.intent);
    appendAuditLogsBatch_(auditSheet, completing.map(item => ({
      applicantId:item.id,
      userEmail:admin.email,
      action:"ENROLLMENT_COHORT_ASSIGNED",
      previousValue:item.oldId,
      newValue:target,
      details:`Move ${item.intentRecord["Audit ID"]}. ${item.intent.name}`,
      timestamp:now
    })));
    SpreadsheetApp.flush();
    completing.forEach(item=>{
      const saved=getHistoryRowsForApplicant_(auditSheet,item.id).filter(log=>log.Action==="ENROLLMENT_COHORT_ASSIGNED" && log.Details===`Move ${item.intentRecord["Audit ID"]}. ${item.intent.name}`);
      if(saved.length!==1 || saved[0]["Previous Value"]!==item.oldId || saved[0]["New Value"]!==target)throw new Error("Cohort move completion could not be verified. Retry the same cohort after reconciliation.");
    });

    return {
      success:true,
      count:rows.length,
      cohortId:target,
      cohortName:cohort.cohortName,
      assignedCount:existing + netNew,
      remainingCapacity:Math.max(0, cohort.capacity - (existing + netNew))
    };
  } finally {
    lock.releaseLock();
  }
}


function invalidateActiveCodeOfConductTracking_(ss, applicantsSheet, reason) {
  if (!applicantsSheet || applicantsSheet.getLastRow() < 2) return 0;

  const h = getSheetHeaderMap_(applicantsSheet);
  const rows = applicantsSheet
    .getRange(2, 1, applicantsSheet.getLastRow() - 1, h.headers.length)
    .getValues();
  const idIndex = requireHeaderIndex_(h, "Applicant ID");
  const stageIndex = requireHeaderIndex_(h, "Current Stage");
  const cohortIndex = requireHeaderIndex_(h, "Enrollment Cohort ID");
  const sentIndex = requireHeaderIndex_(h, "Code of Conduct Sent At");
  const acceptedIndex = requireHeaderIndex_(h, "Code of Conduct Accepted At");
  const fileIndex = requireHeaderIndex_(h, "Code of Conduct File ID Sent");
  const now = new Date();
  const updates = [];
  let affected = 0;

  rows.forEach((row, i) => {
    if (normalizeWorkflowStage_(row[stageIndex]) !== STAGES.FINAL_DECISION) return;
    const applicantId = (row[idIndex] || "").toString().trim();
    const cohortId = (row[cohortIndex] || "").toString().trim();
    if (!applicantId) return;

    if (row[sentIndex] || row[acceptedIndex] || (row[fileIndex] || "").toString().trim()) {
      affected++;
    }

    updates.push({
      row:i + 2,
      updates:{
        "Code of Conduct Sent At":"",
        "Code of Conduct Accepted At":"",
        "Code of Conduct File ID Sent":"",
        "Updated At":now
      }
    });

    if (cohortId) {
      skipPendingWorkflowQueue_(
        ss,
        applicantId,
        "CODE_OF_CONDUCT",
        cohortId,
        reason || "Code of Conduct file changed before delivery."
      );
    }
  });

  batchUpdateRowsByFields_(applicantsSheet, updates);
  return affected;
}
function saveCodeOfConductFile(fileValue) {
  const admin = requireRole_("SUPER_ADMIN");
  const value = (fileValue || "").toString().trim();

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const schema = getInterviewSchemaFast_(ss);
    const previousFileId = (getSetting_("CODE_OF_CONDUCT_FILE_ID") || "").toString().trim();

    if (!value) {
      setSettingValue_("CODE_OF_CONDUCT_FILE_ID", "");
      const invalidated = previousFileId
        ? invalidateActiveCodeOfConductTracking_(
            ss,
            schema.applicantsSheet,
            "Code of Conduct file was cleared before delivery."
          )
        : 0;

      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        "",
        admin.email,
        "CODE_OF_CONDUCT_FILE_CLEARED",
        previousFileId,
        "",
        `${invalidated} active final-enrollment record(s) reset.`
      );

      return { success:true, fileId:"", fileName:"", invalidated };
    }

    const fileId = extractGoogleFileId_(value);
    if (!fileId) {
      throw new Error("Enter a valid Google Drive file URL or file ID for the Code of Conduct.");
    }

    let file;
    try {
      file = DriveApp.getFileById(fileId);
    } catch (err) {
      throw new Error(
        "The Code of Conduct file could not be opened. Confirm that the Apps Script account has access to it. " +
        (err && err.message ? err.message : err)
      );
    }

    try {
      const blob = file.getBlob();
      if (!blob || !blob.getBytes().length) throw new Error("The file is empty.");
    } catch (err) {
      throw new Error(
        "The selected Drive file cannot be attached to email. A PDF file is recommended. " +
        (err && err.message ? err.message : err)
      );
    }

    setSettingValue_("CODE_OF_CONDUCT_FILE_ID", fileId);

    const changed = previousFileId !== fileId;
    const replacement = Boolean(previousFileId && previousFileId !== fileId);
    const invalidated = changed
      ? invalidateActiveCodeOfConductTracking_(
          ss,
          schema.applicantsSheet,
          "Code of Conduct file was replaced; a new copy must be sent."
        )
      : 0;

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      replacement ? "CODE_OF_CONDUCT_FILE_REPLACED" : "CODE_OF_CONDUCT_FILE_SAVED",
      previousFileId,
      fileId,
      `${file.getName()}; ${invalidated} active final-enrollment record(s) reset.`
    );

    return { success:true, fileId, fileName:file.getName(), invalidated };
  } finally {
    lock.releaseLock();
  }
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
  const variables = { name:a["Full Name"] || "", cohortName:cohort.cohortName, codeOfConductFileName:conductFile.getName() };
  const renderedEmail = renderBilingualEmailTemplate_(template, variables);
  const subject = renderedEmail.subject;
  const htmlBody = renderedEmail.htmlBody;
  const logSheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
  const attempt = createEmailAttempt_(logSheet, applicantId, "CODE_OF_CONDUCT", template.templateId, recipient, subject, actorEmail, JSON.stringify(["CODE_OF_CONDUCT",cohortId,fileId]));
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

function splitPersonName_(fullName) {
  const parts = (fullName || "").toString().trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { firstName:"Student", lastName:"" };
  if (parts.length === 1) return { firstName:parts[0], lastName:"" };
  return { firstName:parts[0], lastName:parts.slice(1).join(" ") };
}

function csvEscape_(value) {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}



function getApplicantAdmissionsGrade_(applicant) {
  if (!applicant) return "";
  return (
    normalizeEntryExamGrade_(applicant["Entry Exam Grade"]) ||
    normalizeEntryExamGrade_(applicant["Applied Grade"]) ||
    (applicant["Entry Exam Grade"] || applicant["Applied Grade"] || "").toString().trim()
  );
}

function getEnrollmentSeatTargetForGrade_(schema, gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return 0;

  const configured = getConfiguredGradeSettings_(grade);
  if (configured && Number(configured.enrollmentTarget) > 0) {
    return Number(configured.enrollmentTarget);
  }

  const draw = getActiveInterviewSelectionDrawForGrade_(
    schema.interviewSelectionDrawsSheet,
    grade
  );
  if (draw && Number(draw.enrollmentTarget) > 0) return Number(draw.enrollmentTarget);

  const cohorts = Object.values(getCohortMap_(schema.cohortsSheet));
  return cohorts
    .filter(cohort => cohort.active === "YES" && (normalizeEntryExamGrade_(cohort.grade) || cohort.grade) === grade)
    .reduce((sum, cohort) => sum + Math.max(0, Number(cohort.capacity) || 0), 0);
}

function getOccupiedEnrollmentSeatCountsByGrade_(applicantsSheet, excludeApplicantId) {
  const counts = {};
  const excludeId = (excludeApplicantId || "").toString().trim();
  if (!applicantsSheet) return counts;
  const lastRow = applicantsSheet.getLastRow();
  if (lastRow < 2) return counts;
  const h = getSheetHeaderMap_(applicantsSheet);
  const stages = applicantsSheet.getRange(2, requireHeaderIndex_(h, "Current Stage") + 1, lastRow - 1, 1).getDisplayValues().flat();
  const rowNumbers = [];
  let runs = 0;
  stages.forEach((value, offset) => {
    const stage = normalizeWorkflowStage_(value);
    if (stage !== STAGES.FINAL_DECISION && stage !== STAGES.COMPLETED) return;
    if (rowNumbers[rowNumbers.length - 1] !== offset + 1) runs++;
    rowNumbers.push(offset + 2);
  });
  if (!rowNumbers.length) return counts;
  // Preserve stage-first filtering and the existing sparse/dense thresholds.
  // Project only seat-count fields, including when fragmented rows need a full scan.
  const selected = rowNumbers.length / (lastRow - 1) < 0.35 && runs <= 80;
  const reader = getSheetProjectionReader_(applicantsSheet, [
    "Applicant ID", "Entry Exam Grade", "Applied Grade", "Enrollment Seat Status",
    "Current Stage", "Final Decision", "Interview Result"
  ], false, selected ? rowNumbers : null, {lastRow, maxRowsPerRun:lastRow - 1});

  rowNumbers.forEach((rowNumber, index) => {
    const offset = selected ? index : rowNumber - 2;
    const applicantId = (reader.valueAt("Applicant ID", offset) || "").toString().trim();
    if (!applicantId || (excludeId && applicantId === excludeId)) return;

    const grade =
      normalizeEntryExamGrade_(reader.valueAt("Entry Exam Grade", offset)) ||
      normalizeEntryExamGrade_(reader.valueAt("Applied Grade", offset));
    if (!grade) return;

    const seatStatus = normalizeUpper_(reader.valueAt("Enrollment Seat Status", offset));
    let occupies = seatStatus === ENROLLMENT_SEAT_STATUSES.OCCUPIED;
    if (seatStatus === ENROLLMENT_SEAT_STATUSES.WAITLISTED || seatStatus === ENROLLMENT_SEAT_STATUSES.RELEASED) {
      occupies = false;
    } else if (!seatStatus) {
      const stage = normalizeWorkflowStage_(reader.valueAt("Current Stage", offset));
      const finalDecision = normalizeUpper_(reader.valueAt("Final Decision", offset));
      const interviewResult = normalizeUpper_(reader.valueAt("Interview Result", offset));
      occupies =
        interviewResult === INTERVIEW_RESULTS.PASSED &&
        (stage === STAGES.FINAL_DECISION || stage === STAGES.COMPLETED) &&
        (finalDecision === FINAL_DECISIONS.PENDING_ENROLLMENT || finalDecision === FINAL_DECISIONS.ACCEPTED);
    }
    if (occupies) counts[grade] = (counts[grade] || 0) + 1;
  });
  return counts;
}

function countOccupiedEnrollmentSeatsByGrade_(applicantsSheet, gradeValue, excludeApplicantId) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return 0;
  const counts = getOccupiedEnrollmentSeatCountsByGrade_(applicantsSheet, excludeApplicantId);
  return Number(counts[grade] || 0);
}

function getNextWaitlistPosition_(sheet, waitlistType, gradeValue) {
  const type = normalizeUpper_(waitlistType);
  const grade = normalizeEntryExamGrade_(gradeValue) || (gradeValue || "").toString().trim();
  if (!sheet || sheet.getLastRow() < 2) return 1;

  const h = getSheetHeaderMap_(sheet);
  const typeIndex = requireHeaderIndex_(h, "Waitlist Type");
  const gradeIndex = requireHeaderIndex_(h, "Grade");
  const positionIndex = requireHeaderIndex_(h, "Position");
  const firstColumn=Math.min(typeIndex,gradeIndex,positionIndex),width=Math.max(typeIndex,gradeIndex,positionIndex)-firstColumn+1;
  const rows=sheet.getRange(2,firstColumn+1,sheet.getLastRow()-1,width).getValues();
  let maxPosition = 0;

  rows.forEach(row => {
    if (normalizeUpper_(row[typeIndex-firstColumn]) !== type) return;
    const rowGrade = normalizeEntryExamGrade_(row[gradeIndex-firstColumn]) || (row[gradeIndex-firstColumn] || "").toString().trim();
    if (rowGrade !== grade) return;
    maxPosition = Math.max(maxPosition, Number(row[positionIndex-firstColumn]) || 0);
  });
  return maxPosition + 1;
}

function findActiveWaitlistRecordRow_(sheet, applicantId, waitlistType) {
  if (!sheet || sheet.getLastRow() < 2) return null;
  const id = (applicantId || "").toString().trim();
  const type = normalizeUpper_(waitlistType);
  const h = getSheetHeaderMap_(sheet);
  const applicantIndex = requireHeaderIndex_(h, "Applicant ID");
  const typeIndex = requireHeaderIndex_(h, "Waitlist Type");
  const statusIndex = requireHeaderIndex_(h, "Status");
  const firstColumn=Math.min(applicantIndex,typeIndex,statusIndex),width=Math.max(applicantIndex,typeIndex,statusIndex)-firstColumn+1;
  const rows=sheet.getRange(2,firstColumn+1,sheet.getLastRow()-1,width).getValues();

  for (let i = rows.length - 1; i >= 0; i--) {
    if (
      (rows[i][applicantIndex-firstColumn] || "").toString().trim() === id &&
      normalizeUpper_(rows[i][typeIndex-firstColumn]) === type &&
      normalizeUpper_(rows[i][statusIndex-firstColumn]) === WAITLIST_STATUSES.ACTIVE
    ) {
      return i + 2;
    }
  }
  return null;
}

function addApplicantToWaitlist_(schema, applicantRow, applicant, waitlistType, gradeValue, position, sourceId, now) {
  const type = normalizeUpper_(waitlistType);
  const grade = normalizeEntryExamGrade_(gradeValue) || (gradeValue || "").toString().trim();
  const applicantId = (applicant["Applicant ID"] || "").toString().trim();
  const enteredAt = now || new Date();
  const waitlistPosition = Number(position) || getNextWaitlistPosition_(schema.waitingListSheet, type, grade);

  // Close any old active waitlist row of the same type before creating a new episode.
  const existingRow = findActiveWaitlistRecordRow_(schema.waitingListSheet, applicantId, type);
  if (existingRow) {
    updateRowFields_(schema.waitingListSheet, existingRow, {
      "Status": WAITLIST_STATUSES.EXITED,
      "Exited At": enteredAt,
      "Exit Reason": "Replaced by a newer waitlist record.",
      "Updated At": enteredAt
    });
  }

  const recordId = getNextSequenceId_(schema.waitingListSheet, "Waitlist Record ID", "WLT-");
  appendRecordByHeaders_(schema.waitingListSheet, {
    "Waitlist Record ID": recordId,
    "Applicant ID": applicantId,
    "Waitlist Type": type,
    "Grade": grade,
    "Position": waitlistPosition,
    "Source ID": sourceId || "",
    "Status": WAITLIST_STATUSES.ACTIVE,
    "Entered At": enteredAt,
    "Email Sent At": "",
    "Promoted At": "",
    "Exited At": "",
    "Exit Reason": "",
    "Updated At": enteredAt
  });

  updateRowFields_(schema.applicantsSheet, applicantRow, {
    "Waitlist Type": type,
    "Waitlist Status": WAITLIST_STATUSES.ACTIVE,
    "Waitlist Position": waitlistPosition,
    "Waitlist Source ID": sourceId || "",
    "Waitlist Entered At": enteredAt,
    "Waitlist Email Sent At": "",
    "Waitlist Promoted At": "",
    "Waitlist Exit At": "",
    "Waitlist Exit Reason": "",
    "Updated At": enteredAt
  });

  return { recordId, position: waitlistPosition, type, grade };
}

function clearApplicantCurrentWaitlistFields_(schema, applicantRow, now) {
  updateRowFields_(schema.applicantsSheet, applicantRow, {
    "Waitlist Type": "",
    "Waitlist Status": "",
    "Waitlist Position": "",
    "Waitlist Source ID": "",
    "Waitlist Entered At": "",
    "Waitlist Email Sent At": "",
    "Waitlist Promoted At": "",
    "Waitlist Exit At": "",
    "Waitlist Exit Reason": "",
    "Updated At": now || new Date()
  });
}

function markApplicantWaitlistPromoted_(schema, applicantRow, applicant, waitlistType, actorEmail, now) {
  const type = normalizeUpper_(waitlistType);
  const applicantId = (applicant["Applicant ID"] || "").toString().trim();
  const promotedAt = now || new Date();
  const recordRow = findActiveWaitlistRecordRow_(schema.waitingListSheet, applicantId, type);

  if (recordRow) {
    updateRowFields_(schema.waitingListSheet, recordRow, {
      "Status": WAITLIST_STATUSES.PROMOTED,
      "Promoted At": promotedAt,
      "Updated At": promotedAt
    });
  }

  updateRowFields_(schema.applicantsSheet, applicantRow, {
    "Waitlist Status": WAITLIST_STATUSES.PROMOTED,
    "Waitlist Promoted At": promotedAt,
    "Updated At": promotedAt
  });

  appendAuditLog_(
    requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.AUDIT_LOG),
    applicantId,
    actorEmail || "SYSTEM",
    `${type}_WAITLIST_PROMOTED`,
    WAITLIST_STATUSES.ACTIVE,
    WAITLIST_STATUSES.PROMOTED,
    `Promoted from ${type.toLowerCase()} waiting list.`
  );
}

function exitApplicantWaitlist_(schema, applicantRow, applicant, waitlistType, reason, actorEmail, now) {
  const type = normalizeUpper_(waitlistType);
  const applicantId = (applicant["Applicant ID"] || "").toString().trim();
  const exitedAt = now || new Date();
  const recordRow = findActiveWaitlistRecordRow_(schema.waitingListSheet, applicantId, type);

  if (recordRow) {
    updateRowFields_(schema.waitingListSheet, recordRow, {
      "Status": WAITLIST_STATUSES.EXITED,
      "Exited At": exitedAt,
      "Exit Reason": reason || "",
      "Updated At": exitedAt
    });
  }

  updateRowFields_(schema.applicantsSheet, applicantRow, {
    "Waitlist Status": WAITLIST_STATUSES.EXITED,
    "Waitlist Exit At": exitedAt,
    "Waitlist Exit Reason": reason || "",
    "Updated At": exitedAt
  });

  appendAuditLog_(
    requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.AUDIT_LOG),
    applicantId,
    actorEmail || "SYSTEM",
    `${type}_WAITLIST_EXITED`,
    WAITLIST_STATUSES.ACTIVE,
    WAITLIST_STATUSES.EXITED,
    reason || "Removed from waiting list."
  );
}

function queueWaitlistEmailUnlocked_(ss, schema, applicantId, waitlistType, requestedBy, forceSend) {
  if (!forceSend && !isAutoWaitlistEmailEnabled_()) {
    return { queued:false, skipped:true, message:"Automatic waiting-list emails are disabled in Settings." };
  }
  const type = normalizeUpper_(waitlistType);
  const emailType = type === WAITLIST_TYPES.INTERVIEW ? "WAITLIST_INTERVIEW" : "WAITLIST_ENROLLMENT";
  const row = findApplicantRow_(schema.applicantsSheet, applicantId);
  if (!row) throw new Error(`Applicant ${applicantId} could not be found.`);

  const applicant = getRowObject_(schema.applicantsSheet, row);
  if (normalizeUpper_(applicant["Waitlist Status"]) !== WAITLIST_STATUSES.ACTIVE ||
      normalizeUpper_(applicant["Waitlist Type"]) !== type) {
    return { queued:false, skipped:true, message:"Applicant is not currently active on this waiting list." };
  }
  if (applicant["Waitlist Email Sent At"]) {
    return { queued:false, skipped:true, message:"Waiting-list email already sent." };
  }

  const sourceId = (applicant["Waitlist Source ID"] || "").toString().trim();
  const queueSheet = ensureEmailQueueSchema_(ss);
  const pending = getPendingEmailQueueKeyMap_(queueSheet);
  const key = `${applicantId}|${emailType}|${sourceId}`;
  if (pending[key]) {
    return { queued:false, skipped:true, message:"Waiting-list email already queued." };
  }

  appendEmailQueueRecords_(queueSheet, [{
    "Queue ID":makeEmailQueueId_(),
    "Applicant ID":applicantId,
    "Email Type":emailType,
    "Exam Group ID":sourceId,
    "Resend":"NO",
    "Requested By":requestedBy || "SYSTEM",
    "Requested At":new Date(),
    "Status":EMAIL_QUEUE_STATUSES.QUEUED,
    "Attempts":0,
    "Last Attempt At":"",
    "Sent At":"",
    "Error Message":""
  }]);

  return { queued:true, skipped:false };
}

function queueInterviewWaitlistEmailsForGrade(gradeValue) {
  const admin = requireRole_("ADMIN");
  const grade = validateActiveGrade_(gradeValue);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss,grade);
    const schema = getInterviewSchemaFast_(ss);
    const reserves = getActiveInterviewReserveRowsForGrade_(schema, grade);
    if (!reserves.length) throw new Error(`There are no active ${grade} Interview Waiting List applicants to email.`);
    const drawId = reserves[0].selectionDrawId || "";
    let queued = 0, skipped = 0;
    reserves.forEach(item => {
      const result = queueWaitlistEmailUnlocked_(ss, schema, item.applicantId, WAITLIST_TYPES.INTERVIEW, admin.email, true);
      if (result && result.queued) queued++; else skipped++;
    });
    if (queued) ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_WAITLIST_EMAILS_QUEUED", "", drawId, `${grade}; queued ${queued}; skipped ${skipped}.`);
    return { success:true, grade, drawId, queued, skipped, total:reserves.length };
  } finally { lock.releaseLock(); }
}

function queueCurrentWaitlistEmail(applicantId) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  if (!id) throw new Error("Applicant ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The email queue is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const schema = getInterviewSchemaFast_(ss);
    const row = findApplicantRow_(schema.applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");

    const applicant = getRowObject_(schema.applicantsSheet, row);
    const type = normalizeUpper_(applicant["Waitlist Type"]);
    const status = normalizeUpper_(applicant["Waitlist Status"]);
    if (!Object.values(WAITLIST_TYPES).includes(type) || status !== WAITLIST_STATUSES.ACTIVE) {
      throw new Error("Applicant is not currently active on a waiting list.");
    }

    const queued = queueWaitlistEmailUnlocked_(ss, schema, id, type, admin.email, true);
    if (queued && queued.queued) {
      ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
    }

    return {
      success:true,
      applicantId:id,
      waitlistType:type,
      waitlistPosition:Number(applicant["Waitlist Position"]) || "",
      queued:Boolean(queued && queued.queued),
      skipped:Boolean(queued && queued.skipped),
      message:(queued && queued.message) || (queued && queued.queued ? "Waiting-list email queued." : "No email was queued.")
    };
  } finally {
    lock.releaseLock();
  }
}

function sendWaitlistEmailUnlocked_(ss, applicantId, waitlistType, actorEmail) {
  const schema = getInterviewSchemaFast_(ss);
  const type = normalizeUpper_(waitlistType);
  const row = findApplicantRow_(schema.applicantsSheet, applicantId);
  if (!row) throw new Error("Applicant could not be found.");

  const applicant = getRowObject_(schema.applicantsSheet, row);
  selectionFenceApplicants_(ss,[applicant]);
  if (
    normalizeUpper_(applicant["Waitlist Status"]) !== WAITLIST_STATUSES.ACTIVE ||
    normalizeUpper_(applicant["Waitlist Type"]) !== type
  ) {
    throw new Error("Applicant is no longer active on this waiting list.");
  }
  if (applicant["Waitlist Email Sent At"]) {
    throw new Error("Waiting-list email has already been sent.");
  }

  ensureInterviewEmailTemplates_(ss);
  const templateId =
    type === WAITLIST_TYPES.INTERVIEW
      ? "TPL-WAITLIST-INTERVIEW"
      : "TPL-WAITLIST-ENROLLMENT";
  const template = getEmailTemplate_(templateId);
  const recipient = normalizeEmail_(applicant["Email"]);
  if (!recipient) throw new Error("Applicant does not have an email address.");

  const grade = getApplicantAdmissionsGrade_(applicant);
  const variables = {
    name: applicant["Full Name"] || "",
    grade,
    gradeDari:formatAdmissionsGradeDari_(grade),
    waitlistPosition: applicant["Waitlist Position"] || ""
  };
  const renderedEmail = renderBilingualEmailTemplate_(template, variables);
  const subject = renderedEmail.subject;
  const htmlBody = renderedEmail.htmlBody;
  const logSheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
  const attempt = createEmailAttempt_(
    logSheet,
    applicantId,
    type === WAITLIST_TYPES.INTERVIEW ? "WAITLIST_INTERVIEW" : "WAITLIST_ENROLLMENT",
    template.templateId,
    recipient,
    subject,
    actorEmail || "SYSTEM",
    JSON.stringify(["WAITLIST",type,applicant["Waitlist Source ID"] || "",toTimestamp_(applicant["Waitlist Entered At"]),applicant["Waitlist Position"] || ""])
  );

  deliverEmailAttempt_(logSheet,attempt,recipient,subject,htmlToPlainText_(htmlBody),{htmlBody,name:getSetting_("SYSTEM_NAME") || "DD Classroom Admissions"});
  const now = attempt.reconciled ? new Date(attempt.sentAt) : new Date();
  updateRowFields_(schema.applicantsSheet, row, {
    "Waitlist Email Sent At":now,
    "Updated At":now
  });
  const waitlistRow = findActiveWaitlistRecordRow_(schema.waitingListSheet, applicantId, type);
  if (waitlistRow) {
    updateRowFields_(schema.waitingListSheet, waitlistRow, {
      "Email Sent At":now,
      "Updated At":now
    });
  }

  appendAuditLog_(
    requireSheet_(ss, SHEETS.AUDIT_LOG),
    applicantId,
    actorEmail || "SYSTEM",
    `${type}_WAITLIST_EMAIL_SENT`,
    "",
    recipient,
    `Waiting-list email sent to ${recipient}.`
  );
  return { success:true };
}

function getFinalEnrollmentTargetForGrade_(schema, gradeValue) {
  return getEnrollmentSeatTargetForGrade_(schema, gradeValue);
}

function countCompletedEnrollmentByGrade_(applicantsSheet, gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade || applicantsSheet.getLastRow() < 2) return 0;

  const h = getSheetHeaderMap_(applicantsSheet);
  const stageIndex = requireHeaderIndex_(h, "Current Stage");
  const gradeIndex = requireHeaderIndex_(h, "Entry Exam Grade");
  const firstColumn=Math.min(stageIndex,gradeIndex),width=Math.abs(stageIndex-gradeIndex)+1;
  const rows=applicantsSheet.getRange(2,firstColumn+1,applicantsSheet.getLastRow()-1,width).getValues();

  return rows.filter(row =>
    normalizeWorkflowStage_(row[stageIndex-firstColumn]) === STAGES.COMPLETED &&
    normalizeEntryExamGrade_(row[gradeIndex-firstColumn]) === grade
  ).length;
}

function promoteNextEnrollmentWaitlist(gradeValue) {
  const admin = requireRole_("ADMIN");
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade || !isActiveAdmissionsGrade_(grade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss,grade);
    const schema = getInterviewSchemaFast_(ss);
    const target = getEnrollmentSeatTargetForGrade_(schema, grade);
    if (!target) {
      throw new Error(`${grade} does not have an enrollment target. Finalize Interview Selection first.`);
    }

    const occupied = countOccupiedEnrollmentSeatsByGrade_(schema.applicantsSheet, grade);
    if (occupied >= target) {
      throw new Error(`${grade} is full (${occupied}/${target}). Release a seat before promoting someone from the Enrollment Waiting List.`);
    }

    if (schema.applicantsSheet.getLastRow() < 2) {
      throw new Error(`There are no ${grade} applicants on the Enrollment Waiting List.`);
    }

    const h = getSheetHeaderMap_(schema.applicantsSheet);
    const rows = schema.applicantsSheet
      .getRange(2, 1, schema.applicantsSheet.getLastRow() - 1, h.headers.length)
      .getValues();
    const idx = name => requireHeaderIndex_(h, name);

    const candidates = rows.map((row, index) => ({
      row:index + 2,
      applicantId:(row[idx("Applicant ID")] || "").toString().trim(),
      fullName:row[idx("Full Name")] || "",
      grade:
        normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) ||
        normalizeEntryExamGrade_(row[idx("Applied Grade")]),
      stage:normalizeWorkflowStage_(row[idx("Current Stage")]),
      interviewResult:normalizeUpper_(row[idx("Interview Result")]),
      finalDecision:normalizeUpper_(row[idx("Final Decision")]),
      waitlistType:normalizeUpper_(row[idx("Waitlist Type")]),
      waitlistStatus:normalizeUpper_(row[idx("Waitlist Status")]),
      waitlistPosition:Number(row[idx("Waitlist Position")]) || Number.MAX_SAFE_INTEGER
    })).filter(item =>
      item.applicantId &&
      item.grade === grade &&
      item.stage === STAGES.FINAL_DECISION &&
      item.interviewResult === INTERVIEW_RESULTS.PASSED &&
      item.finalDecision === FINAL_DECISIONS.WAITLISTED &&
      item.waitlistType === WAITLIST_TYPES.ENROLLMENT &&
      item.waitlistStatus === WAITLIST_STATUSES.ACTIVE
    ).sort((a, b) =>
      a.waitlistPosition - b.waitlistPosition ||
      a.applicantId.localeCompare(b.applicantId)
    );

    if (!candidates.length) {
      throw new Error(`There are no active ${grade} applicants on the Enrollment Waiting List.`);
    }

    const selected = candidates[0];
    const applicant = getRowObject_(schema.applicantsSheet, selected.row);
    const now = new Date();
    const recordRow = findActiveWaitlistRecordRow_(
      schema.waitingListSheet,
      selected.applicantId,
      WAITLIST_TYPES.ENROLLMENT
    );
    if (recordRow) {
      updateRowFields_(schema.waitingListSheet, recordRow, {
        "Status":WAITLIST_STATUSES.PROMOTED,
        "Promoted At":now,
        "Updated At":now
      });
    }

    updateRowFields_(schema.applicantsSheet, selected.row, {
      "Current Stage":STAGES.FINAL_DECISION,
      "Final Decision":FINAL_DECISIONS.PENDING_ENROLLMENT,
      "Enrollment Seat Status":ENROLLMENT_SEAT_STATUSES.OCCUPIED,
      "Enrollment Seat Occupied At":now,
      "Enrollment Seat Released At":"",
      "Enrollment Seat Release Reason":"",
      "Waitlist Status":WAITLIST_STATUSES.PROMOTED,
      "Waitlist Promoted At":now,
      "Updated At":now
    });

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      selected.applicantId,
      admin.email,
      "ENROLLMENT_WAITLIST_PROMOTED",
      `WAITLIST #${selected.waitlistPosition}`,
      `${occupied + 1}/${target}`,
      `${grade}; promoted because an enrollment seat was available.`
    );

    return {
      success:true,
      applicantId:selected.applicantId,
      fullName:selected.fullName,
      grade,
      waitlistPosition:selected.waitlistPosition,
      occupiedSeats:occupied + 1,
      enrollmentTarget:target
    };
  } finally {
    lock.releaseLock();
  }
}

function releaseEnrollmentSeat(applicantId, reasonValue) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  const reason = (reasonValue || "").toString().trim();
  if (!id) throw new Error("Applicant ID is required.");
  if (!reason) throw new Error("Enter a reason for releasing the enrollment seat.");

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
    const grade = getApplicantAdmissionsGrade_(applicant);
    if (!grade) throw new Error("Applicant does not have a valid admissions grade.");

    const seatStatus = normalizeUpper_(applicant["Enrollment Seat Status"]);
    const finalDecision = normalizeUpper_(applicant["Final Decision"]);
    const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
    const legacyOccupied =
      !seatStatus &&
      normalizeUpper_(applicant["Interview Result"]) === INTERVIEW_RESULTS.PASSED &&
      (finalDecision === FINAL_DECISIONS.PENDING_ENROLLMENT || finalDecision === FINAL_DECISIONS.ACCEPTED) &&
      (stage === STAGES.FINAL_DECISION || stage === STAGES.COMPLETED);

    if (seatStatus !== ENROLLMENT_SEAT_STATUSES.OCCUPIED && !legacyOccupied) {
      throw new Error("This applicant is not currently occupying an enrollment seat.");
    }

    const occupiedBefore = countOccupiedEnrollmentSeatsByGrade_(schema.applicantsSheet, grade);
    const target = getEnrollmentSeatTargetForGrade_(schema, grade);
    const cohortId = (applicant["Enrollment Cohort ID"] || "").toString().trim();
    if (cohortId) {
      skipPendingWorkflowQueue_(
        ss,
        id,
        "CODE_OF_CONDUCT",
        cohortId,
        "Enrollment seat was released before Code of Conduct delivery."
      );
    }

    const now = new Date();
    updateRowFields_(schema.applicantsSheet, row, {
      "Current Stage":STAGES.FINAL_DECISION,
      "Final Decision":FINAL_DECISIONS.WITHDRAWN,
      "Enrollment Seat Status":ENROLLMENT_SEAT_STATUSES.RELEASED,
      "Enrollment Seat Released At":now,
      "Enrollment Seat Release Reason":reason,
      "Enrollment Cohort":"",
      "Enrollment Cohort ID":"",
      "Code of Conduct Sent At":"",
      "Code of Conduct Accepted At":"",
      "Code of Conduct File ID Sent":"",
      "Moodle Exported At":"",
      "Moodle Exported Cohort ID":"",
      "Enrollment Completed At":"",
      "Updated At":now
    });

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      id,
      admin.email,
      "ENROLLMENT_SEAT_RELEASED",
      target > 0 ? `${occupiedBefore}/${target}` : String(occupiedBefore),
      target > 0 ? `${Math.max(0, occupiedBefore - 1)}/${target}` : String(Math.max(0, occupiedBefore - 1)),
      `${grade}; ${reason}`
    );

    return {
      success:true,
      applicantId:id,
      fullName:applicant["Full Name"] || "",
      grade,
      reason,
      occupiedSeats:Math.max(0, occupiedBefore - 1),
      enrollmentTarget:target,
      waitingListAvailable:getNextEnrollmentWaitlistApplicant_(schema, grade)
    };
  } finally {
    lock.releaseLock();
  }
}

function getNextEnrollmentWaitlistApplicant_(schema, gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade || schema.applicantsSheet.getLastRow() < 2) return null;

  // Enrollment waitlist records are Final Decision cases. Read that stage only
  // instead of projecting waitlist fields across every applicant row.
  const slice = getApplicantRowsForStages_(schema.applicantsSheet, [STAGES.FINAL_DECISION]);
  if (!slice.rows.length) return null;
  const h = slice.headerInfo;
  const idx = name => requireHeaderIndex_(h, name);
  const list = slice.rows.map(entry => {
    const row = entry.values;
    return {
      applicantId:(row[idx("Applicant ID")] || "").toString().trim(),
      fullName:row[idx("Full Name")] || "",
      grade:normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) || normalizeEntryExamGrade_(row[idx("Applied Grade")]),
      type:normalizeUpper_(row[idx("Waitlist Type")]),
      status:normalizeUpper_(row[idx("Waitlist Status")]),
      position:Number(row[idx("Waitlist Position")]) || Number.MAX_SAFE_INTEGER,
      finalDecision:normalizeUpper_(row[idx("Final Decision")])
    };
  }).filter(item =>
    item.applicantId &&
    item.grade === grade &&
    item.type === WAITLIST_TYPES.ENROLLMENT &&
    item.status === WAITLIST_STATUSES.ACTIVE &&
    item.finalDecision === FINAL_DECISIONS.WAITLISTED
  ).sort((a,b) => a.position - b.position || a.applicantId.localeCompare(b.applicantId));
  return list.length ? list[0] : null;
}

function completeFinalEnrollment(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one applicant.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,applicantIds);
    const schema = getInterviewSchemaFast_(ss);
    const cohorts = getCohortMap_(schema.cohortsSheet);
    const currentConductFileId = (getSetting_("CODE_OF_CONDUCT_FILE_ID") || "").toString().trim();
    const prepared = [];
    const selectedByGrade = {};

    // Validate the entire batch before changing a single applicant.
    ids.forEach(id => {
      const row = findApplicantRow_(schema.applicantsSheet, id);
      if (!row) throw new Error(`Applicant ${id} could not be found.`);

      const a = getRowObject_(schema.applicantsSheet, row);
      if (
        normalizeWorkflowStage_(a["Current Stage"]) !== STAGES.FINAL_DECISION ||
        normalizeUpper_(a["Interview Result"]) !== INTERVIEW_RESULTS.PASSED
      ) {
        throw new Error(`${id} is not ready for enrollment completion.`);
      }
      if (
        normalizeUpper_(a["Final Decision"]) === FINAL_DECISIONS.WAITLISTED ||
        normalizeUpper_(a["Enrollment Seat Status"]) === ENROLLMENT_SEAT_STATUSES.WAITLISTED
      ) {
        throw new Error(`${id} is on the Enrollment Waiting List and must be promoted before enrollment completion.`);
      }
      if (
        normalizeUpper_(a["Final Decision"]) !== FINAL_DECISIONS.PENDING_ENROLLMENT &&
        normalizeUpper_(a["Enrollment Seat Status"]) !== ENROLLMENT_SEAT_STATUSES.OCCUPIED
      ) {
        throw new Error(`${id} is not currently occupying an enrollment seat.`);
      }

      const cohortId = (a["Enrollment Cohort ID"] || "").toString().trim();
      if (!cohortId) throw new Error(`${id} must be assigned to a cohort first.`);
      const cohort = cohorts[cohortId];
      if (!cohort) throw new Error(`${id} is assigned to an enrollment cohort that no longer exists.`);

      const grade =
        normalizeEntryExamGrade_(a["Entry Exam Grade"]) ||
        normalizeEntryExamGrade_(a["Applied Grade"]);
      if (!grade) throw new Error(`${id} does not have a valid Entry Exam grade.`);

      const cohortGrade = normalizeEntryExamGrade_(cohort.grade) || cohort.grade;
      if (cohortGrade && grade.toLowerCase() !== cohortGrade.toLowerCase()) {
        throw new Error(`${id}'s cohort grade no longer matches the applicant grade.`);
      }

      if (!a["Code of Conduct Sent At"]) {
        throw new Error(`${id} must receive the Code of Conduct before enrollment is completed.`);
      }
      const conductFileSent = (a["Code of Conduct File ID Sent"] || "").toString().trim();
      if (currentConductFileId && conductFileSent && conductFileSent !== currentConductFileId) {
        throw new Error(`${id} must receive the current Code of Conduct file before enrollment is completed.`);
      }

      if (!a["Moodle Exported At"]) {
        throw new Error(`${id} must be included in a Moodle CSV export before enrollment is completed.`);
      }
      const exportedCohortId = (a["Moodle Exported Cohort ID"] || "").toString().trim();
      if (exportedCohortId && exportedCohortId !== cohortId) {
        throw new Error(`${id} was exported to Moodle for a different cohort. Export the applicant again for ${cohort.cohortName}.`);
      }

      prepared.push({ id, row, applicant:a, grade, cohortId });
      selectedByGrade[grade] = (selectedByGrade[grade] || 0) + 1;
    });

    // Enforce the seat target from the finalized Interview Selection draw.
    Object.keys(selectedByGrade).forEach(grade => {
      const target = getFinalEnrollmentTargetForGrade_(schema, grade);
      if (!target) return; // Legacy/manual intakes without a finalized draw.
      const completed = countCompletedEnrollmentByGrade_(schema.applicantsSheet, grade);
      const requested = selectedByGrade[grade];
      if (completed + requested > target) {
        const remaining = Math.max(0, target - completed);
        throw new Error(
          `${grade} has an enrollment target of ${target}. ${completed} applicant(s) are already enrolled, so only ${remaining} additional seat(s) remain. Additional Interview PASS applicants should remain on the Enrollment Waiting List until a seat is released and they are promoted.`
        );
      }
    });

    const now = new Date();
    batchUpdateRowsByFields_(
      schema.applicantsSheet,
      prepared.map(item => ({
        row:item.row,
        updates:{
          "Current Stage":STAGES.COMPLETED,
          "Final Decision":FINAL_DECISIONS.ACCEPTED,
          "Enrollment Completed At":now,
          "Updated At":now
        }
      }))
    );

    prepared.forEach(item => {
      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        item.id,
        admin.email,
        "FINAL_ENROLLMENT_COMPLETED",
        STAGES.FINAL_DECISION,
        STAGES.COMPLETED,
        `Final enrollment completed; cohort ${(item.applicant["Enrollment Cohort"] || "").toString()}.`
      );
    });

    return { success:true, count:prepared.length };
  } finally {
    lock.releaseLock();
  }
}

function skipPendingWorkflowQueueForGroup_(ss, emailType, groupId, reason) {
  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const h = getSheetHeaderMap_(sheet);
  const lastRow = sheet.getLastRow();
  const rows = sheet.getRange(2, 1, lastRow - 1, h.headers.length).getDisplayValues();
  const ti = requireHeaderIndex_(h, "Email Type");
  const gi = requireHeaderIndex_(h, "Exam Group ID");
  const si = requireHeaderIndex_(h, "Status");
  const ei = requireHeaderIndex_(h, "Error Message");
  const targetType = normalizeUpper_(emailType);
  const targetGroup = (groupId || "").toString().trim();
  const toColumnLetter = columnNumber => {
    let n = columnNumber;
    let letters = "";
    while (n > 0) {
      const remainder = (n - 1) % 26;
      letters = String.fromCharCode(65 + remainder) + letters;
      n = Math.floor((n - 1) / 26);
    }
    return letters;
  };
  const statusColumn = toColumnLetter(si + 1);
  const errorColumn = toColumnLetter(ei + 1);
  const statusCells = [];
  const errorCells = [];
  rows.forEach((row, index) => {
    if (normalizeUpper_(row[ti]) !== targetType) return;
    if ((row[gi] || "").toString().trim() !== targetGroup) return;
    const status = normalizeUpper_(row[si]);
    if (status !== EMAIL_QUEUE_STATUSES.QUEUED && status !== EMAIL_QUEUE_STATUSES.PROCESSING) return;
    const sheetRow = index + 2;
    statusCells.push(statusColumn + sheetRow);
    errorCells.push(errorColumn + sheetRow);
  });
  if (!statusCells.length) return 0;
  sheet.getRangeList(statusCells).setValue(EMAIL_QUEUE_STATUSES.SKIPPED);
  sheet.getRangeList(errorCells).setValue(reason || "Workflow changed before delivery.");
  return statusCells.length;
}

function skipPendingWorkflowQueue_(ss, applicantId, emailType, groupId, reason) {
  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow()-1, h.headers.length).getDisplayValues();
  const ai = requireHeaderIndex_(h, "Applicant ID"), ti = requireHeaderIndex_(h, "Email Type"), gi = requireHeaderIndex_(h, "Exam Group ID"), si = requireHeaderIndex_(h, "Status");
  let count = 0;
  rows.forEach((row, i) => {
    if ((row[ai] || "").toString().trim() !== applicantId) return;
    if (normalizeUpper_(row[ti]) !== normalizeUpper_(emailType)) return;
    if ((row[gi] || "").toString().trim() !== groupId) return;
    const status = normalizeUpper_(row[si]);
    if (status !== EMAIL_QUEUE_STATUSES.QUEUED && status !== EMAIL_QUEUE_STATUSES.PROCESSING) return;
    updateEmailQueueRow_(sheet, i+2, { "Status":EMAIL_QUEUE_STATUSES.SKIPPED, "Error Message":reason || "Workflow changed before delivery." });
    count++;
  });
  return count;
}

// Phase 2A Step 4. Guards/allocation only; no new recovery entry point or commit.
// Final activation requires a separately reviewed source change; no browser,
// Settings field or Script Property can enable this gate.
function selectionRecoveryEnabled_() { return false; }

function selectionFenceSnapshot_(ss, fresh) {
  const key = String(ss.getId());
  if (!fresh && SELECTION_FENCE_MEMO_ && SELECTION_FENCE_MEMO_.key === key) return SELECTION_FENCE_MEMO_;
  const sheet = ss.getSheetByName("Selection Scope State");
  let state = null, token = "ABSENT";
  if (!sheet) {
    ["Selection Operations","Selection Plan","Selection Work Units"].forEach(name=>{
      const other = ss.getSheetByName(name);
      if (other && other.getLastRow()>1) selectionJournalFail_("CORRUPT_CONTROL","the workflow fence is missing beside journal data.");
    });
  } else {
    const range = sheet.getRange(1,1,2,1), values = range.getValues();
    if (sheet.getLastColumn()!==1 || sheet.getLastRow()>2 || values[0][0]!=="Envelope V1" || range.getFormulas().some(row=>row[0])) selectionJournalFail_("CORRUPT_CONTROL","the workflow fence schema is invalid.");
    state = selectionJournalUnpack_(values[1][0],"SCOPE"); token = values[1][0];
    if (!state.binding || state.binding.spreadsheetId!==key || typeof state.binding.cycleId!=="string" || !state.binding.cycleId.trim()) selectionJournalFail_("BINDING","the workflow fence workbook binding is invalid.");
    if (!Number.isSafeInteger(state.generation) || state.generation<0 || !["IDLE","CLAIMED"].includes(state.phase) ||
        (state.phase==="IDLE")!==(state.claim===null) || (state.phase==="IDLE" && (state.reservation!==null || state.preparation))) selectionJournalFail_("CORRUPT_CONTROL","the workflow fence state is invalid.");
    if (state.phase==="IDLE" && ss.getSheetByName("Selection Operations")?.getLastRow()>1) selectionJournalIdleCommit_(ss,state);
    if (state.claim) selectionJournalClaimShape_(state.claim,{spreadsheetId:key,cycleId:String(getAdmissionsConfiguration_().cycleId || "").trim()});
    if (state.reservation) {
      const r = state.reservation;
      selectionJournalReservationSpec_(r.spec,"CORRUPT_CONTROL");
      if (!state.claim || r.operationId!==state.claim.operationId || r.specHash!==selectionJournalHash_(r.spec) || !Array.isArray(r.ranges) || r.ranges.length!==6 || new Set(r.ranges.map(item=>item.name)).size!==6) selectionJournalFail_("CORRUPT_CONTROL","allocation reservation ownership is invalid.");
    }
  }
  if (SELECTION_FENCE_MEMO_ && SELECTION_FENCE_MEMO_.key===key && SELECTION_FENCE_MEMO_.token===token) return SELECTION_FENCE_MEMO_;
  return SELECTION_FENCE_MEMO_ = {key,state,token,allocations:{}};
}

function selectionFenceReject_(fence) {
  const error = new Error(`Interview Selection ${fence.state.claim.operationId} (${fence.state.claim.intent.grade}) is pending. This action is fenced until the selection operation is resolved.`);
  error.code = "SJ_FENCED"; throw error;
}

// Call within the writer's existing ScriptLock, before its first side effect.
// No grade means a global/configuration mutation or an aggregate live reader.
function selectionFenceGuard_(ss, grade) {
  const fence = selectionFenceSnapshot_(ss);
  if (fence.state && fence.state.claim && (!grade || normalizeEntryExamGrade_(grade)===fence.state.claim.intent.grade)) selectionFenceReject_(fence);
  return fence;
}

function selectionFenceApplicants_(ss, applicants) {
  const fence = selectionFenceSnapshot_(ss);
  if (!fence.state || !fence.state.claim) return;
  let objects = applicants || [];
  if (objects.some(item=>typeof item!=="object")) {
    const sheet = requireSheet_(ss,SHEETS.APPLICANTS), slice = getApplicantRowsByIds_(sheet,objects);
    objects = slice.rows.map(entry=>rowToObject_(slice.headerInfo.headers,entry.values));
    if (objects.length!==new Set(applicants.map(String)).size) selectionFenceReject_(fence);
  }
  objects.forEach(app=>{
    const grade = normalizeEntryExamGrade_(app["Entry Exam Grade"] || app.entryExamGrade) || normalizeEntryExamGrade_(app["Applied Grade"] || app.appliedGrade);
    const draw = String(app["Interview Selection Draw ID"] || app.selectionDrawId || "").trim();
    if (!grade || grade===fence.state.claim.intent.grade || draw===fence.state.claim.drawId) selectionFenceReject_(fence);
  });
}

function selectionFenceReadEnd_(ss, token, result) {
  const after = selectionFenceSnapshot_(ss,true);
  if (after.token!==token) {const error=new Error("Interview Selection changed during this read. Refresh and try again.");error.code="SJ_READ_CHANGED";throw error;}
  return result;
}

function selectionFenceRead_(ss, callback, applicants) {
  const before=selectionFenceSnapshot_(ss,true);
  if (applicants) selectionFenceApplicants_(ss,applicants);
  else if (before.state && before.state.claim) selectionFenceReject_(before);
  return selectionFenceReadEnd_(ss,before.token,callback());
}

function selectionFenceGroup_(ss, kind, id, grade) {
  const fence=selectionFenceSnapshot_(ss); if (!fence.state || !fence.state.claim) return;
  if (grade) selectionFenceGuard_(ss,grade);
  if (!id) {if (!grade) selectionFenceReject_(fence);return;}
  const sheet=requireSheet_(ss,kind);
  const group=kind===SHEETS.EXAM_GROUPS?getExamGroupRecordById_(sheet,id):kind===SHEETS.INTERVIEW_GROUPS?getInterviewGroupRecordById_(sheet,id):getCohortMap_(sheet)[id];
  selectionFenceGuard_(ss,group && (group.examGrade || group.grade));
}

function selectionFenceMaintenance_(ss, callback) {
  const lock=LockService.getScriptLock(), owns=!lock.hasLock();
  if (owns && !lock.tryLock(1000)) {const error=new Error("Admissions maintenance is busy. Try again.");error.code="SJ_BUSY";throw error;}
  try {selectionFenceSnapshot_(ss,true);selectionFenceGuard_(ss);return callback();}
  finally {if (owns) {SELECTION_FENCE_MEMO_=null;lock.releaseLock();}}
}

function selectionFenceHistoryRow_(fence, source, row) {
  if (!fence.state || !fence.state.claim) return true;
  const state=fence.state;
  if (String(row["Draw ID"] || row["Source ID"] || "")===state.claim.drawId) return false;
  const range=state.reservation && state.reservation.ranges.find(item=>item.name===source);
  if (!range) return true;
  const id=String(row[range.idHeader] || ""), suffix=id.startsWith(range.prefix)?id.slice(range.prefix.length):"";
  return !/^\d+$/.test(suffix) || Number(suffix)<range.idStart || Number(suffix)>=range.idStart+range.count;
}

// Only the four shared reserved operational tables take this path. The active
// lock, sheet identity and actual header are checked once per target/execution.
function selectionSharedAllocation_(sheet, headerInfo) {
  const names = [SHEETS.INTERVIEW_SELECTION_DRAWS,SHEETS.INTERVIEW_SELECTION_RESULTS,SHEETS.WAITING_LIST,SHEETS.AUDIT_LOG];
  const name = sheet.getName(); if (!names.includes(name)) return null;
  const ss = sheet.getParent(), fence = selectionFenceSnapshot_(ss);
  if (!fence.state || !fence.state.claim) return null;
  if (!LockService.getScriptLock().hasLock()) selectionJournalFail_("LOCK_REQUIRED","shared allocation requires the caller's ScriptLock.");
  if (fence.allocations[name]) return fence.allocations[name];
  const reservation = fence.state.reservation;
  const range = reservation && reservation.ranges.find(item=>item.name===name);
  if (!range) {
    if (reservation) selectionJournalFail_("CORRUPT_CONTROL","a shared allocation descriptor is missing.");
    return null;
  }
  const actual = sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  if (range.sheetId!==String(sheet.getSheetId()) || range.schemaHash!==selectionJournalHash_(actual) ||
      selectionJournalCanonical_(actual)!==selectionJournalCanonical_(headerInfo.headers) ||
      !Number.isSafeInteger(range.start) || range.start<2 || !Number.isSafeInteger(range.count) || range.count<0 ||
      !Number.isSafeInteger(range.idStart) || range.idStart<1 || !Number.isSafeInteger(range.idStart+range.count) || range.start+range.count-1>sheet.getMaxRows()) selectionJournalFail_("RESERVATION_CONFLICT","shared allocation structure changed; preserve reserved locations.");
  const contracts = {[SHEETS.INTERVIEW_SELECTION_DRAWS]:[1,"Draw ID","ISD-"],[SHEETS.INTERVIEW_SELECTION_RESULTS]:[reservation.spec.results,"Selection Result ID","ISR-"],
    [SHEETS.WAITING_LIST]:[reservation.spec.waitlist,"Waitlist Record ID","WLT-"],[SHEETS.AUDIT_LOG]:[1,"Audit ID","AUD-"]};
  if (selectionJournalCanonical_([range.count,range.idHeader,range.prefix])!==selectionJournalCanonical_(contracts[name])) selectionJournalFail_("CORRUPT_CONTROL","shared reservation bounds disagree with the sizing contract.");
  return fence.allocations[name] = {range,maximum:null};
}

function selectionSharedSequence_(sheet, headerInfo, idHeader, prefix) {
  const allocation = selectionSharedAllocation_(sheet,headerInfo); if (!allocation) return null;
  const range = allocation.range;
  if (idHeader!==range.idHeader || prefix!==range.prefix) selectionJournalFail_("RESERVATION_CONFLICT","shared ID schema differs from its reservation.");
  if (allocation.maximum===null) allocation.maximum=selectionJournalMaximumId_(sheet,idHeader,prefix);
  return Math.max(allocation.maximum,range.idStart+range.count-1)+1;
}

function selectionSharedAppendRow_(sheet, headerInfo, records) {
  const allocation = selectionSharedAllocation_(sheet,headerInfo);
  if (!allocation) return sheet.getLastRow()+1;
  const range = allocation.range;
  records.forEach(record=>{
    const id = String(record[range.idHeader] || ""), suffix=id.startsWith(range.prefix)?id.slice(range.prefix.length):"";
    const number = /^\d+$/.test(suffix)?Number(suffix):NaN;
    if (!Number.isSafeInteger(number) || number<1 || (number>=range.idStart && number<range.idStart+range.count)) selectionJournalFail_("RESERVATION_CONFLICT","an append would use a reserved or invalid ID.");
    if (allocation.maximum!==null) allocation.maximum=Math.max(allocation.maximum,number);
  });
  const row = Math.max(sheet.getLastRow()+1,range.start+range.count);
  if (row+records.length-1>sheet.getMaxRows()) selectionJournalFail_("CAPACITY","shared append needs explicit grid expansion beyond reservations.");
  return row;
}

// Audit helpers sometimes run outside a workflow lock. Cover sequence+append
// together; already locked bulk/queue writers must never acquire a nested lock.
function selectionSharedAudit_(sheet, callback) {
  const lock=LockService.getScriptLock(); if (lock.hasLock()) return callback();
  if (!lock.tryLock(1000)) selectionJournalFail_("BUSY","another writer holds shared allocation.");
  try {
    SELECTION_FENCE_MEMO_=null;selectionFenceSnapshot_(sheet.getParent(),true);
    const result=callback();
    if (!SELECTION_FENCE_MEMO_?.state?.claim) SpreadsheetApp.flush();
    return result;
  }
  finally {SELECTION_FENCE_MEMO_=null;lock.releaseLock();}
}


// Phase 2A Step 7 public adapters; activation remains source-gated off.
// Metadata only: never load applicant, result, waitlist or candidate-plan rows.
function getInterviewSelectionOperationStatus(request) {
  requireRole_("ADMIN");
  if (!selectionRecoveryEnabled_()) return {enabled:false,phase:"DISABLED"};
  const input=request==null?{}:request,keys=Object.keys(input);
  if (typeof input!=="object" || Array.isArray(input) || keys.some(key=>!["operationId","requestKey","grade","drawId"].includes(key)) ||
      keys.some(key=>typeof input[key]!=="string" || !input[key] || input[key].length>128) ||
      (input.operationId || input.requestKey) && keys.length!==1 || input.drawId && !input.grade) selectionJournalFail_("INPUT","invalid operation status query.");
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(0)) return {enabled:true,phase:"BUSY"};
  try {
    const ss=SpreadsheetApp.getActiveSpreadsheet(),fence=selectionFenceSnapshot_(ss,true),state=fence.state;
    if (!state || selectionJournalNames_().some(name=>!ss.getSheetByName(name))) return {enabled:true,phase:"NOT_INITIALIZED"};
    const binding={spreadsheetId:String(ss.getId()),cycleId:String(getAdmissionsConfiguration_().cycleId || "").trim()};selectionJournalBinding_(state.binding,binding);
    const matches=claim=>(!input.operationId || claim.operationId===input.operationId) && (!input.requestKey || claim.intent.requestKey===input.requestKey) && (!input.grade || claim.intent.grade===input.grade) && (!input.drawId || claim.drawId===input.drawId && !claim.intent.reset);
    let operation=null,owns=false;
    if (state.claim && matches(state.claim)) {
      owns=true;const text=selectionJournalCell_(ss.getSheetByName(SELECTION_JOURNAL_V1_.operations),state.claim.operationRow);
      operation=text?selectionJournalUnpack_(text,"OPERATION"):{phase:"PREPARING",claim:state.claim};
      if (selectionJournalCanonical_(operation.claim)!==selectionJournalCanonical_(state.claim)) selectionJournalFail_("CORRUPT_CONTROL","status header disagrees with its coordinator.");
    } else if (input.operationId || input.requestKey || input.drawId) {
      operation=selectionJournalFindOperation_(ss,op=>matches(op.claim) && op.claim.intent.binding.cycleId===binding.cycleId);
    } else if (state.lastCommit) {
      const last=selectionJournalIdleCommit_(ss,state);if(matches(last.claim))operation=last;
    }
    const base={enabled:true,generation:state.generation,fenced:Boolean(state.claim)};
    if (!operation) return Object.assign(base,{phase:keys.length?"NOT_FOUND":"IDLE"});
    selectionJournalClaimShape_(operation.claim,binding);
    const committed=operation.phase==="COMMITTED",p=owns?state.preparation:operation.preparation,a=owns?state.application:null;
    if (!["PREPARING","APPLYING","COMMITTED"].includes(operation.phase)) selectionJournalFail_("CORRUPT_CONTROL","unknown status header phase.");
    if (owns && operation.phase!=="PREPARING" && (!a || selectionJournalCanonical_([operation.preparation,operation.reservation,operation.source])!==selectionJournalCanonical_([state.preparation,state.reservation,{inputs:a.inputs,draws:a.draws}]))) selectionJournalFail_("CORRUPT_CONTROL","status application anchors changed.");
    if (!committed && !owns) selectionJournalFail_("CORRUPT_CONTROL","unfinished operation has no coordinator owner.");
    if (p) selectionJournalPreparationShape_({claim:operation.claim,reservation:owns?state.reservation:operation.reservation,preparation:p});
    if (a) selectionJournalApplicationShape_(state);
    let prepared=0;
    if (p?.seal) {if(selectionJournalCanonical_(p.seal)!==selectionJournalCanonical_(selectionJournalPreparationSeal_(p.descriptor)))selectionJournalFail_("CORRUPT_CONTROL","status preparation seal is invalid.");prepared=p.descriptor.count;}
    else if (p) {
      const work=state.reservation.ranges.find(range=>range.name===SELECTION_JOURNAL_V1_.work),sheet=ss.getSheetByName(work.name);selectionJournalHeader_(sheet);
      if (String(sheet.getSheetId())!==work.sheetId || !Number.isSafeInteger(work.start) || work.start<2 || work.start+p.descriptor.units>sheet.getMaxRows()) selectionJournalFail_("CORRUPT_CONTROL","status work bounds changed.");
      const range=sheet.getRange(work.start+1,1,p.descriptor.units,1),values=range.getValues();if(range.getFormulas().some(row=>row[0]))selectionJournalFail_("CORRUPT_CONTROL","status work records cannot be formulas.");
      values.forEach((row,index)=>{if(row[0]==="")return;const unit=selectionJournalUnpack_(row[0],"PREPARATION_UNIT"),count=Math.min(p.descriptor.unitSize,p.descriptor.count-index*p.descriptor.unitSize);
        if(unit.operationId!==operation.claim.operationId || unit.ordinal!==index || unit.count!==count || unit.start!==state.reservation.ranges.find(range=>range.name===SELECTION_JOURNAL_V1_.plan).start+index*p.descriptor.unitSize)selectionJournalFail_("CORRUPT_CONTROL","status work identity is invalid.");prepared+=count;});
    }
    if (committed) selectionJournalCommitShape_(operation,ss);
    return Object.assign(base,{operationId:operation.claim.operationId,drawId:operation.claim.drawId,kind:operation.claim.intent.reset?"RESET":"SELECTION",grade:operation.claim.intent.grade,round:operation.claim.intent.expectedRound,
      phase:committed?"COMMITTED":a?a.phase:p?.seal?"PREPARED":"PREPARING",total:p?.descriptor.count || 0,prepared,applied:a?.cursor || (committed?p.descriptor.count:0),
      cleanupPending:committed && owns,canContinue:owns,summary:committed?operation.manifest.summary:null});
  } finally {lock.releaseLock();}
}

function startInterviewSelectionOperation(request) {
  requireRole_("ADMIN");if(!selectionRecoveryEnabled_())selectionJournalFail_("RECOVERY_DISABLED","recovery activation has not been approved.");
  const input=request || {},reset=input.type==="RESET",allowed=reset?["type","operationId","requestKey"]:["type","grade","expectedRound","requestKey"];
  if (!["SELECTION","RESET"].includes(input.type) || Object.keys(input).some(key=>!allowed.includes(key))) selectionJournalFail_("INPUT","invalid operation start request.");
  try {
    const result=reset?selectionJournalResetBegin_({operationId:input.operationId,requestKey:input.requestKey}):selectionJournalBegin_({grade:input.grade,expectedRound:input.expectedRound,requestKey:input.requestKey});
    return Object.assign(getInterviewSelectionOperationStatus({operationId:result.operationId}),{operationId:result.operationId,joined:result.status==="BUSY"});
  } catch(error) {return {enabled:true,error:{code:error.code || "UNCONFIRMED",message:error.message || String(error),needsStatus:true}};}
}

function continueInterviewSelectionOperation(operationId) {
  requireRole_("ADMIN");if(!selectionRecoveryEnabled_())selectionJournalFail_("RECOVERY_DISABLED","recovery activation has not been approved.");
  if (typeof operationId!=="string" || !/^SEL-[A-Za-z0-9_-]+$/.test(operationId)) selectionJournalFail_("INPUT","invalid continuation identity.");
  try {
    const status=getInterviewSelectionOperationStatus({operationId});
    if (status.phase==="BUSY") return status;
    if (!status.canContinue && status.phase!=="COMMITTED") selectionJournalFail_("IDENTITY_CONFLICT","this operation cannot be continued.");
    if (status.phase==="PREPARING") selectionJournalPrepare_(operationId,{maxUnits:1});
    else selectionJournalApply_(operationId,{batchSize:100,maxBatches:1});
    return getInterviewSelectionOperationStatus({operationId});
  } catch(error) {return {enabled:true,error:{code:error.code || "UNCONFIRMED",message:error.message || String(error),needsStatus:true}};}
}

// Phase 5: one durable email attempt; ambiguous provider outcomes never auto-resend.
function deliverEmailAttempt_(sheet, attempt, recipient, subject, plainBody, options) {
  const key=attempt.deliveryKey || attempt.rowData?.object["Delivery Key"] || "";
  const digest=selectionJournalHash_([key])+"."+selectionJournalHash_([normalizeEmail_(recipient),subject,plainBody,options.htmlBody || "",options.name || ""]);
  if (attempt.reconciled) {
    if (attempt.deliveryHash!==digest) throw new Error("Email delivery outcome is uncertain. The original accepted message differs from the current request; reconcile before changing it.");
    return;
  }
  if (!attempt.rowData || attempt.rowData.headerInfo.map["Delivery Hash"] == null) throw new Error("Email delivery outcome is uncertain. The durable attempt is incomplete.");
  updateRowFieldsFromData_(sheet,attempt.row,attempt.rowData,{"Delivery Hash":digest});
  SpreadsheetApp.flush();
  let accepted=false;
  try {
    GmailApp.sendEmail(recipient,subject,plainBody,options);accepted=true;
    updateEmailAttemptStatus_(sheet,attempt.emailId,EMAIL_STATUSES.SUCCESS,"");
    SpreadsheetApp.flush();
  } catch (err) {
    // Provider acceptance is known only inside this execution. Retry metadata once.
    if (accepted) {try {updateEmailAttemptStatus_(sheet,attempt.emailId,EMAIL_STATUSES.SUCCESS,"");SpreadsheetApp.flush();return;} catch (_) {}}
    const message="Email delivery outcome is uncertain. Do not resend automatically. Attempt "+attempt.emailId+": "+(err.message || err);
    try {const row=findRowByValue_(sheet,"Email ID",attempt.emailId);if(row)updateRowFields_(sheet,row,{"Error Message":message});SpreadsheetApp.flush();} catch (_) {}
    throw new Error(message);
  }
}
