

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


function highestSequenceInRows_(sheet, column, firstRow, lastRow, prefix, startFrom) {
  const validId = new RegExp('^' + escapeRegExp_(prefix) + '(\\d+)$');
  const ids = sheet.getRange(firstRow,column,lastRow-firstRow+1,1).getValues();
  let highest = startFrom;
  ids.forEach(([id]) => {
    const match = String(id ?? '').trim().match(validId);
    if (!match) return;
    const number = Number(match[1]);
    if (!Number.isSafeInteger(number)) throw new Error('Cannot allocate a safe sequence ID from the existing identifiers.');
    highest = Math.max(highest,number);
  });
  return highest;
}

function getNextSequenceNumberFromHeaderInfo_(sheet, headerInfo, idHeader, prefix) {
  const reserved = selectionSharedSequence_(sheet,headerInfo,idHeader,prefix);
  if (reserved!==null) return reserved;
  const column = requireHeaderIndex_(headerInfo, idHeader) + 1;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 1;

  // Row order, displayed formatting and imported tails are not sequence evidence.
  // Read only stored IDs. The one stored maximum is the Audit ID checkpoint below,
  // which is used only after the sheet proves it, and every row after it is read.
  const auditCheckpoint = idHeader === AUDIT_ID_HEADER ? readAuditCheckpoint_(sheet, column, lastRow) : null;
  let highest;
  if (!auditCheckpoint) highest = highestSequenceInRows_(sheet, column, 2, lastRow, prefix, 0);
  else if (lastRow > auditCheckpoint.row) highest = highestSequenceInRows_(sheet, column, auditCheckpoint.row + 1, lastRow, prefix, auditCheckpoint.highest);
  else highest = auditCheckpoint.highest;
  if (!Number.isSafeInteger(highest+1)) throw new Error('Cannot allocate a safe sequence ID beyond the existing identifiers.');
  if (idHeader === AUDIT_ID_HEADER) saveAuditCheckpoint_(sheet, column, lastRow, highest, auditCheckpoint ? auditCheckpoint.uses + 1 : 0);
  return highest+1;
}

// Null means do the full read: no lock, no checkpoint, another spreadsheet, a row
// that no longer holds the saved ID (sort, delete, reset, restore), or a routine check.
function readAuditCheckpoint_(sheet, column, lastRow) {
  try {
    if (!LockService.getScriptLock().hasLock()) return null;
    const saved = JSON.parse(PropertiesService.getScriptProperties().getProperty(AUDIT_CHECKPOINT_PROPERTY) || "null");
    if (!saved || saved.spreadsheetId !== sheet.getParent().getId() || saved.sheetId !== sheet.getSheetId()) return null;
    if (!Number.isSafeInteger(saved.row) || saved.row < 2 || saved.row > lastRow) return null;
    if (!Number.isSafeInteger(saved.highest) || saved.highest < 1) return null;
    if (!Number.isSafeInteger(saved.uses) || saved.uses >= AUDIT_CHECKPOINT_FULL_READ_EVERY) return null;
    if (!saved.id || String(sheet.getRange(saved.row, column).getValue()) !== saved.id) return null;
    return saved;
  } catch (_) {
    return null;
  }
}

// Never stops an audit write. If this fails, the older checkpoint is still proven
// against the sheet on its next use, or the next allocation does the full read.
function saveAuditCheckpoint_(sheet, column, lastRow, highest, uses) {
  try {
    if (!LockService.getScriptLock().hasLock()) return;
    const id = String(sheet.getRange(lastRow, column).getValue());
    if (!id) return;
    PropertiesService.getScriptProperties().setProperty(AUDIT_CHECKPOINT_PROPERTY, JSON.stringify({
      spreadsheetId: sheet.getParent().getId(), sheetId: sheet.getSheetId(), row: lastRow, id, highest, uses
    }));
  } catch (_) {}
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



// A value shared by several rows goes out in one call and touches only those cells.
// What is written here is removed from changes, so the caller writes only the rest.
function writeSharedExactFields_(sheet, headerInfo, changes) {
  const columnLetter = columnNumber => {
    let letters = "";
    for (let n = columnNumber; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + (n - 1) % 26) + letters;
    return letters;
  };
  const shared = new Map();
  changes.forEach(([row, updates]) => Object.keys(updates).forEach(name => {
    const value = updates[name];
    if (value === null || value === undefined) return;
    const key = `${name}|${value instanceof Date ? "date:" + value.getTime() : typeof value + ":" + value}`;
    if (!shared.has(key)) shared.set(key, { name, value, cells:[] });
    shared.get(key).cells.push({ row, updates });
  }));
  shared.forEach(({ name, value, cells }) => {
    if (cells.length < 2) return;
    const column = columnLetter(headerInfo.map[name] + 1);
    for (let at = 0; at < cells.length; at += 500) {
      sheet.getRangeList(cells.slice(at, at + 500).map(cell => column + cell.row)).setValue(value);
    }
    cells.forEach(cell => delete cell.updates[name]);
  });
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
      writeSharedExactFields_(sheet, h, changes);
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
