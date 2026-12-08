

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
  return withApplicantRowsMemo_(SpreadsheetApp.getActiveSpreadsheet(), () => getEntryExamAdminDataBuild_());
}

function getEntryExamAdminDataBuild_() {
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
  return withApplicantRowsMemo_(SpreadsheetApp.getActiveSpreadsheet(), () => getReviewerEntryExamGroupsBuild_());
}

function getReviewerEntryExamGroupsBuild_() {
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
      const copy = copyIntoSystemFolder_(templateId, title, "QUIZZES");
      form = FormApp.openById(copy.getId());
      form.setTitle(title);
    } else {
      form = FormApp.create(title, false);
      placeInSystemFolder_(form.getId(), "QUIZZES");
    }

    configureEntryExamQuizForm_(form, group);
    const responders = syncEntryExamRespondersUnlocked_(ss, group, form);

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
      copiedFromTemplate: Boolean(templateId),
      responderWarning: logEntryExamResponderWarning_(ss, admin.email, normalizedGroupId, responders)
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
  return Object.assign({ success: true, responderWarning: logEntryExamResponderWarning_(ss, admin.email, group.groupId, result) }, result);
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
    const responders = syncEntryExamRespondersUnlocked_(ss, group, form);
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
      quizUrl:form.getPublishedUrl(),
      responderWarning:logEntryExamResponderWarning_(ss,user.email,group.groupId,responders)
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

function completeEntryExamFinalization_(ss, schema, group, groupRow, token, actorEmail, details, checkExisting) {
  let editorCleanup={revoked:0,failed:[]};
  if(group.quizFormId){
    try{editorCleanup=revokeEntryExamGradingEditors_(group);}
    catch(err){editorCleanup.failed.push(err&&err.message?err.message:String(err));}
  }
  const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
  const h = getSheetHeaderMap_(auditSheet), lastRow = auditSheet.getLastRow();
  const logged = checkExisting && lastRow >= 2 && auditSheet.getRange(2, requireHeaderIndex_(h,"Details") + 1, lastRow - 1, 1)
    .createTextFinder(token).matchEntireCell(false).matchCase(true).findNext();
  if (!logged) appendAuditLog_(auditSheet, "", actorEmail, "ENTRY_EXAM_RESULTS_FINALIZED", ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW, ENTRY_EXAM_QUIZ_STATUS.COMPLETED,
    `${details} Grading editor removals ${editorCleanup.revoked}; warnings ${editorCleanup.failed.join(' | ')||'none'}. Finalization ${token}.`);
  updateRowFields_(schema.examGroupsSheet, groupRow, { "Finalization Token":"" });
  return editorCleanup;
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
    if (group.quizStatus === ENTRY_EXAM_QUIZ_STATUS.COMPLETED && group._finalizationToken) {
      const members = getApplicantsForExamGroupAllStages_(ss, group.groupId);
      const count = result => members.filter(item => item.examResult === result).length;
      const passed = count(ENTRY_EXAM_RESULTS.PASSED), didNotPass = count(ENTRY_EXAM_RESULTS.DID_NOT_PASS), absent = count(ENTRY_EXAM_RESULTS.ABSENT);
      const gradingEditorCleanup = completeEntryExamFinalization_(ss, schema, group, findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", group.groupId),
        group._finalizationToken, user.email, `${group.groupName} results finalized (recovered). Passed ${passed}; did not pass ${didNotPass}; absent ${absent}.`, true);
      return { success:true, groupId:group.groupId, quizStatus:ENTRY_EXAM_QUIZ_STATUS.COMPLETED, recovered:true, gradingEditorCleanup, passed, didNotPass, absent };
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

    ensureHeadersOnSheet_(schema.examGroupsSheet, ["Finalization Token"]);
    const row = findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", group.groupId);
    const token = `FIN-${group.groupId}-${Date.now()}`;
    updateRowFields_(schema.examGroupsSheet, row, { "Finalization Token":token });
    const summary = syncEntryExamScoresUnlocked_(ss, schema, group, user.email, true);
    const now = new Date();
    updateRowFields_(schema.examGroupsSheet, row, { "Last Score Sync At":now, "Updated At":now });
    updateRowFields_(schema.examGroupsSheet, row, { "Quiz Status":ENTRY_EXAM_QUIZ_STATUS.COMPLETED });
    const editorCleanup = completeEntryExamFinalization_(ss, schema, group, row, token, user.email,
      `${group.groupName} results finalized. Passed ${summary.passed}; did not pass ${summary.didNotPass}; absent ${summary.absent}.`, false);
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

function getExamGroupMemberRows_(applicantsSheet, groupId) {
  const rows = [];
  if (applicantsSheet.getLastRow() < 2) return rows;
  const groupIndex = requireHeaderIndex_(getSheetHeaderMap_(applicantsSheet), "Exam Group");
  applicantsSheet.getRange(2, groupIndex + 1, applicantsSheet.getLastRow() - 1, 1).getDisplayValues().forEach((row, offset) => {
    if ((row[0] || "").toString().trim() === groupId) rows.push(offset + 2);
  });
  return rows;
}

function assertUniqueExamAccessEmailsForAssignment_(applicantsSheet, groupId, candidateRows, memberRows) {
  const targetGroup = (groupId || "").toString().trim();
  const candidateIds = new Set((candidateRows || []).map(item => item.applicantId));
  const owners = {};

  if (memberRows.length) {
    // Only the group's own rows; a widely scattered group keeps the single large read.
    const headers = ["Applicant ID", "Exam Group", "Exam Access Email", "Email"];
    const readRuns = memberRows.filter((row, i) => !i || row - memberRows[i - 1] > 20).length;
    const reader = readRuns <= 40 ? getSheetProjectionReader_(applicantsSheet, headers, false, memberRows) : getSheetProjectionReader_(applicantsSheet, headers);

    for (let i = 0; i < reader.count; i++) {
      const applicantId = (reader.valueAt("Applicant ID", i) || "").toString().trim();
      if (!applicantId || candidateIds.has(applicantId)) continue;
      if ((reader.valueAt("Exam Group", i) || "").toString().trim() !== targetGroup) continue;
      const accessEmail = normalizeEmail_(reader.valueAt("Exam Access Email", i)) || normalizeEmail_(reader.valueAt("Email", i));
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

  const located = locateApplicantRows_(ids);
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

    const memberRows = getExamGroupMemberRows_(applicantsSheet, normalizedGroupId);
    const existingCount = memberRows.length;
    let additionalSeats = 0;
    const rows = [];
    const previousGroupsToSync = {};
    const selectedSlice = readLocatedApplicantRows_(applicantsSheet, ids, located);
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

    assertUniqueExamAccessEmailsForAssignment_(applicantsSheet, normalizedGroupId, rows, memberRows);

    const now = new Date();
    appendAuditLogsBatch_(auditSheet, rows.map(item => ({
      applicantId: item.applicantId,
      userEmail: admin.email,
      action: "ENTRY_EXAM_GROUP_ASSIGNED",
      previousValue: item.currentGroup,
      newValue: normalizedGroupId,
      details: `Assigned to ${group.groupName} (${group.examGrade}) on ${group.examDate} ${group.startTime}-${group.endTime}.`
    })));
    writeApplicantsAfterHistory_(auditSheet, rows, admin.email, "ENTRY_EXAM_GROUP_ASSIGNED", () => batchUpdateRowsByFields_(applicantsSheet, rows.map(item => {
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
      return { row:item.row, updates };
    }), null, true));

    skipPendingQueueForGroupChanges_(ss, "ENTRY_EXAM", rows
      .filter(item => item.currentGroup && item.currentGroup !== normalizedGroupId)
      .map(item => ({
        applicantId: item.applicantId,
        groupId: item.currentGroup,
        reason: `Applicant reassigned from ${item.currentGroup} to ${normalizedGroupId} before delivery.`
      })));

    // Revoke access from previous group quiz forms so an old invitation link
    // cannot still be used after the applicant is moved to a new group.
    Object.keys(previousGroupsToSync).forEach(previousGroupId => {
      const previousGroup = getExamGroupRecordById_(schema.examGroupsSheet, previousGroupId);
      if (previousGroup && previousGroup.quizFormId) {
        syncEntryExamRespondersUnlocked_(ss, previousGroup, FormApp.openById(previousGroup.quizFormId));
      }
    });

    // Grant/refresh responder access for the new group.
    let responderWarning = "";
    if (group.quizFormId) {
      const responders = syncEntryExamRespondersUnlocked_(ss, group, FormApp.openById(group.quizFormId));
      responderWarning = logEntryExamResponderWarning_(ss, admin.email, normalizedGroupId, responders);
    }

    return {
      success: true,
      count: rows.length,
      groupId: normalizedGroupId,
      previousGroupsUpdated: Object.keys(previousGroupsToSync).length,
      responderWarning
    };
  } finally {
    lock.releaseLock();
  }
}

function removeApplicantsFromExamGroup(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(id => (id || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one applicant.");

  const located = locateApplicantRows_(ids);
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
    const selectedSlice = readLocatedApplicantRows_(applicantsSheet, ids, located);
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

    appendAuditLogsBatch_(auditSheet, rows.map(item => ({
      applicantId: item.applicantId,
      userEmail: admin.email,
      action: "ENTRY_EXAM_GROUP_REMOVED",
      previousValue: item.currentGroup,
      details: "Applicant removed from the entry exam group. Previous quiz responder access was revoked where applicable."
    })));
    writeApplicantsAfterHistory_(auditSheet, rows, admin.email, "ENTRY_EXAM_GROUP_REMOVED", () => {
      batchUpdateRowsByFields_(applicantsSheet, rows.map(item => ({ row:item.row, updates:{
        "Exam Group": "",
        "Exam Result": ENTRY_EXAM_RESULTS.PENDING,
        "Exam Invitation Sent At": "",
        "Exam Invitation Group": "",
        "Exam Prefilled URL": "",
        "Updated At": now
      } })), null, true);

      skipPendingQueueForGroupChanges_(ss, "ENTRY_EXAM", rows.map(item => ({
        applicantId: item.applicantId,
        groupId: item.currentGroup,
        reason: `Applicant removed from ${item.currentGroup} before delivery.`
      })));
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

// Invitations are only for an exam that has not ended: none once the quiz is closed (Manual Review) or finalized.
function isEntryExamClosedForInvitations_(group) {
  const status = normalizeUpper_(group && group.quizStatus);
  return status === ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW || status === ENTRY_EXAM_QUIZ_STATUS.COMPLETED;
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
    if (isEntryExamClosedForInvitations_(group)) throw new Error("This exam is closed. Assign applicants to a new exam group to re-sit.");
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
      if (isEntryExamClosedForInvitations_(group)) throw new Error("This exam is closed. Assign the applicant to a new exam group to re-sit.");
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

// Closes finalized Absent applicants (Admin, reason required): they move to Final Decision and can no longer
// be assigned to another group. Absent applicants who are not closed stay in Entry Exam and can re-sit.
// The whole selection is checked first; nothing changes if any applicant does not qualify.
function closeAbsentEntryExamApplicants(applicantIds, reasonValue) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(id => (id || "").toString().trim()).filter(Boolean))];
  const reason = (reasonValue || "").toString().trim();
  if (!ids.length) throw new Error("Select at least one applicant.");
  if (!reason) throw new Error("Enter a reason for closing these applicants.");

  const located = locateApplicantRows_(ids);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss, ids);
    const schema = getEntryExamSchemaFast_(ss);
    const slice = readLocatedApplicantRows_(schema.applicantsSheet, ids, located);
    const byId = {};
    slice.rows.forEach(entry => {
      const applicant = rowToObject_(slice.headerInfo.headers, entry.values);
      const id = (applicant["Applicant ID"] || "").toString().trim();
      if (id) byId[id] = { row:entry.row, applicant };
    });
    const groups = {}, problems = [];
    ids.forEach(id => {
      const found = byId[id];
      if (!found) { problems.push(`${id} could not be found`); return; }
      const applicant = found.applicant, groupId = (applicant["Exam Group"] || "").toString().trim();
      if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.ENTRY_EXAM || normalizeUpper_(applicant["Exam Result"]) !== ENTRY_EXAM_RESULTS.ABSENT) {
        problems.push(`${id} is not an Absent applicant in the Entry Exam stage`); return;
      }
      if (!(groupId in groups)) groups[groupId] = groupId ? getExamGroupRecordById_(schema.examGroupsSheet, groupId) : null;
      const group = groups[groupId];
      if (!group || normalizeUpper_(group.quizStatus) !== ENTRY_EXAM_QUIZ_STATUS.COMPLETED) problems.push(`${id}'s exam group is not finalized yet`);
    });
    if (problems.length) throw new Error(`Nothing was closed. ${problems.join("; ")}.`);

    const now = new Date();
    writeFieldsInPhases_(schema.applicantsSheet, ids.map(id => ({ row:byId[id].row, updates:{ "Current Stage":STAGES.FINAL_DECISION, "Updated At":now } })), [["Current Stage", "Updated At"]]);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    ids.forEach(id => {
      const groupId = (byId[id].applicant["Exam Group"] || "").toString().trim(), group = groups[groupId];
      appendAuditLog_(auditSheet, id, admin.email, "ENTRY_EXAM_ABSENT_CLOSED", `${ENTRY_EXAM_RESULTS.ABSENT} / ${STAGES.ENTRY_EXAM}`,
        `${ENTRY_EXAM_RESULTS.ABSENT} / ${STAGES.FINAL_DECISION}`, [`Exam group: ${group.groupName} (${groupId})`, `Reason: ${reason}`].join("\n"));
    });
    return { success:true, count:ids.length };
  } finally {
    lock.releaseLock();
  }
}

// Corrects a finalized Did Not Pass / Absent result (Admin, reason required). The result follows the
// corrected score and the group's pass mark: a pass moves the applicant to Interview Selection.
// Refused once the applicant has moved on (interview, final decision or seat), so later stages stay consistent.
function correctEntryExamResult(applicantId, groupIdValue, score, reasonValue) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  const groupId = (groupIdValue || "").toString().trim();
  const reason = (reasonValue || "").toString().trim();
  const scoreText = score === null || score === undefined ? "" : score.toString().trim();
  const correctedScore = scoreText === "" ? NaN : Number(scoreText);
  if (!id || !groupId) throw new Error("Applicant ID and exam group are required.");
  if (!reason) throw new Error("Enter a reason for correcting this result.");
  if (!Number.isFinite(correctedScore) || correctedScore < 0 || correctedScore > 100) throw new Error("Exam score must be between 0 and 100 percent.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Entry Exam module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss, [id]);
    const schema = getEntryExamSchemaFast_(ss);
    const applicantRow = findApplicantRow_(schema.applicantsSheet, id);
    if (!applicantRow) throw new Error("Applicant was not found.");
    const applicant = getRowObject_(schema.applicantsSheet, applicantRow);
    const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
    const previousResult = normalizeUpper_(applicant["Exam Result"]);
    // Did Not Pass moves to Final Decision at finalization; Absent stays in the Entry Exam stage until closed.
    const correctable = (previousResult === ENTRY_EXAM_RESULTS.DID_NOT_PASS && stage === STAGES.FINAL_DECISION) ||
      (previousResult === ENTRY_EXAM_RESULTS.ABSENT && (stage === STAGES.ENTRY_EXAM || stage === STAGES.FINAL_DECISION));
    if (!correctable) {
      throw new Error("Only a finalized Did Not Pass or Absent result can be corrected here.");
    }
    if ((applicant["Exam Group"] || "").toString().trim() !== groupId) throw new Error("This is not the applicant's latest exam group. Refresh and try again.");
    const movedOn = ["Interview Group", "Interview Result", "Final Decision", "Enrollment Seat Status"].filter(field => (applicant[field] || "").toString().trim());
    if (movedOn.length) throw new Error(`This applicant has already moved on (${movedOn.join(", ")}). The exam result cannot be corrected here.`);

    const group = getExamGroupRecordById_(schema.examGroupsSheet, groupId);
    if (!group) throw new Error("The applicant's exam group could not be found.");
    if (normalizeUpper_(group.quizStatus) !== ENTRY_EXAM_QUIZ_STATUS.COMPLETED) throw new Error("Only results of a finalized exam group can be corrected here. Use Record Result before finalizing.");
    if (group.passMark === "" || !Number.isFinite(Number(group.passMark))) throw new Error("Set the exam group's pass mark before correcting a result.");

    const correctedResult = correctedScore >= Number(group.passMark) ? ENTRY_EXAM_RESULTS.PASSED : ENTRY_EXAM_RESULTS.DID_NOT_PASS;
    const nextStage = correctedResult === ENTRY_EXAM_RESULTS.PASSED ? STAGES.INTERVIEW_SELECTION : STAGES.FINAL_DECISION;
    const now = new Date();
    const examResultId = getNextSequenceId_(schema.examResultsSheet, "Exam Result ID", "EXR-");
    appendRecordByHeaders_(schema.examResultsSheet, {
      "Exam Result ID": examResultId, "Applicant ID": id, "Exam Group ID": groupId,
      "Exam Score": correctedScore, "Pass Mark": group.passMark, "Exam Result": correctedResult,
      "Entered By": admin.email, "Entered At": now, "Notes": `Corrected after finalization: ${reason}`,
      "Verification Status": "MANUAL", "Synced At": now, "Updated At": now
    });
    updateRowFields_(schema.applicantsSheet, applicantRow, { "Exam Result": correctedResult, "Current Stage": nextStage, "Updated At": now });
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), id, admin.email, "ENTRY_EXAM_RESULT_CORRECTED",
      `${previousResult} / ${stage}`, `${correctedResult} / ${nextStage}`,
      [`Exam group: ${group.groupName} (${groupId})`, `Corrected score: ${correctedScore}%`, `Pass mark: ${group.passMark}%`, `Reason: ${reason}`].join("\n"));
    return { success: true, applicantId: id, examResult: correctedResult, currentStage: nextStage, examResultId };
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
  if (isEntryExamClosedForInvitations_(group)) throw new Error("This exam is closed. Assign the applicant to a new exam group to re-sit.");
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
  const emailAttempt = createEmailAttempt_(context.emailLogSheet, applicantId, "ENTRY_EXAM", context.template.templateId, recipientEmail, subject, adminEmail, JSON.stringify(["ENTRY_EXAM",group.groupId,resend ? deliveryRequestId : "INITIAL",emailContentFingerprint_(recipientEmail,subject,htmlBody)]));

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
  const existingSchema = () => ({
    applicantsSheet: requireSheet_(ss, SHEETS.APPLICANTS),
    examGroupsSheet: requireSheet_(ss, SHEETS.EXAM_GROUPS),
    examResultsSheet: requireSheet_(ss, SHEETS.EXAM_RESULTS),
    examSimulationSheet: requireSheet_(ss, SHEETS.EXAM_SIMULATIONS),
    entryExamTemplatesSheet: requireSheet_(ss, SHEETS.ENTRY_EXAM_TEMPLATES)
  });
  if (cached === "1" || selectionFenceSnapshot_(ss).state?.claim) return existingSchema();

  let schema;
  try {
    schema = ensureEntryExamSchema_(ss);
  } catch (err) {
    // Writers already hold the lock, so only a read can see this. The check runs on a later load.
    if (err && err.code === "SJ_BUSY") return existingSchema();
    throw err;
  }
  try {
    cache.put(ENTRY_EXAM_SCHEMA_CACHE_KEY, "1", SCHEMA_READY_TTL_SECONDS);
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
  // responder email identifies the applicant.
  ENTRY_EXAM_LEGACY_FORM_TITLES.forEach(title => {
    form.getItems().slice().forEach(item => {
      if ((item.getTitle() || "").toString().trim() === title) {
        try { form.deleteItem(item); } catch (_) {}
      }
    });
  });

  // Applicants are identified by the signed-in Google account only, so the quiz asks no identity question.
  // An old Unique Code question is removed, or made optional once the quiz has answers (they stay in Forms).
  form.getItems().slice().forEach(item => {
    if ((item.getTitle() || "").toString().trim() !== ENTRY_EXAM_FORM_TITLES.UNIQUE_CODE) return;
    if (!form.getResponses().length) {
      try { form.deleteItem(item); return; } catch (_) {}
    }
    try {
      const text = item.asTextItem();
      text.setRequired(false);
      text.setHelpText("No longer needed. Leave this blank.");
    } catch (_) {}
  });
  return null;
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
  // group quiz URL.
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

  // One refused address must not stop the group. That applicant simply has no
  // quiz access, and the caller reports them to staff.
  const refused = new Set(failures.map(item => item.email));
  const rejectedApplicantIds = applicants.filter(item => refused.has(item.examAccessEmail)).map(item => item.applicantId);
  return {
    allowed: desiredEmails.length - failures.length,
    emails: desiredEmails.filter(email => !refused.has(email)),
    rejectedApplicantIds,
    warning: failures.length
      ? `Google Forms refused ${rejectedApplicantIds.length} applicant(s), who cannot open the quiz: ${rejectedApplicantIds.join(", ")}. Confirm their Exam Access Email is a Google Account, correct it, then sync responder access.`
      : ""
  };
}

function logEntryExamResponderWarning_(ss, actorEmail, groupId, responders) {
  if (!responders.warning) return "";
  appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", actorEmail, "ENTRY_EXAM_RESPONDER_REJECTED", "", groupId, responders.warning);
  return responders.warning;
}

function getApplicantsForExamGroupAllStages_(ss, groupId) {
  const sheet = requireSheet_(ss, SHEETS.APPLICANTS);
  if (sheet.getLastRow() < 2) return [];
  const targetGroup = (groupId || "").toString().trim();
  if (!targetGroup) return [];

  const headers = [
    "Applicant ID",
    "Email",
    "Exam Access Email",
    "Exam Group",
    "Current Stage",
    "Unique Code",
    "Exam Result",
    "Exam Invitation Sent At",
    "Exam Invitation Group"
  ];
  // Scan one column, then read only this group's rows. A widely scattered group
  // would need too many small reads, so it keeps the single large read.
  const headerInfo = getSheetHeaderMap_(sheet);
  const rowNumbers = [];
  sheet.getRange(2, requireHeaderIndex_(headerInfo, "Exam Group") + 1, sheet.getLastRow() - 1, 1).getValues().forEach((row, offset) => {
    if ((row[0] || "").toString().trim() === targetGroup) rowNumbers.push(offset + 2);
  });
  const readRuns = rowNumbers.filter((row, i) => !i || row - rowNumbers[i - 1] > 20).length;
  const scoped = readRuns <= 40;
  const reader = scoped ? getSheetProjectionReader_(sheet, headers, false, rowNumbers) : getSheetProjectionReader_(sheet, headers);
  const result = [];
  for (let offset = 0; offset < reader.count; offset++) {
    const rowGroup = (reader.valueAt("Exam Group", offset) || "").toString().trim();
    if (rowGroup !== targetGroup) continue;
    const applicantId = (reader.valueAt("Applicant ID", offset) || "").toString().trim();
    if (!applicantId) continue;
    const email = normalizeEmail_(reader.valueAt("Email", offset));
    result.push({
      row: scoped ? rowNumbers[offset] : offset + 2,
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
      addSimulation(applicant, ENTRY_EXAM_SIMULATION_OUTCOMES.IDENTITY_MISMATCH, "", `identity-mismatch-${String(i + 1).padStart(3, "0")}@example.invalid`, `${simulationMode}: simulated submission from a Google account outside the group. Resolve manually before finalization.`);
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

function readRowsMatchingColumn_(sheet, matchHeader, text, entireCell, names) {
  const h = getSheetHeaderMap_(sheet), column = h.map[matchHeader], lastRow = sheet.getLastRow();
  if (column === undefined || lastRow < 2) return [];
  const rows = sheet.getRange(2, column + 1, lastRow - 1, 1).createTextFinder(text)
    .matchEntireCell(entireCell).matchCase(true).findAll().map(match => match.getRow());
  if (!rows.length) return [];
  // Raw values only: identity and timing checks must never use display strings.
  const reader = getSheetProjectionReader_(sheet, names, false, rows, { lastRow });
  const records = [];
  for (let i = 0; i < reader.count; i++) {
    const record = {};
    names.forEach(name => { record[name] = reader.valueAt(name, i); });
    records.push(record);
  }
  return records;
}

function getExamGroupManualEvidence_(ss, schema, groupId) {
  const evidence = { manualByApplicant:{}, auditByApplicant:{} };
  const manualRows = readRowsMatchingColumn_(schema.examResultsSheet, "Exam Group ID", groupId, true,
    ["Applicant ID","Exam Score","Exam Result","Verification Status","Entered By","Entered At"])
    .filter(row => normalizeUpper_(row["Verification Status"]) === "MANUAL");
  if (!manualRows.length) return evidence;
  manualRows.forEach(row => {
    const id = (row["Applicant ID"] || "").toString().trim();
    (evidence.manualByApplicant[id] = evidence.manualByApplicant[id] || []).push(row);
  });
  readRowsMatchingColumn_(requireSheet_(ss, SHEETS.AUDIT_LOG), "Details", `(${groupId})`, false,
    ["Applicant ID","User Email","Action","New Value","Timestamp"])
    .filter(row => row["Action"] === "ENTRY_EXAM_RESULT_RECORDED")
    .forEach(row => {
      const id = (row["Applicant ID"] || "").toString().trim();
      (evidence.auditByApplicant[id] = evidence.auditByApplicant[id] || []).push(row);
    });
  return evidence;
}

function writeFieldsInPhases_(sheet, rowUpdates, phases) {
  if (!rowUpdates.length) return;
  const h = getSheetHeaderMap_(sheet), lastRow = sheet.getLastRow();
  const toColumnLetter = columnNumber => {
    let n = columnNumber, letters = "";
    while (n > 0) { const remainder = (n - 1) % 26; letters = String.fromCharCode(65 + remainder) + letters; n = Math.floor((n - 1) / 26); }
    return letters;
  };
  rowUpdates.forEach(entry => {
    if (!Number.isInteger(entry.row) || entry.row < 2 || entry.row > lastRow) throw new Error(`Invalid row ${entry.row} while updating ${sheet.getName()}.`);
  });
  try {
    phases.forEach((fields, phase) => {
      const cells = new Map();
      rowUpdates.forEach(({row, updates}) => fields.forEach(field => {
        if (!Object.prototype.hasOwnProperty.call(updates, field)) return;
        const value = updates[field], key = `${field}|${value instanceof Date ? value.getTime() : value}`;
        if (!cells.has(key)) cells.set(key, { value, column:toColumnLetter(requireHeaderIndex_(h, field) + 1), rows:[] });
        cells.get(key).rows.push(row);
      }));
      cells.forEach(({value, column, rows}) => {
        for (let at = 0; at < rows.length; at += 500) sheet.getRangeList(rows.slice(at, at + 500).map(row => column + row)).setValue(value);
      });
      if (phase < phases.length - 1) SpreadsheetApp.flush();
    });
  } finally {
    // A write may have persisted despite throwing or losing its response.
    if (sheet.getName() === SHEETS.APPLICANTS) invalidateAdminApplicantIndex_();
  }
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
  // Syncs repeat, so a response that stays rejected or ungraded is logged only once.
  // The audit is searched only when one exists, and only for this group's rows.
  let responseAudits = null;
  const firstResponseAudit = (action, responseId) => {
    if (!responseAudits) {
      responseAudits = new Set();
      const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
      const detailsColumn = requireHeaderIndex_(getSheetHeaderMap_(auditSheet), "Details") + 1;
      const rows = auditSheet.getRange(2, detailsColumn, auditSheet.getLastRow() - 1, 1)
        .createTextFinder(`${group.groupId}: `).matchCase(true).findAll().map(match => match.getRow());
      if (rows.length) {
        const reader = getSheetProjectionReader_(auditSheet, ["Action", "New Value"], false, rows);
        for (let i = 0; i < reader.count; i++) responseAudits.add(`${reader.valueAt("Action", i)}|${reader.valueAt("New Value", i)}`);
      }
    }
    const key = `${action}|${responseId}`;
    if (responseAudits.has(key)) return false;
    responseAudits.add(key);
    return true;
  };

  responses.forEach(response => {
    const responseId = (response.getId() || "").toString();
    const answers = mapFormResponseAnswers_(response);
    const submittedCode = normalizeUniqueCode_(answers[ENTRY_EXAM_FORM_TITLES.UNIQUE_CODE]);
    const signedInEmail = normalizeEmail_(response.getRespondentEmail());
    const respondentEmail = signedInEmail;
    const emailCandidates = respondentEmail ? (applicantsByEmail[respondentEmail] || []) : [];
    // The signed-in account identifies the applicant (each account is used by one applicant per group).
    const applicant = emailCandidates.length === 1 ? emailCandidates[0] : null;
    // An old Unique Code answer is only used to flag an outside account for an Admin, never to score.
    const codeApplicant = submittedCode ? applicantsByCode[submittedCode] : null;
    const possibleApplicant = applicant || codeApplicant;
    const applicantId = possibleApplicant ? possibleApplicant.applicantId : "";

    let invalidReason = "";
    if (!respondentEmail) invalidReason = "The Google Form did not provide a signed-in responder email.";
    else if (!emailCandidates.length) invalidReason = "Signed-in Google account is not assigned to this exam group.";
    else if (!applicant) invalidReason = "Signed-in Google account is used by more than one applicant in this exam group.";

    if (invalidReason) {
      invalid++;
      // If the account (or, for an outside account, an old code answer) points to an applicant,
      // keep them out of the automatic ABSENT path and flag the submission for review.
      (possibleApplicant ? [possibleApplicant] : emailCandidates).forEach(item => { unresolvedSubmissionApplicants[item.applicantId] = Math.max(unresolvedSubmissionApplicants[item.applicantId] || 0, toTimestamp_(response.getTimestamp()) ?? Infinity); });
      if (!importedResponseIds[responseId] && firstResponseAudit("ENTRY_EXAM_RESPONSE_REJECTED", responseId)) {
        appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), applicantId, actorEmail, "ENTRY_EXAM_RESPONSE_REJECTED", "", responseId, `${group.groupId}: ${invalidReason} Respondent ${respondentEmail || "unknown"}.`);
      }
      return;
    }

    const scoreInfo = calculateEntryExamResponseScore_(response, possiblePoints);
    if (!scoreInfo.complete) {
      invalid++;
      unresolvedSubmissionApplicants[applicantId] = Math.max(unresolvedSubmissionApplicants[applicantId] || 0, toTimestamp_(response.getTimestamp()) ?? Infinity);
      if (!importedResponseIds[responseId] && firstResponseAudit("ENTRY_EXAM_RESPONSE_PENDING_GRADING", responseId)) {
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
    const simulatedEmail = simulation.respondentEmail;
    const respondentEmail = simulatedEmail;
    const emailCandidates = respondentEmail ? (applicantsByEmail[respondentEmail] || []) : [];
    // The signed-in account identifies the applicant (each account is used by one applicant per group).
    const applicant = emailCandidates.length === 1 ? emailCandidates[0] : null;
    // An old Unique Code answer is only used to flag an outside account for an Admin, never to score.
    const codeApplicant = submittedCode ? applicantsByCode[submittedCode] : null;
    const possibleApplicant = applicant || codeApplicant;
    const applicantId = possibleApplicant ? possibleApplicant.applicantId : simulation.applicantId || "";

    let invalidReason = "";
    if (!respondentEmail) invalidReason = "The simulated submission did not provide a signed-in responder email.";
    else if (!emailCandidates.length) invalidReason = "Signed-in Google account is not assigned to this exam group.";
    else if (!applicant) invalidReason = "Signed-in Google account is used by more than one applicant in this exam group.";

    if (invalidReason) {
      invalid++;
      (possibleApplicant ? [possibleApplicant] : emailCandidates).forEach(item => { unresolvedSubmissionApplicants[item.applicantId] = Math.max(unresolvedSubmissionApplicants[item.applicantId] || 0, toTimestamp_(simulation.submittedAt) ?? Infinity); });
      if (!importedResponseIds[responseId] && firstResponseAudit("ENTRY_EXAM_SIMULATION_RESPONSE_REJECTED", responseId)) {
        appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), applicantId, actorEmail, "ENTRY_EXAM_SIMULATION_RESPONSE_REJECTED", "", responseId, `${group.groupId}: ${invalidReason} Simulated respondent ${respondentEmail || "unknown"}.`);
      }
      return;
    }

    if (simulation.simulationOutcome === ENTRY_EXAM_SIMULATION_OUTCOMES.PENDING_GRADING) {
      invalid++;
      unresolvedSubmissionApplicants[applicantId] = Math.max(unresolvedSubmissionApplicants[applicantId] || 0, toTimestamp_(simulation.submittedAt) ?? Infinity);
      if (!importedResponseIds[responseId] && firstResponseAudit("ENTRY_EXAM_SIMULATION_PENDING_GRADING", responseId)) {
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
  const finalExamResults = [ENTRY_EXAM_RESULTS.PASSED,ENTRY_EXAM_RESULTS.DID_NOT_PASS,ENTRY_EXAM_RESULTS.ABSENT];
  let manualEvidence = null;
  const findAuditedManualResult = (id, applicant) => {
    if (!manualEvidence) manualEvidence = getExamGroupManualEvidence_(ss, schema, group.groupId);
    const audits = manualEvidence.auditByApplicant[id] || [];
    return (manualEvidence.manualByApplicant[id] || []).filter(row => {
      const result = normalizeUpper_(row["Exam Result"]), score = row["Exam Score"];
      return result === applicant.examResult && normalizeEmail_(row["Entered By"]) &&
        (result === ENTRY_EXAM_RESULTS.ABSENT ? score === "" : score !== "" && Number.isFinite(Number(score)) && Number(score) >= 0 && Number(score) <= 100 &&
          (Number(score) >= Number(group.passMark) ? ENTRY_EXAM_RESULTS.PASSED : ENTRY_EXAM_RESULTS.DID_NOT_PASS) === result);
    }).sort((a,b) => toTimestamp_(b["Entered At"]) - toTimestamp_(a["Entered At"])).find(manual => audits.some(row =>
      normalizeEmail_(row["User Email"]) === normalizeEmail_(manual["Entered By"]) &&
      row["New Value"] === `${applicant.examResult} / ${STAGES.ENTRY_EXAM}` &&
      toTimestamp_(row["Timestamp"]) >= toTimestamp_(manual["Entered At"]))) || null;
  };
  Object.keys(unresolvedSubmissionApplicants).forEach(id => {
    const applicant = applicantMap[id];
    if (!applicant || !finalExamResults.includes(applicant.examResult)) return;
    const manual = findAuditedManualResult(id, applicant);
    if (manual && toTimestamp_(manual["Entered At"]) > unresolvedSubmissionApplicants[id]) delete unresolvedSubmissionApplicants[id];
  });
  // Only an applicant whose sheet result is already final can hold a manual decision.
  const manualOverrides = {};
  Object.keys(latestValidByApplicant).forEach(id => {
    const applicant = applicantMap[id];
    if (!applicant || !finalExamResults.includes(applicant.examResult)) return;
    const manual = findAuditedManualResult(id, applicant);
    if (!manual) return;
    const submittedAt = toTimestamp_(latestValidByApplicant[id].submittedAt) ?? Infinity;
    if (toTimestamp_(manual["Entered At"]) > submittedAt) manualOverrides[id] = true;
    else unresolvedSubmissionApplicants[id] = submittedAt; // Submitted after the decision: a human must look.
  });
  let needsReview = Object.keys(unresolvedSubmissionApplicants).length;
  if (finalize && needsReview > 0) throw new Error(`${needsReview} applicant response(s) changed during finalization and still require manual grading or identity review. Nothing was finalized.`);
  if (finalize) {
    // No response normally means Absent, but a saved score proves the applicant sat
    // the exam. A person decides these; a deleted response must not cost a place.
    const scored = getScoredExamResultApplicantIds_(schema.examResultsSheet, group.groupId);
    const missing = applicants.filter(applicant => scored.has(applicant.applicantId) && !latestValidByApplicant[applicant.applicantId] &&
      !finalExamResults.includes(applicant.examResult)).map(applicant => applicant.applicantId);
    if (missing.length) throw new Error(`${missing.join(", ")} already have a saved score but their exam response is missing. Record each result by hand, then finalize again. Nothing was finalized.`);
  }
  const countedResultApplicantIds = new Set();
  const applicantWrites = [];
  const now = new Date();

  Object.keys(latestValidByApplicant).forEach(applicantId => {
    const item = latestValidByApplicant[applicantId];
    const applicant = applicantMap[applicantId];
    const scorePercent = Math.round((item.scoreInfo.earned / item.scoreInfo.possible) * 10000) / 100;
    // Decide on the unrounded score, as manual grading does. Whole-number arithmetic
    // avoids (57 / 100) * 100 landing just under 57.
    const examResult = item.scoreInfo.earned * 100 >= Number(group.passMark) * item.scoreInfo.possible ? ENTRY_EXAM_RESULTS.PASSED : ENTRY_EXAM_RESULTS.DID_NOT_PASS;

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

    const finalResult = manualOverrides[applicantId] ? applicant.examResult : examResult;
    if (finalize && finalResult !== ENTRY_EXAM_RESULTS.ABSENT) {
      const updates = {
        "Exam Result": finalResult,
        "Current Stage": finalResult === ENTRY_EXAM_RESULTS.PASSED ? STAGES.INTERVIEW_SELECTION : STAGES.FINAL_DECISION,
        "Updated At": now
      };
      applicantWrites.push({ row:applicant.row, updates });
    }

    if (finalResult === ENTRY_EXAM_RESULTS.PASSED) passed++;
    else if (finalResult === ENTRY_EXAM_RESULTS.DID_NOT_PASS) didNotPass++;
    else if (finalize) absent++;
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
        applicantWrites.push({ row:applicant.row, updates:{ "Current Stage":manualNextStage, "Updated At":now } });
        if (applicant.examResult === ENTRY_EXAM_RESULTS.PASSED) passed++;
        else didNotPass++;
        countedResultApplicantIds.add(applicant.applicantId);
        return;
      }
      if (unresolvedSubmissionApplicants[applicant.applicantId]) {
        applicantWrites.push({ row:applicant.row, updates:{ "Exam Result":ENTRY_EXAM_RESULTS.PENDING, "Updated At":now } });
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
        applicantWrites.push({ row:applicant.row, updates:{ "Exam Result":ENTRY_EXAM_RESULTS.ABSENT, "Updated At":now } });
      }
      absent++;
    });
  }

  writeFieldsInPhases_(schema.applicantsSheet, applicantWrites, [["Exam Result","Updated At"],["Current Stage"]]);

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

function getScoredExamResultApplicantIds_(sheet, groupId) {
  const ids = new Set();
  if (!sheet || sheet.getLastRow() < 2) return ids;
  const reader = getSheetProjectionReader_(sheet, ["Applicant ID", "Exam Group ID", "Exam Result"]);
  for (let i = 0; i < reader.count; i++) {
    if ((reader.valueAt("Exam Group ID", i) || "").toString().trim() !== groupId) continue;
    const result = normalizeUpper_(reader.valueAt("Exam Result", i));
    if (result !== ENTRY_EXAM_RESULTS.PASSED && result !== ENTRY_EXAM_RESULTS.DID_NOT_PASS) continue;
    ids.add((reader.valueAt("Applicant ID", i) || "").toString().trim());
  }
  return ids;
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
    Object.defineProperty(map[groupId],"_finalizationToken",{value:idx("Finalization Token")===undefined ? "" : (row[idx("Finalization Token")] || "").toString().trim()});
    map[groupId].finalizationPending = Boolean(map[groupId]._finalizationToken);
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
