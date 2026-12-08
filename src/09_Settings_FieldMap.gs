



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
    const matchIndex = headerInfo.map["Match"]; // optional column (Field Map v2); blank = PREFIX

    return data
      .filter(row => row[keyIndex])
      .map(row => ({
        key: normalizeUpper_(row[keyIndex]),
        questionPrefix: (row[questionIndex] || "").toString().trim(),
        match: (matchIndex == null ? "" : normalizeUpper_(row[matchIndex])) || "PREFIX",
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

    const index = findFormFieldIndex_(responseHeaders, mapping.questionPrefix, mapping.match);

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


// Field Map v2 (Phase 3). PREFIX: the header starts with the question (the 13 existing rows).
// EXACT: the whole header. A question that matches more than one column is never resolved to
// the first one: it counts as no match, and validateFormFieldMap_ reports it.
const FORM_FIELD_MATCH_TYPES = Object.freeze(["PREFIX", "EXACT"]);
const FORM_MAPPING_PROBLEM_PROPERTY = "FORM_MAPPING_PROBLEM_SIGNATURE";

function formFieldMatchIndexes_(headers, questionPrefix, match) {
  const question = (questionPrefix || "").toString().trim();
  const type = normalizeUpper_(match) || "PREFIX";
  if (!question || !FORM_FIELD_MATCH_TYPES.includes(type)) return [];
  const found = [];
  headers.forEach((header, index) => {
    const value = (header || "").toString().trim();
    if (type === "EXACT" ? value === question : value.startsWith(question)) found.push(index);
  });
  return found;
}

function findFormFieldIndex_(headers, questionPrefix, match) {
  const found = formFieldMatchIndexes_(headers, questionPrefix, match);
  return found.length === 1 ? found[0] : -1;
}


function getMappedFormValue_(headers, values, fieldMap, fieldKey) {
  const mapping = fieldMap.find(
    field => field.key === normalizeUpper_(fieldKey)
  );

  if (!mapping) return "";

  const index = findFormFieldIndex_(headers, mapping.questionPrefix, mapping.match);
  return index >= 0 ? values[index] : "";
}

// Every problem with a map against the response headers, in plain words: [{ key, message }].
// Used by the Settings check, Save, every import and the health summary.
function validateFormFieldMap_(fieldMap, headers) {
  const problems = [], add = (key, message) => problems.push({ key, message });
  const keys = fieldMap.map(field => (field.key || "").toString());
  REQUIRED_FORM_FIELD_KEYS.forEach(key => { if (!keys.includes(key)) add(key, "This required field is missing. It must stay in the map."); });
  const owner = {};
  fieldMap.forEach((field, i) => {
    const key = keys[i];
    if (!/^[A-Z][A-Z0-9_]{0,39}$/.test(key)) add(key, "The field name must use capital letters, numbers and _ only, starting with a letter.");
    if (keys.indexOf(key) !== i) { add(key, "This field is listed more than once."); return; }
    const match = normalizeUpper_(field.match) || "PREFIX";
    if (!FORM_FIELD_MATCH_TYPES.includes(match)) { add(key, `Match must be PREFIX or EXACT (found "${field.match}").`); return; }
    if (!(field.questionPrefix || "").toString().trim()) { add(key, "There is no Form question selected."); return; }
    const found = formFieldMatchIndexes_(headers, field.questionPrefix, match);
    if (!found.length) { add(key, "No column in the response sheet matches this question. The Form question may have been changed or deleted."); return; }
    if (found.length > 1) { add(key, `This question matches ${found.length} columns (${found.map(n => n + 1).join(", ")}). Choose "Exact" or a longer question text.`); return; }
    if (owner[found[0]]) { add(key, `This question uses the same column as ${owner[found[0]]}.`); return; }
    owner[found[0]] = key;
  });
  return problems;
}

function formMappingProblemText_(problems) {
  return problems.map(problem => `${problem.key}: ${problem.message}`).join(" | ");
}

// Records a new set of mapping problems once (history + in-app Admin alert, no email), and the
// fix once. When the map works again, responses held meanwhile are handed to the repair job.
function reportFormMappingStatus_(ss, problems) {
  const properties = PropertiesService.getScriptProperties();
  const previous = properties.getProperty(FORM_MAPPING_PROBLEM_PROPERTY) || "";
  const signature = formMappingProblemText_(problems);
  if (signature === previous) return;
  const lock = LockService.getScriptLock(), held = lock.hasLock();
  if (!held && !lock.tryLock(SUBMISSION_LOCK_WAIT_MS)) return; // reported by the next run
  try {
    clearFormResponseHeaderCache_(ss); // the Form changed: screens must not keep using the old headers
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    if (signature) {
      appendAuditLog_(auditSheet, "", "SYSTEM", "FORM_MAPPING_PROBLEM", previous, signature.slice(0, 1000),
        "New pre-application responses are held, not imported, until the Form questions match the map.");
      notifyAdmins_(`The Pre-Application Form no longer matches its question map, so new responses are held (not lost). A Super Admin can fix it in Settings > Pre-Application Form Questions. ${signature}`.slice(0, 1000), "");
      properties.setProperty(FORM_MAPPING_PROBLEM_PROPERTY, signature);
    } else {
      appendAuditLog_(auditSheet, "", "SYSTEM", "FORM_MAPPING_RESTORED", previous.slice(0, 1000), "", "The Form questions match the map again. Held responses are being imported.");
      notifyAdmins_("The Pre-Application Form matches its question map again. Held responses are being imported.", "");
      properties.deleteProperty(FORM_MAPPING_PROBLEM_PROPERTY);
      if (Object.keys(properties.getProperties()).some(key => key.startsWith(SUBMISSION_PENDING_PREFIX))) ensureSubmissionRepairScheduled_();
    }
  } finally {
    if (!held) lock.releaseLock();
  }
}

// Checks the cached map against the response sheet's current headers and records any change.
function checkFormMappingForSheet_(ss, responseSheet, headers) {
  const current = headers || responseSheet.getRange(1, 1, 1, responseSheet.getLastColumn()).getDisplayValues()[0];
  const problems = validateFormFieldMap_(getFormFieldMap_(), current);
  reportFormMappingStatus_(ss, problems);
  return problems;
}

// Screens read the response headers through a 30-minute cache. A Form change does not fire onEdit,
// so the cache is cleared whenever the map is saved or the map/Form match changes.
function clearFormResponseHeaderCache_(ss) {
  try { CacheService.getScriptCache().remove(getSheetHeaderCacheKey_(getFormSourceSheet_(ss, getActiveFormSource_(ss)))); } catch (err) { console.error(err); }
}

function formMappingHoldError_(problems) {
  const err = new Error("The Form questions do not match the Form Field Map, so this response is held: " + formMappingProblemText_(problems));
  err.formMappingHold = true;
  return err;
}

// ---------------------------------------------------------------------------
// Settings > Pre-Application Form Questions (Super Admin). Reads the map fresh
// from the sheet, checks it against the active response sheet's real headers,
// and saves only a map with no problems.
// ---------------------------------------------------------------------------

function readFormFieldMapSheet_(ss) {
  const sheet = requireSheet_(ss, SHEETS.FORM_FIELD_MAP);
  const h = getSheetHeaderMap_(sheet);
  const values = sheet.getLastRow() >= 2 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getDisplayValues() : [];
  const cell = (row, name) => (h.map[name] == null ? "" : row[h.map[name]] || "").toString().trim();
  const fieldMap = values.filter(row => cell(row, "Field Key")).map(row => ({
    key:normalizeUpper_(cell(row, "Field Key")), questionPrefix:cell(row, "Form Question"), match:normalizeUpper_(cell(row, "Match")) || "PREFIX",
    displayOrder:Number(cell(row, "Display Order")) || 999, showInReview:normalizeUpper_(cell(row, "Show in Review")) === "YES" }));
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(values));
  const version = digest.map(b => ((b + 256) % 256).toString(16).padStart(2, "0")).join("").slice(0, 24);
  return { sheet, h, values, fieldMap, version };
}

function getFormQuestionHeaders_(ss) {
  const sheet = getFormSourceSheet_(ss, getActiveFormSource_(ss));
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
}

function normalizeFormFieldEditorRows_(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error("Add at least the required questions.");
  return rows.map(row => {
    const item = row || {};
    return { key:normalizeUpper_(item.key), questionPrefix:(item.question || "").toString().replace(/\r\n/g, "\n").trim(),
      match:normalizeUpper_(item.match) || "PREFIX", showInReview:item.showInReview === true || normalizeUpper_(item.showInReview) === "YES",
      displayOrder:Math.max(1, Math.round(Number(item.displayOrder)) || 999) };
  });
}

function describeFormFieldMap_(fieldMap, headers) {
  const problems = validateFormFieldMap_(fieldMap, headers), used = new Set();
  const rows = fieldMap.map(field => {
    formFieldMatchIndexes_(headers, field.questionPrefix, field.match).forEach(index => used.add(index));
    return { key:field.key, question:field.questionPrefix, match:field.match, showInReview:field.showInReview, displayOrder:field.displayOrder,
      required:REQUIRED_FORM_FIELD_KEYS.includes(field.key), column:findFormFieldIndex_(headers, field.questionPrefix, field.match),
      problems:problems.filter(problem => problem.key === field.key).map(problem => problem.message) };
  });
  return { rows, problems, unmapped:headers.map((_, index) => index).filter(index => !used.has(index)) };
}

function getFormFieldMapEditorData() {
  requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const current = readFormFieldMapSheet_(ss), headers = getFormQuestionHeaders_(ss);
  return Object.assign(describeFormFieldMap_(current.fieldMap, headers), {
    version:current.version,
    headers:headers.map((text, index) => ({ index, text, firstLine:text.split("\n")[0].trim() }))
  });
}

// Check mapping: writes nothing.
function checkFormFieldMap(rows) {
  requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return describeFormFieldMap_(normalizeFormFieldEditorRows_(rows), getFormQuestionHeaders_(ss));
}

function saveFormFieldMap(rows, version) {
  const admin = requireRole_("SUPER_ADMIN");
  const fieldMap = normalizeFormFieldEditorRows_(rows);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The system is being updated. Please try again.");
  try {
    const current = readFormFieldMapSheet_(ss);
    if (current.version !== String(version || "")) throw new Error("The Form questions were changed since you opened them. Reload Settings and try again.");
    const problems = validateFormFieldMap_(fieldMap, getFormQuestionHeaders_(ss));
    if (problems.length) throw new Error("The question map was not saved. " + formMappingProblemText_(problems));

    // Other columns (Applicant Field) stay with their field key; new fields start blank.
    const sheet = current.sheet;
    ensureHeadersOnSheet_(sheet, ["Match"]);
    const info = getSheetHeaderMap_(sheet), width = info.headers.length, col = name => requireHeaderIndex_(info, name);
    const oldRows = {};
    current.values.forEach(row => { const key = normalizeUpper_(row[col("Field Key")]); if (key && !oldRows[key]) oldRows[key] = row; });
    const out = fieldMap.map(field => {
      const row = (oldRows[field.key] || []).slice(0, width);
      while (row.length < width) row.push("");
      row[col("Field Key")] = field.key; row[col("Form Question")] = field.questionPrefix; row[col("Display Order")] = field.displayOrder;
      row[col("Show in Review")] = field.showInReview ? "YES" : "NO"; row[col("Match")] = field.match;
      return row;
    });
    for (let i = out.length; i < current.values.length; i++) out.push(new Array(width).fill(""));
    sheet.getRange(2, 1, out.length, width).setValues(out);
    CacheService.getScriptCache().remove(CACHE.FORM_FIELD_MAP);
    clearFormResponseHeaderCache_(ss);

    const before = {}; current.fieldMap.forEach(field => { before[field.key] = field; });
    const after = new Set(fieldMap.map(field => field.key));
    const added = fieldMap.filter(field => !before[field.key]).map(field => field.key);
    const removed = current.fieldMap.filter(field => !after.has(field.key)).map(field => field.key);
    const changed = fieldMap.filter(field => before[field.key] && ["questionPrefix", "match", "showInReview", "displayOrder"].some(name => before[field.key][name] !== field[name])).map(field => field.key);
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "FORM_FIELD_MAP_UPDATED", `${current.fieldMap.length} questions`, `${fieldMap.length} questions`,
      `Added: ${added.join(", ") || "none"}. Removed: ${removed.join(", ") || "none"}. Changed: ${changed.join(", ") || "none"}.`);
    reportFormMappingStatus_(ss, []);
    if (Object.keys(PropertiesService.getScriptProperties().getProperties()).some(key => key.startsWith(SUBMISSION_PENDING_PREFIX))) ensureSubmissionRepairScheduled_();
  } finally {
    lock.releaseLock();
  }
  return getFormFieldMapEditorData();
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

// Pages ask for this many times; while a page shares one read, it is built once.
function getAdmissionsConfiguration_() {
  if (!APPLICANT_ROWS_MEMO_) return buildAdmissionsConfiguration_();
  if (!APPLICANT_ROWS_MEMO_.configuration) APPLICANT_ROWS_MEMO_.configuration = buildAdmissionsConfiguration_();
  return APPLICANT_ROWS_MEMO_.configuration;
}

function buildAdmissionsConfiguration_() {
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
  let formQuestionProblems = -1;
  try { formQuestionProblems = validateFormFieldMap_(getFormFieldMap_(), getFormQuestionHeaders_(ss)).length; } catch (_) {}
  return {
    formQuestionProblems,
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
  if (changed) {
    sheet.getRange(2, ci + 1, values.length, 1).setValues(values);
    invalidateAdminApplicantIndex_();
  }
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
  let user = requireRole_("ADMIN");
  if (user.role !== "SUPER_ADMIN") user = ensureSuperAdminBootstrap_();
  user = requireRole_("SUPER_ADMIN");
  ensureUsersRoleValidation_();
  // Cycle backfill is a migration tool, not a read-only Settings side effect.
  return {
    currentUser:user.email,
    currentUserRole:user.role,
    configuration:getAdmissionsConfiguration_(),
    users:getSystemUsersForSettings_(),
    health:getSystemHealthSummary_(),
    codeOfConductFile:getCodeOfConductFileInfo_(),
    codeOfConductVideoUrl:(getSetting_("CODE_OF_CONDUCT_VIDEO_URL") || "").toString().trim(),
    emailTemplates:getAdminEmailTemplatesData(),
    systemMode:getSystemModeSettings_()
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
    const occupiedByGrade = getOccupiedEnrollmentSeatCountsByGrade_(applicantsForSeatValidation);
    activeGrades.forEach(grade => {
      const occupied = Number(occupiedByGrade[grade] || 0);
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
  setSettingValues_(settings);

  let formWarning = "";
  const formInfo = settings.APPLICATIONS_OPEN === previous.applicationsOpen ? { linked:false } : getLinkedPreApplicationFormInfo_(ss);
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
      if ((role === "REVIEWER" || role === "ADMIN") && active === "YES") queueReviewerWelcomeEmail_(ss, email, superAdmin.email);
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
    if (role === "REVIEWER") {
      const open = countOpenReviewerApplicants_(ss, email);
      if (open) throw new Error(`This reviewer still has ${open} applicant(s) at Pre-Application or Invited. Reassign them first.`);
    }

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
  const backup = copyIntoSystemFolder_(ss.getId(), `${ss.getName()} - Manual Backup ${timestamp}`, "BACKUPS");
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", superAdmin.email, "MANUAL_BACKUP_CREATED", "", backup.getName(), backup.getUrl());
  return { success:true, name:backup.getName(), url:backup.getUrl() };
}


/**
 * Run manually from the Apps Script editor after editing configuration if you
 * want to clear cached values immediately. Normal sheet edits also clear the
 * relevant cache automatically through onEdit(e).
 */
function deleteScheduledBackupTriggers_() {
  ScriptApp.getProjectTriggers()
    .filter(trigger => trigger.getHandlerFunction() === SCHEDULED_BACKUP_HANDLER)
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
}

function enableScheduledBackups() {
  const superAdmin = requireRole_("SUPER_ADMIN");
  deleteScheduledBackupTriggers_();
  ScriptApp.newTrigger(SCHEDULED_BACKUP_HANDLER).timeBased().everyDays(1)
    .atHour(SCHEDULED_BACKUP_HOUR).inTimezone(ADMISSIONS_SCHEDULING_TIME_ZONE).create();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", superAdmin.email, "SCHEDULED_BACKUP_ENABLED", "", `Daily at ${SCHEDULED_BACKUP_HOUR}:00`, `Keeps the newest ${SCHEDULED_BACKUP_KEEP}.`);
  return { success:true };
}

function disableScheduledBackups() {
  const superAdmin = requireRole_("SUPER_ADMIN");
  deleteScheduledBackupTriggers_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", superAdmin.email, "SCHEDULED_BACKUP_DISABLED", "", "", "");
  return { success:true };
}

function getScheduledBackupFolder_(ss) {
  const properties = PropertiesService.getScriptProperties();
  const chosen = systemDriveFolder_("BACKUPS"); // the Backups folder chosen in Settings comes first
  if (chosen) return chosen;
  const savedId = properties.getProperty(SCHEDULED_BACKUP_FOLDER_PROPERTY);
  if (savedId) {
    try {
      const saved = DriveApp.getFolderById(savedId);
      if (!saved.isTrashed()) return saved;
    } catch (_) {}
  }
  const folder = DriveApp.createFolder(`${ss.getName()} - Scheduled Backups`);
  properties.setProperty(SCHEDULED_BACKUP_FOLDER_PROPERTY, folder.getId());
  return folder;
}

// Older copies go only after this one is proven, and only files this job named.
function pruneScheduledBackups_(folder) {
  const backups = [];
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (file.getName().includes(SCHEDULED_BACKUP_NAME_MARK)) backups.push(file);
  }
  backups.sort((a, b) => b.getDateCreated().getTime() - a.getDateCreated().getTime());
  backups.slice(SCHEDULED_BACKUP_KEEP).forEach(file => file.setTrashed(true));
  return Math.max(0, backups.length - SCHEDULED_BACKUP_KEEP);
}

// Copying a spreadsheet also copies its linked Form. That copy is never used, so it
// goes to Trash: only an exact name match, of type Form, created by this run.
function trashCopiedLinkedForm_(ss, startedAt) {
  const formUrl = ss.getFormUrl();
  if (!formUrl) return 0;
  const formName = DriveApp.getFileById(FormApp.openByUrl(formUrl).getId()).getName();
  const copiedName = `Copy of ${formName}`.split("'").join("\\'");
  const earliest = new Date(startedAt.getTime() - 60000);
  const since = earliest.toISOString().slice(0, 19);
  const files = DriveApp.searchFiles(`title = '${copiedName}' and mimeType = '${MimeType.GOOGLE_FORMS}' and modifiedDate > '${since}' and trashed = false`);
  let trashed = 0;
  while (files.hasNext()) {
    const file = files.next();
    if (file.getDateCreated() < earliest) continue;
    file.setTrashed(true);
    trashed++;
  }
  return trashed;
}

// Runs from the daily trigger. The copy does not need the lock, so staff are not held up.
function runScheduledBackup_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
  const record = (action, newValue, details) => {
    try { appendAuditLog_(auditSheet, "", "SYSTEM", action, "", newValue, details); }
    catch (err) { console.error(`${action} could not be recorded: ${err.message}`); }
  };
  try {
    const startedAt = new Date();
    const applicants = requireSheet_(ss, SHEETS.APPLICANTS).getLastRow() - 1;
    const timestamp = Utilities.formatDate(new Date(), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyyMMdd-HHmmss");
    const folder = getScheduledBackupFolder_(ss);
    const backup = DriveApp.getFileById(ss.getId()).makeCopy(`${ss.getName()}${SCHEDULED_BACKUP_NAME_MARK}${timestamp}`, folder);

    // This app may open only its own spreadsheet, so the copy's rows cannot be read here.
    // A restore test by a person is what proves a backup; this proves the file exists.
    if (backup.getMimeType() !== MimeType.GOOGLE_SHEETS || backup.isTrashed()) throw new Error("The backup file was not created as a spreadsheet.");
    let formNote = "";
    try { trashCopiedLinkedForm_(ss, startedAt); }
    catch (err) { formNote = ` The copied Form could not be moved to Trash: ${err.message}`; }
    const removed = pruneScheduledBackups_(folder);
    try { pruneReadNotifications_(); } catch (err) { console.error(err); } // never stops the backup
    record("SCHEDULED_BACKUP_CREATED", backup.getName(), `${applicants} applicants at backup time. ${removed} older backup(s) moved to Trash.${formNote}`);
    return { success:true, name:backup.getName(), removed };
  } catch (err) {
    record("SCHEDULED_BACKUP_FAILED", "", err.message);
    throw err;
  }
}

function clearSystemCache() {
  requireRole_("ADMIN");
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


// ---------------------------------------------------------------------------
// Google Drive folders (Settings, Super Admin). Each kind of file the system
// makes goes into the folder chosen for it; "Organize files now" moves the
// system's existing files there. The system never shares files: share the
// folders in Google Drive, and everything inside follows.
// ---------------------------------------------------------------------------
function extractGoogleFolderId_(value) {
  const text = (value || "").toString().trim();
  if (!text) return "";
  const match = text.match(/\/folders\/([a-zA-Z0-9_-]+)/) || text.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  return /^[a-zA-Z0-9_-]{20,}$/.test(text) ? text : "";
}

// The chosen folder for a kind, or null (not chosen, deleted, or no access). Never throws.
function systemDriveFolder_(kind) {
  const definition = DRIVE_FOLDER_KINDS.find(item => item.key === kind);
  const id = definition ? (getSetting_(definition.setting) || "").toString().trim() : "";
  if (!id) return null;
  try {
    const folder = DriveApp.getFolderById(id);
    return folder.isTrashed() ? null : folder;
  } catch (err) {
    console.error(err);
    return null;
  }
}

// A copy made by the system goes straight into its folder (or My Drive when none is chosen).
function copyIntoSystemFolder_(fileId, name, kind) {
  const folder = systemDriveFolder_(kind), file = DriveApp.getFileById(fileId);
  return folder ? file.makeCopy(name, folder) : file.makeCopy(name);
}

// A file the system created is moved into its folder. A failure is logged and never stops the work.
function placeInSystemFolder_(fileId, kind) {
  try {
    const folder = systemDriveFolder_(kind);
    if (folder) DriveApp.getFileById(fileId).moveTo(folder);
  } catch (err) {
    console.error(err);
  }
}

function getDriveFolderSettings() {
  requireRole_("SUPER_ADMIN");
  return {
    folders:DRIVE_FOLDER_KINDS.map(definition => {
      const id = (getSetting_(definition.setting) || "").toString().trim();
      let name = "", url = "", error = "";
      if (id) {
        try { const folder = DriveApp.getFolderById(id); name = folder.getName(); url = folder.getUrl(); }
        catch (_) { error = "The system cannot open this folder. Share it with the account that runs the system."; }
      }
      return { key:definition.key, label:definition.label, id, name, url, error };
    })
  };
}

// data: { QUIZZES, TEMPLATES, BACKUPS, FORMS } as Drive folder links; blank clears one.
function saveDriveFolderSettings(data) {
  const superAdmin = requireRole_("SUPER_ADMIN");
  const input = data || {};
  const chosen = DRIVE_FOLDER_KINDS.map(definition => {
    const raw = (input[definition.key] || "").toString().trim();
    if (!raw) return { definition, id:"", name:"" };
    const id = extractGoogleFolderId_(raw);
    if (!id) throw new Error(`${definition.label}: paste a Google Drive folder link.`);
    try {
      return { definition, id, name:DriveApp.getFolderById(id).getName() };
    } catch (_) {
      throw new Error(`${definition.label}: the system cannot open this folder. Share it with the account that runs the system, then try again.`);
    }
  });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The system is busy. Please try again.");
  try {
    chosen.forEach(item => setSettingValue_(item.definition.setting, item.id));
    const backups = chosen.find(item => item.definition.key === "BACKUPS");
    if (backups && backups.id) PropertiesService.getScriptProperties().setProperty(SCHEDULED_BACKUP_FOLDER_PROPERTY, backups.id);
    appendAuditLog_(requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.AUDIT_LOG), "", superAdmin.email, "DRIVE_FOLDERS_SAVED", "",
      chosen.map(item => `${item.definition.label}: ${item.name || "(none)"}`).join("; "), "");
  } finally {
    lock.releaseLock();
  }
  return getDriveFolderSettings();
}

// Moves the system's own files into the chosen folders. Files are moved, never copied, deleted or shared.
function organizeSystemDriveFiles() {
  const superAdmin = requireRole_("SUPER_ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const folders = {};
  DRIVE_FOLDER_KINDS.forEach(definition => { folders[definition.key] = systemDriveFolder_(definition.key); });
  if (!Object.keys(folders).some(key => folders[key])) throw new Error("Choose at least one folder first, then save the folders.");

  const found = [], seen = new Set();
  const add = (kind, value) => {
    const id = extractGoogleFileId_(value);
    if (id && !seen.has(id)) { seen.add(id); found.push({ kind, id }); }
  };
  const columnValues = (name, header) => {
    const sheet = ss.getSheetByName(name);
    if (!sheet || sheet.getLastRow() < 2) return [];
    const h = getSheetHeaderMap_(sheet);
    if (h.map[header] == null) return [];
    return sheet.getRange(2, h.map[header] + 1, sheet.getLastRow() - 1, 1).getValues().map(row => row[0]);
  };
  columnValues(SHEETS.EXAM_GROUPS, "Quiz Form ID").forEach(id => add("QUIZZES", id));
  columnValues(SHEETS.EXAM_GROUPS, "Quiz Template ID").forEach(id => add("TEMPLATES", id));
  columnValues(SHEETS.ENTRY_EXAM_TEMPLATES, "Form ID").forEach(id => add("TEMPLATES", id));
  add("TEMPLATES", getSetting_("ENTRY_EXAM_QUIZ_TEMPLATE_ID"));
  add("FORMS", PropertiesService.getScriptProperties().getProperty(COC_FORM_PROPERTY));
  const quoted = text => text.split("\\").join("\\\\").split("'").join("\\'");
  const search = (kind, query) => {
    try {
      const files = DriveApp.searchFiles(`${query} and trashed = false`);
      while (files.hasNext()) add(kind, files.next().getId());
    } catch (err) { console.error(err); }
  };
  [" - Manual Backup", " - Pre Cleanup Backup", SCHEDULED_BACKUP_NAME_MARK.trimEnd()].forEach(mark => search("BACKUPS", `title contains '${quoted(ss.getName() + mark)}'`));
  try { // the Form that each backup copy of the spreadsheet brought with it
    const formUrl = ss.getFormUrl();
    if (formUrl) search("BACKUPS", `title = '${quoted("Copy of " + DriveApp.getFileById(FormApp.openByUrl(formUrl).getId()).getName())}'`);
  } catch (err) { console.error(err); }

  const summary = { moved:0, already:0, noAccess:0, skipped:0 }, items = [], startedAt = Date.now();
  found.forEach(item => {
    const target = folders[item.kind];
    let name = item.id, result;
    if (!target) result = "no folder chosen";
    else if (Date.now() - startedAt > SUBMISSION_REPAIR_BUDGET_MS) result = "not reached (run again)";
    else {
      try {
        const file = DriveApp.getFileById(item.id);
        name = file.getName();
        if (file.isTrashed()) result = "in Trash";
        else {
          let inPlace = false;
          const parents = file.getParents();
          while (parents.hasNext()) if (parents.next().getId() === target.getId()) inPlace = true;
          if (inPlace) result = "already there";
          else { file.moveTo(target); result = "moved"; }
        }
      } catch (_) {
        result = "no access";
      }
    }
    if (result === "moved") summary.moved++;
    else if (result === "already there") summary.already++;
    else if (result === "no access") summary.noAccess++;
    else if (result === "no folder chosen") summary.skipped++;
    items.push({ kind:item.kind, name, result });
  });
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", superAdmin.email, "DRIVE_FILES_ORGANIZED", "",
    `${summary.moved} moved, ${summary.already} already in place, ${summary.noAccess} no access, ${summary.skipped} without a folder`, "");
  return { success:true, summary, items };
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
    tornExamRecords:0,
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
      // Phase 5: row numbers are per Form (Source ID; empty means the original Form).
      const sourceKey = `${normalizeUpper_(h.map["Source ID"] == null ? "" : row[h.map["Source ID"]]) || PRIMARY_FORM_SOURCE_ID}:${sourceRow}`;
      if (seenSourceRows[sourceKey]) {
        stats.duplicateSourceRows++;
        warnings.push({
          type:"DUPLICATE_SOURCE_ROW",
          applicantId,
          row:sheetRow,
          details:`Source Row ${sourceRow} is also used by ${seenSourceRows[sourceKey]}.`
        });
      } else {
        seenSourceRows[sourceKey] = applicantId;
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

    const storedExamResult = normalizeUpper_(row[idx("Exam Result")]);
    if ((row[idx("Exam Group")] || "").toString().trim() &&
        [STAGES.INTERVIEW_SELECTION, STAGES.INTERVIEW, STAGES.FINAL_DECISION, STAGES.COMPLETED].includes(stage) &&
        (!storedExamResult || storedExamResult === ENTRY_EXAM_RESULTS.PENDING)) {
      stats.tornExamRecords++;
      warnings.push({
        type:"TORN_EXAM_RECORD",
        applicantId,
        row:sheetRow,
        details:`Stage ${stage} has no final Entry Exam result.`
      });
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

  // Reported only: a response with no applicant may have been removed on purpose.
  // Phase 5: only the active Form is checked (archived Forms may hold responses nobody imported on purpose).
  const active = getActiveResponseSheet_(ss), responsesSheet = active.sheet;
  if (responsesSheet && responsesSheet.getLastRow() >= 2) {
    const missing = [];
    responsesSheet.getRange(2, 1, responsesSheet.getLastRow() - 1, 1).getValues().forEach((row, offset) => {
      if (row[0] && !seenSourceRows[`${active.sourceId}:${offset + 2}`]) missing.push(offset + 2);
    });
    stats.responsesWithoutApplicant = missing.length;
    if (missing.length) {
      warnings.push({
        type:"RESPONSE_WITHOUT_APPLICANT",
        applicantId:"",
        row:missing[0],
        details:`${missing.length} response row(s) have no applicant. First rows: ${missing.slice(0, 10).join(", ")}.`
      });
    }
  }

  // Phase 4 saved answers: more than one row for an applicant is an issue; applicants without one are a
  // warning (the backfill saves them; until then screens read the response sheet).
  stats.duplicateAnswerRows = 0; stats.applicantsWithoutAnswers = 0;
  const answersSheet = ss.getSheetByName(ANSWER_SHEETS.ANSWERS);
  const savedCount = {};
  if (answersSheet && answersSheet.getLastRow() >= 2) {
    const column = requireHeaderIndex_(getSheetHeaderMap_(answersSheet, true), "Applicant ID") + 1;
    answersSheet.getRange(2, column, answersSheet.getLastRow() - 1, 1).getValues().forEach(row => {
      const id = (row[0] || "").toString().trim().toUpperCase();
      if (id) savedCount[id] = (savedCount[id] || 0) + 1;
    });
  }
  const duplicateAnswers = Object.keys(savedCount).filter(id => savedCount[id] > 1);
  const withoutAnswers = rows.map(row => (row[idx("Applicant ID")] || "").toString().trim()).filter(id => id && !savedCount[id.toUpperCase()]);
  stats.duplicateAnswerRows = duplicateAnswers.length;
  stats.applicantsWithoutAnswers = withoutAnswers.length;
  if (duplicateAnswers.length) issues.push({ type:"DUPLICATE_ANSWER_ROWS", applicantId:duplicateAnswers[0], row:"",
    details:`${duplicateAnswers.length} applicant(s) have more than one saved answers row: ${duplicateAnswers.slice(0, 10).join(", ")}.` });
  if (withoutAnswers.length) warnings.push({ type:"APPLICANTS_WITHOUT_ANSWERS", applicantId:withoutAnswers[0], row:"",
    details:`${withoutAnswers.length} applicant(s) have no saved answers yet (run backfillApplicantAnswers). First: ${withoutAnswers.slice(0, 10).join(", ")}.` });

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
    SHEETS.WAITING_LIST,
    ANSWER_SHEETS.ANSWERS,
    ANSWER_SHEETS.QUESTIONS,
    SHEETS.NOTIFICATIONS
  ];
}

function getLinkedPreApplicationFormInfo_(ss) {
  const responseSheet = getActiveResponseSheet_(ss).sheet; // Phase 5: the active Form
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
      backupFile = copyIntoSystemFolder_(ss.getId(), `${ss.getName()} - Pre Cleanup Backup ${timestamp}`, "BACKUPS");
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
