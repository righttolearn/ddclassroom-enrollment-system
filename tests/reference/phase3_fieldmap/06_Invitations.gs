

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
      // The email went out but the stage update did not. Finish it; send nothing.
      const recoveredCode = (applicant["Unique Code"] || "").toString().trim();
      const originalSentAt = invitationEmailHistory.successfulSentAt;
      if (!recoveredCode || toTimestamp_(originalSentAt) === null) {
        throw new Error("An invitation was sent but its record is incomplete. Please contact an administrator.");
      }
      updateRowFieldsFromData_(applicantsSheet, applicantRow, applicantRowData, {
        "Current Stage": STAGES.INVITED,
        "Invitation Sent At": originalSentAt,
        "Updated At": new Date()
      });
      appendAuditLog_(auditSheet, applicantId, actorEmail, "INVITATION_STAGE_RECOVERED", STAGES.PRE_APPLICATION_REVIEW, STAGES.INVITED, "Invitation was already sent; stage update completed with no new email.");
      return {
        success: true,
        applicantId,
        recipientEmail: normalizeEmail_(applicant["Email"]),
        uniqueCode: recoveredCode,
        invitationSentAt: formatDateForWeb_(originalSentAt),
        resent: false,
        recovered: true
      };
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
      appendAuditLogsBatch_(auditSheet, queued.map(applicantId => ({
        applicantId,
        userEmail: reviewer.email,
        action: "APPLICATION_INVITATION_QUEUED",
        previousValue: STAGES.PRE_APPLICATION_REVIEW,
        newValue: STAGES.PRE_APPLICATION_REVIEW,
        details: "Application invitation queued for background delivery."
      })));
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
