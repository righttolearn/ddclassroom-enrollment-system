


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
  retireApplicantSnapshot_();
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

// The Form answer ("Grade 7 - صنف هفتم") and the Settings grade ("Grade 7") are one grade. Unrecognised answers keep their own text.
function adminGradeKey_(value) {
  const raw = (value || "").toString().trim();
  return normalizeEntryExamGrade_(raw) || raw;
}

function buildAdminApplicantGradeCounts_(items) {
  const counts = {};
  (items || []).forEach(item => {
    const grade = adminGradeKey_(item.appliedGrade);
    if (grade) counts[grade] = (counts[grade] || 0) + 1;
  });
  return counts;
}

function pageAdminApplicantItems_(baseItems, query, hydratePage, keepOrder) {
  const data = query || {};
  const type = (data.type || "assigned").toString().trim().toLowerCase();
  const pageSize = Math.max(1, Math.min(100, Math.floor(Number(data.pageSize) || 10)));
  let page = Math.max(1, Math.floor(Number(data.page) || 1));
  const search = (data.search || "").toString().trim().toLowerCase();
  const grade = adminGradeKey_(data.grade);
  const reviewer = normalizeEmail_(data.reviewer);
  const stage = normalizeWorkflowStage_(data.stage);
  const decision = normalizeUpper_(data.decision);
  const sort = normalizeUpper_(data.sort) || "OLDEST";

  const matches = item => {
    if (search) {
      const haystack = `${item.applicantId} ${item.fullName} ${item.email}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    if (grade && adminGradeKey_(item.appliedGrade) !== grade) return false;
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
      const countedGrade = adminGradeKey_(item.appliedGrade);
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

  if (keepOrder) keepOrder(rows, { baseTotal, gradeCounts });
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

// Stage and decision filters change as applicants move, so those lists stay short-lived.
// Plain lists change only on assignment, which clears them, or on a new row.
const ADMIN_PAGE_ORDER_TTL_SECONDS = 600;
const ADMIN_PAGE_ORDER_FILTERED_TTL_SECONDS = 120;
const ADMIN_PAGE_ORDER_CHUNK = 90000;
const ADMIN_PAGE_ORDER_GENERATION_KEY = "DD_ADMIN_ORDER_GENERATION";

function adminPageOrderKey_(data, type) {
  const filters = ["grade", "reviewer", "stage", "decision", "sort"].map(name => (data[name] || "").toString());
  const generation = CacheService.getScriptCache().get(ADMIN_PAGE_ORDER_GENERATION_KEY) || "0";
  return "DD_ADMIN_ORDER_" + generation + "_" + type + "_" + filters.join("|");
}

function clearAdminPageOrder_() {
  try {CacheService.getScriptCache().put(ADMIN_PAGE_ORDER_GENERATION_KEY, String(Date.now()), 21600);} catch (_) {}
}

function writeAdminPageOrder_(data, type, lastRow, offsets, summary) {
  if ((data.search || "").toString().trim()) return;
  try {
    const text = offsets.join(","), key = adminPageOrderKey_(data, type), values = {};
    let chunks = 0;
    for (let at = 0; at < text.length; at += ADMIN_PAGE_ORDER_CHUNK) values[key + "#" + chunks++] = text.slice(at, at + ADMIN_PAGE_ORDER_CHUNK);
    values[key] = JSON.stringify({ lastRow, chunks, baseTotal:summary.baseTotal, gradeCounts:summary.gradeCounts });
    const moving = (data.stage || data.decision) ? ADMIN_PAGE_ORDER_FILTERED_TTL_SECONDS : ADMIN_PAGE_ORDER_TTL_SECONDS;
    CacheService.getScriptCache().putAll(values, moving);
  } catch (_) {}
}

function readAdminPageOrder_(data, type, lastRow) {
  if ((data.search || "").toString().trim()) return null;
  try {
    const cache = CacheService.getScriptCache(), key = adminPageOrderKey_(data, type), metaText = cache.get(key);
    if (!metaText) return null;
    const meta = JSON.parse(metaText);
    if (meta.lastRow !== lastRow) return null;
    const names = Array.from({ length:meta.chunks }, (_, n) => key + "#" + n), parts = cache.getAll(names);
    if (names.some(name => parts[name] === undefined || parts[name] === null)) return null;
    const text = names.map(name => parts[name]).join("");
    return Object.assign(meta, { offsets:text ? text.split(",").map(Number) : [] });
  } catch (_) {
    return null;
  }
}

function adminPageItemStillMatches_(item, data, type) {
  if (!item || (type === "unassigned" ? !!item.assignedReviewer : !item.assignedReviewer)) return false;
  const grade = adminGradeKey_(data.grade), reviewer = normalizeEmail_(data.reviewer);
  const stage = normalizeWorkflowStage_(data.stage), decision = normalizeUpper_(data.decision);
  return (!grade || adminGradeKey_(item.appliedGrade) === grade) &&(!reviewer || item.assignedReviewer === reviewer) &&
    (!stage || item.currentStage === stage) && (!decision || item.preApplicationDecision === decision);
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

  // P-01: every page reuses the saved order for this list. Rows are read fresh, and
  // any row that no longer fits the filters falls through to a full read.
  const requestedPage = Math.max(1, Math.floor(Number(data.page) || 1));
  const pageOrder = readAdminPageOrder_(data, type, lastRow);
  if (pageOrder) {
    const pageSize = Math.max(1, Math.min(100, Math.floor(Number(data.pageSize) || 10)));
    const total = pageOrder.offsets.length, totalPages = Math.max(1, Math.ceil(total / pageSize));
    const pageNumber = Math.min(requestedPage, totalPages), start = (pageNumber - 1) * pageSize;
    const offsets = pageOrder.offsets.slice(start, start + pageSize);
    const pageFields = ["Applicant ID", "Full Name", "Email", "Applied Grade", "Submitted At", "Assigned Reviewer", "Review Batch", "Pre-Application Decision", "Current Stage", "Gibbon Application Status", "Entry Exam Grade"];
    const visible = offsets.length ? getSheetProjectionReader_(applicantsSheet, pageFields, true, offsets.map(n => n + 2), {lastRow}) : null;
    const items = visible ? buildAdminApplicantProjection_(applicantsSheet, reviewerNameMap, false, visible) : [];
    const byRow = new Map(items.map(item => [item.__row, item]));
    if (offsets.every(n => adminPageItemStillMatches_(byRow.get(n + 2), data, type)) && applicantsSheet.getLastRow() === lastRow) {
      return {
        type, page:pageNumber, pageSize, baseTotal:pageOrder.baseTotal, total, totalPages,
        start: total ? start + 1 : 0, end: total ? Math.min(start + pageSize, total) : 0,
        rows:offsets.map(n => stripAdminApplicantInternalFields_(byRow.get(n + 2))),
        gradeCounts:pageOrder.gradeCounts
      };
    }
  }

  if (!APPLICANT_ROWS_MEMO_) return withApplicantRowsMemo_(ss, () => getAdminApplicantPage(query));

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
  }, (offsets, summary) => writeAdminPageOrder_(data, type, lastRow, offsets, summary));
  if (applicantsSheet.getLastRow() !== lastRow) {
    throw new Error("Applicant data changed during this read. Please refresh the page.");
  }
  return page;
  });
}

function getApplicantColumnOptions_() {
  return getFormFieldMap_()
    .filter(field => field.showInReview && !EDIT_LOCKED_FORM_KEYS.includes(field.key))
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map(field => ({ key:field.key, label:field.questionPrefix }));
}

// Reads one form answer for the applicants on the current page.
function getApplicantFormColumn(applicantIds, fieldKey) {
  requireRole_("ADMIN");
  const ids = [...new Set((Array.isArray(applicantIds) ? applicantIds : []).map(id => (id || "").toString().trim()).filter(Boolean))].slice(0, 100);
  const key = normalizeUpper_(fieldKey);
  const field = getFormFieldMap_().find(item => item.key === key);
  if (!field || !field.showInReview) throw new Error("That column is not available.");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  // Phase 4: saved answers first; the response sheet only for applicants without them.
  const saved = readSavedAnswerColumn_(ss, ids, key), rest = saved.missing;
  if (!rest.length) return { values:saved.values };
  const emailField = getFormFieldMap_().find(item => item.key === "EMAIL");
  const chosen = getApplicantRowsByIds_(requireSheet_(ss, SHEETS.APPLICANTS), rest);
  const h = chosen.headerInfo, idIndex = requireHeaderIndex_(h, "Applicant ID"), sourceIndex = requireHeaderIndex_(h, "Source Row"), mailIndex = requireHeaderIndex_(h, "Email");
  const formIndex = h.map["Source ID"];
  const rows = chosen.rows.map(entry => ({ id:(entry.values[idIndex] || "").toString().trim(), source:Number(entry.values[sourceIndex]), email:normalizeEmail_(entry.values[mailIndex]),
    form:formIndex == null ? "" : (entry.values[formIndex] || "").toString().trim() }))
    .filter(item => rest.includes(item.id) && Number.isInteger(item.source) && item.source >= 2);
  const values = saved.values;
  // Phase 5: each applicant's answer is read from their own Form's response sheet.
  const byForm = new Map();
  rows.forEach(item => { const k = normalizeUpper_(item.form) || PRIMARY_FORM_SOURCE_ID; if (!byForm.has(k)) byForm.set(k, []); byForm.get(k).push(item); });
  byForm.forEach(group => {
    const responsesSheet = getApplicantResponseSheet_(ss, { "Source ID":group[0].form });
    if (!responsesSheet) return;
    const headers = getSheetHeaderMap_(responsesSheet).headers;
    const column = findFormFieldIndex_(headers, field.questionPrefix, field.match);
    const emailColumn = emailField ? findFormFieldIndex_(headers, emailField.questionPrefix, emailField.match) : -1;
    if (column === -1 || emailColumn === -1) return;
    const first = Math.min(...group.map(item => item.source)), height = Math.max(...group.map(item => item.source)) - first + 1;
    const answers = responsesSheet.getRange(first, column + 1, height, 1).getDisplayValues();
    const emails = responsesSheet.getRange(first, emailColumn + 1, height, 1).getDisplayValues();
    group.forEach(item => {
      const offset = item.source - first;
      if (normalizeEmail_(emails[offset][0]) === item.email) values[item.id] = (answers[offset][0] || "").toString().trim();
    });
  });
  return { values };
}

const ADMIN_REPORT_CACHE_KEY = "DD_ADMIN_REPORT_V4";
const ADMIN_REPORT_TTL_SECONDS = 1800;

// Totals for the Overview charts and the Reports tab. Nothing here identifies an applicant.
function getAdminReportData(forceFresh) {
  requireRole_("ADMIN");
  if (forceFresh) CacheService.getScriptCache().remove(ADMIN_REPORT_CACHE_KEY);
  return getCachedJson_(ADMIN_REPORT_CACHE_KEY, buildAdminReportData_, ADMIN_REPORT_TTL_SECONDS);
}

function buildAdminReportData_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
    const sheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const known = getSheetHeaderMap_(sheet, true).map;
    const names = ["Applicant ID", "Applied Grade", "Entry Exam Grade", "Submitted At", "Assigned Reviewer", "Current Stage", "Pre-Application Decision",
      "Exam Result", "Interview Result", "Enrollment Seat Status", "Enrollment Cohort", "Code of Conduct Sent At", "Code of Conduct Accepted At"].filter(name => known[name] != null);
    const reader = sheet.getLastRow() >= 2 ? getSheetProjectionReader_(sheet, names, true) : { count:0, valueAt:() => "" };
    const read = (name, offset) => known[name] == null ? "" : reader.valueAt(name, offset);
    const grades = {}, reviewers = {}, cohorts = {}, weeks = {}, periodOfDay = {}, reviewWeeks = {}, months = {}, reviewMonths = {};
    const decisions = { PENDING:0, APPROVED:0, NEEDS_REVIEW:0, INELIGIBLE:0 };
    const enrollmentProgress = { needCohort:0, needConduct:0, waitingAcceptance:0, accepted:0, enrolled:0 };
    const submittedAt = {}, firstReviewAt = {};
    const timeOf = value => { const date = value instanceof Date ? value : (value ? new Date(value) : null); return date && !isNaN(date.getTime()) ? date.getTime() : 0; };
    const countPeriod = (value, weekTotals, monthTotals) => {
      const date = value instanceof Date ? value : (value ? new Date(value) : null);
      if (!date || isNaN(date.getTime())) return;
      const day = Math.floor(date.getTime() / 86400000);
      const period = periodOfDay[day] || (periodOfDay[day] = {
        week:Utilities.formatDate(new Date(date.getTime() - ((date.getDay() + 6) % 7) * 86400000), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM-dd"),
        month:Utilities.formatDate(date, ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM")
      });
      weekTotals[period.week] = (weekTotals[period.week] || 0) + 1;
      monthTotals[period.month] = (monthTotals[period.month] || 0) + 1;
    };
    const gradeRow = grade => grades[grade] || (grades[grade] = { grade, applicants:0, examPassed:0, examNotPassed:0, interviewPassed:0, interviewNotPassed:0, seats:0, waiting:0, enrolled:0, left:0, target:0 });

    for (let offset = 0; offset < reader.count; offset++) {
      if (!(read("Applicant ID", offset) || "").toString().trim()) continue;
      const grade = adminGradeKey_(read("Entry Exam Grade", offset) || read("Applied Grade", offset)) || "No grade";
      const stage = normalizeWorkflowStage_(read("Current Stage", offset));
      const seat = normalizeUpper_(read("Enrollment Seat Status", offset));
      const exam = normalizeUpper_(read("Exam Result", offset)), interview = normalizeUpper_(read("Interview Result", offset));
      const row = gradeRow(grade);
      row.applicants++;
      if (exam === ENTRY_EXAM_RESULTS.PASSED) row.examPassed++;
      if (exam === ENTRY_EXAM_RESULTS.DID_NOT_PASS) row.examNotPassed++;
      if (interview === INTERVIEW_RESULTS.PASSED) row.interviewPassed++;
      if (interview === INTERVIEW_RESULTS.DID_NOT_PASS) row.interviewNotPassed++;
      if (seat === ENROLLMENT_SEAT_STATUSES.OCCUPIED) row.seats++;
      if (seat === ENROLLMENT_SEAT_STATUSES.WAITLISTED) row.waiting++;
      if (seat === ENROLLMENT_SEAT_STATUSES.RELEASED) row.left++;
      else if (stage === STAGES.COMPLETED) row.enrolled++;

      const decision = normalizeUpper_(read("Pre-Application Decision", offset)) || PREAPP_DECISIONS.PENDING;
      if (decisions[decision] !== undefined) decisions[decision]++;
      const reviewer = normalizeEmail_(read("Assigned Reviewer", offset));
      if (reviewer) {
        const item = reviewers[reviewer] || (reviewers[reviewer] = { email:reviewer, name:reviewer, assigned:0, pending:0, approved:0, ineligible:0, needsReview:0 });
        item.assigned++;
        if (decision === PREAPP_DECISIONS.PENDING) item.pending++;
        if (decision === PREAPP_DECISIONS.APPROVED) item.approved++;
        if (decision === PREAPP_DECISIONS.INELIGIBLE) item.ineligible++;
        if (decision === PREAPP_DECISIONS.NEEDS_REVIEW) item.needsReview++;
      }

      const cohort = (read("Enrollment Cohort", offset) || "").toString().trim();
      if (cohort) {
        const item = cohorts[cohort] || (cohorts[cohort] = { cohort, grade, students:0, enrolled:0 });
        item.students++;
        if (stage === STAGES.COMPLETED && seat !== ENROLLMENT_SEAT_STATUSES.RELEASED) item.enrolled++;
      }

      if (seat === ENROLLMENT_SEAT_STATUSES.OCCUPIED) {
        if (stage === STAGES.COMPLETED) enrollmentProgress.enrolled++;
        else if (!cohort) enrollmentProgress.needCohort++;
        else if (!read("Code of Conduct Sent At", offset)) enrollmentProgress.needConduct++;
        else if (!read("Code of Conduct Accepted At", offset)) enrollmentProgress.waitingAcceptance++;
        else enrollmentProgress.accepted++;
      }
      countPeriod(read("Submitted At", offset), weeks, months);
      submittedAt[read("Applicant ID", offset).toString().trim()] = timeOf(read("Submitted At", offset));
    }

    const reviewsSheet = ss.getSheetByName(SHEETS.REVIEWS);
    if (reviewsSheet && reviewsSheet.getLastRow() >= 2) {
      const reviews = getSheetProjectionReader_(reviewsSheet, ["Applicant ID", "Review Type", "Reviewed At"], true);
      for (let offset = 0; offset < reviews.count; offset++) {
        if (normalizeUpper_(reviews.valueAt("Review Type", offset)) !== "PRE_APPLICATION") continue;
        countPeriod(reviews.valueAt("Reviewed At", offset), reviewWeeks, reviewMonths);
        const reviewId = (reviews.valueAt("Applicant ID", offset) || "").toString().trim(), reviewedAt = timeOf(reviews.valueAt("Reviewed At", offset));
        if (reviewedAt && (!firstReviewAt[reviewId] || reviewedAt < firstReviewAt[reviewId])) firstReviewAt[reviewId] = reviewedAt;
      }
    }

    getActiveGrades_().forEach(grade => {
      const settings = getConfiguredGradeSettings_(grade);
      gradeRow(grade).target = settings ? Number(settings.enrollmentTarget) || 0 : 0;
    });
    getReviewerUsers_().forEach(user => { if (reviewers[user.email]) reviewers[user.email].name = user.name || user.email; });

    const reviewGaps = Object.keys(firstReviewAt).filter(id => submittedAt[id] && firstReviewAt[id] >= submittedAt[id]).map(id => firstReviewAt[id] - submittedAt[id]);
    return {
      enrollmentProgress,
      averageReviewDays:reviewGaps.length ? Math.round(reviewGaps.reduce((sum, gap) => sum + gap, 0) / reviewGaps.length / 8640000) / 10 : null,
      generatedAt:formatDateForWeb_(new Date()),
      grades:Object.values(grades).sort((a, b) => a.grade.localeCompare(b.grade, undefined, { numeric:true })),
      reviewers:Object.values(reviewers).sort((a, b) => a.name.localeCompare(b.name)),
      cohorts:Object.values(cohorts).sort((a, b) => a.cohort.localeCompare(b.cohort)),
      decisions,
      months:[...new Set(Object.keys(months).concat(Object.keys(reviewMonths)))].sort().map(month => ({ month, applications:months[month] || 0, reviews:reviewMonths[month] || 0 })),
      weeks:[...new Set(Object.keys(weeks).concat(Object.keys(reviewWeeks)))].sort().map(week => ({ week, applications:weeks[week] || 0, reviews:reviewWeeks[week] || 0 }))
    };
  });
}

function getAdminDashboardData(forceFresh) {
  // Refresh shows the sheet as it is now, including any edit made by hand.
  if (forceFresh) retireApplicantSnapshot_();
  return withApplicantRowsMemo_(SpreadsheetApp.getActiveSpreadsheet(), () => buildAdminDashboardData_(forceFresh));
}

function buildAdminDashboardData_(forceFresh) {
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
    applicantColumnOptions: getApplicantColumnOptions_(),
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

const REASSIGN_MAX = 1000;

function isReassignableStage_(stage) {
  return stage === STAGES.PRE_APPLICATION_REVIEW || stage === STAGES.INVITED;
}

function countOpenReviewerApplicants_(ss, reviewerEmail) {
  const sheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const reader = getSheetProjectionReader_(sheet, ["Assigned Reviewer", "Current Stage"], true);
  let count = 0;
  for (let offset = 0; offset < reader.count; offset++) {
    if (normalizeEmail_(reader.valueAt("Assigned Reviewer", offset)) === reviewerEmail &&
        isReassignableStage_(normalizeWorkflowStage_(reader.valueAt("Current Stage", offset)))) count++;
  }
  return count;
}

function reassignApplicantsFromWeb(request) {
  const admin = requireRole_("ADMIN");
  const data = request || {};
  const fromEmail = normalizeEmail_(data.fromReviewer), toEmail = normalizeEmail_(data.toReviewer);
  const reason = (data.reason || "").toString().trim();
  const givenIds = [...new Set((Array.isArray(data.applicantIds) ? data.applicantIds : []).map(id => (id || "").toString().trim().toUpperCase()).filter(Boolean))];
  const count = Math.floor(Number(data.count));

  if (!fromEmail && !givenIds.length) throw new Error("Select the current reviewer.");
  if (fromEmail && fromEmail === toEmail) throw new Error("Select a different reviewer to move them to.");
  if (!reason) throw new Error("Enter a reason for this reassignment.");
  if (givenIds.length > REASSIGN_MAX) throw new Error(`Enter no more than ${REASSIGN_MAX} applicant IDs.`);
  if (!givenIds.length && !(count >= 1 && count <= REASSIGN_MAX)) throw new Error(`Enter a number from 1 to ${REASSIGN_MAX}, or list applicant IDs.`);

  const reviewer = getUserByEmail_(toEmail);
  if (!reviewer || reviewer.role !== "REVIEWER") throw new Error("The selected reviewer is not an active REVIEWER.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("Could not obtain the assignment lock. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const assignmentsSheet = requireSheet_(ss, SHEETS.ASSIGNMENTS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const reviewBatchesSheet = requireSheet_(ss, SHEETS.REVIEW_BATCHES);

    let ids = givenIds;
    if (!ids.length) {
      const reader = getSheetProjectionReader_(applicantsSheet, ["Applicant ID", "Assigned Reviewer", "Current Stage"], true);
      for (let offset = 0; offset < reader.count && ids.length < count; offset++) {
        if (normalizeEmail_(reader.valueAt("Assigned Reviewer", offset)) === fromEmail &&
            isReassignableStage_(normalizeWorkflowStage_(reader.valueAt("Current Stage", offset)))) {
          ids.push((reader.valueAt("Applicant ID", offset) || "").toString().trim());
        }
      }
    }
    if (!ids.length) throw new Error("That reviewer has no applicants at Pre-Application or Invited.");

    selectionFenceApplicants_(ss, ids);
    ensureHeadersOnSheet_(applicantsSheet, ["Transferred From Reviewer Code"]);

    const existingBatch = getReviewerBatchRecord_(reviewBatchesSheet, toEmail);
    if (existingBatch && existingBatch.status !== "ACTIVE") {
      throw new Error(`Review batch ${existingBatch.batchId} for ${toEmail} is inactive. Reactivate it first.`);
    }
    const batchId = existingBatch ? existingBatch.batchId : generateNextReviewBatchId_(reviewBatchesSheet);

    const chosen = getApplicantRowsByIds_(applicantsSheet, ids);
    const h = chosen.headerInfo, cell = (row, name) => row[requireHeaderIndex_(h, name)];
    const queueStatus = getApplicationInvitationQueueStatusMap_(ss);
    const wanted = new Set(ids), now = new Date();
    const moves = [], skipped = [];

    chosen.rows.forEach(entry => {
      const row = entry.values, applicantId = (cell(row, "Applicant ID") || "").toString().trim();
      if (!wanted.delete(applicantId)) return;
      const stage = normalizeWorkflowStage_(cell(row, "Current Stage"));
      const queued = normalizeUpper_(queueStatus[applicantId]);
      const currentReviewer = normalizeEmail_(cell(row, "Assigned Reviewer"));
      if (!currentReviewer) { skipped.push({ applicantId, message:"Not assigned yet." }); return; }
      if (fromEmail && currentReviewer !== fromEmail) { skipped.push({ applicantId, message:"Not assigned to the selected reviewer." }); return; }
      if (currentReviewer === toEmail) { skipped.push({ applicantId, message:"Already with this reviewer." }); return; }
      if (!isReassignableStage_(stage)) { skipped.push({ applicantId, message:"Past the Invited stage." }); return; }
      if (queued === EMAIL_QUEUE_STATUSES.QUEUED || queued === EMAIL_QUEUE_STATUSES.PROCESSING) { skipped.push({ applicantId, message:"Invitation is queued." }); return; }

      const invited = Boolean(cell(row, "Invitation Sent At")) || stage === STAGES.INVITED;
      const oldBatch = normalizeUpper_(cell(row, "Review Batch"));
      const updates = { "Assigned Reviewer":toEmail, "Review Batch":batchId, "Updated At":now };
      // A code that was never sent is reissued with the new reviewer's prefix.
      if (invited) updates["Transferred From Reviewer Code"] = oldBatch;
      else if (cell(row, "Unique Code")) updates["Unique Code"] = "";
      moves.push({ applicantId, row:entry.row, updates, oldBatch, invited, from:currentReviewer });
    });

    if (!moves.length) return { moved:0, transferred:0, skipped, notFound:wanted.size, batchId };

    if (!existingBatch) {
      appendRecordByHeaders_(reviewBatchesSheet, {
        "Batch ID":batchId, "Reviewer Email":toEmail, "Start Applicant ID":moves[0].applicantId, "End Applicant ID":moves[moves.length - 1].applicantId,
        "Assigned By":admin.email, "Assigned At":now, "Status":"ACTIVE",
        "Notes":"Permanent reviewer batch. Later applicant assignments are tracked in the Assignments sheet.", "Updated At":now
      });
      CacheService.getScriptCache().remove(CACHE.REVIEW_BATCHES);
    }

    const moving = new Set(moves.map(move => move.applicantId));
    const closes = [];
    if (assignmentsSheet.getLastRow() >= 2) {
      const reader = getSheetProjectionReader_(assignmentsSheet, ["Applicant ID", "Assignment Status"], true);
      for (let offset = 0; offset < reader.count; offset++) {
        if (moving.has((reader.valueAt("Applicant ID", offset) || "").toString().trim()) && normalizeUpper_(reader.valueAt("Assignment Status", offset)) === "ACTIVE") {
          closes.push({ row:offset + 2, updates:{ "Unassigned At":now, "Assignment Status":"REASSIGNED" } });
        }
      }
    }

    let assignmentSequence = getNextSequenceNumber_(assignmentsSheet, "Assignment ID", "ASN-");
    let auditSequence = getNextSequenceNumber_(auditSheet, "Audit ID", "AUD-");
    batchUpdateRowsByFields_(assignmentsSheet, closes);
    appendRecordsByHeaders_(assignmentsSheet, moves.map(move => ({
      "Assignment ID":`ASN-${String(assignmentSequence++).padStart(5, "0")}`, "Applicant ID":move.applicantId, "Reviewer Email":toEmail,
      "Assigned By":admin.email, "Assigned At":now, "Unassigned At":"", "Assignment Status":"ACTIVE",
      "Notes":`Reassigned from ${move.from}. Reason: ${reason}`, "Review Batch":batchId
    })));
    appendRecordsByHeaders_(auditSheet, moves.map(move => ({
      "Audit ID":`AUD-${String(auditSequence++).padStart(5, "0")}`, "Applicant ID":move.applicantId, "User Email":admin.email, "Action":"REASSIGNED",
      "Previous Value":move.from, "New Value":toEmail, "Details":`${move.oldBatch} to ${batchId}. ${move.invited ? "Keeps invited code." : "Not invited."} Reason: ${reason}`, "Timestamp":now
    })));

    writeApplicantAfterHistory_(auditSheet, "", admin.email, "REASSIGNED", () =>
      batchUpdateRowsByFields_(applicantsSheet, moves.map(move => ({ row:move.row, updates:move.updates }))));
    clearAdminPageOrder_();

    notifyReviewerOfAssignment_(toEmail, moves.length, admin.email);
    return { moved:moves.length, transferred:moves.filter(move => move.invited).length, skipped, notFound:wanted.size, batchId };
  } finally {
    lock.releaseLock();
  }
}


function assignApplicantRangeFromWeb(startApplicantId, endApplicantId, reviewerEmail) {
  const admin = requireRole_("ADMIN");

  return notifyAfterAssignment_(assignApplicantRange_(
    startApplicantId,
    endApplicantId,
    reviewerEmail,
    admin.email
  ), reviewerEmail, admin.email);
}


const ASSIGN_NEXT_MAX = 1000;

function assignNextUnassignedFromWeb(criteria, count, reviewerEmail) {
  const admin = requireRole_("ADMIN");
  const wanted = Math.floor(Number(count));
  if (!(wanted >= 1 && wanted <= ASSIGN_NEXT_MAX)) {
    throw new Error(`Enter a number from 1 to ${ASSIGN_NEXT_MAX}.`);
  }
  const grade = adminGradeKey_((criteria || {}).grade); // standard grade: the Form answer is "Grade 7 - ..."
  const sheet = requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.APPLICANTS);
  const reader = getSheetProjectionReader_(sheet, ["Applicant ID", "Applied Grade", "Assigned Reviewer", "Review Batch", "Submitted At"], true);

  const candidates = [];
  for (let offset = 0; offset < reader.count; offset++) {
    const applicantId = (reader.valueAt("Applicant ID", offset) || "").toString().trim();
    if (!applicantId || normalizeEmail_(reader.valueAt("Assigned Reviewer", offset)) || normalizeUpper_(reader.valueAt("Review Batch", offset))) continue;
    if (grade && adminGradeKey_(reader.valueAt("Applied Grade", offset)) !== grade) continue;
    const raw = reader.valueAt("Submitted At", offset);
    candidates.push({ applicantId, offset, submitted: raw instanceof Date ? raw.getTime() : raw ? (Date.parse(raw) || 0) : 0 });
  }
  if (!candidates.length) throw new Error("No unassigned applications match.");

  candidates.sort((a, b) => {
    if (!a.submitted !== !b.submitted) return a.submitted ? -1 : 1;
    return a.submitted - b.submitted || a.offset - b.offset;
  });
  const ids = candidates.slice(0, wanted).map(item => item.applicantId);
  return Object.assign(notifyAfterAssignment_(assignSelectedApplicants_(ids, reviewerEmail, admin.email), reviewerEmail, admin.email), { requested:wanted, available:candidates.length });
}


const NOTIFICATION_HEADERS = ["Notification ID", "Recipient", "Type", "Message", "Created At", "Read At", "Created By", "Email Status"];
const NOTIFICATION_LIST_SIZE = 20;

function notifyAfterAssignment_(result, reviewerEmail, adminEmail) {
  notifyReviewerOfAssignment_(reviewerEmail, Number(result && result.assigned) || 0, adminEmail);
  return result;
}


// A notification problem never undoes or fails the assignment that caused it.
function notifyReviewerOfAssignment_(reviewerEmail, count, adminEmail) {
  const recipient = normalizeEmail_(reviewerEmail);
  if (!recipient || !count) return;
  try {
    const message = count + (count === 1 ? " new application has" : " new applications have") + " been assigned to you.";
    let emailStatus = "SENT";
    try {
      assertEmailDeliveryAllowed_();
      const systemName = getSetting_("SYSTEM_NAME") || "DD Classroom Admissions";
      const body = [message, "", "Open the Reviewer page to review them:", ScriptApp.getService().getUrl() || "", "", systemName].join("\n");
      GmailApp.sendEmail(recipient, "DD Classroom – " + message, body, { name:systemName });
    } catch (err) {
      emailStatus = "FAILED: " + (err && err.message ? err.message : err);
    }
    const sheet = ensureSheetWithHeaders_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.NOTIFICATIONS, NOTIFICATION_HEADERS);
    sheet.appendRow([Utilities.getUuid(), recipient, "ASSIGNMENT", message, new Date(), "", normalizeEmail_(adminEmail), emailStatus]);
  } catch (err) {
    console.error("Assignment notification failed: " + (err && err.message ? err.message : err));
  }
}


function readReviewerNotificationRows_(sheet, email) {
  const count = sheet.getLastRow() - 1;
  if (count < 1) return [];
  const headers = getSheetHeaderMap_(sheet);
  const values = sheet.getRange(2, 1, count, headers.headers.length).getValues();
  const at = name => requireHeaderIndex_(headers, name);
  return values.map((row, index) => ({ row, number:index + 2 })).filter(item => normalizeEmail_(item.row[at("Recipient")]) === email).map(item => ({
    number:item.number,
    message:(item.row[at("Message")] || "").toString(),
    createdAt:formatDateForWeb_(item.row[at("Created At")]),
    unread:!item.row[at("Read At")]
  }));
}


function notificationSummary_(email) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.NOTIFICATIONS);
  if (!sheet) return { unread:0, items:[] };
  const rows = readReviewerNotificationRows_(sheet, email);
  return {
    unread:rows.filter(item => item.unread).length,
    items:rows.slice(-NOTIFICATION_LIST_SIZE).reverse().map(item => ({ message:item.message, createdAt:item.createdAt, unread:item.unread }))
  };
}


function markNotificationsRead_(email) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.NOTIFICATIONS);
  if (!sheet) return { marked:0 };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { marked:0 };
  try {
    const count = sheet.getLastRow() - 1;
    if (count < 1) return { marked:0 };
    const headers = getSheetHeaderMap_(sheet), now = new Date();
    const readColumn = requireHeaderIndex_(headers, "Read At") + 1;
    const recipients = sheet.getRange(2, requireHeaderIndex_(headers, "Recipient") + 1, count, 1).getValues();
    const readAt = sheet.getRange(2, readColumn, count, 1).getValues();
    let first = -1, last = -1, marked = 0;
    recipients.forEach((row, i) => {
      if (normalizeEmail_(row[0]) !== email || readAt[i][0]) return;
      readAt[i][0] = now; marked++;
      if (first < 0) first = i;
      last = i;
    });
    // One write covers the user's unread rows; rows between keep the values just read (Read At is only written here, under the lock).
    if (marked) sheet.getRange(first + 2, readColumn, last - first + 1, 1).setValues(readAt.slice(first, last + 1));
    return { marked };
  } finally {
    lock.releaseLock();
  }
}


function getReviewerNotifications() {
  return notificationSummary_(normalizeEmail_(requireRole_("REVIEWER").email));
}


function markReviewerNotificationsRead() {
  return markNotificationsRead_(normalizeEmail_(requireRole_("REVIEWER").email));
}


function getAdminNotifications() {
  return notificationSummary_(normalizeEmail_(requireRole_("ADMIN").email));
}


function markAdminNotificationsRead() {
  return markNotificationsRead_(normalizeEmail_(requireRole_("ADMIN").email));
}


// Every active Admin and Super Admin except the person who acted gets one row. Never fails the action.
function notifyAdmins_(message, actorEmail) {
  try {
    const actor = normalizeEmail_(actorEmail);
    const admins = getUsers_().filter(user => (user.role === "ADMIN" || user.role === "SUPER_ADMIN") && user.active === "YES" && user.email !== actor);
    if (!admins.length) return;
    const sheet = ensureSheetWithHeaders_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.NOTIFICATIONS, NOTIFICATION_HEADERS);
    const now = new Date();
    const rows = admins.map(user => [Utilities.getUuid(), user.email, "ADMIN_ALERT", message, now, "", actor, ""]);
    rows.forEach(row => sheet.appendRow(row)); // appendRow is atomic, so two alerts never share a row
  } catch (err) {
    console.error("Admin notification failed: " + (err && err.message ? err.message : err));
  }
}


// Tells the reviewer assigned to an application that an Admin returned it to them (in-app only). Never fails the action.
function notifyAssignedReviewerOfReturn_(applicantId, note, actorEmail) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const id = (applicantId || "").toString().trim();
    const row = id ? findRowByValue_(sheet, "Applicant ID", id) : null;
    if (!row) return;
    const reviewer = normalizeEmail_(getRowObject_(sheet, row)["Assigned Reviewer"]);
    if (!reviewer) return;
    const text = (note || "").toString().trim();
    const message = `An Admin returned ${id} to you` + (text ? `: ${text.slice(0, 300)}` : ".");
    ensureSheetWithHeaders_(ss, SHEETS.NOTIFICATIONS, NOTIFICATION_HEADERS)
      .appendRow([Utilities.getUuid(), reviewer, "RETURNED", message, new Date(), "", normalizeEmail_(actorEmail), ""]);
  } catch (err) {
    console.error("Return notification failed: " + (err && err.message ? err.message : err));
  }
}

// Removes read notifications older than NOTIFICATION_READ_KEEP_DAYS (unread ones always stay). Returns how many.
function pruneReadNotifications_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.NOTIFICATIONS);
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return 0;
  try {
    const h = getSheetHeaderMap_(sheet), width = h.headers.length, count = sheet.getLastRow() - 1;
    const readIndex = requireHeaderIndex_(h, "Read At"), cutoff = Date.now() - NOTIFICATION_READ_KEEP_DAYS * 86400000;
    const rows = sheet.getRange(2, 1, count, width).getValues();
    const keep = rows.filter(row => {
      const read = row[readIndex], time = read instanceof Date ? read.getTime() : (read ? Date.parse(read) : NaN);
      return !(time && time < cutoff);
    });
    const removed = rows.length - keep.length;
    if (!removed) return 0;
    // Kept rows move up; the freed rows at the bottom are emptied (new notifications are added after the last filled row).
    if (keep.length) sheet.getRange(2, 1, keep.length, width).setValues(keep);
    sheet.getRange(2 + keep.length, 1, removed, width).setValues(Array.from({ length:removed }, () => new Array(width).fill("")));
    return removed;
  } finally {
    lock.releaseLock();
  }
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

  return notifyAfterAssignment_(assignSelectedApplicants_(cleanIds, reviewerEmail, admin.email), reviewerEmail, admin.email);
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

    appendRecordsByHeaders_(assignmentsSheet, assignmentRecords);
    appendRecordsByHeaders_(auditSheet, auditRecords);

    writeApplicantAfterHistory_(auditSheet, "", admin.email, "ASSIGNED", () =>
      batchUpdateRowsByFields_(applicantsSheet, cellChanges));
    clearAdminPageOrder_();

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

    // Update Applicants last, so a failure leaves them open to a retry.
    writeApplicantAfterHistory_(auditSheet, "", admin.email, "ASSIGNED", () => {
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
    });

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
