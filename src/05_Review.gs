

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
  return withApplicantRowsMemo_(SpreadsheetApp.getActiveSpreadsheet(), () => buildReviewerDashboardData_());
}

function buildReviewerDashboardData_() {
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
    actionReasons: getGibbonActionReasons_().filter(reason => reason.active).map(reason => ({ key:reason.key, label:reason.label })),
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
      transferredFromCode: headerInfo.map["Transferred From Reviewer Code"] == null ? "" : normalizeUpper_(row[headerInfo.map["Transferred From Reviewer Code"]]),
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
      finalDecision: normalizeUpper_(row[finalDecisionIndex]),
      enrollmentSeatStatus: headerInfo.map["Enrollment Seat Status"] == null ? "" : normalizeUpper_(row[headerInfo.map["Enrollment Seat Status"]]),
      enrollmentCohort: headerInfo.map["Enrollment Cohort"] == null ? "" : (row[headerInfo.map["Enrollment Cohort"]] || "").toString().trim(),
      waitlistPosition: headerInfo.map["Waitlist Position"] == null ? "" : row[headerInfo.map["Waitlist Position"]] || ""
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
  const matchedRow = rowNumber => {
    const row = applicantsSheet.getRange(rowNumber, 1, 1, headerInfo.headers.length).getValues()[0];
    return normalizeEmail_(row[reviewerIndex]) === user.email &&
      normalizeWorkflowStage_(row[stageIndex]) === STAGES.INVITED &&
      normalizeUniqueCode_(row[codeIndex]) === normalizedCode ? row : null;
  };
  const candidates = [];
  applicantsSheet.getRange(2, codeIndex + 1, count, 1).createTextFinder(normalizedCode).matchEntireCell(true).matchCase(false).findAll()
    .forEach(match => { const row = matchedRow(match.getRow()); if (row) candidates.push(row); });
  if (!candidates.length) {
    const reviewers = applicantsSheet.getRange(2, reviewerIndex + 1, count, 1).getDisplayValues().flat();
    const stages = applicantsSheet.getRange(2, stageIndex + 1, count, 1).getDisplayValues().flat();
    const codes = applicantsSheet.getRange(2, codeIndex + 1, count, 1).getDisplayValues().flat();
    for (let i = 0; i < count && !candidates.length; i++) {
      if (normalizeEmail_(reviewers[i]) !== user.email) continue;
      if (normalizeWorkflowStage_(stages[i]) !== STAGES.INVITED) continue;
      if (normalizeUniqueCode_(codes[i]) !== normalizedCode) continue;
      candidates.push(applicantsSheet.getRange(i + 2, 1, 1, headerInfo.headers.length).getValues()[0]);
    }
  }

  if (candidates.length) {
    const row = candidates[0];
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
      reviewLocked: gibbonStatus === GIBBON_STATUSES.NEEDS_REVIEW || gibbonStatus === GIBBON_STATUSES.INELIGIBLE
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
    reasonDari: getGibbonActionReasonDari_(reason),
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
      reasonDari: getGibbonActionReasonDari_(normalizedReason),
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


// The applicant stays at the Gibbon stage, so an Admin reversal returns them to the same place.
function markGibbonApplicationIneligible(applicantId, code, notes) {
  const user = requireRole_("REVIEWER");
  const normalizedCode = normalizeUniqueCode_(code);
  const normalizedNotes = (notes || "").toString().trim();

  if (!normalizedCode) {
    throw new Error("The Gibbon unique code is required.");
  }

  if (!normalizedNotes) {
    throw new Error("Add notes explaining why this application is Ineligible.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error("The applicant is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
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

    ensureGibbonStatusAllowsIneligible_(applicantsSheet, applicantRow);
    const now = new Date();

    appendGibbonReview_(
      reviewsSheet,
      applicantId,
      user.email,
      GIBBON_STATUSES.INELIGIBLE,
      normalizedNotes,
      now
    );

    appendAuditLog_(
      auditSheet,
      applicantId,
      user.email,
      "GIBBON_APPLICATION_INELIGIBLE",
      normalizeUpper_(applicant["Gibbon Application Status"]),
      GIBBON_STATUSES.INELIGIBLE,
      normalizedNotes
    );

    writeApplicantAfterHistory_(auditSheet, applicantId, user.email, "GIBBON_APPLICATION_INELIGIBLE", () =>
      updateRowFields_(applicantsSheet, applicantRow, {
        "Gibbon Application Status": GIBBON_STATUSES.INELIGIBLE,
        "Gibbon Code": normalizedCode,
        "Code Match": "MATCH",
        "Updated At": now
      }));

    return {
      success: true,
      applicantId,
      gibbonApplicationStatus: GIBBON_STATUSES.INELIGIBLE,
      currentStage: STAGES.INVITED
    };

  } finally {
    lock.releaseLock();
  }
}


function reverseGibbonIneligible(applicantId, reasonValue) {
  const admin = requireRole_("ADMIN");
  const reason = (reasonValue || "").toString().trim();
  if (!reason) throw new Error("Enter a reason for reversing this Ineligible decision.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The application is currently being updated by another request. Please wait a moment and try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

    const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
    if (!applicantRow) throw new Error("Applicant was not found.");
    const applicant = getRowObject_(applicantsSheet, applicantRow);

    if (
      normalizeUpper_(applicant["Gibbon Application Status"]) !== GIBBON_STATUSES.INELIGIBLE ||
      normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INVITED
    ) {
      throw new Error("This application is not marked Gibbon Ineligible.");
    }

    const now = new Date();
    const reviewNotes = `Context: GIBBON_APPLICATION\nAdmin note: ${reason}`;

    appendAuditLog_(auditSheet, applicantId, admin.email, "GIBBON_INELIGIBLE_REVERSED", GIBBON_STATUSES.INELIGIBLE, "RETURNED_TO_REVIEWER", reason);

    writeApplicantAfterHistory_(auditSheet, applicantId, admin.email, "GIBBON_INELIGIBLE_REVERSED", () =>
      updateRowFields_(applicantsSheet, applicantRow, { "Gibbon Application Status": "", "Updated At": now }));

    appendRecordByHeaders_(reviewsSheet, {
      "Review ID": getNextSequenceId_(reviewsSheet, "Review ID", "REV-"),
      "Applicant ID": applicantId,
      "Review Type": "ADMIN_REVIEW",
      "Reviewer Email": admin.email,
      "Decision": "RETURNED_TO_REVIEWER",
      "Notes": reviewNotes,
      "Reviewed At": now,
      "Updated At": now
    });

    return { success: true, applicantId, currentStage: STAGES.INVITED };

  } finally {
    lock.releaseLock();
  }
}


function reversePreApplicationIneligible(applicantId, reasonValue) {
  const admin = requireRole_("ADMIN");
  const reason = (reasonValue || "").toString().trim();
  if (!reason) throw new Error("Enter a reason for reversing this Ineligible decision.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The application is currently being updated by another request. Please wait a moment and try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

    const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
    if (!applicantRow) throw new Error("Applicant was not found.");
    const applicant = getRowObject_(applicantsSheet, applicantRow);

    if (
      normalizeUpper_(applicant["Pre-Application Decision"]) !== PREAPP_DECISIONS.INELIGIBLE ||
      normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.PRE_APPLICATION_REVIEW
    ) {
      throw new Error("This application is not marked Pre-Application Ineligible.");
    }

    const now = new Date();
    const reviewNotes = `Context: PRE_APPLICATION\nAdmin note: ${reason}`;

    appendAuditLog_(auditSheet, applicantId, admin.email, "PRE_APPLICATION_INELIGIBLE_REVERSED", PREAPP_DECISIONS.INELIGIBLE, "RETURNED_TO_REVIEWER", reason);

    writeApplicantAfterHistory_(auditSheet, applicantId, admin.email, "PRE_APPLICATION_INELIGIBLE_REVERSED", () =>
      updateRowFields_(applicantsSheet, applicantRow, { "Pre-Application Decision": PREAPP_DECISIONS.PENDING, "Updated At": now }));

    appendRecordByHeaders_(reviewsSheet, {
      "Review ID": getNextSequenceId_(reviewsSheet, "Review ID", "REV-"),
      "Applicant ID": applicantId,
      "Review Type": "ADMIN_REVIEW",
      "Reviewer Email": admin.email,
      "Decision": "RETURNED_TO_REVIEWER",
      "Notes": reviewNotes,
      "Reviewed At": now,
      "Updated At": now
    });

    return { success: true, applicantId, currentStage: STAGES.PRE_APPLICATION_REVIEW };

  } finally {
    lock.releaseLock();
  }
}


function adminApproveIneligible(applicantId, reasonValue, entryExamGrade) {
  const admin = requireRole_("ADMIN");
  const reason = (reasonValue || "").toString().trim();
  if (!reason) throw new Error("Enter a reason for approving this applicant.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The application is currently being updated by another request. Please wait a moment and try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

    const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
    if (!applicantRow) throw new Error("Applicant was not found.");
    const applicant = getRowObject_(applicantsSheet, applicantRow);

    const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
    const atGibbon = stage === STAGES.INVITED && normalizeUpper_(applicant["Gibbon Application Status"]) === GIBBON_STATUSES.INELIGIBLE;
    const atPreApplication = stage === STAGES.PRE_APPLICATION_REVIEW && normalizeUpper_(applicant["Pre-Application Decision"]) === PREAPP_DECISIONS.INELIGIBLE;
    if (!atGibbon && !atPreApplication) throw new Error("This applicant is not Ineligible at Pre-Application or Gibbon.");

    const now = new Date();
    const updates = { "Updated At":now };
    let action, context, previousValue, newValue, decision;

    if (atGibbon) {
      const examGrade = normalizeEntryExamGrade_(entryExamGrade);
      if (!examGrade || !isActiveAdmissionsGrade_(examGrade)) {
        throw new Error(`Please select an active Entry Exam Grade: ${getActiveGrades_().join(", ")}.`);
      }
      selectionFenceGuard_(ss,examGrade);
      const storedCode = normalizeUniqueCode_(applicant["Gibbon Code"]) || normalizeUniqueCode_(applicant["Unique Code"]);
      if (!storedCode) throw new Error("The applicant does not have a valid Gibbon/unique code to verify.");
      updates["Gibbon Application Status"] = GIBBON_STATUSES.VERIFIED;
      updates["Gibbon Code"] = storedCode;
      updates["Code Match"] = "MATCH";
      updates["Entry Exam Grade"] = examGrade;
      updates["Current Stage"] = STAGES.ENTRY_EXAM;
      action = "GIBBON_INELIGIBLE_APPROVED_BY_ADMIN";
      context = "GIBBON_APPLICATION";
      previousValue = GIBBON_STATUSES.INELIGIBLE;
      newValue = `${GIBBON_STATUSES.VERIFIED} / ${STAGES.ENTRY_EXAM}`;
      decision = GIBBON_STATUSES.VERIFIED;
    } else {
      updates["Pre-Application Decision"] = PREAPP_DECISIONS.APPROVED;
      action = "PRE_APPLICATION_INELIGIBLE_APPROVED_BY_ADMIN";
      context = "PRE_APPLICATION";
      previousValue = PREAPP_DECISIONS.INELIGIBLE;
      newValue = PREAPP_DECISIONS.APPROVED;
      decision = PREAPP_DECISIONS.APPROVED;
    }

    appendAuditLog_(auditSheet, applicantId, admin.email, action, previousValue, newValue, reason);

    writeApplicantAfterHistory_(auditSheet, applicantId, admin.email, action, () =>
      updateRowFields_(applicantsSheet, applicantRow, updates));

    appendRecordByHeaders_(reviewsSheet, {
      "Review ID": getNextSequenceId_(reviewsSheet, "Review ID", "REV-"),
      "Applicant ID": applicantId,
      "Review Type": "ADMIN_REVIEW",
      "Reviewer Email": admin.email,
      "Decision": decision,
      "Notes": `Context: ${context}\nAdmin note: ${reason}`,
      "Reviewed At": now,
      "Updated At": now
    });

    return { success:true, applicantId, currentStage:updates["Current Stage"] || stage, decision };

  } finally {
    lock.releaseLock();
  }
}


// Form answers an Admin may correct here. Name, email and grade keep their own rules above.
const EDIT_LOCKED_FORM_KEYS = ["FULL_NAME", "EMAIL", "APPLIED_GRADE", "TIMESTAMP"];

function getApplicantFormAnswers_(responsesSheet, applicant) {
  // Phase 4: saved answers first (Admin corrections change only these); column is 1-based within the saved answers.
  const savedAnswers = readApplicantAnswers_(responsesSheet.getParent(), applicant["Applicant ID"]);
  if (savedAnswers) {
    const savedMap = getFormFieldMap_();
    const editable = savedMap
      .filter(field => field.showInReview && !EDIT_LOCKED_FORM_KEYS.includes(field.key) && !/terms and conditions/i.test(field.questionPrefix))
      .sort((a, b) => a.displayOrder - b.displayOrder);
    const savedFields = answerFieldsFromSaved_(savedAnswers, editable, null, "QUESTION", false)
      .filter(field => field.column >= 0)
      .map(field => ({ key:field.key, label:field.label, column:field.column + 1, value:field.value.toString().trim() }));
    return { rowNumber:savedAnswers.sourceRow, headers:savedAnswers.questions.headers, fieldMap:savedMap, fields:savedFields, saved:savedAnswers };
  }
  responsesSheet = getApplicantResponseSheet_(responsesSheet.getParent(), applicant) || responsesSheet; // Phase 5: the applicant's own Form
  const fieldMap = getFormFieldMap_(), headers = getSheetHeaderMap_(responsesSheet).headers;
  const rowNumber = resolveApplicantSourceRow_(responsesSheet, applicant, fieldMap, headers, headers.length).rowNumber;
  const values = responsesSheet.getRange(rowNumber, 1, 1, headers.length).getDisplayValues()[0];
  const fields = fieldMap
    .filter(field => field.showInReview && !EDIT_LOCKED_FORM_KEYS.includes(field.key) && !/terms and conditions/i.test(field.questionPrefix))
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map(field => ({ key:field.key, label:field.questionPrefix, index:findFormFieldIndex_(headers, field.questionPrefix, field.match) }))
    .filter(field => field.index !== -1)
    .map(field => ({ key:field.key, label:field.label, column:field.index + 1, value:(values[field.index] || "").toString().trim() }));
  return { rowNumber, headers, fieldMap, fields };
}

function getApplicantEditDetails(applicantId) {
  requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim().toUpperCase();
  if (!id) throw new Error("Enter an applicant ID.");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const row = findApplicantRow_(sheet, id);
  if (!row) throw new Error("Applicant was not found.");
  const applicant = getRowObject_(sheet, row);
  const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
  let answers = [], answersUnavailable = false;
  try {
    answers = getApplicantFormAnswers_(requireSheet_(ss, SHEETS.RESPONSES), applicant).fields.map(field => ({ key:field.key, label:field.label, value:field.value }));
  } catch (_) {
    answersUnavailable = true;
  }
  return {
    applicantId: id,
    answers,
    answersUnavailable,
    fullName: (applicant["Full Name"] || "").toString().trim(),
    email: (applicant["Email"] || "").toString().trim(),
    appliedGrade: (applicant["Applied Grade"] || "").toString().trim(),
    currentStage: stage,
    canEditContact: isReassignableStage_(stage),
    emailNeedsIdentityCheck: !isReassignableStage_(stage),
    activeGrades: getActiveGrades_()
  };
}

function assertLateEmailChangeAllowed_(ss, applicantId, applicant, stage, identityChecked) {
  if (identityChecked !== true) throw new Error("Confirm that you checked this person's identity before changing their email.");
  const groupId = (applicant["Exam Group"] || "").toString().trim();
  if (stage === STAGES.ENTRY_EXAM && groupId) {
    const group = getExamGroupRecordById_(requireSheet_(ss, SHEETS.EXAM_GROUPS), groupId);
    if (group && group.quizStatus !== ENTRY_EXAM_QUIZ_STATUS.CLOSED) {
      throw new Error("Email cannot be changed while this applicant's exam is open or being graded.");
    }
  }
  const queue = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!queue || queue.getLastRow() < 2) return;
  const reader = getSheetProjectionReader_(queue, ["Applicant ID", "Status"], true);
  for (let offset = 0; offset < reader.count; offset++) {
    const status = normalizeUpper_(reader.valueAt("Status", offset));
    if ((reader.valueAt("Applicant ID", offset) || "").toString().trim() === applicantId &&
        (status === EMAIL_QUEUE_STATUSES.QUEUED || status === EMAIL_QUEUE_STATUSES.PROCESSING)) {
      throw new Error("Email cannot be changed while an email to this applicant is queued.");
    }
  }
}

function saveApplicantDetails(request) {
  const admin = requireRole_("ADMIN");
  const data = request || {};
  const id = (data.applicantId || "").toString().trim().toUpperCase();
  const reason = (data.reason || "").toString().trim();
  const expected = data.expected || {};
  if (!id) throw new Error("Enter an applicant ID.");
  if (!reason) throw new Error("Enter a reason for this edit.");

  const wanted = {
    "Full Name": (data.fullName || "").toString().trim(),
    "Email": (data.email || "").toString().trim(),
    "Applied Grade": (data.appliedGrade || "").toString().trim()
  };
  const loaded = {
    "Full Name": (expected.fullName || "").toString().trim(),
    "Email": (expected.email || "").toString().trim(),
    "Applied Grade": (expected.appliedGrade || "").toString().trim()
  };
  if (!wanted["Full Name"]) throw new Error("Full name cannot be blank.");
  if (/^[=+\-@]/.test(wanted["Full Name"])) throw new Error("Full name cannot start with =, +, - or @.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The application is currently being updated by another request. Please wait a moment and try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[id]);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const row = findApplicantRow_(applicantsSheet, id);
    if (!row) throw new Error("Applicant was not found.");
    const applicant = getRowObject_(applicantsSheet, row);

    const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
    const fields = Object.keys(wanted);
    const current = {};
    fields.forEach(field => { current[field] = (applicant[field] || "").toString().trim(); });
    if (fields.some(field => current[field] !== loaded[field])) {
      throw new Error("This applicant changed after you loaded them. Load them again.");
    }

    const changed = fields.filter(field => current[field] !== wanted[field]);
    // A form row that cannot be found must not stop a name, email or grade correction.
    const responsesSheet = getApplicantResponseSheet_(ss, applicant); // Phase 5: the applicant's own Form
    let form = null;
    try { form = responsesSheet ? getApplicantFormAnswers_(responsesSheet, applicant) : null; } catch (_) {}
    // Phase 4: corrections go to the saved answers. An applicant without them gets them saved first (from the verified row).
    if (form && !form.saved && captureApplicantAnswers_(ss, id, responsesSheet, form.rowNumber, "BACKFILL")) {
      try { form = getApplicantFormAnswers_(responsesSheet, applicant); } catch (_) {}
    }
    const wantedAnswers = data.answers || {}, loadedAnswers = expected.answers || [];
    const answerChanges = [];
    (form ? form.fields : []).forEach(field => {
      if (!Object.prototype.hasOwnProperty.call(wantedAnswers, field.key)) return;
      const before = loadedAnswers.find(item => item.key === field.key);
      if (!before || (before.value || "").toString().trim() !== field.value) throw new Error("This applicant changed after you loaded them. Load them again.");
      const value = (wantedAnswers[field.key] || "").toString().trim();
      if (value !== field.value) answerChanges.push({ field, value });
    });
    if (!changed.length && !answerChanges.length) throw new Error("No details were changed.");
    // Corrections live in the saved answers. If they could not be saved, change nothing (the response sheet is never edited).
    if (form && !form.saved) throw new Error("The applicant's answers could not be saved, so nothing was changed. Please try again.");

    let sharedWith = "", keptExamEmail = "";
    if (changed.includes("Email")) {
      if (!isReassignableStage_(stage)) {
        assertLateEmailChangeAllowed_(ss, id, applicant, stage, data.identityChecked);
        // Exam records stay tied to the address used for the exam.
        if (!normalizeEmail_(applicant["Exam Access Email"])) keptExamEmail = normalizeEmail_(applicant["Email"]);
      }
      wanted["Email"] = normalizeEmail_(wanted["Email"]);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(wanted["Email"])) throw new Error("Enter a valid email address.");
      const queued = normalizeUpper_(getApplicationInvitationQueueStatusForApplicant_(ss, id));
      if (queued === EMAIL_QUEUE_STATUSES.QUEUED || queued === EMAIL_QUEUE_STATUSES.PROCESSING) {
        throw new Error("Email cannot be changed while the invitation is queued.");
      }
      const reader = getSheetProjectionReader_(applicantsSheet, ["Applicant ID", "Email"], true);
      for (let offset = 0; offset < reader.count && !sharedWith; offset++) {
        const otherId = (reader.valueAt("Applicant ID", offset) || "").toString().trim();
        if (otherId !== id && normalizeEmail_(reader.valueAt("Email", offset)) === wanted["Email"]) sharedWith = otherId;
      }
    }

    if (changed.includes("Applied Grade")) {
      if (!isReassignableStage_(stage)) {
        throw new Error("Applied grade can only be changed at Pre-Application or Invited. Use the Entry Exam tab for the exam grade.");
      }
      const grade = normalizeEntryExamGrade_(wanted["Applied Grade"]);
      if (!grade || !isActiveAdmissionsGrade_(grade)) {
        throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);
      }
      selectionFenceGuard_(ss,grade);
      wanted["Applied Grade"] = grade;
    }

    const now = new Date();
    const updates = { "Updated At":now };
    changed.forEach(field => {
      updates[field] = wanted[field];
      appendAuditLog_(auditSheet, id, admin.email, "APPLICANT_DETAILS_EDITED", current[field], wanted[field], `${field}. Reason: ${reason}`);
    });
    answerChanges.forEach(change => appendAuditLog_(auditSheet, id, admin.email, "APPLICANT_DETAILS_EDITED", change.field.value, change.value, `${change.field.label}. Reason: ${reason}`));

    if (keptExamEmail) {
      updates["Exam Access Email"] = keptExamEmail;
      appendAuditLog_(auditSheet, id, admin.email, "APPLICANT_DETAILS_EDITED", "", keptExamEmail, `Exam Access Email kept on the old address. Reason: ${reason}`);
    }

    // Phase 4: the response sheet keeps what was submitted. Corrections change the saved answers only;
    // the first correction keeps the imported answers in "Original Answers".
    if (form && form.saved) {
      const formKeys = { "Full Name":"FULL_NAME", "Email":"EMAIL", "Applied Grade":"APPLIED_GRADE" };
      const answers = Object.assign({}, form.saved.answers);
      changed.forEach(field => {
        const column = form.saved.questions.map[formKeys[field]];
        if (column != null) answers[String(column)] = wanted[field];
      });
      answerChanges.forEach(change => { answers[String(change.field.column - 1)] = change.value; });
      saveAnswerRow_(ss, id, { answers, original:form.saved.original ? null : form.saved.answers, savedBy:admin.email });
    }

    writeApplicantAfterHistory_(auditSheet, id, admin.email, "APPLICANT_DETAILS_EDITED", () =>
      updateRowFields_(applicantsSheet, row, updates));
    clearAdminPageOrder_();
    changed.push(...answerChanges.map(change => change.field.label));

    return { success:true, applicantId:id, changed, sharedWith, moodleExported:changed.includes("Email") && Boolean(applicant["Moodle Exported At"]) };

  } finally {
    lock.releaseLock();
  }
}


function sendIneligibleEmail(applicantId, requestId) {
  const user = getCurrentUserRecord_();
  const isAdmin = user && (user.role === "ADMIN" || user.role === "SUPER_ADMIN");
  if (!user || (!isAdmin && user.role !== "REVIEWER")) {
    throw new Error("You are not authorized to send this email.");
  }
  if (!/^[A-Za-z0-9:_-]{8,128}$/.test(String(requestId || ""))) throw new Error("A stable email request ID is required.");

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
    if (!applicantRow) throw new Error("Applicant was not found.");
    const applicant = getRowObject_(applicantsSheet, applicantRow);

    if (!isAdmin && normalizeEmail_(applicant["Assigned Reviewer"]) !== user.email) {
      throw new Error("This applicant is not assigned to you.");
    }

    const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
    const gibbonIneligible = stage === STAGES.INVITED &&
      normalizeUpper_(applicant["Gibbon Application Status"]) === GIBBON_STATUSES.INELIGIBLE;
    const preApplicationIneligible = stage === STAGES.PRE_APPLICATION_REVIEW &&
      normalizeUpper_(applicant["Pre-Application Decision"]) === PREAPP_DECISIONS.INELIGIBLE;
    if (!gibbonIneligible && !preApplicationIneligible) {
      throw new Error("This application is not marked Ineligible.");
    }

    const decision = getHistoryRowsForApplicant_(reviewsSheet, applicantId)
      .filter(record => normalizeUpper_(record["Decision"]) === "INELIGIBLE").pop();
    if (!decision) throw new Error("The Ineligible decision was not found in the review history.");
    const decisionId = (decision["Review ID"] || "").toString().trim();

    const alreadySent = getHistoryRowsForApplicant_(emailLogSheet, applicantId).some(record =>
      normalizeUpper_(record["Email Type"]) === "INELIGIBLE" &&
      normalizeUpper_(record["Status"]) === EMAIL_STATUSES.SUCCESS &&
      !record["Reconciled At"] &&
      ineligibleEmailDecisionId_(record["Delivery Key"]) === decisionId &&
      ineligibleEmailRequestId_(record["Delivery Key"]) !== requestId
    );
    if (alreadySent) throw new Error("The Ineligible Email was already sent for this decision.");

    const recipientEmail = normalizeEmail_(applicant["Email"]);
    if (!recipientEmail) throw new Error("Applicant email address is missing.");

    const template = getEmailTemplate_("TPL-INELIGIBLE");
    const renderedEmail = renderBilingualEmailTemplate_(template, {
      name: applicant["Full Name"] || "",
      applicantId: applicant["Applicant ID"] || ""
    });
    const systemName = getSetting_("SYSTEM_NAME") || "DD Classroom Admissions";

    const emailAttempt = createEmailAttempt_(
      emailLogSheet,
      applicantId,
      "INELIGIBLE",
      template.templateId,
      recipientEmail,
      renderedEmail.subject,
      user.email,
      JSON.stringify(["INELIGIBLE",decisionId,requestId])
    );

    try {deliverEmailAttempt_(emailLogSheet,emailAttempt,recipientEmail,renderedEmail.subject,renderedEmail.plainBody,{htmlBody:renderedEmail.htmlBody,name:systemName});}
    catch(err) {appendAuditLog_(auditSheet,applicantId,user.email,"INELIGIBLE_EMAIL_FAILED","",EMAIL_STATUSES.FAILED,err.message);throw err;}

    if (!emailAttempt.reconciled) {
      appendAuditLog_(auditSheet, applicantId, user.email, "INELIGIBLE_EMAIL_SENT", "", emailAttempt.emailId, `Decision ${decisionId}.`);
    }

    return { success: true, applicantId, recipientEmail };

  } finally {
    lock.releaseLock();
  }
}


function ineligibleEmailDecisionId_(deliveryKey) {
  try {return (JSON.parse(deliveryKey) || [])[1] || "";} catch (_) {return "";}
}


function ineligibleEmailRequestId_(deliveryKey) {
  try {return (JSON.parse(deliveryKey) || [])[2] || "";} catch (_) {return "";}
}


// Admins see everyone. A reviewer sees only applicants assigned to them.
function getIneligibleApplicants() {
  return withApplicantRowsMemo_(SpreadsheetApp.getActiveSpreadsheet(), () => getIneligibleApplicantsBuild_());
}

function getIneligibleApplicantsBuild_() {
  const user = getCurrentUserRecord_();
  const isAdmin = user && (user.role === "ADMIN" || user.role === "SUPER_ADMIN");
  if (!user || (!isAdmin && user.role !== "REVIEWER")) {
    throw new Error("You are not authorized to view this list.");
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const slice = getApplicantRowsByCheapFilter_(
    applicantsSheet,
    ["Pre-Application Decision", "Gibbon Application Status"],
    light =>
      normalizeUpper_(light["Pre-Application Decision"]) === PREAPP_DECISIONS.INELIGIBLE ||
      normalizeUpper_(light["Gibbon Application Status"]) === GIBBON_STATUSES.INELIGIBLE
  );
  const h = slice.headerInfo, idx = name => requireHeaderIndex_(h, name);
  const applicants = [], byId = {};

  slice.rows.forEach(entry => {
    const row = entry.values;
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    const assignedReviewer = normalizeEmail_(row[idx("Assigned Reviewer")]);
    if (!applicantId || (!isAdmin && assignedReviewer !== user.email)) return;
    const gibbon = normalizeUpper_(row[idx("Gibbon Application Status")]) === GIBBON_STATUSES.INELIGIBLE;
    const item = {
      applicantId,
      fullName: (row[idx("Full Name")] || "").toString(),
      appliedGrade: (row[idx("Applied Grade")] || "").toString(),
      currentStage: normalizeWorkflowStage_(row[idx("Current Stage")]),
      ineligibleAt: gibbon ? "GIBBON" : "PRE_APPLICATION",
      assignedReviewer,
      history: []
    };
    applicants.push(item);
    byId[applicantId] = item;
  });

  const reviewsSheet = requireSheet_(ss, SHEETS.REVIEWS);
  if (applicants.length && reviewsSheet.getLastRow() >= 2) {
    const reader = getSheetProjectionReader_(reviewsSheet, ["Review ID", "Applicant ID", "Review Type", "Reviewer Email", "Decision", "Notes", "Reviewed At"]);
    for (let offset = 0; offset < reader.count; offset++) {
      const item = byId[(reader.valueAt("Applicant ID", offset) || "").toString().trim()];
      if (!item) continue;
      if (normalizeUpper_(reader.valueAt("Decision", offset)) === "INELIGIBLE") item.decisionId = (reader.valueAt("Review ID", offset) || "").toString().trim();
      item.history.push({
        reviewType: normalizeUpper_(reader.valueAt("Review Type", offset)),
        decision: normalizeUpper_(reader.valueAt("Decision", offset)),
        reviewedBy: normalizeEmail_(reader.valueAt("Reviewer Email", offset)),
        notes: (reader.valueAt("Notes", offset) || "").toString().replace(/^Context: \w+\n?/, ""),
        reviewedAt: formatDateForWeb_(reader.valueAt("Reviewed At", offset))
      });
    }
  }

  const emailLogSheet = ss.getSheetByName(SHEETS.EMAIL_LOG);
  if (applicants.length && emailLogSheet && emailLogSheet.getLastRow() >= 2 && getSheetHeaderMap_(emailLogSheet).map["Delivery Key"] != null) {
    const reader = getSheetProjectionReader_(emailLogSheet, ["Applicant ID", "Email Type", "Status", "Delivery Key", "Sent At"]);
    for (let offset = 0; offset < reader.count; offset++) {
      if (normalizeUpper_(reader.valueAt("Email Type", offset)) !== "INELIGIBLE") continue;
      const item = byId[(reader.valueAt("Applicant ID", offset) || "").toString().trim()];
      if (!item || normalizeUpper_(reader.valueAt("Status", offset)) !== EMAIL_STATUSES.SUCCESS) continue;
      if (ineligibleEmailDecisionId_(reader.valueAt("Delivery Key", offset)) === item.decisionId) item.emailSentAt = formatDateForWeb_(reader.valueAt("Sent At", offset));
    }
  }

  return { canReverse: Boolean(isAdmin), applicants };
  });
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

  if (normalizeUpper_(applicant["Gibbon Application Status"]) === GIBBON_STATUSES.INELIGIBLE) {
    throw new Error("This Gibbon application is marked Ineligible. Only an Admin can reverse it.");
  }

  const storedCode = normalizeUniqueCode_(applicant["Unique Code"]);
  if (!storedCode || storedCode !== normalizedCode) {
    throw new Error("The Gibbon code does not match this invited applicant.");
  }
}


// Action-required reasons: the built-in list until a Super Admin saves their own in Settings.
// A reason is never deleted (past reviews keep their text); an inactive one is not offered for new actions.
function getGibbonActionReasons_() {
  const built = Object.keys(GIBBON_ACTION_REASONS).map(key => ({ key, label:GIBBON_ACTION_REASONS[key], labelDari:"", active:true }));
  const saved = (getSetting_(ACTION_REASONS_SETTING) || "").toString().trim();
  if (!saved) return built;
  try {
    const list = JSON.parse(saved);
    if (Array.isArray(list) && list.length) return list.map(item => ({ key:normalizeUpper_(item.key), label:(item.label || "").toString(),
      labelDari:(item.labelDari || "").toString(), active:item.active !== false })).filter(item => item.key && item.label);
  } catch (err) { console.error(err); }
  return built;
}

function getGibbonActionReasonLabel_(reason) {
  const key = normalizeUpper_(reason), found = getGibbonActionReasons_().find(item => item.key === key);
  if (!found) throw new Error("Please select a valid action-required reason.");
  if (!found.active) throw new Error("This reason is no longer used. Please choose another reason.");
  return found.label;
}

// The Dari text of a reason, or its English text when no Dari text is set.
function getGibbonActionReasonDari_(reason) {
  const key = normalizeUpper_(reason), found = getGibbonActionReasons_().find(item => item.key === key);
  return found ? (found.labelDari || found.label) : "";
}

function getGibbonActionReasonSettings() {
  requireRole_("SUPER_ADMIN");
  return { reasons:getGibbonActionReasons_() };
}

// reasons: [{ key, label, labelDari, active }]; a new reason has a blank key.
function saveGibbonActionReasons(reasons) {
  const superAdmin = requireRole_("SUPER_ADMIN");
  const input = Array.isArray(reasons) ? reasons : [];
  const current = getGibbonActionReasons_(), known = new Set(current.map(item => item.key));
  const given = new Set(input.map(item => normalizeUpper_(item && item.key)).filter(Boolean));
  const removed = current.filter(item => !given.has(item.key));
  if (removed.length) throw new Error(`A reason cannot be removed (${removed.map(item => item.label).join(", ")}). Untick Active instead.`);
  let next = current.reduce((max, item) => Math.max(max, Number((/^REASON_(\d+)$/.exec(item.key) || [])[1]) || 0), current.length);
  const list = input.map(item => {
    const label = (item && item.label || "").toString().trim(), labelDari = (item && item.labelDari || "").toString().trim();
    if (!label) throw new Error("Each reason needs its English text.");
    if (label.length > 120 || labelDari.length > 120) throw new Error("Keep each reason under 120 characters.");
    let key = normalizeUpper_(item.key);
    if (!key) key = `REASON_${++next}`;
    else if (!known.has(key)) throw new Error("Refresh Settings and try again: a reason was not recognised.");
    return { key, label, labelDari, active:item.active !== false };
  });
  if (!list.some(item => item.active)) throw new Error("Keep at least one reason active.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The system is busy. Please try again.");
  try {
    setSettingValue_(ACTION_REASONS_SETTING, JSON.stringify(list));
    appendAuditLog_(requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.AUDIT_LOG), "", superAdmin.email, "ACTION_REASONS_SAVED", "",
      list.map(item => `${item.label}${item.active ? "" : " (inactive)"}`).join("; "), "");
  } finally {
    lock.releaseLock();
  }
  return getGibbonActionReasonSettings();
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
    currentNotes: latestPreReview && currentDecision !== PREAPP_DECISIONS.PENDING ? latestPreReview.notes : "",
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

  if (normalizedDecision !== PREAPP_DECISIONS.APPROVED && !normalizedNotes) {
    throw new Error("Add notes explaining this decision. Notes are required for Ineligible and Needs Review.");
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

    writeApplicantAfterHistory_(auditSheet, applicantId, user.email, "PRE_APPLICATION_REVIEW", () =>
      updateRowFieldsFromData_(applicantsSheet, applicantRow, applicantRowData, {
        "Pre-Application Decision": normalizedDecision,
        "Updated At": now
      }));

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

  // Phase 4: saved answers first; the response sheet is read only for applicants without them.
  const savedAnswers = readApplicantAnswers_(applicantsSheet.getParent(), applicant["Applicant ID"]);
  if (savedAnswers) {
    const shown = fieldMap.filter(field => field.showInReview).sort((a, b) => a.displayOrder - b.displayOrder);
    return { applicant, fields:answerFieldsFromSaved_(savedAnswers, shown, fieldMap.map(field => field.key), "HEADER", true)
      .map(field => ({ key:field.key, label:field.label, value:field.value })) };
  }
  responsesSheet = getApplicantResponseSheet_(applicantsSheet.getParent(), applicant) || responsesSheet; // Phase 5: the applicant's own Form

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
      const index = findFormFieldIndex_(responseHeaders, field.questionPrefix, field.match);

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
    if (headerInfo.map["Reconciled At"] != null && row[headerInfo.map["Reconciled At"]]) continue;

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
      result.successfulSentAt = row[sentAtIndex];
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


// The Decision dropdown on Reviews predates Admin holds. Adds Pending and keeps every other choice.
function ensureReviewDecisionAllowsPending_(reviewsSheet, headerInfo) {
  const column = requireHeaderIndex_(headerInfo, "Decision") + 1;
  const existingRule = reviewsSheet.getRange(2, column).getDataValidation();
  if (!existingRule || existingRule.getCriteriaType() !== SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) return;
  const values = existingRule.getCriteriaValues()[0] || [];
  if (values.some(value => normalizeUpper_(value) === PREAPP_DECISIONS.PENDING)) return;
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(values.concat(PREAPP_DECISIONS.PENDING), true)
    .setAllowInvalid(false)
    .build();
  reviewsSheet.getRange(2, column, Math.max(reviewsSheet.getMaxRows() - 1, 1), 1).setDataValidation(rule);
}

function ensureGibbonStatusAllowsIneligible_(applicantsSheet, applicantRow) {
  const column = requireHeaderIndex_(getSheetHeaderMap_(applicantsSheet), "Gibbon Application Status") + 1;
  const existingRule = applicantsSheet.getRange(applicantRow, column).getDataValidation();
  if (!existingRule || existingRule.getCriteriaType() !== SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) return;
  const values = existingRule.getCriteriaValues()[0] || [];
  if (values.some(value => normalizeUpper_(value) === GIBBON_STATUSES.INELIGIBLE)) return;
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(values.concat(GIBBON_STATUSES.INELIGIBLE), true)
    .setAllowInvalid(false)
    .build();
  applicantsSheet.getRange(2, column, Math.max(applicantsSheet.getMaxRows() - 1, 1), 1).setDataValidation(rule);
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
    if (normalizedDecision === PREAPP_DECISIONS.PENDING) ensureReviewDecisionAllowsPending_(reviewsSheet, reviewsHeaderInfo);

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

    // History first, so a failure can never change a decision with no record.
    updateRowFieldsFromData_(applicantsSheet, applicantRow, applicantRowData, {
      "Pre-Application Decision": normalizedDecision,
      "Current Stage": STAGES.PRE_APPLICATION_REVIEW,
      "Updated At": now
    });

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
      } else if (normalizedAction === "INELIGIBLE_GIBBON") {
        if (!normalizedNotes) throw new Error("Add notes explaining why this application is Ineligible.");
        ensureGibbonStatusAllowsIneligible_(applicantsSheet, applicantRow);
        updates["Gibbon Application Status"] = GIBBON_STATUSES.INELIGIBLE;
        updates["Current Stage"] = STAGES.INVITED;
        adminDecision = GIBBON_STATUSES.INELIGIBLE;
        newValue = GIBBON_STATUSES.INELIGIBLE;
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
    const adminReviewNotes = [
      `Context: ${reviewContext}`,
      normalizedNotes ? `Admin note: ${normalizedNotes}` : ""
    ].filter(Boolean).join("\n");

    // The review row closes the case, so it stays after the applicant write:
    // saved earlier, a failed applicant write would leave the case unable to retry.
    appendAuditLog_(
      auditSheet,
      applicantId,
      admin.email,
      "ADMIN_REVIEW_RESOLVED",
      previousValue,
      newValue,
      adminReviewNotes || `Admin resolved ${reviewContext} escalation.`
    );

    writeApplicantAfterHistory_(auditSheet, applicantId, admin.email, "ADMIN_REVIEW_RESOLVED", () =>
      updateRowFields_(applicantsSheet, applicantRow, updates));

    const reviewId = getNextSequenceId_(reviewsSheet, "Review ID", "REV-");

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
