

// ============================================================================
// APPLICANT / RESPONSE LOOKUP
// ============================================================================

function submissionResponseKey_(responseValues) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(responseValues))).slice(0, 24);
}

// Rows can shift, so a row number alone never proves a response was saved.
function applicantAlreadyExists_(sheet, sameRow, responseKey, submittedTime) {
  if (sheet.getLastRow() < 2) return false;
  if (findRowByValue_(sheet, "Response Key", responseKey)) return true;
  if (!sameRow) return false;
  const column = requireHeaderIndex_(getSheetHeaderMap_(sheet), "Submitted At") + 1;
  return toTimestamp_(sheet.getRange(sameRow, column).getValue()) === submittedTime;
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
