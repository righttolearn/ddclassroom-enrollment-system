

// ============================================================================
// APPLICANT HISTORY (READ ONLY)
// ============================================================================

/**
 * Returns one applicant's complete admissions history for the Admin interface.
 * History is derived from the existing permanent workflow sheets; no duplicate
 * history table is maintained.
 */
function getApplicantHistory(applicantId) {
  const viewer = getApplicantViewer_();

  const id = (applicantId || "").toString().trim();
  if (!id) throw new Error("Applicant ID is required.");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const selectionHistoryFence=selectionFenceSnapshot_(ss,true);
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const applicantRow = findApplicantRow_(applicantsSheet, id);
  if (!applicantRow) throw new Error("Applicant could not be found.");

  const applicant = getRowObject_(applicantsSheet, applicantRow);
  if (viewer.reviewerEmail && normalizeEmail_(applicant["Assigned Reviewer"]) !== viewer.reviewerEmail) throw new Error("You can only view applicants assigned to you.");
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

// One column read for a whole selection, instead of one search per applicant.
function getHistoryRowsForApplicants_(sheet, applicantIds) {
  const history = new Map();
  if (!sheet || sheet.getLastRow() < 2 || !applicantIds.length) return history;

  const headerInfo = getSheetHeaderMap_(sheet);
  const applicantIndex = headerInfo.map["Applicant ID"];
  if (applicantIndex == null) return history;

  const wanted = new Set(applicantIds.map(id => (id || "").toString().trim()));
  const numbers = [];
  sheet.getRange(2, applicantIndex + 1, sheet.getLastRow() - 1, 1).getValues().forEach((row, offset) => {
    if (wanted.has((row[0] || "").toString().trim())) numbers.push(offset + 2);
  });
  if (!numbers.length) return history;

  readSheetRowsByNumber_(sheet, headerInfo, numbers, true).forEach(entry => {
    const record = rowToObject_(headerInfo.headers, entry.values);
    const id = (record["Applicant ID"] || "").toString().trim();
    if (!history.has(id)) history.set(id, []);
    history.get(id).push(record);
  });
  return history;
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

// History is already saved when this runs. If the applicant write fails, the
// audit trail says so, and the caller's error still reaches the user.
function writeApplicantAfterHistory_(auditSheet, applicantId, actorEmail, action, write) {
  try {
    return write();
  } catch (err) {
    try {
      appendAuditLog_(auditSheet, applicantId, actorEmail, `${action}_NOT_APPLIED`, "", "",
        "The applicant record may not have been updated after the history above. Check it and retry.");
    } catch (_) {}
    throw err;
  }
}

// Bulk form of the above: the batch history is already saved, so a failed write
// notes every applicant in it, and the caller's error still reaches the user.
function writeApplicantsAfterHistory_(auditSheet, items, actorEmail, action, write) {
  try {
    return write();
  } catch (err) {
    try {
      appendAuditLogsBatch_(auditSheet, items.map(item => ({
        applicantId: item.applicantId || item.id,
        userEmail: actorEmail,
        action: `${action}_NOT_APPLIED`,
        details: "The applicant record may not have been updated after the history above. Check it and retry."
      })));
    } catch (_) {}
    throw err;
  }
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
