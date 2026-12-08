

// Highest mark first. Equal marks keep who passed first. A pass with no mark comes last.
function getEnrollmentWaitlistOrder_(schema, gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (schema.applicantsSheet.getLastRow() < 2) return [];
  const hasMarks = getSheetHeaderMap_(schema.applicantsSheet, true).map["Interview Score"] != null;
  // Find the few active Enrollment Waiting List rows; only those rows are read in full.
  const lastRow = schema.applicantsSheet.getLastRow();
  let waitingRows = [];
  if (applicantRowsMemo_(schema.applicantsSheet)) {
    const filter = getSheetProjectionReader_(schema.applicantsSheet, ["Waitlist Type", "Waitlist Status"], true, null, {lastRow});
    for (let offset = 0; offset < filter.count; offset++) {
      if (normalizeUpper_(filter.valueAt("Waitlist Type", offset)) === WAITLIST_TYPES.ENROLLMENT &&
          normalizeUpper_(filter.valueAt("Waitlist Status", offset)) === WAITLIST_STATUSES.ACTIVE) waitingRows.push(offset + 2);
    }
  } else {
    // Two TextFinder searches are much faster than reading both columns (live probe: 0.44 s each vs 0.8-2.1 s per column).
    const h = getSheetHeaderMap_(schema.applicantsSheet);
    const find = (name, value) => schema.applicantsSheet.getRange(2, requireHeaderIndex_(h, name) + 1, lastRow - 1, 1)
      .createTextFinder(value).matchEntireCell(true).matchCase(false).findAll().map(match => match.getRow());
    const enrollmentRows = new Set(find("Waitlist Type", WAITLIST_TYPES.ENROLLMENT));
    if (enrollmentRows.size) waitingRows = find("Waitlist Status", WAITLIST_STATUSES.ACTIVE).filter(row => enrollmentRows.has(row)).sort((a, b) => a - b);
  }
  if (!waitingRows.length) return [];
  const reader = getSheetProjectionReader_(schema.applicantsSheet, [
    "Applicant ID", "Full Name", "Entry Exam Grade", "Applied Grade", "Current Stage", "Interview Result",
    "Final Decision", "Waitlist Type", "Waitlist Status", "Waitlist Position"
  ].concat(hasMarks ? ["Interview Score"] : []), true, waitingRows, {lastRow});
  const out = [];
  for (let offset = 0; offset < reader.count; offset++) {
    const applicantId = (reader.valueAt("Applicant ID", offset) || "").toString().trim();
    const itemGrade = normalizeEntryExamGrade_(reader.valueAt("Entry Exam Grade", offset)) || normalizeEntryExamGrade_(reader.valueAt("Applied Grade", offset));
    if (!applicantId || itemGrade !== grade ||
        normalizeWorkflowStage_(reader.valueAt("Current Stage", offset)) !== STAGES.FINAL_DECISION ||
        normalizeUpper_(reader.valueAt("Interview Result", offset)) !== INTERVIEW_RESULTS.PASSED ||
        normalizeUpper_(reader.valueAt("Final Decision", offset)) !== FINAL_DECISIONS.WAITLISTED ||
        normalizeUpper_(reader.valueAt("Waitlist Type", offset)) !== WAITLIST_TYPES.ENROLLMENT ||
        normalizeUpper_(reader.valueAt("Waitlist Status", offset)) !== WAITLIST_STATUSES.ACTIVE) continue;
    const rawScore = hasMarks ? reader.valueAt("Interview Score", offset) : "";
    out.push({
      row:waitingRows[offset],
      applicantId,
      fullName:reader.valueAt("Full Name", offset) || "",
      grade,
      score:rawScore === "" || rawScore == null || !Number.isFinite(Number(rawScore)) ? -1 : Number(rawScore),
      waitlistPosition:Number(reader.valueAt("Waitlist Position", offset)) || Number.MAX_SAFE_INTEGER
    });
  }
  return out.sort((a, b) => b.score - a.score || a.waitlistPosition - b.waitlistPosition || a.applicantId.localeCompare(b.applicantId));
}

function getActiveEnrollmentWaitlistRecordRows_(sheet) {
  const rows = new Map();
  if (!sheet || sheet.getLastRow() < 2) return rows;
  const reader = getSheetProjectionReader_(sheet, ["Applicant ID", "Waitlist Type", "Status"], true);
  for (let offset = 0; offset < reader.count; offset++) {
    if (normalizeUpper_(reader.valueAt("Waitlist Type", offset)) === WAITLIST_TYPES.ENROLLMENT &&
        normalizeUpper_(reader.valueAt("Status", offset)) === WAITLIST_STATUSES.ACTIVE) {
      rows.set((reader.valueAt("Applicant ID", offset) || "").toString().trim(), offset + 2);
    }
  }
  return rows;
}

function renumberEnrollmentWaitlist_(schema, ordered, now) {
  const changes = [];
  ordered.forEach((item, index) => {
    if (item.waitlistPosition !== index + 1) changes.push({ item, position:index + 1 });
    item.waitlistPosition = index + 1;
  });
  if (!changes.length) return;
  const records = getActiveEnrollmentWaitlistRecordRows_(schema.waitingListSheet);
  batchUpdateRowsByFields_(schema.waitingListSheet, changes.filter(change => records.has(change.item.applicantId))
    .map(change => ({ row:records.get(change.item.applicantId), updates:{ "Position":change.position, "Updated At":now } })));
  batchUpdateRowsByFields_(schema.applicantsSheet, changes.map(change => ({ row:change.item.row, updates:{ "Waitlist Position":change.position } })));
}

function allocateEnrollmentSeatAfterInterviewPass_(ss, schema, applicantRow, applicant, actorEmail, now, score) {
  selectionFenceApplicants_(ss,[applicant]);
  const grade = getApplicantAdmissionsGrade_(applicant);
  if (!grade) throw new Error("This applicant does not have a valid admissions grade.");

  const target = getEnrollmentSeatTargetForGrade_(schema, grade);
  const occupiedBefore = countOccupiedEnrollmentSeatsByGrade_(
    schema.applicantsSheet,
    grade,
    applicant["Applicant ID"]
  );

  // Close out the applicant's earlier Interview Waiting List state, if any.
  const previousWaitlistType = normalizeUpper_(applicant["Waitlist Type"]);
  if (
    previousWaitlistType === WAITLIST_TYPES.INTERVIEW &&
    normalizeUpper_(applicant["Waitlist Status"]) === WAITLIST_STATUSES.ACTIVE
  ) {
    exitApplicantWaitlist_(
      schema,
      applicantRow,
      applicant,
      WAITLIST_TYPES.INTERVIEW,
      "Interview completed.",
      actorEmail,
      now
    );
  }

  // No seat is taken here. Admins fill seats from Final Enrollment, highest mark first.
  {
    const gradeFull = target > 0 && occupiedBefore >= target;
    ensureHeadersOnSheet_(schema.applicantsSheet, ["Interview Score"]);
    const draw = getActiveInterviewSelectionDrawForGrade_(
      schema.interviewSelectionDrawsSheet,
      grade
    );
    const sourceId = (applicant["Interview Selection Draw ID"] || "").toString().trim() || (draw ? draw.drawId : grade);
    const position = getNextWaitlistPosition_(
      schema.waitingListSheet,
      WAITLIST_TYPES.ENROLLMENT,
      grade
    );

    addApplicantToWaitlist_(
      schema,
      applicantRow,
      applicant,
      WAITLIST_TYPES.ENROLLMENT,
      grade,
      position,
      sourceId,
      now
    );

    updateRowFields_(schema.applicantsSheet, applicantRow, {
      "Interview Result":INTERVIEW_RESULTS.PASSED,
      "Interview Score":score === undefined ? "" : score,
      "Current Stage":STAGES.FINAL_DECISION,
      "Final Decision":FINAL_DECISIONS.WAITLISTED,
      "Enrollment Seat Status":ENROLLMENT_SEAT_STATUSES.WAITLISTED,
      "Enrollment Seat Occupied At":"",
      "Enrollment Seat Released At":"",
      "Enrollment Seat Release Reason":"",
      "Enrollment Cohort":"",
      "Enrollment Cohort ID":"",
      "Code of Conduct Sent At":"",
      "Code of Conduct Accepted At":"",
      "Code of Conduct File ID Sent":"",
      "Moodle Exported At":"",
      "Moodle Exported Cohort ID":"",
      "Enrollment Completed At":"",
      "Updated At":now
    });

    // The waiting-list email only goes out once no seat is left to offer.
    let emailQueued = false;
    let rankedPosition = position;
    try {
      if (gradeFull) {
        const ordered = getEnrollmentWaitlistOrder_(schema, grade);
        renumberEnrollmentWaitlist_(schema, ordered, now);
        const mine = ordered.find(item => item.applicantId === applicant["Applicant ID"]);
        if (mine) rankedPosition = mine.waitlistPosition;
        const queued = queueWaitlistEmailUnlocked_(
          ss,
          schema,
          applicant["Applicant ID"],
          WAITLIST_TYPES.ENROLLMENT,
          actorEmail
        );
        emailQueued = Boolean(queued && queued.queued);
        if (emailQueued) ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
      }
    } catch (err) {
      console.warn(`Could not queue Enrollment Waiting List email for ${applicant["Applicant ID"]}: ${err && err.message ? err.message : err}`);
    }

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      applicant["Applicant ID"],
      actorEmail,
      "ENROLLMENT_WAITLIST_ADDED",
      `${occupiedBefore}/${target}`,
      `WAITLIST #${position}`,
      `${grade}; passed Interview${score === undefined || score === "" ? "" : " with mark " + score}; waiting for a seat to be filled by rank.`
    );

    return {
      currentStage:STAGES.FINAL_DECISION,
      finalDecision:FINAL_DECISIONS.WAITLISTED,
      enrollmentSeatStatus:ENROLLMENT_SEAT_STATUSES.WAITLISTED,
      waitlistType:WAITLIST_TYPES.ENROLLMENT,
      waitlistPosition:rankedPosition,
      enrollmentTarget:target,
      occupiedSeats:occupiedBefore,
      waitlistEmailQueued:emailQueued
    };
  }
}

function countApplicantsInCohort_(sheet, cohortId) {
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const h = getSheetHeaderMap_(sheet);
  const ci = requireHeaderIndex_(h, "Enrollment Cohort ID");
  return sheet.getRange(2, ci+1, sheet.getLastRow()-1, 1).getDisplayValues().flat().filter(v => (v || "").toString().trim() === cohortId).length;
}
function requireCohortAssignmentEligible_(id, applicant, cohort) {
  if (normalizeUpper_(applicant["Interview Result"]) !== INTERVIEW_RESULTS.PASSED) {
    throw new Error(`${id} has not passed the interview.`);
  }
  if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.FINAL_DECISION) {
    throw new Error(`${id} is not ready for final enrollment.`);
  }
  const finalDecision = normalizeUpper_(applicant["Final Decision"]);
  const seatStatus = normalizeUpper_(applicant["Enrollment Seat Status"]);
  if (finalDecision === FINAL_DECISIONS.WAITLISTED || seatStatus === ENROLLMENT_SEAT_STATUSES.WAITLISTED) {
    throw new Error(`${id} is on the Enrollment Waiting List and must be promoted before cohort assignment.`);
  }
  if (finalDecision !== FINAL_DECISIONS.PENDING_ENROLLMENT && seatStatus !== ENROLLMENT_SEAT_STATUSES.OCCUPIED) {
    throw new Error(`${id} is not currently occupying an enrollment seat.`);
  }

  const applicantGrade =
    normalizeEntryExamGrade_(applicant["Entry Exam Grade"]) ||
    (applicant["Entry Exam Grade"] || applicant["Applied Grade"] || "").toString().trim();
  const cohortGrade = normalizeEntryExamGrade_(cohort.grade) || cohort.grade;
  if (applicantGrade && cohortGrade && applicantGrade.toLowerCase() !== cohortGrade.toLowerCase()) {
    throw new Error(`${id} is ${applicantGrade} and cannot be assigned to ${cohort.cohortName} (${cohortGrade}).`);
  }
}

function assignApplicantsToCohort(applicantIds, cohortId, confirmMove) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  const target = (cohortId || "").toString().trim();
  if (!ids.length || !target) throw new Error("Select applicants and a cohort.");

  const located = locateApplicantRows_(ids);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const schema = getInterviewSchemaFast_(ss);
    const cohort = getCohortMap_(schema.cohortsSheet)[target];
    if (!cohort || cohort.active !== "YES") throw new Error("Select an active cohort.");

    // Capacity needs only the cohort-ID column; full applicant rows are loaded
    // only for the selected IDs. This keeps cohort assignment responsive on a
    // large admissions sheet.
    const sheet = schema.applicantsSheet;
    if (sheet.getLastRow() < 2) throw new Error("No applicants are available for cohort assignment.");
    const selectedSlice = readLocatedApplicantRows_(sheet, ids, located);
    selectionFenceApplicants_(ss,selectedSlice.rows.map(entry=>rowToObject_(selectedSlice.headerInfo.headers,entry.values)));
    const h = selectedSlice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    const selected = {};
    // Refusals that need no history come first; the Audit Log search below is the slow part.
    const early = {};
    selectedSlice.rows.forEach(entry => { const id = (entry.values[idx("Applicant ID")] || "").toString().trim(); if (id) early[id] = rowToObject_(h.headers, entry.values); });
    ids.forEach(id => {
      if (!early[id]) throw new Error(`Applicant ${id} could not be found.`);
      if ((early[id]["Enrollment Cohort ID"] || "").toString().trim() !== target) requireCohortAssignmentEligible_(id, early[id], cohort);
    });
    const existing = countApplicantsInCohort_(sheet, target);
    if (existing + ids.filter(id => (early[id]["Enrollment Cohort ID"] || "") !== target).length > cohort.capacity) {
      throw new Error(`This assignment would exceed ${cohort.cohortName}'s capacity of ${cohort.capacity}.`);
    }
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const trackingFields = ["Code of Conduct Sent At","Code of Conduct Accepted At","Code of Conduct File ID Sent","Moodle Exported At","Moodle Exported Cohort ID"];
    const stableValue = value => value instanceof Date ? value.toISOString() : value == null ? "" : value;
    const cohortHistory = getHistoryRowsForApplicants_(auditSheet, ids);

    selectedSlice.rows.forEach(entry => {
      const rowValues = entry.values;
      const applicantId = (rowValues[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId) return;
      const currentCohortId = (rowValues[idx("Enrollment Cohort ID")] || "").toString().trim();
      selected[applicantId] = {
        id:applicantId,
        row:entry.row,
        values:rowValues,
        applicant:rowToObject_(h.headers, rowValues),
        oldId:currentCohortId
      };
      const item=selected[applicantId], history=cohortHistory.get(applicantId)||[];
      const pending=history.filter(record=>record.Action==="ENROLLMENT_COHORT_ASSIGNMENT_STARTED").filter(record=>{
        let intent;try {intent=JSON.parse(record.Details);} catch (_) {throw new Error("Cohort move history is incomplete; reconcile it before retrying.");}
        const {hash,...body}=intent;
        if (hash!==selectionJournalHash_(body) || body.applicantId!==applicantId || body.from!==record["Previous Value"] || body.to!==record["New Value"] || !body.before || !record["Audit ID"]) throw new Error("Cohort move history is damaged; reconcile it before retrying.");
        const finished=history.filter(log=>log.Action==="ENROLLMENT_COHORT_ASSIGNED" && log.Details===`Move ${record["Audit ID"]}. ${body.name}`);
        if(finished.length>1 || finished.some(log=>log["Previous Value"]!==body.from || log["New Value"]!==body.to)) throw new Error("Cohort move completion history is inconsistent.");
        if(finished.length)return false;
        if(history.some(log=>log.Action==="ENROLLMENT_COHORT_ASSIGNED" && log["Previous Value"]===body.from && log["New Value"]===body.to && !log.Details && toTimestamp_(log.Timestamp)>=toTimestamp_(record.Timestamp))) throw new Error("Cohort move completion is incomplete; reconcile it before retrying.");
        record.intent=intent;return true;
      });
      if(pending.length>1)throw new Error("Conflicting unfinished cohort moves require reconciliation.");
      if(pending.length) {
        item.intentRecord=pending[0];item.intent=pending[0].intent;
        if(item.intent.to!==target || ![item.intent.from,"",target].includes(currentCohortId)) throw new Error("Finish the existing cohort move before starting another one.");
        item.oldId=item.intent.from;
        if(currentCohortId!==target && trackingFields.some(field=>stableValue(item.applicant[field])!=="" && stableValue(item.applicant[field])!==item.intent.before[field])) throw new Error("Cohort tracking changed during an unfinished move; reconcile it before retrying.");
      }
      item.published=Boolean(item.intent && currentCohortId===target);
    });

    const rows = ids.map(id => {
      const item = selected[id];
      if (!item) throw new Error(`Applicant ${id} could not be found.`);
      const applicant = item.applicant;
      // A published move can finish its missing audit even after enrollment.
      // Never reset subsequently delivered materials or return the applicant.
      if(item.published)return item;
      if (!item.intent && item.oldId && item.oldId !== target && confirmMove !== true) {
        throw new Error(`${id} is already in a cohort. Confirm the move before changing it.`);
      }
      requireCohortAssignmentEligible_(id, applicant, cohort);
      return item;
    });

    const netNew = rows.filter(r => (r.applicant["Enrollment Cohort ID"] || "") !== target).length;
    if (existing + netNew > cohort.capacity) {
      throw new Error(`This assignment would exceed ${cohort.cohortName}'s capacity of ${cohort.capacity}.`);
    }

    const now = new Date();
    const starting=rows.filter(item=>!item.intent && item.oldId!==target);
    starting.forEach(item=>{
      const body={applicantId:item.id,from:item.oldId,to:target,name:cohort.cohortName,before:Object.fromEntries(trackingFields.map(field=>[field,stableValue(item.applicant[field])]))};
      item.startingIntent={...body,hash:selectionJournalHash_(body)};
    });
    appendAuditLogsBatch_(auditSheet, starting.map(item => ({
      applicantId:item.id,
      userEmail:admin.email,
      action:"ENROLLMENT_COHORT_ASSIGNMENT_STARTED",
      previousValue:item.oldId,
      newValue:target,
      details:JSON.stringify(item.startingIntent)
    })));
    SpreadsheetApp.flush();
    // Every intent is verified before any applicant row changes.
    const startedHistory=getHistoryRowsForApplicants_(auditSheet,starting.map(item=>item.id));
    starting.forEach(item=>{
      const intent=item.startingIntent;
      const saved=(startedHistory.get(item.id)||[]).filter(log=>log.Action==="ENROLLMENT_COHORT_ASSIGNMENT_STARTED" && log.Details===JSON.stringify(intent));
      if(saved.length!==1 || !saved[0]["Audit ID"] || saved[0]["Previous Value"]!==item.oldId || saved[0]["New Value"]!==target)throw new Error("Cohort move intent could not be verified. No applicant changes were authorized.");
      item.intent=intent;item.intentRecord=saved[0];
    });
    const trackingResets = [];
    rows.forEach(item => {
      const changingCohort = item.oldId !== target && !item.published;
      const fields = {
        "Enrollment Cohort":cohort.cohortName,
        "Enrollment Cohort ID":target,
        "Updated At":now
      };
      if (changingCohort) {
        trackingResets.push({row:item.row,updates:{
          "Code of Conduct Sent At":"", "Code of Conduct Accepted At":"", "Code of Conduct File ID Sent":"",
          "Moodle Exported At":"", "Moodle Exported Cohort ID":""
        }});
      }
      item.updates = fields;
    });

    // Existing enrollment/export/email guards reject an unassigned applicant.
    // Keep the cohort unpublished while scattered tracking fields are cleared.
    if (trackingResets.length) {
      batchUpdateRowsByFields_(sheet, trackingResets.map(item => ({row:item.row,updates:{"Enrollment Cohort ID":""}})), null, true);
      batchUpdateRowsByFields_(sheet, trackingResets, null, true);
    }
    batchUpdateRowsByFields_(sheet, rows.filter(item=>!item.published).map(item => ({ row:item.row, updates:item.updates })), null, true);
    // Do not discard the previous intent when the applicant write fails first.
    // The existing worker checks the current cohort before stale-job delivery.
    skipPendingQueueForGroupChanges_(ss, "CODE_OF_CONDUCT", rows
      .filter(item => item.oldId && item.oldId !== target)
      .map(item => ({ applicantId:item.id, groupId:item.oldId, reason:`Applicant moved from cohort ${item.oldId} to ${target} before Code of Conduct delivery.` })));

    const completing=rows.filter(item=>item.intent);
    appendAuditLogsBatch_(auditSheet, completing.map(item => ({
      applicantId:item.id,
      userEmail:admin.email,
      action:"ENROLLMENT_COHORT_ASSIGNED",
      previousValue:item.oldId,
      newValue:target,
      details:`Move ${item.intentRecord["Audit ID"]}. ${item.intent.name}`,
      timestamp:now
    })));
    SpreadsheetApp.flush();
    const completedHistory=getHistoryRowsForApplicants_(auditSheet,completing.map(item=>item.id));
    completing.forEach(item=>{
      const saved=(completedHistory.get(item.id)||[]).filter(log=>log.Action==="ENROLLMENT_COHORT_ASSIGNED" && log.Details===`Move ${item.intentRecord["Audit ID"]}. ${item.intent.name}`);
      if(saved.length!==1 || saved[0]["Previous Value"]!==item.oldId || saved[0]["New Value"]!==target)throw new Error("Cohort move completion could not be verified. Retry the same cohort after reconciliation.");
    });

    return {
      success:true,
      count:rows.length,
      cohortId:target,
      cohortName:cohort.cohortName,
      assignedCount:existing + netNew,
      remainingCapacity:Math.max(0, cohort.capacity - (existing + netNew))
    };
  } finally {
    lock.releaseLock();
  }
}


function invalidateActiveCodeOfConductTracking_(ss, applicantsSheet, reason) {
  if (!applicantsSheet || applicantsSheet.getLastRow() < 2) return 0;

  const h = getSheetHeaderMap_(applicantsSheet);
  const rows = applicantsSheet
    .getRange(2, 1, applicantsSheet.getLastRow() - 1, h.headers.length)
    .getValues();
  const idIndex = requireHeaderIndex_(h, "Applicant ID");
  const stageIndex = requireHeaderIndex_(h, "Current Stage");
  const cohortIndex = requireHeaderIndex_(h, "Enrollment Cohort ID");
  const sentIndex = requireHeaderIndex_(h, "Code of Conduct Sent At");
  const acceptedIndex = requireHeaderIndex_(h, "Code of Conduct Accepted At");
  const fileIndex = requireHeaderIndex_(h, "Code of Conduct File ID Sent");
  const now = new Date();
  const updates = [];
  let affected = 0;

  rows.forEach((row, i) => {
    if (normalizeWorkflowStage_(row[stageIndex]) !== STAGES.FINAL_DECISION) return;
    const applicantId = (row[idIndex] || "").toString().trim();
    const cohortId = (row[cohortIndex] || "").toString().trim();
    if (!applicantId) return;

    if (row[sentIndex] || row[acceptedIndex] || (row[fileIndex] || "").toString().trim()) {
      affected++;
    }

    updates.push({
      row:i + 2,
      updates:{
        "Code of Conduct Sent At":"",
        "Code of Conduct Accepted At":"",
        "Code of Conduct File ID Sent":"",
        "Updated At":now
      }
    });

    if (cohortId) {
      skipPendingWorkflowQueue_(
        ss,
        applicantId,
        "CODE_OF_CONDUCT",
        cohortId,
        reason || "Code of Conduct file changed before delivery."
      );
    }
  });

  batchUpdateRowsByFields_(applicantsSheet, updates);
  return affected;
}
function saveCodeOfConductFile(fileValue) {
  const admin = requireRole_("SUPER_ADMIN");
  const value = (fileValue || "").toString().trim();

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const schema = getInterviewSchemaFast_(ss);
    const previousFileId = (getSetting_("CODE_OF_CONDUCT_FILE_ID") || "").toString().trim();

    if (!value) {
      setSettingValue_("CODE_OF_CONDUCT_FILE_ID", "");
      const invalidated = previousFileId
        ? invalidateActiveCodeOfConductTracking_(
            ss,
            schema.applicantsSheet,
            "Code of Conduct file was cleared before delivery."
          )
        : 0;

      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        "",
        admin.email,
        "CODE_OF_CONDUCT_FILE_CLEARED",
        previousFileId,
        "",
        `${invalidated} active final-enrollment record(s) reset.`
      );

      return { success:true, fileId:"", fileName:"", invalidated };
    }

    const fileId = extractGoogleFileId_(value);
    if (!fileId) {
      throw new Error("Enter a valid Google Drive file URL or file ID for the Code of Conduct.");
    }

    let file;
    try {
      file = DriveApp.getFileById(fileId);
    } catch (err) {
      throw new Error(
        "The Code of Conduct file could not be opened. Confirm that the Apps Script account has access to it. " +
        (err && err.message ? err.message : err)
      );
    }

    try {
      const blob = file.getBlob();
      if (!blob || !blob.getBytes().length) throw new Error("The file is empty.");
    } catch (err) {
      throw new Error(
        "The selected Drive file cannot be attached to email. A PDF file is recommended. " +
        (err && err.message ? err.message : err)
      );
    }

    setSettingValue_("CODE_OF_CONDUCT_FILE_ID", fileId);

    const changed = previousFileId !== fileId;
    const replacement = Boolean(previousFileId && previousFileId !== fileId);
    const invalidated = changed
      ? invalidateActiveCodeOfConductTracking_(
          ss,
          schema.applicantsSheet,
          "Code of Conduct file was replaced; a new copy must be sent."
        )
      : 0;

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      replacement ? "CODE_OF_CONDUCT_FILE_REPLACED" : "CODE_OF_CONDUCT_FILE_SAVED",
      previousFileId,
      fileId,
      `${file.getName()}; ${invalidated} active final-enrollment record(s) reset.`
    );

    return { success:true, fileId, fileName:file.getName(), invalidated };
  } finally {
    lock.releaseLock();
  }
}

function splitPersonName_(fullName) {
  const parts = (fullName || "").toString().trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { firstName:"Student", lastName:"" };
  if (parts.length === 1) return { firstName:parts[0], lastName:"" };
  return { firstName:parts[0], lastName:parts.slice(1).join(" ") };
}

function csvEscape_(value) {
  const raw = value == null ? "" : String(value);
  const text = /^\s*[=+\-@]/.test(raw) || /^[\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}



function getApplicantAdmissionsGrade_(applicant) {
  if (!applicant) return "";
  return (
    normalizeEntryExamGrade_(applicant["Entry Exam Grade"]) ||
    normalizeEntryExamGrade_(applicant["Applied Grade"]) ||
    (applicant["Entry Exam Grade"] || applicant["Applied Grade"] || "").toString().trim()
  );
}

function getEnrollmentSeatTargetForGrade_(schema, gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return 0;

  const configured = getConfiguredGradeSettings_(grade);
  if (configured && Number(configured.enrollmentTarget) > 0) {
    return Number(configured.enrollmentTarget);
  }

  const draw = getActiveInterviewSelectionDrawForGrade_(
    schema.interviewSelectionDrawsSheet,
    grade
  );
  if (draw && Number(draw.enrollmentTarget) > 0) return Number(draw.enrollmentTarget);

  const cohorts = Object.values(getCohortMap_(schema.cohortsSheet));
  return cohorts
    .filter(cohort => cohort.active === "YES" && (normalizeEntryExamGrade_(cohort.grade) || cohort.grade) === grade)
    .reduce((sum, cohort) => sum + Math.max(0, Number(cohort.capacity) || 0), 0);
}

function getOccupiedEnrollmentSeatCountsByGrade_(applicantsSheet, excludeApplicantId) {
  const counts = {};
  const excludeId = (excludeApplicantId || "").toString().trim();
  if (!applicantsSheet) return counts;
  const lastRow = applicantsSheet.getLastRow();
  if (lastRow < 2) return counts;
  const h = getSheetHeaderMap_(applicantsSheet);
  const stageIndex = requireHeaderIndex_(h, "Current Stage");
  let rowNumbers = [];
  if (applicantRowsMemo_(applicantsSheet)) {
    readApplicantColumnText_(applicantsSheet, stageIndex, lastRow - 1).forEach((value, offset) => {
      const stage = normalizeWorkflowStage_(value);
      if (stage === STAGES.FINAL_DECISION || stage === STAGES.COMPLETED) rowNumbers.push(offset + 2);
    });
  } else {
    // A TextFinder search is much faster than reading the whole stage column.
    const stageRange = applicantsSheet.getRange(2, stageIndex + 1, lastRow - 1, 1);
    [STAGES.FINAL_DECISION, STAGES.COMPLETED].forEach(stage =>
      stageRange.createTextFinder(stage).matchEntireCell(true).matchCase(false).findAll().forEach(match => rowNumbers.push(match.getRow())));
    rowNumbers = [...new Set(rowNumbers)].sort((a, b) => a - b);
  }
  if (!rowNumbers.length) return counts;
  let runs = 0;
  rowNumbers.forEach((row, i) => { if (!i || row !== rowNumbers[i - 1] + 1) runs++; });
  // Preserve stage-first filtering and the existing sparse/dense thresholds.
  // Project only seat-count fields, including when fragmented rows need a full scan.
  const selected = rowNumbers.length / (lastRow - 1) < 0.35 && runs <= 80;
  const reader = getSheetProjectionReader_(applicantsSheet, [
    "Applicant ID", "Entry Exam Grade", "Applied Grade", "Enrollment Seat Status",
    "Current Stage", "Final Decision", "Interview Result"
  ], false, selected ? rowNumbers : null, {lastRow, maxRowsPerRun:lastRow - 1});

  rowNumbers.forEach((rowNumber, index) => {
    const offset = selected ? index : rowNumber - 2;
    const applicantId = (reader.valueAt("Applicant ID", offset) || "").toString().trim();
    if (!applicantId || (excludeId && applicantId === excludeId)) return;

    const grade =
      normalizeEntryExamGrade_(reader.valueAt("Entry Exam Grade", offset)) ||
      normalizeEntryExamGrade_(reader.valueAt("Applied Grade", offset));
    if (!grade) return;

    const seatStatus = normalizeUpper_(reader.valueAt("Enrollment Seat Status", offset));
    let occupies = seatStatus === ENROLLMENT_SEAT_STATUSES.OCCUPIED;
    if (seatStatus === ENROLLMENT_SEAT_STATUSES.WAITLISTED || seatStatus === ENROLLMENT_SEAT_STATUSES.RELEASED) {
      occupies = false;
    } else if (!seatStatus) {
      const stage = normalizeWorkflowStage_(reader.valueAt("Current Stage", offset));
      const finalDecision = normalizeUpper_(reader.valueAt("Final Decision", offset));
      const interviewResult = normalizeUpper_(reader.valueAt("Interview Result", offset));
      occupies =
        interviewResult === INTERVIEW_RESULTS.PASSED &&
        (stage === STAGES.FINAL_DECISION || stage === STAGES.COMPLETED) &&
        (finalDecision === FINAL_DECISIONS.PENDING_ENROLLMENT || finalDecision === FINAL_DECISIONS.ACCEPTED);
    }
    if (occupies) counts[grade] = (counts[grade] || 0) + 1;
  });
  return counts;
}

function countOccupiedEnrollmentSeatsByGrade_(applicantsSheet, gradeValue, excludeApplicantId) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return 0;
  const counts = getOccupiedEnrollmentSeatCountsByGrade_(applicantsSheet, excludeApplicantId);
  return Number(counts[grade] || 0);
}

function getNextWaitlistPosition_(sheet, waitlistType, gradeValue) {
  const type = normalizeUpper_(waitlistType);
  const grade = normalizeEntryExamGrade_(gradeValue) || (gradeValue || "").toString().trim();
  if (!sheet || sheet.getLastRow() < 2) return 1;

  const h = getSheetHeaderMap_(sheet);
  const typeIndex = requireHeaderIndex_(h, "Waitlist Type");
  const gradeIndex = requireHeaderIndex_(h, "Grade");
  const positionIndex = requireHeaderIndex_(h, "Position");
  const firstColumn=Math.min(typeIndex,gradeIndex,positionIndex),width=Math.max(typeIndex,gradeIndex,positionIndex)-firstColumn+1;
  const rows=sheet.getRange(2,firstColumn+1,sheet.getLastRow()-1,width).getValues();
  let maxPosition = 0;

  rows.forEach(row => {
    if (normalizeUpper_(row[typeIndex-firstColumn]) !== type) return;
    const rowGrade = normalizeEntryExamGrade_(row[gradeIndex-firstColumn]) || (row[gradeIndex-firstColumn] || "").toString().trim();
    if (rowGrade !== grade) return;
    maxPosition = Math.max(maxPosition, Number(row[positionIndex-firstColumn]) || 0);
  });
  return maxPosition + 1;
}

function findActiveWaitlistRecordRow_(sheet, applicantId, waitlistType) {
  if (!sheet || sheet.getLastRow() < 2) return null;
  const id = (applicantId || "").toString().trim();
  const type = normalizeUpper_(waitlistType);
  const h = getSheetHeaderMap_(sheet);
  const applicantIndex = requireHeaderIndex_(h, "Applicant ID");
  const typeIndex = requireHeaderIndex_(h, "Waitlist Type");
  const statusIndex = requireHeaderIndex_(h, "Status");
  const firstColumn=Math.min(applicantIndex,typeIndex,statusIndex),width=Math.max(applicantIndex,typeIndex,statusIndex)-firstColumn+1;
  const rows=sheet.getRange(2,firstColumn+1,sheet.getLastRow()-1,width).getValues();

  for (let i = rows.length - 1; i >= 0; i--) {
    if (
      (rows[i][applicantIndex-firstColumn] || "").toString().trim() === id &&
      normalizeUpper_(rows[i][typeIndex-firstColumn]) === type &&
      normalizeUpper_(rows[i][statusIndex-firstColumn]) === WAITLIST_STATUSES.ACTIVE
    ) {
      return i + 2;
    }
  }
  return null;
}

function addApplicantToWaitlist_(schema, applicantRow, applicant, waitlistType, gradeValue, position, sourceId, now) {
  const type = normalizeUpper_(waitlistType);
  const grade = normalizeEntryExamGrade_(gradeValue) || (gradeValue || "").toString().trim();
  const applicantId = (applicant["Applicant ID"] || "").toString().trim();
  const enteredAt = now || new Date();
  const waitlistPosition = Number(position) || getNextWaitlistPosition_(schema.waitingListSheet, type, grade);

  // Close any old active waitlist row of the same type before creating a new episode.
  const existingRow = findActiveWaitlistRecordRow_(schema.waitingListSheet, applicantId, type);
  if (existingRow) {
    updateRowFields_(schema.waitingListSheet, existingRow, {
      "Status": WAITLIST_STATUSES.EXITED,
      "Exited At": enteredAt,
      "Exit Reason": "Replaced by a newer waitlist record.",
      "Updated At": enteredAt
    });
  }

  const recordId = getNextSequenceId_(schema.waitingListSheet, "Waitlist Record ID", "WLT-");
  appendRecordByHeaders_(schema.waitingListSheet, {
    "Waitlist Record ID": recordId,
    "Applicant ID": applicantId,
    "Waitlist Type": type,
    "Grade": grade,
    "Position": waitlistPosition,
    "Source ID": sourceId || "",
    "Status": WAITLIST_STATUSES.ACTIVE,
    "Entered At": enteredAt,
    "Email Sent At": "",
    "Promoted At": "",
    "Exited At": "",
    "Exit Reason": "",
    "Updated At": enteredAt
  });

  updateRowFields_(schema.applicantsSheet, applicantRow, {
    "Waitlist Type": type,
    "Waitlist Status": WAITLIST_STATUSES.ACTIVE,
    "Waitlist Position": waitlistPosition,
    "Waitlist Source ID": sourceId || "",
    "Waitlist Entered At": enteredAt,
    "Waitlist Email Sent At": "",
    "Waitlist Promoted At": "",
    "Waitlist Exit At": "",
    "Waitlist Exit Reason": "",
    "Updated At": enteredAt
  });

  return { recordId, position: waitlistPosition, type, grade };
}

function clearApplicantCurrentWaitlistFields_(schema, applicantRow, now) {
  updateRowFields_(schema.applicantsSheet, applicantRow, {
    "Waitlist Type": "",
    "Waitlist Status": "",
    "Waitlist Position": "",
    "Waitlist Source ID": "",
    "Waitlist Entered At": "",
    "Waitlist Email Sent At": "",
    "Waitlist Promoted At": "",
    "Waitlist Exit At": "",
    "Waitlist Exit Reason": "",
    "Updated At": now || new Date()
  });
}

function markApplicantWaitlistPromoted_(schema, applicantRow, applicant, waitlistType, actorEmail, now) {
  const type = normalizeUpper_(waitlistType);
  const applicantId = (applicant["Applicant ID"] || "").toString().trim();
  const promotedAt = now || new Date();
  const recordRow = findActiveWaitlistRecordRow_(schema.waitingListSheet, applicantId, type);

  if (recordRow) {
    updateRowFields_(schema.waitingListSheet, recordRow, {
      "Status": WAITLIST_STATUSES.PROMOTED,
      "Promoted At": promotedAt,
      "Updated At": promotedAt
    });
  }

  updateRowFields_(schema.applicantsSheet, applicantRow, {
    "Waitlist Status": WAITLIST_STATUSES.PROMOTED,
    "Waitlist Promoted At": promotedAt,
    "Updated At": promotedAt
  });

  appendAuditLog_(
    requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.AUDIT_LOG),
    applicantId,
    actorEmail || "SYSTEM",
    `${type}_WAITLIST_PROMOTED`,
    WAITLIST_STATUSES.ACTIVE,
    WAITLIST_STATUSES.PROMOTED,
    `Promoted from ${type.toLowerCase()} waiting list.`
  );
}

function exitApplicantWaitlist_(schema, applicantRow, applicant, waitlistType, reason, actorEmail, now) {
  const type = normalizeUpper_(waitlistType);
  const applicantId = (applicant["Applicant ID"] || "").toString().trim();
  const exitedAt = now || new Date();
  const recordRow = findActiveWaitlistRecordRow_(schema.waitingListSheet, applicantId, type);

  if (recordRow) {
    updateRowFields_(schema.waitingListSheet, recordRow, {
      "Status": WAITLIST_STATUSES.EXITED,
      "Exited At": exitedAt,
      "Exit Reason": reason || "",
      "Updated At": exitedAt
    });
  }

  updateRowFields_(schema.applicantsSheet, applicantRow, {
    "Waitlist Status": WAITLIST_STATUSES.EXITED,
    "Waitlist Exit At": exitedAt,
    "Waitlist Exit Reason": reason || "",
    "Updated At": exitedAt
  });

  appendAuditLog_(
    requireSheet_(SpreadsheetApp.getActiveSpreadsheet(), SHEETS.AUDIT_LOG),
    applicantId,
    actorEmail || "SYSTEM",
    `${type}_WAITLIST_EXITED`,
    WAITLIST_STATUSES.ACTIVE,
    WAITLIST_STATUSES.EXITED,
    reason || "Removed from waiting list."
  );
}

function queueWaitlistEmailUnlocked_(ss, schema, applicantId, waitlistType, requestedBy, forceSend) {
  if (!forceSend && !isAutoWaitlistEmailEnabled_()) {
    return { queued:false, skipped:true, message:"Automatic waiting-list emails are disabled in Settings." };
  }
  const type = normalizeUpper_(waitlistType);
  const emailType = type === WAITLIST_TYPES.INTERVIEW ? "WAITLIST_INTERVIEW" : "WAITLIST_ENROLLMENT";
  const row = findApplicantRow_(schema.applicantsSheet, applicantId);
  if (!row) throw new Error(`Applicant ${applicantId} could not be found.`);

  const applicant = getRowObject_(schema.applicantsSheet, row);
  if (normalizeUpper_(applicant["Waitlist Status"]) !== WAITLIST_STATUSES.ACTIVE ||
      normalizeUpper_(applicant["Waitlist Type"]) !== type) {
    return { queued:false, skipped:true, message:"Applicant is not currently active on this waiting list." };
  }
  if (applicant["Waitlist Email Sent At"]) {
    return { queued:false, skipped:true, message:"Waiting-list email already sent." };
  }

  const sourceId = (applicant["Waitlist Source ID"] || "").toString().trim();
  const queueSheet = ensureEmailQueueSchema_(ss);
  const pending = getPendingEmailQueueKeyMap_(queueSheet);
  const key = `${applicantId}|${emailType}|${sourceId}`;
  if (pending[key]) {
    return { queued:false, skipped:true, message:"Waiting-list email already queued." };
  }

  appendEmailQueueRecords_(queueSheet, [{
    "Queue ID":makeEmailQueueId_(),
    "Applicant ID":applicantId,
    "Email Type":emailType,
    "Exam Group ID":sourceId,
    "Resend":"NO",
    "Requested By":requestedBy || "SYSTEM",
    "Requested At":new Date(),
    "Status":EMAIL_QUEUE_STATUSES.QUEUED,
    "Attempts":0,
    "Last Attempt At":"",
    "Sent At":"",
    "Error Message":""
  }]);

  return { queued:true, skipped:false };
}

function queueInterviewWaitlistEmailsForGrade(gradeValue) {
  const admin = requireRole_("ADMIN");
  const grade = validateActiveGrade_(gradeValue);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss,grade);
    const schema = getInterviewSchemaFast_(ss);
    const reserves = getActiveInterviewReserveRowsForGrade_(schema, grade);
    if (!reserves.length) throw new Error(`There are no active ${grade} Interview Waiting List applicants to email.`);
    const drawId = reserves[0].selectionDrawId || "";
    let queued = 0, skipped = 0;
    reserves.forEach(item => {
      const result = queueWaitlistEmailUnlocked_(ss, schema, item.applicantId, WAITLIST_TYPES.INTERVIEW, admin.email, true);
      if (result && result.queued) queued++; else skipped++;
    });
    if (queued) ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_WAITLIST_EMAILS_QUEUED", "", drawId, `${grade}; queued ${queued}; skipped ${skipped}.`);
    return { success:true, grade, drawId, queued, skipped, total:reserves.length };
  } finally { lock.releaseLock(); }
}

function queueCurrentWaitlistEmail(applicantId) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  if (!id) throw new Error("Applicant ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The email queue is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const schema = getInterviewSchemaFast_(ss);
    const row = findApplicantRow_(schema.applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");

    const applicant = getRowObject_(schema.applicantsSheet, row);
    const type = normalizeUpper_(applicant["Waitlist Type"]);
    const status = normalizeUpper_(applicant["Waitlist Status"]);
    if (!Object.values(WAITLIST_TYPES).includes(type) || status !== WAITLIST_STATUSES.ACTIVE) {
      throw new Error("Applicant is not currently active on a waiting list.");
    }

    const queued = queueWaitlistEmailUnlocked_(ss, schema, id, type, admin.email, true);
    if (queued && queued.queued) {
      ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);
    }

    return {
      success:true,
      applicantId:id,
      waitlistType:type,
      waitlistPosition:Number(applicant["Waitlist Position"]) || "",
      queued:Boolean(queued && queued.queued),
      skipped:Boolean(queued && queued.skipped),
      message:(queued && queued.message) || (queued && queued.queued ? "Waiting-list email queued." : "No email was queued.")
    };
  } finally {
    lock.releaseLock();
  }
}

function sendWaitlistEmailUnlocked_(ss, applicantId, waitlistType, actorEmail) {
  const schema = getInterviewSchemaFast_(ss);
  const type = normalizeUpper_(waitlistType);
  const row = findApplicantRow_(schema.applicantsSheet, applicantId);
  if (!row) throw new Error("Applicant could not be found.");

  const applicant = getRowObject_(schema.applicantsSheet, row);
  selectionFenceApplicants_(ss,[applicant]);
  if (
    normalizeUpper_(applicant["Waitlist Status"]) !== WAITLIST_STATUSES.ACTIVE ||
    normalizeUpper_(applicant["Waitlist Type"]) !== type
  ) {
    throw new Error("Applicant is no longer active on this waiting list.");
  }
  if (applicant["Waitlist Email Sent At"]) {
    throw new Error("Waiting-list email has already been sent.");
  }

  ensureInterviewEmailTemplates_(ss);
  const templateId =
    type === WAITLIST_TYPES.INTERVIEW
      ? "TPL-WAITLIST-INTERVIEW"
      : "TPL-WAITLIST-ENROLLMENT";
  const template = getEmailTemplate_(templateId);
  const recipient = normalizeEmail_(applicant["Email"]);
  if (!recipient) throw new Error("Applicant does not have an email address.");

  const grade = getApplicantAdmissionsGrade_(applicant);
  const variables = {
    name: applicant["Full Name"] || "",
    grade,
    gradeDari:formatAdmissionsGradeDari_(grade),
    waitlistPosition: applicant["Waitlist Position"] || ""
  };
  const renderedEmail = renderBilingualEmailTemplate_(template, variables);
  const subject = renderedEmail.subject;
  const htmlBody = renderedEmail.htmlBody;
  const logSheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
  const attempt = createEmailAttempt_(
    logSheet,
    applicantId,
    type === WAITLIST_TYPES.INTERVIEW ? "WAITLIST_INTERVIEW" : "WAITLIST_ENROLLMENT",
    template.templateId,
    recipient,
    subject,
    actorEmail || "SYSTEM",
    JSON.stringify(["WAITLIST",type,applicant["Waitlist Source ID"] || "",toTimestamp_(applicant["Waitlist Entered At"]),applicant["Waitlist Position"] || ""])
  );

  deliverEmailAttempt_(logSheet,attempt,recipient,subject,htmlToPlainText_(htmlBody),{htmlBody,name:getSetting_("SYSTEM_NAME") || "DD Classroom Admissions"});
  const now = attempt.reconciled ? new Date(attempt.sentAt) : new Date();
  updateRowFields_(schema.applicantsSheet, row, {
    "Waitlist Email Sent At":now,
    "Updated At":now
  });
  const waitlistRow = findActiveWaitlistRecordRow_(schema.waitingListSheet, applicantId, type);
  if (waitlistRow) {
    updateRowFields_(schema.waitingListSheet, waitlistRow, {
      "Email Sent At":now,
      "Updated At":now
    });
  }

  appendAuditLog_(
    requireSheet_(ss, SHEETS.AUDIT_LOG),
    applicantId,
    actorEmail || "SYSTEM",
    `${type}_WAITLIST_EMAIL_SENT`,
    "",
    recipient,
    `Waiting-list email sent to ${recipient}.`
  );
  return { success:true };
}

function getFinalEnrollmentTargetForGrade_(schema, gradeValue) {
  return getEnrollmentSeatTargetForGrade_(schema, gradeValue);
}

function countCompletedEnrollmentByGrade_(applicantsSheet, gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade || applicantsSheet.getLastRow() < 2) return 0;

  const h = getSheetHeaderMap_(applicantsSheet);
  const stageIndex = requireHeaderIndex_(h, "Current Stage");
  const gradeIndex = requireHeaderIndex_(h, "Entry Exam Grade");
  const firstColumn=Math.min(stageIndex,gradeIndex),width=Math.abs(stageIndex-gradeIndex)+1;
  const rows=applicantsSheet.getRange(2,firstColumn+1,applicantsSheet.getLastRow()-1,width).getValues();

  return rows.filter(row =>
    normalizeWorkflowStage_(row[stageIndex-firstColumn]) === STAGES.COMPLETED &&
    normalizeEntryExamGrade_(row[gradeIndex-firstColumn]) === grade
  ).length;
}

function promoteNextEnrollmentWaitlist(gradeValue) {
  const admin = requireRole_("ADMIN");
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade || !isActiveAdmissionsGrade_(grade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss,grade);
    const schema = getInterviewSchemaFast_(ss);
    const target = getEnrollmentSeatTargetForGrade_(schema, grade);
    if (!target) {
      throw new Error(`${grade} does not have an enrollment target. Finalize Interview Selection first.`);
    }

    const occupied = countOccupiedEnrollmentSeatsByGrade_(schema.applicantsSheet, grade);
    if (occupied >= target) {
      throw new Error(`${grade} is full (${occupied}/${target}). Release a seat before promoting someone from the Enrollment Waiting List.`);
    }

    if (schema.applicantsSheet.getLastRow() < 2) {
      throw new Error(`There are no ${grade} applicants on the Enrollment Waiting List.`);
    }

    const candidates = getEnrollmentWaitlistOrder_(schema, grade);

    if (!candidates.length) {
      throw new Error(`There are no active ${grade} applicants on the Enrollment Waiting List.`);
    }

    const selected = candidates[0];
    const applicant = getRowObject_(schema.applicantsSheet, selected.row);
    const now = new Date();
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    appendAuditLog_(
      auditSheet,
      selected.applicantId,
      admin.email,
      "ENROLLMENT_WAITLIST_PROMOTED",
      `WAITLIST #${selected.waitlistPosition}`,
      `${occupied + 1}/${target}`,
      `${grade}; promoted because an enrollment seat was available.`
    );

    const recordRow = findActiveWaitlistRecordRow_(
      schema.waitingListSheet,
      selected.applicantId,
      WAITLIST_TYPES.ENROLLMENT
    );
    if (recordRow) {
      updateRowFields_(schema.waitingListSheet, recordRow, {
        "Status":WAITLIST_STATUSES.PROMOTED,
        "Promoted At":now,
        "Updated At":now
      });
    }

    // The Applicants row decides who is promoted, so a retry picks this person again.
    writeApplicantAfterHistory_(auditSheet, selected.applicantId, admin.email, "ENROLLMENT_WAITLIST_PROMOTED", () =>
      updateRowFields_(schema.applicantsSheet, selected.row, {
        "Current Stage":STAGES.FINAL_DECISION,
        "Final Decision":FINAL_DECISIONS.PENDING_ENROLLMENT,
        "Enrollment Seat Status":ENROLLMENT_SEAT_STATUSES.OCCUPIED,
        "Enrollment Seat Occupied At":now,
        "Enrollment Seat Released At":"",
        "Enrollment Seat Release Reason":"",
        "Waitlist Status":WAITLIST_STATUSES.PROMOTED,
        "Waitlist Promoted At":now,
        "Updated At":now
      }));

    return {
      success:true,
      applicantId:selected.applicantId,
      fullName:selected.fullName,
      grade,
      waitlistPosition:selected.waitlistPosition,
      occupiedSeats:occupied + 1,
      enrollmentTarget:target
    };
  } finally {
    lock.releaseLock();
  }
}

// Gives every open seat in a grade to the waiting list, highest mark first.
function fillOpenEnrollmentSeats(gradeValue) {
  const admin = requireRole_("ADMIN");
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade || !isActiveAdmissionsGrade_(grade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("Final Enrollment is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss, grade);
    const schema = getInterviewSchemaFast_(ss);
    const target = getEnrollmentSeatTargetForGrade_(schema, grade);
    if (!target) throw new Error(`${grade} does not have an enrollment target.`);
    const occupied = countOccupiedEnrollmentSeatsByGrade_(schema.applicantsSheet, grade);
    const open = target - occupied;
    if (open < 1) throw new Error(`${grade} is full (${occupied}/${target}). Release a seat first.`);
    const ordered = getEnrollmentWaitlistOrder_(schema, grade);
    if (!ordered.length) throw new Error(`There are no active ${grade} applicants on the Enrollment Waiting List.`);

    const chosen = ordered.slice(0, open), left = ordered.slice(open);
    selectionFenceApplicants_(ss, chosen.map(item => item.applicantId));
    const now = new Date();
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    let auditSequence = getNextSequenceNumber_(auditSheet, "Audit ID", "AUD-");
    appendRecordsByHeaders_(auditSheet, chosen.map((item, index) => ({
      "Audit ID":`AUD-${String(auditSequence++).padStart(5, "0")}`, "Applicant ID":item.applicantId, "User Email":admin.email, "Action":"ENROLLMENT_WAITLIST_PROMOTED",
      "Previous Value":`RANK ${index + 1}`, "New Value":`${occupied + index + 1}/${target}`,
      "Details":`${grade}; seat filled by rank${item.score >= 0 ? " with mark " + item.score : ""}.`, "Timestamp":now
    })));

    const records = getActiveEnrollmentWaitlistRecordRows_(schema.waitingListSheet);
    batchUpdateRowsByFields_(schema.waitingListSheet, chosen.filter(item => records.has(item.applicantId)).map(item => ({
      row:records.get(item.applicantId),
      updates:{ "Status":WAITLIST_STATUSES.PROMOTED, "Promoted At":now, "Updated At":now }
    })));
    writeApplicantAfterHistory_(auditSheet, "", admin.email, "ENROLLMENT_WAITLIST_PROMOTED", () =>
      batchUpdateRowsByFields_(schema.applicantsSheet, chosen.map(item => ({ row:item.row, updates:{
        "Current Stage":STAGES.FINAL_DECISION,
        "Final Decision":FINAL_DECISIONS.PENDING_ENROLLMENT,
        "Enrollment Seat Status":ENROLLMENT_SEAT_STATUSES.OCCUPIED,
        "Enrollment Seat Occupied At":now,
        "Enrollment Seat Released At":"",
        "Enrollment Seat Release Reason":"",
        "Waitlist Status":WAITLIST_STATUSES.PROMOTED,
        "Waitlist Promoted At":now,
        "Updated At":now
      } }))));

    // Everyone still waiting now has no seat, so they get their rank and the email.
    renumberEnrollmentWaitlist_(schema, left, now);
    let emailsQueued = 0;
    left.forEach(item => {
      try {
        const queued = queueWaitlistEmailUnlocked_(ss, schema, item.applicantId, WAITLIST_TYPES.ENROLLMENT, admin.email);
        if (queued && queued.queued) emailsQueued++;
      } catch (err) {
        console.warn(`Could not queue Enrollment Waiting List email for ${item.applicantId}: ${err && err.message ? err.message : err}`);
      }
    });
    if (emailsQueued) ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS);

    return { success:true, grade, filled:chosen.length, left:left.length, emailsQueued, occupiedSeats:occupied + chosen.length, enrollmentTarget:target };
  } finally {
    lock.releaseLock();
  }
}

function releaseEnrollmentSeat(applicantId, requestValue) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  const request = requestValue || {};
  const releaseCategory = normalizeUpper_(request.releaseReason);
  const releaseReason = ENROLLMENT_RELEASE_REASONS[releaseCategory];
  const chosenOutcome = normalizeUpper_(request.outcome);
  const releaseTypeCode = releaseReason && releaseReason.outcome ? releaseReason.outcome : chosenOutcome;
  const releaseType = ENROLLMENT_RELEASE_TYPES[releaseTypeCode];
  const notes = (request.notes || "").toString().trim();
  const moodleAnswer = normalizeUpper_(request.moodleSuspended);
  if (!id) throw new Error("Applicant ID is required.");
  if (!releaseReason) throw new Error("Select why this student is leaving.");
  if (!releaseReason.outcome && chosenOutcome !== "SUSPENDED" && chosenOutcome !== "WITHDRAWN") throw new Error("Choose Suspended or Withdrawn.");
  if (notes.length < ENROLLMENT_RELEASE_NOTES_MIN) throw new Error(`Enter notes of at least ${ENROLLMENT_RELEASE_NOTES_MIN} characters explaining this decision.`);
  if (request.confirmed !== true) throw new Error("Confirm this release in both steps.");
  const reason = `${releaseReason.label} (${releaseType.label}): ${notes}`;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const schema = getInterviewSchemaFast_(ss);
    const row = findApplicantRow_(schema.applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");

    const applicant = getRowObject_(schema.applicantsSheet, row);
    const grade = getApplicantAdmissionsGrade_(applicant);
    if (!grade) throw new Error("Applicant does not have a valid admissions grade.");

    const seatStatus = normalizeUpper_(applicant["Enrollment Seat Status"]);
    const finalDecision = normalizeUpper_(applicant["Final Decision"]);
    const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
    const legacyOccupied =
      !seatStatus &&
      normalizeUpper_(applicant["Interview Result"]) === INTERVIEW_RESULTS.PASSED &&
      (finalDecision === FINAL_DECISIONS.PENDING_ENROLLMENT || finalDecision === FINAL_DECISIONS.ACCEPTED) &&
      (stage === STAGES.FINAL_DECISION || stage === STAGES.COMPLETED);

    if (seatStatus !== ENROLLMENT_SEAT_STATUSES.OCCUPIED && !legacyOccupied) {
      throw new Error("This applicant is not currently occupying an enrollment seat.");
    }

    const moodleExportedAt = applicant["Moodle Exported At"];
    if (moodleExportedAt && moodleAnswer !== "SUSPENDED" && moodleAnswer !== "PENDING") {
      throw new Error("Say whether this student's Moodle account has been suspended.");
    }
    const moodleStatus = moodleExportedAt ? moodleAnswer : "NOT_EXPORTED";
    ensureHeadersOnSheet_(schema.applicantsSheet, ["Enrollment Seat Release Type", "Enrollment Seat Release Category", "Enrollment Release Snapshot", "Moodle Suspension Status", "Withdrawal Email Sent At"]);
    const releaseSnapshot = {};
    ENROLLMENT_RELEASE_SNAPSHOT_FIELDS.forEach(field => { releaseSnapshot[field] = applicant[field] || ""; });

    const occupiedBefore = countOccupiedEnrollmentSeatsByGrade_(schema.applicantsSheet, grade);
    const target = getEnrollmentSeatTargetForGrade_(schema, grade);
    const cohortId = (applicant["Enrollment Cohort ID"] || "").toString().trim();
    if (cohortId) {
      skipPendingWorkflowQueue_(
        ss,
        id,
        "CODE_OF_CONDUCT",
        cohortId,
        "Enrollment seat was released before Code of Conduct delivery."
      );
    }

    const now = new Date();
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    // History first. The cleared cohort and Moodle details stay readable here.
    appendAuditLog_(
      auditSheet,
      id,
      admin.email,
      "ENROLLMENT_SEAT_RELEASED",
      target > 0 ? `${occupiedBefore}/${target}` : String(occupiedBefore),
      target > 0 ? `${Math.max(0, occupiedBefore - 1)}/${target}` : String(Math.max(0, occupiedBefore - 1)),
      [
        `${grade}; ${reason}`,
        `Previous stage: ${stage}`,
        `Previous cohort: ${applicant["Enrollment Cohort"] || ""} ${cohortId}`.trim(),
        `Moodle exported at: ${moodleExportedAt ? formatDateForWeb_(moodleExportedAt) : "Not exported"}`,
        `Moodle cohort: ${applicant["Moodle Exported Cohort ID"] || ""}`,
        `Moodle suspension: ${moodleStatus}`
      ].join("\n")
    );

    writeApplicantAfterHistory_(auditSheet, id, admin.email, "ENROLLMENT_SEAT_RELEASED", () =>
      updateRowFields_(schema.applicantsSheet, row, {
        "Current Stage":STAGES.FINAL_DECISION,
        "Final Decision":FINAL_DECISIONS.WITHDRAWN,
        "Enrollment Seat Status":ENROLLMENT_SEAT_STATUSES.RELEASED,
        "Enrollment Seat Released At":now,
        "Enrollment Seat Release Reason":reason,
        "Enrollment Seat Release Type":releaseTypeCode,
        "Enrollment Seat Release Category":releaseCategory,
        "Enrollment Release Snapshot":JSON.stringify(releaseSnapshot),
        "Moodle Suspension Status":moodleStatus,
        "Withdrawal Email Sent At":"",
        "Enrollment Cohort":"",
        "Enrollment Cohort ID":"",
        "Code of Conduct Sent At":"",
        "Code of Conduct Accepted At":"",
        "Code of Conduct File ID Sent":"",
        "Moodle Exported At":"",
        "Moodle Exported Cohort ID":"",
        "Enrollment Completed At":"",
        "Updated At":now
      }));

    return {
      success:true,
      applicantId:id,
      fullName:applicant["Full Name"] || "",
      grade,
      reason,
      occupiedSeats:Math.max(0, occupiedBefore - 1),
      enrollmentTarget:target,
      waitingListAvailable:getNextEnrollmentWaitlistApplicant_(schema, grade)
    };
  } finally {
    lock.releaseLock();
  }
}

const ENROLLMENT_RELEASE_TYPES = Object.freeze({
  WITHDRAWN: { label:"Withdrawn", statusText:"have been withdrawn from DD Classroom", statusTextDari:"از DD Classroom منفک شده‌اید" },
  SUSPENDED: { label:"Suspended", statusText:"have been suspended from DD Classroom", statusTextDari:"از DD Classroom به حالت تعلیق درآمده‌اید" },
  LEFT: { label:"Left", statusText:"have left DD Classroom", statusTextDari:"DD Classroom را ترک کرده‌اید" }
});

const ENROLLMENT_RELEASE_REASONS = Object.freeze({
  LEFT_BY_CHOICE: { label:"Student chose to leave", outcome:"LEFT" },
  PERFORMANCE: { label:"Dropped for poor performance", outcome:"WITHDRAWN" },
  CONDUCT: { label:"Code of Conduct violation", outcome:"" },
  OTHER: { label:"Other", outcome:"" }
});

const ENROLLMENT_RELEASE_NOTES_MIN = 10;

function sendWithdrawalEmail(applicantId, requestId) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  if (!id) throw new Error("Applicant ID is required.");
  if (!/^[A-Za-z0-9:_-]{8,128}$/.test(String(requestId || ""))) throw new Error("A stable email request ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("Final Enrollment is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[id]);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const emailLogSheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const row = findApplicantRow_(applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");
    const applicant = getRowObject_(applicantsSheet, row);

    if (normalizeUpper_(applicant["Enrollment Seat Status"]) !== ENROLLMENT_SEAT_STATUSES.RELEASED) {
      throw new Error("This applicant's enrollment seat has not been released.");
    }
    const releaseType = ENROLLMENT_RELEASE_TYPES[normalizeUpper_(applicant["Enrollment Seat Release Type"])];
    if (!releaseType) throw new Error("This release has no recorded reason type, so no email can be sent.");
    if (applicant["Withdrawal Email Sent At"]) throw new Error("This email was already sent.");

    const recipientEmail = normalizeEmail_(applicant["Email"]);
    if (!recipientEmail) throw new Error("Applicant email address is missing.");

    const template = getEmailTemplate_("TPL-WITHDRAWAL");
    const renderedEmail = renderBilingualEmailTemplate_(template, {
      name: applicant["Full Name"] || "",
      applicantId: id,
      statusText: releaseType.statusText,
      statusTextDari: releaseType.statusTextDari
    });
    const systemName = getSetting_("SYSTEM_NAME") || "DD Classroom Admissions";
    const emailAttempt = createEmailAttempt_(emailLogSheet, id, "WITHDRAWAL", template.templateId, recipientEmail, renderedEmail.subject, admin.email,
      JSON.stringify(["WITHDRAWAL", String(applicant["Enrollment Seat Released At"] || ""), requestId]));

    try {deliverEmailAttempt_(emailLogSheet,emailAttempt,recipientEmail,renderedEmail.subject,renderedEmail.plainBody,{htmlBody:renderedEmail.htmlBody,name:systemName});}
    catch(err) {appendAuditLog_(auditSheet,id,admin.email,"WITHDRAWAL_EMAIL_FAILED","",EMAIL_STATUSES.FAILED,err.message);throw err;}

    const now = new Date();
    if (!emailAttempt.reconciled) appendAuditLog_(auditSheet, id, admin.email, "WITHDRAWAL_EMAIL_SENT", "", emailAttempt.emailId, releaseType.label);
    updateRowFields_(applicantsSheet, row, { "Withdrawal Email Sent At":now, "Updated At":now });
    return { success:true, applicantId:id, recipientEmail };
  } finally {
    lock.releaseLock();
  }
}

function markMoodleAccountSuspended(applicantId) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  if (!id) throw new Error("Applicant ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("Final Enrollment is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[id]);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const row = findApplicantRow_(applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");
    const applicant = getRowObject_(applicantsSheet, row);
    if (normalizeUpper_(applicant["Moodle Suspension Status"]) !== "PENDING") throw new Error("This applicant has no Moodle suspension pending.");

    appendAuditLog_(auditSheet, id, admin.email, "MOODLE_ACCOUNT_SUSPENDED", "PENDING", "SUSPENDED", "Moodle account suspended by hand.");
    writeApplicantAfterHistory_(auditSheet, id, admin.email, "MOODLE_ACCOUNT_SUSPENDED", () =>
      updateRowFields_(applicantsSheet, row, { "Moodle Suspension Status":"SUSPENDED", "Updated At":new Date() }));
    return { success:true, applicantId:id };
  } finally {
    lock.releaseLock();
  }
}

const ENROLLMENT_RELEASE_SNAPSHOT_FIELDS = Object.freeze(["Current Stage", "Final Decision", "Enrollment Cohort", "Enrollment Cohort ID", "Code of Conduct Sent At", "Code of Conduct Accepted At", "Code of Conduct File ID Sent", "Moodle Exported At", "Moodle Exported Cohort ID", "Enrollment Completed At"]);

function reinstateSuspendedStudent(applicantId, reasonValue) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  const reason = (reasonValue || "").toString().trim();
  if (!id) throw new Error("Applicant ID is required.");
  if (reason.length < ENROLLMENT_RELEASE_NOTES_MIN) throw new Error(`Enter a reason of at least ${ENROLLMENT_RELEASE_NOTES_MIN} characters.`);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("Final Enrollment is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[id]);
    const schema = getInterviewSchemaFast_(ss);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const row = findApplicantRow_(schema.applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");
    const applicant = getRowObject_(schema.applicantsSheet, row);

    if (normalizeUpper_(applicant["Enrollment Seat Status"]) !== ENROLLMENT_SEAT_STATUSES.RELEASED ||
        normalizeUpper_(applicant["Enrollment Seat Release Type"]) !== "SUSPENDED") {
      throw new Error("Only a suspended student can be reinstated.");
    }
    let saved = null;
    try { saved = JSON.parse(applicant["Enrollment Release Snapshot"] || "null"); } catch (_) {}
    if (!saved) throw new Error("This release has no saved details, so it cannot be reinstated automatically.");

    const grade = getApplicantAdmissionsGrade_(applicant);
    if (!grade) throw new Error("Applicant does not have a valid admissions grade.");
    const occupied = countOccupiedEnrollmentSeatsByGrade_(schema.applicantsSheet, grade);
    const target = getEnrollmentSeatTargetForGrade_(schema, grade);
    if (target > 0 && occupied >= target) throw new Error(`No seat is free in ${grade} (${occupied}/${target}). Free a seat first.`);

    const now = new Date();
    const updates = {
      "Enrollment Seat Status":ENROLLMENT_SEAT_STATUSES.OCCUPIED,
      "Enrollment Seat Released At":"",
      "Enrollment Seat Release Reason":"",
      "Enrollment Seat Release Type":"",
      "Enrollment Seat Release Category":"",
      "Moodle Suspension Status":"",
      "Withdrawal Email Sent At":"",
      "Enrollment Release Snapshot":"",
      "Updated At":now
    };
    ENROLLMENT_RELEASE_SNAPSHOT_FIELDS.forEach(field => {
      const value = saved[field];
      updates[field] = value && / At$/.test(field) ? new Date(value) : (value || "");
    });

    const moodleWasExported = Boolean(saved["Moodle Exported At"]);
    appendAuditLog_(auditSheet, id, admin.email, "ENROLLMENT_SEAT_REINSTATED", ENROLLMENT_SEAT_STATUSES.RELEASED, ENROLLMENT_SEAT_STATUSES.OCCUPIED,
      [`${grade}; Reason: ${reason}`, `Seats: ${occupied + 1}${target > 0 ? "/" + target : ""}`, `Restored stage: ${saved["Current Stage"] || ""}`, `Restored cohort: ${saved["Enrollment Cohort"] || ""}`, moodleWasExported ? "Moodle account must be unsuspended by hand." : ""].filter(Boolean).join("\n"));

    writeApplicantAfterHistory_(auditSheet, id, admin.email, "ENROLLMENT_SEAT_REINSTATED", () =>
      updateRowFields_(schema.applicantsSheet, row, updates));

    return { success:true, applicantId:id, fullName:applicant["Full Name"] || "", occupiedSeats:occupied + 1, enrollmentTarget:target, moodleWasExported };
  } finally {
    lock.releaseLock();
  }
}

function getNextEnrollmentWaitlistApplicant_(schema, gradeValue) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade || schema.applicantsSheet.getLastRow() < 2) return null;

  // Enrollment waitlist records are Final Decision cases. Read that stage only
  // instead of projecting waitlist fields across every applicant row.
  const slice = getApplicantRowsForStages_(schema.applicantsSheet, [STAGES.FINAL_DECISION]);
  if (!slice.rows.length) return null;
  const h = slice.headerInfo;
  const idx = name => requireHeaderIndex_(h, name);
  const list = slice.rows.map(entry => {
    const row = entry.values;
    return {
      applicantId:(row[idx("Applicant ID")] || "").toString().trim(),
      fullName:row[idx("Full Name")] || "",
      grade:normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) || normalizeEntryExamGrade_(row[idx("Applied Grade")]),
      type:normalizeUpper_(row[idx("Waitlist Type")]),
      status:normalizeUpper_(row[idx("Waitlist Status")]),
      position:Number(row[idx("Waitlist Position")]) || Number.MAX_SAFE_INTEGER,
      finalDecision:normalizeUpper_(row[idx("Final Decision")])
    };
  }).filter(item =>
    item.applicantId &&
    item.grade === grade &&
    item.type === WAITLIST_TYPES.ENROLLMENT &&
    item.status === WAITLIST_STATUSES.ACTIVE &&
    item.finalDecision === FINAL_DECISIONS.WAITLISTED
  ).sort((a,b) => a.position - b.position || a.applicantId.localeCompare(b.applicantId));
  return list.length ? list[0] : null;
}

function completeFinalEnrollment(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one applicant.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,applicantIds);
    const schema = getInterviewSchemaFast_(ss);
    const cohorts = getCohortMap_(schema.cohortsSheet);
    const currentConductFileId = (getSetting_("CODE_OF_CONDUCT_FILE_ID") || "").toString().trim();
    const prepared = [];
    const recovering = [];
    const selectedByGrade = {};

    // Validate the entire batch before changing a single applicant.
    ids.forEach(id => {
      const row = findApplicantRow_(schema.applicantsSheet, id);
      if (!row) throw new Error(`Applicant ${id} could not be found.`);

      const a = getRowObject_(schema.applicantsSheet, row);
      // Already completed by a run that stopped before its history was saved; checked against the history below.
      if (
        normalizeWorkflowStage_(a["Current Stage"]) === STAGES.COMPLETED &&
        normalizeUpper_(a["Final Decision"]) === FINAL_DECISIONS.ACCEPTED &&
        normalizeUpper_(a["Interview Result"]) === INTERVIEW_RESULTS.PASSED
      ) {
        recovering.push({ id, row, applicant:a });
        return;
      }
      if (
        normalizeWorkflowStage_(a["Current Stage"]) !== STAGES.FINAL_DECISION ||
        normalizeUpper_(a["Interview Result"]) !== INTERVIEW_RESULTS.PASSED
      ) {
        throw new Error(`${id} is not ready for enrollment completion.`);
      }
      if (
        normalizeUpper_(a["Final Decision"]) === FINAL_DECISIONS.WAITLISTED ||
        normalizeUpper_(a["Enrollment Seat Status"]) === ENROLLMENT_SEAT_STATUSES.WAITLISTED
      ) {
        throw new Error(`${id} is on the Enrollment Waiting List and must be promoted before enrollment completion.`);
      }
      if (
        normalizeUpper_(a["Final Decision"]) !== FINAL_DECISIONS.PENDING_ENROLLMENT &&
        normalizeUpper_(a["Enrollment Seat Status"]) !== ENROLLMENT_SEAT_STATUSES.OCCUPIED
      ) {
        throw new Error(`${id} is not currently occupying an enrollment seat.`);
      }

      const cohortId = (a["Enrollment Cohort ID"] || "").toString().trim();
      if (!cohortId) throw new Error(`${id} must be assigned to a cohort first.`);
      const cohort = cohorts[cohortId];
      if (!cohort) throw new Error(`${id} is assigned to an enrollment cohort that no longer exists.`);

      const grade =
        normalizeEntryExamGrade_(a["Entry Exam Grade"]) ||
        normalizeEntryExamGrade_(a["Applied Grade"]);
      if (!grade) throw new Error(`${id} does not have a valid Entry Exam grade.`);

      const cohortGrade = normalizeEntryExamGrade_(cohort.grade) || cohort.grade;
      if (cohortGrade && grade.toLowerCase() !== cohortGrade.toLowerCase()) {
        throw new Error(`${id}'s cohort grade no longer matches the applicant grade.`);
      }

      if (!a["Code of Conduct Sent At"]) {
        throw new Error(`${id} must receive the Code of Conduct before enrollment is completed.`);
      }
      const conductFileSent = (a["Code of Conduct File ID Sent"] || "").toString().trim();
      if (currentConductFileId && conductFileSent && conductFileSent !== currentConductFileId) {
        throw new Error(`${id} must receive the current Code of Conduct file before enrollment is completed.`);
      }

      const exportedCohortId = (a["Moodle Exported Cohort ID"] || "").toString().trim();
      if (exportedCohortId && exportedCohortId !== cohortId) {
        throw new Error(`${id} was exported to Moodle for a different cohort. Export the applicant again for ${cohort.cohortName}.`);
      }

      prepared.push({ id, row, applicant:a, grade, cohortId });
      selectedByGrade[grade] = (selectedByGrade[grade] || 0) + 1;
    });

    // Only applicants with no completion history are recovered; a recorded one is refused as before.
    if (recovering.length) {
      const history = getHistoryRowsForApplicants_(requireSheet_(ss, SHEETS.AUDIT_LOG), recovering.map(item => item.id));
      recovering.forEach(item => {
        if ((history.get(item.id) || []).some(record => normalizeUpper_(record["Action"]) === "FINAL_ENROLLMENT_COMPLETED")) {
          throw new Error(`${item.id} is not ready for enrollment completion.`);
        }
      });
    }

    // Enforce the seat target from the finalized Interview Selection draw.
    Object.keys(selectedByGrade).forEach(grade => {
      const target = getFinalEnrollmentTargetForGrade_(schema, grade);
      if (!target) return; // Legacy/manual intakes without a finalized draw.
      const completed = countCompletedEnrollmentByGrade_(schema.applicantsSheet, grade);
      const requested = selectedByGrade[grade];
      if (completed + requested > target) {
        const remaining = Math.max(0, target - completed);
        throw new Error(
          `${grade} has an enrollment target of ${target}. ${completed} applicant(s) are already enrolled, so only ${remaining} additional seat(s) remain. Additional Interview PASS applicants should remain on the Enrollment Waiting List until a seat is released and they are promoted.`
        );
      }
    });

    const now = new Date();
    if (prepared.length) batchUpdateRowsByFields_(
      schema.applicantsSheet,
      prepared.map(item => ({
        row:item.row,
        updates:{
          "Current Stage":STAGES.COMPLETED,
          "Final Decision":FINAL_DECISIONS.ACCEPTED,
          "Enrollment Completed At":now,
          "Updated At":now
        }
      }))
    );

    // One history write for the whole batch, so it is saved for all of them or none.
    const historyEntry = (item, note) => ({
      applicantId:item.id,
      userEmail:admin.email,
      action:"FINAL_ENROLLMENT_COMPLETED",
      previousValue:STAGES.FINAL_DECISION,
      newValue:STAGES.COMPLETED,
      details:`Final enrollment completed; cohort ${(item.applicant["Enrollment Cohort"] || "").toString()}.${note}`
    });
    const entries = prepared.map(item => historyEntry(item, ""))
      .concat(recovering.map(item => historyEntry(item, " History recorded on a retry after an interrupted run.")));
    try {
      appendAuditLogsBatch_(requireSheet_(ss, SHEETS.AUDIT_LOG), entries);
    } catch (err) {
      throw new Error(`Enrollment was saved for ${entries.length} applicant(s), but the history could not be recorded (${err && err.message ? err.message : err}). Keep the same applicants selected and mark them enrolled again to record it.`);
    }

    return { success:true, count:entries.length };
  } finally {
    lock.releaseLock();
  }
}

function sendAcceptanceEmail(applicantId, requestId) {
  const admin = requireRole_("ADMIN");
  if (!/^[A-Za-z0-9:_-]{8,128}$/.test(String(requestId || ""))) throw new Error("A stable email request ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The applicant is currently being updated. Please try again.");
  }

  try {
    return sendAcceptanceEmailUnlocked_(SpreadsheetApp.getActiveSpreadsheet(), applicantId, admin.email, requestId);
  } finally {
    lock.releaseLock();
  }
}


function sendAcceptanceEmailUnlocked_(ss, applicantId, actorEmail, requestId) {
  selectionFenceApplicants_(ss,[applicantId]);
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  const emailLogSheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
  const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);

  const applicantRow = findApplicantRow_(applicantsSheet, applicantId);
  if (!applicantRow) throw new Error("Applicant was not found.");
  const applicant = getRowObject_(applicantsSheet, applicantRow);

  if (!isAcceptanceEmailEligible_(applicant)) {
    throw new Error("The Acceptance Email can only be sent after enrollment is completed.");
  }

  if (acceptanceEmailAlreadySent_(emailLogSheet, applicantId, requestId)) {
    throw new Error("The Acceptance Email was already sent to this student.");
  }

  const recipientEmail = normalizeEmail_(applicant["Email"]);
  if (!recipientEmail) throw new Error("Applicant email address is missing.");

  const template = getEmailTemplate_("TPL-ACCEPTANCE");
  const renderedEmail = renderBilingualEmailTemplate_(template, {
    name: applicant["Full Name"] || "",
    applicantId: applicant["Applicant ID"] || "",
    cohortName: applicant["Enrollment Cohort"] || ""
  });
  const systemName = getSetting_("SYSTEM_NAME") || "DD Classroom Admissions";

  const emailAttempt = createEmailAttempt_(
    emailLogSheet,
    applicantId,
    "ACCEPTANCE",
    template.templateId,
    recipientEmail,
    renderedEmail.subject,
    actorEmail,
    JSON.stringify(["ACCEPTANCE",applicantId,requestId])
  );

  try {deliverEmailAttempt_(emailLogSheet,emailAttempt,recipientEmail,renderedEmail.subject,renderedEmail.plainBody,{htmlBody:renderedEmail.htmlBody,name:systemName});}
  catch(err) {appendAuditLog_(auditSheet,applicantId,actorEmail,"ACCEPTANCE_EMAIL_FAILED","",EMAIL_STATUSES.FAILED,err.message);throw err;}

  if (!emailAttempt.reconciled) {
    appendAuditLog_(auditSheet, applicantId, actorEmail, "ACCEPTANCE_EMAIL_SENT", "", emailAttempt.emailId, "");
  }

  return { success: true, applicantId, recipientEmail };
}


function isAcceptanceEmailEligible_(applicant) {
  return normalizeWorkflowStage_(applicant["Current Stage"]) === STAGES.COMPLETED &&
    normalizeUpper_(applicant["Final Decision"]) === FINAL_DECISIONS.ACCEPTED;
}


function acceptanceEmailAlreadySent_(emailLogSheet, applicantId, requestId) {
  return getHistoryRowsForApplicant_(emailLogSheet, applicantId).some(record =>
    normalizeUpper_(record["Email Type"]) === "ACCEPTANCE" &&
    normalizeUpper_(record["Status"]) === EMAIL_STATUSES.SUCCESS &&
    !record["Reconciled At"] &&
    ineligibleEmailRequestId_(record["Delivery Key"]) !== requestId
  );
}


function queueAcceptanceEmails(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one student.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,ids);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const emailLogSheet = requireSheet_(ss, SHEETS.EMAIL_LOG);
    const queue = ensureEmailQueueSchema_(ss);
    const pending = getPendingEmailQueueKeyMap_(queue);
    const rows = [], queued = [], skipped = [], failed = [];

    ids.forEach(id => {
      try {
        const row = findApplicantRow_(applicantsSheet, id);
        if (!row) throw new Error("Applicant could not be found.");
        const a = getRowObject_(applicantsSheet, row);
        if (!isAcceptanceEmailEligible_(a)) throw new Error("The Acceptance Email can only be sent after enrollment is completed.");
        if (acceptanceEmailAlreadySent_(emailLogSheet, id, "")) {
          skipped.push({ applicantId:id, message:"Acceptance Email already sent." });
          return;
        }

        const cohortId = (a["Enrollment Cohort ID"] || "").toString().trim();
        const key = id + "|ACCEPTANCE|" + cohortId;
        if (pending[key]) {
          skipped.push({ applicantId:id, message:"Acceptance Email already queued." });
          return;
        }

        rows.push({
          "Queue ID":makeEmailQueueId_(),
          "Applicant ID":id,
          "Email Type":"ACCEPTANCE",
          "Exam Group ID":cohortId,
          "Resend":"NO",
          "Requested By":admin.email,
          "Requested At":new Date(),
          "Status":EMAIL_QUEUE_STATUSES.QUEUED,
          "Attempts":0,
          "Last Attempt At":"",
          "Sent At":"",
          "Error Message":""
        });
        queued.push(id);
        pending[key] = true;
      } catch (err) {
        failed.push({ applicantId:id, message:err.message || String(err) });
      }
    });

    if (rows.length) appendEmailQueueRecords_(queue, rows);
    const workerScheduled = rows.length
      ? ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS)
      : false;

    return { success:failed.length === 0, queued, skipped, failed, workerScheduled };
  } finally {
    lock.releaseLock();
  }
}


function attachAcceptanceEmailStatus_(applicants) {
  const byId = {};
  applicants.forEach(item => { if (item.currentStage === STAGES.COMPLETED) byId[item.applicantId] = item; });
  if (!Object.keys(byId).length) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const queueStatus = getWorkflowEmailQueueSummary_(ss, "ACCEPTANCE").applicantStatus;
  Object.values(byId).forEach(item => { item.acceptanceQueueStatus = queueStatus[item.applicantId + "|" + item.enrollmentCohortId] || ""; });
  const sheet = ss.getSheetByName(SHEETS.EMAIL_LOG);
  if (!sheet || sheet.getLastRow() < 2) return;
  const reader = getSheetProjectionReader_(sheet, ["Applicant ID", "Email Type", "Status", "Sent At"]);
  for (let offset = 0; offset < reader.count; offset++) {
    if (normalizeUpper_(reader.valueAt("Email Type", offset)) !== "ACCEPTANCE") continue;
    const item = byId[(reader.valueAt("Applicant ID", offset) || "").toString().trim()];
    if (item && normalizeUpper_(reader.valueAt("Status", offset)) === EMAIL_STATUSES.SUCCESS) item.acceptanceEmailSentAt = formatDateForWeb_(reader.valueAt("Sent At", offset));
  }
}

function skipPendingWorkflowQueueForGroup_(ss, emailType, groupId, reason) {
  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const h = getSheetHeaderMap_(sheet);
  const lastRow = sheet.getLastRow();
  const rows = sheet.getRange(2, 1, lastRow - 1, h.headers.length).getDisplayValues();
  const ti = requireHeaderIndex_(h, "Email Type");
  const gi = requireHeaderIndex_(h, "Exam Group ID");
  const si = requireHeaderIndex_(h, "Status");
  const ei = requireHeaderIndex_(h, "Error Message");
  const targetType = normalizeUpper_(emailType);
  const targetGroup = (groupId || "").toString().trim();
  const toColumnLetter = columnNumber => {
    let n = columnNumber;
    let letters = "";
    while (n > 0) {
      const remainder = (n - 1) % 26;
      letters = String.fromCharCode(65 + remainder) + letters;
      n = Math.floor((n - 1) / 26);
    }
    return letters;
  };
  const statusColumn = toColumnLetter(si + 1);
  const errorColumn = toColumnLetter(ei + 1);
  const statusCells = [];
  const errorCells = [];
  rows.forEach((row, index) => {
    if (normalizeUpper_(row[ti]) !== targetType) return;
    if ((row[gi] || "").toString().trim() !== targetGroup) return;
    const status = normalizeUpper_(row[si]);
    if (status !== EMAIL_QUEUE_STATUSES.QUEUED && status !== EMAIL_QUEUE_STATUSES.PROCESSING) return;
    const sheetRow = index + 2;
    statusCells.push(statusColumn + sheetRow);
    errorCells.push(errorColumn + sheetRow);
  });
  if (!statusCells.length) return 0;
  sheet.getRangeList(statusCells).setValue(EMAIL_QUEUE_STATUSES.SKIPPED);
  sheet.getRangeList(errorCells).setValue(reason || "Workflow changed before delivery.");
  return statusCells.length;
}

function skipPendingWorkflowQueue_(ss, applicantId, emailType, groupId, reason) {
  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow()-1, h.headers.length).getDisplayValues();
  const ai = requireHeaderIndex_(h, "Applicant ID"), ti = requireHeaderIndex_(h, "Email Type"), gi = requireHeaderIndex_(h, "Exam Group ID"), si = requireHeaderIndex_(h, "Status");
  let count = 0;
  rows.forEach((row, i) => {
    if ((row[ai] || "").toString().trim() !== applicantId) return;
    if (normalizeUpper_(row[ti]) !== normalizeUpper_(emailType)) return;
    if ((row[gi] || "").toString().trim() !== groupId) return;
    const status = normalizeUpper_(row[si]);
    if (status !== EMAIL_QUEUE_STATUSES.QUEUED && status !== EMAIL_QUEUE_STATUSES.PROCESSING) return;
    updateEmailQueueRow_(sheet, i+2, { "Status":EMAIL_QUEUE_STATUSES.SKIPPED, "Error Message":reason || "Workflow changed before delivery." });
    count++;
  });
  return count;
}
