


// ============================================================================
// LARGE-DATA READ HELPERS
// ============================================================================

/**
 * Reads full applicant rows only for sheet rows whose Current Stage matches one
 * of the requested stages. This prevents operational pages from loading every
 * Applicants column for large datasets when only a small workflow slice is
 * relevant.
 */
// A page that reads Applicants several times can share one read of the whole sheet,
// which measured faster than several column reads. It lasts for one read-only call.
let APPLICANT_ROWS_MEMO_ = null;

function applicantRowsMemo_(sheet) {
  return APPLICANT_ROWS_MEMO_ && sheet.getName() === SHEETS.APPLICANTS && sheet.getLastRow() === APPLICANT_ROWS_MEMO_.lastRow ? APPLICANT_ROWS_MEMO_ : null;
}

const APPLICANT_SNAPSHOT_VERSION_KEY = "DD_APPLICANT_SNAPSHOT_VERSION";
const APPLICANT_SNAPSHOT_TTL_SECONDS = 900;
const APPLICANT_SNAPSHOT_CHUNK = 90000;
const APPLICANT_SNAPSHOT_MAX_CHUNKS = 200;

// A new version makes every saved copy unusable, so a save is visible at once.
function retireApplicantSnapshot_() {
  APPLICANT_ROWS_MEMO_ = null;
  try { CacheService.getScriptCache().put(APPLICANT_SNAPSHOT_VERSION_KEY, Utilities.getUuid(), 21600); } catch (_) {}
}

function readApplicantSnapshot_(version, lastRow, headers) {
  if (!version) return null;
  try {
    const cache = CacheService.getScriptCache(), key = "DD_APPSNAP_" + version, metaText = cache.get(key);
    if (!metaText) return null;
    const meta = JSON.parse(metaText);
    if (meta.lastRow !== lastRow || meta.headers !== JSON.stringify(headers)) return null;
    const names = Array.from({ length:meta.chunks }, (_, n) => key + "#" + n), parts = cache.getAll(names);
    if (names.some(name => !parts[name])) return null;
    const bytes = Utilities.base64Decode(names.map(name => parts[name]).join(""));
    const rows = JSON.parse(Utilities.ungzip(Utilities.newBlob(bytes, "application/x-gzip")).getDataAsString("UTF-8"));
    rows.forEach(row => row.forEach((value, column) => {
      if (value && typeof value === "object") row[column] = new Date(value.d);
    }));
    return { lastRow, rows };
  } catch (_) {
    return null;
  }
}

// Saved only when no writer holds the lock and the version has not moved since the
// read began, so a copy made while data was changing is never kept. Failure only
// means the next page reads the sheet.
function applicantWriterIsActive_() {
  const lock = LockService.getScriptLock();
  if (lock.hasLock()) return true;
  if (!lock.tryLock(0)) return true;
  lock.releaseLock();
  return false;
}

function writeApplicantSnapshot_(version, lastRow, headers, rows) {
  const lock = LockService.getScriptLock();
  if (lock.hasLock()) return;
  let locked = false;
  try {
    // Packed before the lock, so staff are held up only for the short save.
    const plain = rows.map(row => row.map(value => Object.prototype.toString.call(value) === "[object Date]" ? { d:value.getTime() } : value));
    const blob = Utilities.gzip(Utilities.newBlob(JSON.stringify(plain), "application/json"));
    const encoded = Utilities.base64Encode(blob.getBytes()), key = "DD_APPSNAP_" + version, values = {};
    const chunks = Math.ceil(encoded.length / APPLICANT_SNAPSHOT_CHUNK);
    if (chunks > APPLICANT_SNAPSHOT_MAX_CHUNKS) return;
    for (let n = 0; n < chunks; n++) values[key + "#" + n] = encoded.slice(n * APPLICANT_SNAPSHOT_CHUNK, (n + 1) * APPLICANT_SNAPSHOT_CHUNK);
    locked = lock.tryLock(0);
    const cache = CacheService.getScriptCache();
    if (!locked || cache.get(APPLICANT_SNAPSHOT_VERSION_KEY) !== version) return;
    cache.putAll(values, APPLICANT_SNAPSHOT_TTL_SECONDS);
    cache.put(key, JSON.stringify({ lastRow, chunks, headers:JSON.stringify(headers) }), APPLICANT_SNAPSHOT_TTL_SECONDS);
  } catch (_) {
  } finally {
    if (locked) lock.releaseLock();
  }
}

function withApplicantRowsMemo_(ss, read) {
  if (APPLICANT_ROWS_MEMO_) return read();
  const sheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const lastRow = sheet.getLastRow();
  try {
    if (lastRow >= 2) {
      const headers = getSheetHeaderMap_(sheet).headers;
      const cache = CacheService.getScriptCache();
      let version = cache.get(APPLICANT_SNAPSHOT_VERSION_KEY);
      if (!version) {
        retireApplicantSnapshot_();
        version = cache.get(APPLICANT_SNAPSHOT_VERSION_KEY);
      }
      let memo = readApplicantSnapshot_(version, lastRow, headers);
      if (!memo) {
        const writerActive = applicantWriterIsActive_();
        memo = { lastRow, rows:sheet.getRange(2, 1, lastRow - 1, headers.length).getValues() };
        if (!writerActive) writeApplicantSnapshot_(version, lastRow, headers, memo.rows);
      }
      APPLICANT_ROWS_MEMO_ = memo;
    }
    return read();
  } finally {
    APPLICANT_ROWS_MEMO_ = null;
  }
}

function readApplicantColumnText_(sheet, columnIndex, count) {
  const memo = applicantRowsMemo_(sheet);
  if (memo) return memo.rows.map(row => (row[columnIndex] ?? "").toString());
  return sheet.getRange(2, columnIndex + 1, count, 1).getDisplayValues().flat();
}

function getApplicantRowsForStages_(applicantsSheet, stages, fieldNames) {
  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const lastRow = applicantsSheet.getLastRow();
  if (lastRow < 2) return { headerInfo, rows: [], totalRows: 0 };

  const requested = new Set((stages || []).map(normalizeWorkflowStage_).filter(Boolean));
  if (!requested.size) return { headerInfo, rows: [], totalRows: lastRow - 1 };

  const stageIndex = requireHeaderIndex_(headerInfo, "Current Stage");
  const stageValues = readApplicantColumnText_(applicantsSheet, stageIndex, lastRow - 1);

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
    columns[name] = readApplicantColumnText_(applicantsSheet, requireHeaderIndex_(headerInfo, name), count);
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

  const memo = applicantRowsMemo_(sheet);
  if (memo) return numbers.map(row => ({ row, values: memo.rows[row - 2] }));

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

// Bulk writers call this before taking the lock, so the long ID scan holds nothing.
function locateApplicantRows_(applicantIds) {
  const sheet = requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.APPLICANTS);
  const located = new Map();
  if (sheet.getLastRow() < 2) return located;
  const wanted = new Set(applicantIds);
  const idIndex = requireHeaderIndex_(getSheetHeaderMap_(sheet), "Applicant ID");
  sheet.getRange(2, idIndex + 1, sheet.getLastRow() - 1, 1).getDisplayValues().forEach((row, offset) => {
    const id = (row[0] || "").toString().trim();
    if (wanted.has(id)) located.set(id, offset + 2);
  });
  return located;
}

// Inside the lock: fresh rows from the located numbers. If any row no longer holds
// the applicant it was found for, search again rather than trust the old position.
function readLocatedApplicantRows_(applicantsSheet, applicantIds, located) {
  const headerInfo = getSheetHeaderMap_(applicantsSheet);
  const idIndex = requireHeaderIndex_(headerInfo, "Applicant ID");
  const rows = located.size === applicantIds.length ? readSheetRowsByNumber_(applicantsSheet, headerInfo, [...located.values()]) : [];
  const unchanged = rows.length === applicantIds.length &&
    rows.every(entry => located.get((entry.values[idIndex] || "").toString().trim()) === entry.row);
  return unchanged ? { headerInfo, rows } : getApplicantRowsByIds_(applicantsSheet, applicantIds);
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

  const memo = applicantRowsMemo_(sheet);
  if (memo) {
    const columnOf = new Map(indexes.map(item => [item.name, item.index]));
    return {
      headerInfo,
      count,
      rowNumbers:selected,
      valueAt(name, rowOffset) {
        if (!columnOf.has(name) || rowOffset < 0 || rowOffset >= count) return "";
        return memo.rows[selected ? selected[rowOffset] - 2 : rowOffset][columnOf.get(name)];
      }
    };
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
  const stageMemo = applicantRowsMemo_(applicantsSheet);
  const stageValues = stageMemo ? stageMemo.rows.map(row => row[stageIndex]) : applicantsSheet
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
