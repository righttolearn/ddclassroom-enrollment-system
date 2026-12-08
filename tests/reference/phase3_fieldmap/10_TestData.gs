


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
    const responseIndex = findFormFieldIndex_(responseHeaders, field.questionPrefix, field.match);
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
        const responseIndex = findFormFieldIndex_(responseHeaders, field.questionPrefix, field.match);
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
    invalidateAdminApplicantIndex_();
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
