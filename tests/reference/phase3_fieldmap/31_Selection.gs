

function getInterviewSelectionDraws_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const idx = name => requireHeaderIndex_(h, name);

  const chronological = rows
    .filter(row => (row[idx("Draw ID")] || "").toString().trim())
    .map((row, sourceIndex) => ({
      drawId: (row[idx("Draw ID")] || "").toString().trim(),
      drawSeed: (row[idx("Draw Seed")] || "").toString().trim(),
      grade: normalizeEntryExamGrade_(row[idx("Grade")]) || (row[idx("Grade")] || "").toString().trim(),
      round: Number(row[idx("Round")]) || 0,
      enrollmentTarget: Number(row[idx("Enrollment Target")]) || 0,
      occupiedSeatsAtDraw: Number(row[idx("Occupied Seats At Draw")]) || 0,
      remainingSeatsAtDraw: Number(row[idx("Remaining Seats At Draw")]) || 0,
      directPercent: Number(row[idx("Direct Percent")]) || 0,
      lotteryOverbookPercent: Number(row[idx("Lottery Overbook Percent")]) || 0,
      ruleVersion: (row[idx("Selection Rule Version")] || "").toString().trim() || "SEAT_OVERBOOK_V1",
      interviewInviteBufferPercent: Number(row[idx("Interview Invite Buffer Percent")]) || 0,
      interviewInviteTarget: Number(row[idx("Interview Invite Target")]) || 0,
      totalInvitePercent: Number(row[idx("Total Invite Percent")]) || 0,
      eligibleCount: Number(row[idx("Eligible Count")]) || 0,
      directCount: Number(row[idx("Direct Count")]) || 0,
      lotterySelectedCount: Number(row[idx("Lottery Selected Count")]) || 0,
      reserveCount: Number(row[idx("Reserve Count")]) || 0,
      status: normalizeUpper_(row[idx("Status")]) || "",
      createdBy: normalizeEmail_(row[idx("Created By")]),
      createdAt: formatDateForWeb_(row[idx("Created At")]),
      finalizedAt: formatDateForWeb_(row[idx("Finalized At")]),
      resetBy: normalizeEmail_(row[idx("Reset By")]),
      resetAt: formatDateForWeb_(row[idx("Reset At")]),
      notes: (row[idx("Notes")] || "").toString().trim(),
      sourceIndex
    }));

  const roundCounters = {};
  chronological.forEach(draw => {
    roundCounters[draw.grade] = (roundCounters[draw.grade] || 0) + 1;
    if (!draw.round) draw.round = roundCounters[draw.grade];
  });

  return chronological.reverse();
}

function getActiveInterviewSelectionDrawForGrade_(sheet, grade) {
  const normalizedGrade = normalizeEntryExamGrade_(grade);
  return getInterviewSelectionDraws_(sheet).find(draw =>
    draw.grade === normalizedGrade && draw.status === "FINALIZED"
  ) || null;
}

function getNextInterviewSelectionRound_(sheet, gradeValue, verifiedDraws) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  const gradeDraws = (verifiedDraws || getInterviewSelectionDraws_(sheet)).filter(draw => draw.grade === grade);
  if (!gradeDraws.length) return 1;
  return Math.max(...gradeDraws.map(draw => Number(draw.round || 0)), gradeDraws.length) + 1;
}

function getActiveInterviewReserveRowsForGrade_(schema, gradeValue, candidateRows) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return [];
  return (candidateRows || getInterviewSelectionApplicantRows_(schema, grade))
    .filter(item =>
      item.selectionStatus === INTERVIEW_SELECTION_STATUSES.RESERVE &&
      item.currentStage === STAGES.INTERVIEW_SELECTION &&
      item.waitlistType === WAITLIST_TYPES.INTERVIEW &&
      item.waitlistStatus === WAITLIST_STATUSES.ACTIVE
    )
    .sort((a, b) => {
      const drawCompare = String(a.selectionDrawId || "").localeCompare(String(b.selectionDrawId || ""));
      if (drawCompare) return drawCompare;
      return Number(a.waitlistPosition || a.lotteryOrder || Number.MAX_SAFE_INTEGER) -
        Number(b.waitlistPosition || b.lotteryOrder || Number.MAX_SAFE_INTEGER);
    });
}

function getUnresolvedInterviewCandidatesForGrade_(schema, gradeValue, candidateRows) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return [];
  return (candidateRows || getInterviewSelectionApplicantRows_(schema, grade))
    .filter(item =>
      item.currentStage === STAGES.INTERVIEW &&
      Boolean(item.selectionDrawId)
    );
}

function getActiveEnrollmentWaitlistRowsForGrade_(schema, gradeValue, candidateRows) {
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade) return [];
  return (candidateRows || getInterviewSelectionApplicantRows_(schema, grade))
    .filter(item =>
      item.currentStage === STAGES.FINAL_DECISION &&
      item.waitlistType === WAITLIST_TYPES.ENROLLMENT &&
      item.waitlistStatus === WAITLIST_STATUSES.ACTIVE
    );
}

function interviewSelectionRandomKey_(drawSeed, applicantId) {
  const source = `${drawSeed}|${applicantId}`;
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    source,
    Utilities.Charset.UTF_8
  );
  return digest
    .map(byte => ((byte + 256) % 256).toString(16).padStart(2, "0"))
    .join("");
}

function getInterviewSelectionApplicantRows_(schema, gradeFilter) {
  const grade = normalizeEntryExamGrade_(gradeFilter);
  const applicantsSheet = schema.applicantsSheet;
  const examResults = getLatestExamResultMap_(schema.examResultsSheet);
  if (applicantsSheet.getLastRow() < 2) return [];

  // Interview Selection only needs applicants still in Entry Exam (for the
  // deferred count) or applicants who have already passed Entry Exam. Avoid
  // loading full rows for thousands of unrelated Pre-Applications/failures.
  const slice = getApplicantRowsByCheapFilter_(
    applicantsSheet,
    ["Current Stage", "Exam Result"],
    light => {
      const stage = normalizeWorkflowStage_(light["Current Stage"]);
      const examResult = normalizeUpper_(light["Exam Result"]);
      return stage === STAGES.ENTRY_EXAM || examResult === ENTRY_EXAM_RESULTS.PASSED;
    }
  );
  const h = slice.headerInfo;
  const idx = name => requireHeaderIndex_(h, name);

  return slice.rows.map(entry => {
    const row = entry.values;
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    if (!applicantId) return null;

    const currentStage = normalizeWorkflowStage_(row[idx("Current Stage")]);
    const examResult = normalizeUpper_(row[idx("Exam Result")]);
    const entryExamGrade =
      normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) ||
      (row[idx("Entry Exam Grade")] || "").toString().trim();

    if (grade && entryExamGrade !== grade) return null;

    const latestExam = examResults[applicantId] || {};
    const rawScore = latestExam.examScore;
    const examScore =
      rawScore === "" || rawScore === null || rawScore === undefined
        ? ""
        : Number(rawScore);

    return {
      row: entry.row,
      applicantId,
      fullName: row[idx("Full Name")] || "",
      email: row[idx("Email")] || "",
      appliedGrade: row[idx("Applied Grade")] || "",
      entryExamGrade,
      currentStage,
      examResult,
      examScore,
      selectionStatus:
        normalizeUpper_(row[idx("Interview Selection Status")]) ||
        INTERVIEW_SELECTION_STATUSES.PENDING,
      selectionMethod:
        normalizeUpper_(row[idx("Interview Selection Method")]) || "",
      selectionDrawId:
        (row[idx("Interview Selection Draw ID")] || "").toString().trim(),
      selectionRank:
        row[idx("Interview Selection Rank")] === ""
          ? ""
          : Number(row[idx("Interview Selection Rank")]),
      lotteryOrder:
        row[idx("Interview Selection Lottery Order")] === ""
          ? ""
          : Number(row[idx("Interview Selection Lottery Order")]),
      selectionAt: formatDateForWeb_(row[idx("Interview Selection At")]),
      waitlistType: normalizeUpper_(row[idx("Waitlist Type")]) || "",
      waitlistStatus: normalizeUpper_(row[idx("Waitlist Status")]) || "",
      waitlistPosition:
        row[idx("Waitlist Position")] === ""
          ? ""
          : Number(row[idx("Waitlist Position")]),
      waitlistEmailSentAt: formatDateForWeb_(row[idx("Waitlist Email Sent At")]),
      interviewGroupId:
        (row[idx("Interview Group")] || "").toString().trim(),
      interviewInvitationSentAt: formatDateForWeb_(row[idx("Interview Invitation Sent At")])
    };
  }).filter(Boolean);
}

function findLegacyPassedApplicantsForInterviewSelection_(schema) {
    const sheet = schema.applicantsSheet;
    if (!sheet || sheet.getLastRow() < 2) return [];

    // Legacy migration only concerns applicants currently marked Interview.
    // Stage-first loading makes the normal no-legacy path cheap on large data.
    const slice = getApplicantRowsForStages_(sheet, [STAGES.INTERVIEW], [
      "Applicant ID","Exam Result","Interview Selection Status","Interview Group","Interview Invitation Sent At"
    ]);
    if (!slice.rows.length) return [];

    const recordApplicants = {};
    if (schema.interviewRecordsSheet && schema.interviewRecordsSheet.getLastRow() >= 2) {
      const recordHeaders = getSheetHeaderMap_(schema.interviewRecordsSheet);
      const applicantIndex = requireHeaderIndex_(recordHeaders, "Applicant ID");
      schema.interviewRecordsSheet
        .getRange(2, applicantIndex + 1, schema.interviewRecordsSheet.getLastRow() - 1, 1)
        .getDisplayValues()
        .flat()
        .forEach(value => {
          const id = (value || "").toString().trim();
          if (id) recordApplicants[id] = true;
        });
    }

    const h = slice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    const updates = [];

    slice.rows.forEach(entry => {
      const row = entry.values;
      const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId) return;

      const examResult = normalizeUpper_(row[idx("Exam Result")]);
      const selectionStatus = normalizeUpper_(row[idx("Interview Selection Status")]) || "";
      const interviewGroup = (row[idx("Interview Group")] || "").toString().trim();
      const invitationSentAt = row[idx("Interview Invitation Sent At")];

      if (
        examResult !== ENTRY_EXAM_RESULTS.PASSED ||
        selectionStatus ||
        interviewGroup ||
        invitationSentAt ||
        recordApplicants[applicantId]
      ) return;

      updates.push({ row: entry.row, applicantId });
    });

    return updates;
}

function migrateLegacyPassedApplicantsToInterviewSelection_(ss, schema, actorEmail) {
  // Every page open comes through here, so the normal case holds no lock.
  // Anything found is checked again under the lock before it is moved.
  if (!findLegacyPassedApplicantsForInterviewSelection_(schema).length) return 0;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return 0;

  try {
    if (selectionFenceSnapshot_(ss,true).state?.claim) return 0;
    const sheet = schema.applicantsSheet;
    const updates = findLegacyPassedApplicantsForInterviewSelection_(schema);
    if (!updates.length) return 0;
    const now = new Date();
    batchUpdateRowsByFields_(sheet, updates.map(item => ({
      row:item.row,
      updates:{
        "Current Stage": STAGES.INTERVIEW_SELECTION,
        "Interview Selection Status": INTERVIEW_SELECTION_STATUSES.PENDING,
        "Updated At": now
      }
    })));

    updates.forEach(item => {
      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        item.applicantId,
        actorEmail || "SYSTEM",
        "INTERVIEW_SELECTION_LEGACY_MIGRATION",
        STAGES.INTERVIEW,
        STAGES.INTERVIEW_SELECTION,
        "Passed Entry Exam applicant had not started the Interview workflow and was moved into the new Interview Selection stage."
      );
    });

    return updates.length;
  } finally {
    lock.releaseLock();
  }
}

function getInterviewSelectionResultRecords_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const idx = name => requireHeaderIndex_(h, name);
  return rows
    .filter(row => (row[idx("Selection Result ID")] || "").toString().trim())
    .map(row => ({
      selectionResultId:(row[idx("Selection Result ID")] || "").toString().trim(),
      drawId:(row[idx("Draw ID")] || "").toString().trim(),
      applicantId:(row[idx("Applicant ID")] || "").toString().trim(),
      grade:normalizeEntryExamGrade_(row[idx("Grade")]) || (row[idx("Grade")] || "").toString().trim(),
      examScore:row[idx("Exam Score")] === "" ? "" : Number(row[idx("Exam Score")]),
      rank:row[idx("Rank")] === "" ? "" : Number(row[idx("Rank")]),
      selectionMethod:normalizeUpper_(row[idx("Selection Method")]) || "",
      selectionStatus:normalizeUpper_(row[idx("Selection Status")]) || "",
      lotteryOrder:row[idx("Lottery Order")] === "" ? "" : Number(row[idx("Lottery Order")]),
      createdAt:formatDateForWeb_(row[idx("Created At")]),
      promotedAt:formatDateForWeb_(row[idx("Promoted At")])
    }));
}

function getInterviewSelectionAdminData() {
  const admin = requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (selectionRecoveryEnabled_() && selectionFenceSnapshot_(ss).state?.claim) return {selectionRecoveryEnabled:true,recoveryOnly:true};
  return selectionFenceRead_(ss, () => withApplicantRowsMemo_(ss, () => buildInterviewSelectionAdminData_(ss, admin)));
}

function buildInterviewSelectionAdminData_(ss, admin) {
  const schema = getInterviewSchemaFast_(ss);
  const migrated = migrateLegacyPassedApplicantsToInterviewSelection_(ss, schema, admin.email);
  if (migrated) {
    SpreadsheetApp.flush();
    APPLICANT_ROWS_MEMO_ = null;
  }

  const draws = getInterviewSelectionDraws_(schema.interviewSelectionDrawsSheet);
  const allApplicantRows = getInterviewSelectionApplicantRows_(schema, "");
  const liveApplicants = allApplicantRows.filter(item => item.examResult === ENTRY_EXAM_RESULTS.PASSED);
  const liveById = {};
  liveApplicants.forEach(item => liveById[item.applicantId] = item);

  const historyRecords = getInterviewSelectionResultRecords_(schema.interviewSelectionResultsSheet);
  const currentHistory = historyRecords
    .filter(record => record.selectionStatus !== "RESET")
    .map(record => {
      const live = liveById[record.applicantId] || {};
      return Object.assign({}, live, {
        applicantId:record.applicantId,
        fullName:live.fullName || record.applicantId,
        email:live.email || "",
        entryExamGrade:record.grade,
        examResult:live.examResult || ENTRY_EXAM_RESULTS.PASSED,
        examScore:record.examScore,
        selectionStatus:live.selectionStatus || record.selectionStatus,
        selectionMethod:live.selectionMethod || record.selectionMethod,
        selectionDrawId:live.selectionDrawId || record.drawId,
        selectionRank:live.selectionRank === "" || live.selectionRank == null ? record.rank : live.selectionRank,
        lotteryOrder:live.lotteryOrder === "" || live.lotteryOrder == null ? record.lotteryOrder : live.lotteryOrder,
        historicalSelection:true
      });
    });

  const currentByApplicant = {};
  currentHistory.forEach(item => { currentByApplicant[item.applicantId] = item; });
  const selectedApplicants = Object.values(currentByApplicant);
  const selectedIds = new Set(selectedApplicants.map(item => item.applicantId));
  const pendingApplicants = liveApplicants.filter(item =>
    !selectedIds.has(item.applicantId) &&
    item.currentStage === STAGES.INTERVIEW_SELECTION &&
    (!item.selectionStatus || item.selectionStatus === INTERVIEW_SELECTION_STATUSES.PENDING)
  );
  const applicants = selectedApplicants.concat(pendingApplicants);

  const admissionsConfig = getAdmissionsConfiguration_();
  const grades = admissionsConfig.activeGrades.slice();
  const gradeStats = {};
  const occupiedSeatCounts = getOccupiedEnrollmentSeatCountsByGrade_(schema.applicantsSheet);

  const unfinishedExamGroups = getUnfinishedExamGroupsByGrade_(ss);

  grades.forEach(grade => {
    const rows = applicants.filter(item => item.entryExamGrade === grade);
    const operationalRows = allApplicantRows.filter(item => item.entryExamGrade === grade);
    const pendingRows = operationalRows.filter(item =>
      item.examResult === ENTRY_EXAM_RESULTS.PASSED &&
      item.currentStage === STAGES.INTERVIEW_SELECTION &&
      (!item.selectionStatus || item.selectionStatus === INTERVIEW_SELECTION_STATUSES.PENDING)
    );
    const latestDrawRecord = draws.find(draw => draw.grade === grade) || null;
    const latestDraw = draws.find(draw => draw.grade === grade && draw.status === "FINALIZED") || null;
    const activeReserves = operationalRows.filter(item =>
      item.selectionStatus === INTERVIEW_SELECTION_STATUSES.RESERVE &&
      item.currentStage === STAGES.INTERVIEW_SELECTION &&
      item.waitlistType === WAITLIST_TYPES.INTERVIEW &&
      item.waitlistStatus === WAITLIST_STATUSES.ACTIVE
    );
    const unresolvedInterview = operationalRows.filter(item =>
      item.currentStage === STAGES.INTERVIEW && Boolean(item.selectionDrawId)
    );
    const activeEnrollmentWaitlist = operationalRows.filter(item =>
      item.currentStage === STAGES.FINAL_DECISION &&
      item.waitlistType === WAITLIST_TYPES.ENROLLMENT &&
      item.waitlistStatus === WAITLIST_STATUSES.ACTIVE
    );
    const entryExamOpen = operationalRows.filter(item => item.currentStage === STAGES.ENTRY_EXAM).length;
    const missingScores = pendingRows.filter(item => item.examScore === "" || !Number.isFinite(Number(item.examScore))).length;
    const configured = admissionsConfig.gradeSettings[normalizeEntryExamGrade_(grade)] || {};
    const enrollmentTarget = Math.max(0, Number(configured.enrollmentTarget) || 0);
    const occupiedSeats = Number(occupiedSeatCounts[grade] || 0);
    const remainingSeats = Math.max(0, enrollmentTarget - occupiedSeats);
    const nextRound = getNextInterviewSelectionRound_(schema.interviewSelectionDrawsSheet, grade, draws);
    const finalizedRounds = draws.filter(draw => draw.grade === grade && draw.status === "FINALIZED").length;

    gradeStats[grade] = {
      grade,
      eligiblePending: pendingRows.length,
      entryExamOpen,
      unfinishedExamGroups:unfinishedExamGroups[grade] || [],
      missingScores,
      enrollmentTarget,
      occupiedSeats,
      remainingSeats,
      activeWaitlistCount: activeReserves.length,
      activeWaitlistDrawId: activeReserves.length ? activeReserves[0].selectionDrawId : "",
      unresolvedInterviewCount: unresolvedInterview.length,
      activeEnrollmentWaitlistCount: activeEnrollmentWaitlist.length,
      nextRound,
      finalizedRounds,
      selectionReady:
        pendingRows.length > 0 &&
        missingScores === 0 &&
        activeReserves.length === 0 &&
        unresolvedInterview.length === 0 &&
        activeEnrollmentWaitlist.length === 0 &&
        !(unfinishedExamGroups[grade] || []).length &&
        remainingSeats > 0,
      directSelected: rows.filter(item => item.selectionStatus === INTERVIEW_SELECTION_STATUSES.DIRECT_SELECTED).length,
      lotterySelected: rows.filter(item => item.selectionStatus === INTERVIEW_SELECTION_STATUSES.LOTTERY_SELECTED).length,
      reserve: activeReserves.length,
      promoted: rows.filter(item => item.selectionStatus === INTERVIEW_SELECTION_STATUSES.PROMOTED).length,
      latestDraw,
      latestDrawRecord,
      canResetLatestDraw:Boolean(latestDrawRecord && ["FINALIZED", INTERVIEW_DRAW_IN_PROGRESS].includes(latestDrawRecord.status)),
      activeDraw: latestDraw
    };
  });

  applicants.sort((a, b) => {
    const gradeCompare = (a.entryExamGrade || "").localeCompare(b.entryExamGrade || "");
    if (gradeCompare) return gradeCompare;
    const drawCompare = String(a.selectionDrawId || "").localeCompare(String(b.selectionDrawId || ""));
    if (drawCompare) return drawCompare;
    const rankA = a.selectionRank === "" ? Number.MAX_SAFE_INTEGER : Number(a.selectionRank);
    const rankB = b.selectionRank === "" ? Number.MAX_SAFE_INTEGER : Number(b.selectionRank);
    if (rankA !== rankB) return rankA - rankB;
    const scoreA = a.examScore === "" ? -1 : Number(a.examScore);
    const scoreB = b.examScore === "" ? -1 : Number(b.examScore);
    if (scoreA !== scoreB) return scoreB - scoreA;
    return a.applicantId.localeCompare(b.applicantId);
  });

  return {
    currentUser: admin.email,
    defaultEnrollmentTarget: DEFAULT_GRADE_SETTINGS.enrollmentTarget,
    selectionRecoveryEnabled:selectionRecoveryEnabled_(),
    defaultDirectPercent: DEFAULT_GRADE_SETTINGS.directPercent,
    defaultInterviewInviteBufferPercent: DEFAULT_GRADE_SETTINGS.interviewInviteBufferPercent,
    activeGrades:grades,
    gradeSettings:admissionsConfig.gradeSettings,
    applicants,
    draws,
    selectionHistoryCount:historyRecords.length,
    drawHistoryCount:draws.length,
    gradeStats
  };
}

// Empty, inactive and completed groups never hold up a draw.
function getUnfinishedExamGroupsByGrade_(ss) {
  const byGrade = {};
  const groups = Object.values(getExamGroupMap_(requireSheet_(ss, SHEETS.EXAM_GROUPS)))
    .filter(group => group.active === "YES" && group.quizStatus !== ENTRY_EXAM_QUIZ_STATUS.COMPLETED);
  if (!groups.length) return byGrade;

  const reader = getSheetProjectionReader_(requireSheet_(ss, SHEETS.APPLICANTS), ["Exam Group", "Current Stage"]);
  const waiting = {};
  for (let offset = 0; offset < reader.count; offset++) {
    if (normalizeWorkflowStage_(reader.valueAt("Current Stage", offset)) !== STAGES.ENTRY_EXAM) continue;
    const groupId = (reader.valueAt("Exam Group", offset) || "").toString().trim();
    if (groupId) waiting[groupId] = (waiting[groupId] || 0) + 1;
  }
  groups.forEach(group => {
    if (!waiting[group.groupId]) return;
    (byGrade[group.examGrade] = byGrade[group.examGrade] || []).push({ groupId:group.groupId, groupName:group.groupName, applicants:waiting[group.groupId] });
  });
  return byGrade;
}

function runInterviewSelection(
  gradeValue,
  enrollmentTargetValue,
  directPercentValue,
  interviewInviteBufferPercentValue
) {
  const admin = requireRole_("ADMIN");
  if (selectionRecoveryEnabled_()) selectionJournalFail_("RECOVERY_REQUIRED","use the recoverable Interview Selection controls.");
  const grade = validateActiveGrade_(gradeValue);
  const configuredRules = getConfiguredGradeSettings_(grade);
  const enrollmentTarget = configuredRules ? Number(configuredRules.enrollmentTarget) : Number(enrollmentTargetValue);
  const directPercent = configuredRules ? Number(configuredRules.directPercent) : Number(directPercentValue);
  const interviewInviteBufferPercent = configuredRules ? Number(configuredRules.interviewInviteBufferPercent) : Number(interviewInviteBufferPercentValue);
  if (!Number.isInteger(enrollmentTarget) || enrollmentTarget < 1) throw new Error("Enrollment Target must be a whole number greater than zero.");
  if (!Number.isFinite(directPercent) || directPercent < 0 || directPercent > 100) throw new Error("Direct Interview percentage must be between 0 and 100.");
  if (!Number.isFinite(interviewInviteBufferPercent) || interviewInviteBufferPercent < 0 || interviewInviteBufferPercent > 300) throw new Error("Interview invite buffer must be between 0 and 300 percent.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview Selection module is currently being updated. Please try again.");

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss);
    const schema = getInterviewSchemaFast_(ss);
    const latestDraw = getInterviewSelectionDraws_(schema.interviewSelectionDrawsSheet).find(item => item.grade === grade);
    if (latestDraw && latestDraw.status === INTERVIEW_DRAW_IN_PROGRESS) {
      throw new Error(`${grade} draw ${latestDraw.drawId} was interrupted. A Super Admin must use Reset Selection to undo it, then run the draw again. The same random seed will be used.`);
    }
    const unfinishedGroups = getUnfinishedExamGroupsByGrade_(ss)[grade] || [];
    if (unfinishedGroups.length) {
      throw new Error(`${grade} still has ${unfinishedGroups.length} unfinished Entry Exam group(s): ${unfinishedGroups.map(group => group.groupName).join(", ")}. Finalize those results, or remove their applicants, before running Interview Selection.`);
    }
    const gradeRows = getInterviewSelectionApplicantRows_(schema, grade);
    const activeReserves = getActiveInterviewReserveRowsForGrade_(schema, grade, gradeRows);
    if (activeReserves.length) {
      throw new Error(`${grade} still has ${activeReserves.length} active applicant(s) on the Interview Waiting List from ${activeReserves[0].selectionDrawId || "the previous round"}. Promote/use or close that waiting list before starting a new draw.`);
    }

    const unresolvedInterview = getUnresolvedInterviewCandidatesForGrade_(schema, grade, gradeRows);
    if (unresolvedInterview.length) {
      throw new Error(`${grade} still has ${unresolvedInterview.length} applicant(s) from an earlier selection round actively in Interview. Finish, reschedule, or close those Interview cases before starting another draw.`);
    }

    const occupiedSeats = countOccupiedEnrollmentSeatsByGrade_(schema.applicantsSheet, grade);
    const remainingSeatNeed = Math.max(0, enrollmentTarget - occupiedSeats);
    if (remainingSeatNeed < 1) {
      throw new Error(`${grade} already has all ${enrollmentTarget} enrollment seat(s) occupied. A new Interview Selection round is not needed unless a seat is released.`);
    }

    const activeEnrollmentWaitlist = getActiveEnrollmentWaitlistRowsForGrade_(schema, grade, gradeRows);
    if (activeEnrollmentWaitlist.length) {
      throw new Error(`${grade} has ${activeEnrollmentWaitlist.length} applicant(s) who already passed Interview and are active on the Enrollment Waiting List. Promote them into the available seat(s) before inviting a new Interview round.`);
    }

    const pool = gradeRows.filter(item =>
      item.currentStage === STAGES.INTERVIEW_SELECTION &&
      item.examResult === ENTRY_EXAM_RESULTS.PASSED &&
      (!item.selectionStatus || item.selectionStatus === INTERVIEW_SELECTION_STATUSES.PENDING)
    );
    if (!pool.length) throw new Error(`There are no passed ${grade} applicants waiting for Interview Selection.`);

    const missingScores = pool.filter(item => item.examScore === "" || !Number.isFinite(Number(item.examScore)));
    if (missingScores.length) throw new Error(`${missingScores.length} passed applicant(s) do not have a usable Entry Exam score. Every applicant in this round needs a score before selection can run.`);

    const round = getNextInterviewSelectionRound_(schema.interviewSelectionDrawsSheet, grade);
    const drawId = getNextSequenceId_(schema.interviewSelectionDrawsSheet, "Draw ID", "ISD-");
    const reuseSeed = latestDraw && latestDraw.status === "RESET" && latestDraw.notes.startsWith(INTERVIEW_DRAW_INTERRUPTED_NOTE);
    const drawSeed = reuseSeed ? latestDraw.drawSeed : Utilities.getUuid();
    pool.forEach(item => { item.randomKey = interviewSelectionRandomKey_(drawSeed, item.applicantId); });
    pool.sort((a, b) => {
      const scoreDifference = Number(b.examScore) - Number(a.examScore);
      if (scoreDifference) return scoreDifference;
      return a.randomKey.localeCompare(b.randomKey);
    });

    const eligibleCount = pool.length;
    const plannedDirectCount = Math.ceil(remainingSeatNeed * directPercent / 100);
    const directCount = Math.min(eligibleCount, plannedDirectCount);
    const plannedInterviewInviteTarget = Math.ceil(remainingSeatNeed * (100 + interviewInviteBufferPercent) / 100);
    const interviewInviteTarget = Math.min(eligibleCount, plannedInterviewInviteTarget);
    const lotterySelectedCount = Math.min(Math.max(0, eligibleCount - directCount), Math.max(0, interviewInviteTarget - directCount));

    pool.forEach((item, index) => { item.rank = index + 1; });
    const directApplicants = pool.slice(0, directCount);
    const lotteryPool = pool.slice(directCount).sort((a, b) => a.randomKey.localeCompare(b.randomKey));
    lotteryPool.forEach((item, index) => { item.lotteryOrder = index + 1; });
    const lotterySelectedApplicants = lotteryPool.slice(0, lotterySelectedCount);
    const reserveApplicants = lotteryPool.slice(lotterySelectedCount);
    const now = new Date();
    const selectionUpdates = [];

    directApplicants.forEach(item => selectionUpdates.push({ item, status:INTERVIEW_SELECTION_STATUSES.DIRECT_SELECTED, method:INTERVIEW_SELECTION_METHODS.DIRECT_SCORE, nextStage:STAGES.INTERVIEW, lotteryOrder:"" }));
    lotterySelectedApplicants.forEach(item => selectionUpdates.push({ item, status:INTERVIEW_SELECTION_STATUSES.LOTTERY_SELECTED, method:INTERVIEW_SELECTION_METHODS.LOTTERY, nextStage:STAGES.INTERVIEW, lotteryOrder:item.lotteryOrder }));
    reserveApplicants.forEach((item, reserveIndex) => {
      item.waitlistPosition = reserveIndex + 1;
      selectionUpdates.push({ item, status:INTERVIEW_SELECTION_STATUSES.RESERVE, method:INTERVIEW_SELECTION_METHODS.LOTTERY_RESERVE, nextStage:STAGES.INTERVIEW_SELECTION, lotteryOrder:item.lotteryOrder, waitlistPosition:item.waitlistPosition });
    });

    // Saved before any applicant changes, so Reset can find everyone this draw touched.
    appendRecordByHeaders_(schema.interviewSelectionDrawsSheet, {
      "Draw ID":drawId,
      "Draw Seed":drawSeed,
      "Grade":grade,
      "Round":round,
      "Enrollment Target":enrollmentTarget,
      "Occupied Seats At Draw":occupiedSeats,
      "Remaining Seats At Draw":remainingSeatNeed,
      "Direct Percent":directPercent,
      "Lottery Overbook Percent":"",
      "Selection Rule Version":"SEAT_BUFFER_ROUND_V3",
      "Interview Invite Buffer Percent":interviewInviteBufferPercent,
      "Interview Invite Target":interviewInviteTarget,
      "Total Invite Percent":remainingSeatNeed > 0 ? Math.round((interviewInviteTarget / remainingSeatNeed) * 10000) / 100 : 0,
      "Eligible Count":eligibleCount,
      "Direct Count":directApplicants.length,
      "Lottery Selected Count":lotterySelectedApplicants.length,
      "Reserve Count":reserveApplicants.length,
      "Status":INTERVIEW_DRAW_IN_PROGRESS,
      "Created By":admin.email,
      "Created At":now,
      "Finalized At":"",
      "Reset By":"",
      "Reset At":"",
      "Notes":`Round ${round}: ${occupiedSeats}/${enrollmentTarget} seats were occupied, leaving ${remainingSeatNeed} seat(s) to fill. Top ${directPercent}% of remaining seat need selected directly by Entry Exam score; total Interview invitation target ${100 + interviewInviteBufferPercent}% of remaining seat need (${interviewInviteBufferPercent}% buffer). Applicants still in Entry Exam are intentionally deferred to a later round. Previous finalized draws remain immutable history.`,
      "Updated At":now
    });
    batchUpdateRowsByFields_(schema.applicantsSheet, selectionUpdates.map(entry => ({ row:entry.item.row, updates:{ "Interview Selection Draw ID":drawId } })));
    SpreadsheetApp.flush();

    batchUpdateRowsByFields_(schema.applicantsSheet, selectionUpdates.map(entry => ({
      row:entry.item.row,
      updates:{
        "Current Stage":entry.nextStage,
        "Interview Selection Status":entry.status,
        "Interview Selection Method":entry.method,
        "Interview Selection Draw ID":drawId,
        "Interview Selection Rank":entry.item.rank,
        "Interview Selection Lottery Order":entry.lotteryOrder,
        "Interview Selection At":now,
        "Interview Group":"",
        "Interview Result":INTERVIEW_RESULTS.PENDING,
        "Interview Participation":entry.nextStage === STAGES.INTERVIEW ? INTERVIEW_PARTICIPATION.ACTIVE : "",
        "Interview Participation Reason":"",
        "Interview Participation Updated At":entry.nextStage === STAGES.INTERVIEW ? now : "",
        "Interview Participation Updated By":entry.nextStage === STAGES.INTERVIEW ? admin.email : "",
        "Interview Invitation Sent At":"",
        "Interview Invitation Group":"",
        "Waitlist Type":entry.status === INTERVIEW_SELECTION_STATUSES.RESERVE ? WAITLIST_TYPES.INTERVIEW : "",
        "Waitlist Status":entry.status === INTERVIEW_SELECTION_STATUSES.RESERVE ? WAITLIST_STATUSES.ACTIVE : "",
        "Waitlist Position":entry.status === INTERVIEW_SELECTION_STATUSES.RESERVE ? entry.waitlistPosition : "",
        "Waitlist Source ID":entry.status === INTERVIEW_SELECTION_STATUSES.RESERVE ? drawId : "",
        "Waitlist Entered At":entry.status === INTERVIEW_SELECTION_STATUSES.RESERVE ? now : "",
        "Waitlist Email Sent At":"",
        "Waitlist Promoted At":"",
        "Waitlist Exit At":"",
        "Waitlist Exit Reason":"",
        "Enrollment Seat Status":"",
        "Enrollment Seat Occupied At":"",
        "Enrollment Seat Released At":"",
        "Enrollment Seat Release Reason":"",
        "Updated At":now
      }
    })));

    const firstResultNumber = getNextSequenceNumber_(schema.interviewSelectionResultsSheet, "Selection Result ID", "ISR-");
    const resultRecords = selectionUpdates.map((entry, index) => ({
      "Selection Result ID":`ISR-${String(firstResultNumber + index).padStart(5, "0")}`,
      "Draw ID":drawId,
      "Applicant ID":entry.item.applicantId,
      "Grade":grade,
      "Exam Score":entry.item.examScore,
      "Rank":entry.item.rank,
      "Selection Method":entry.method,
      "Selection Status":entry.status,
      "Lottery Order":entry.lotteryOrder,
      "Created At":now,
      "Promoted At":"",
      "Updated At":now
    }));
    if (resultRecords.length) appendRecordsByHeaders_(schema.interviewSelectionResultsSheet, resultRecords);

    let waitlistEmailsQueued = 0;
    if (reserveApplicants.length) {
      const firstWaitlistNumber = getNextSequenceNumber_(schema.waitingListSheet, "Waitlist Record ID", "WLT-");
      appendRecordsByHeaders_(schema.waitingListSheet, reserveApplicants.map((item, index) => ({
        "Waitlist Record ID":`WLT-${String(firstWaitlistNumber + index).padStart(5, "0")}`,
        "Applicant ID":item.applicantId,
        "Waitlist Type":WAITLIST_TYPES.INTERVIEW,
        "Grade":grade,
        "Position":item.waitlistPosition,
        "Source ID":drawId,
        "Status":WAITLIST_STATUSES.ACTIVE,
        "Entered At":now,
        "Email Sent At":"",
        "Promoted At":"",
        "Exited At":"",
        "Exit Reason":"",
        "Updated At":now
      })));
    }

    const finalizedDrawRow = findRowByHeaderValue_(schema.interviewSelectionDrawsSheet, "Draw ID", drawId);
    if (!finalizedDrawRow) throw new Error(`Draw ${drawId} could not be found to finalize.`);
    updateRowFields_(schema.interviewSelectionDrawsSheet, finalizedDrawRow, { "Finalized At":now, "Updated At":now });
    updateRowFields_(schema.interviewSelectionDrawsSheet, finalizedDrawRow, { "Status":"FINALIZED" });

    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_SELECTION_DRAW_FINALIZED", STAGES.INTERVIEW_SELECTION, drawId,
      `${grade}; round ${round}; occupied seats ${occupiedSeats}/${enrollmentTarget}; remaining seat need ${remainingSeatNeed}; eligible ${eligibleCount}; direct ${directApplicants.length}; lottery selected ${lotterySelectedApplicants.length}; interview waiting list ${reserveApplicants.length}.`);

    return {
      success:true, drawId, round, grade, enrollmentTarget, occupiedSeats, remainingSeatNeed,
      interviewInviteBufferPercent, eligibleCount, directCount:directApplicants.length,
      lotterySelectedCount:lotterySelectedApplicants.length, reserveCount:reserveApplicants.length,
      waitlistEmailsQueued, totalInvited:directApplicants.length + lotterySelectedApplicants.length
    };
  } finally {
    lock.releaseLock();
  }
}

function findInterviewSelectionResultRow_(
  sheet,
  drawId,
  applicantId
) {
  if (!sheet || sheet.getLastRow() < 2) return null;

  const h = getSheetHeaderMap_(sheet);
  const drawIndex = requireHeaderIndex_(h, "Draw ID");
  const applicantIndex = requireHeaderIndex_(h, "Applicant ID");
  const rows = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, h.headers.length)
    .getValues();

  for (let index = rows.length - 1; index >= 0; index--) {
    if (
      (rows[index][drawIndex] || "").toString().trim() === drawId &&
      (rows[index][applicantIndex] || "").toString().trim() ===
        applicantId
    ) {
      return index + 2;
    }
  }

  return null;
}

function promoteNextInterviewReserve(gradeValue) {
  const admin = requireRole_("ADMIN");
  const grade = normalizeEntryExamGrade_(gradeValue);
  if (!grade || !isActiveAdmissionsGrade_(grade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview Selection module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss,grade);
    const schema = getInterviewSchemaFast_(ss);
    const reserves = getActiveInterviewReserveRowsForGrade_(schema, grade);
    if (!reserves.length) throw new Error(`There are no remaining ${grade} applicants on the Interview Waiting List to promote.`);
    const selected = reserves[0];
    const drawId = selected.selectionDrawId;
    const now = new Date();

    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    appendAuditLog_(auditSheet, selected.applicantId, admin.email, "INTERVIEW_WAITLIST_PROMOTED", WAITLIST_STATUSES.ACTIVE, WAITLIST_STATUSES.PROMOTED,
      `${grade}; draw ${drawId}; interview waiting-list position ${selected.waitlistPosition || selected.lotteryOrder}; lottery order ${selected.lotteryOrder}.`);

    const activeWaitlistRow = findActiveWaitlistRecordRow_(schema.waitingListSheet, selected.applicantId, WAITLIST_TYPES.INTERVIEW);
    if (activeWaitlistRow) updateRowFields_(schema.waitingListSheet, activeWaitlistRow, { "Status":WAITLIST_STATUSES.PROMOTED, "Promoted At":now, "Updated At":now });
    const resultRow = findInterviewSelectionResultRow_(schema.interviewSelectionResultsSheet, drawId, selected.applicantId);
    if (resultRow) updateRowFields_(schema.interviewSelectionResultsSheet, resultRow, {
      "Selection Method":INTERVIEW_SELECTION_METHODS.RESERVE_PROMOTION,
      "Selection Status":INTERVIEW_SELECTION_STATUSES.PROMOTED,
      "Promoted At":now,
      "Updated At":now
    });

    // The Applicants row decides who is promoted, so a retry picks this person again.
    writeApplicantAfterHistory_(auditSheet, selected.applicantId, admin.email, "INTERVIEW_WAITLIST_PROMOTED", () =>
      updateRowFields_(schema.applicantsSheet, selected.row, {
        "Current Stage":STAGES.INTERVIEW,
        "Interview Selection Status":INTERVIEW_SELECTION_STATUSES.PROMOTED,
        "Interview Selection Method":INTERVIEW_SELECTION_METHODS.RESERVE_PROMOTION,
        "Interview Selection At":now,
        "Interview Participation":INTERVIEW_PARTICIPATION.ACTIVE,
        "Interview Participation Reason":"",
        "Interview Participation Updated At":now,
        "Interview Participation Updated By":admin.email,
        "Waitlist Status":WAITLIST_STATUSES.PROMOTED,
        "Waitlist Promoted At":now,
        "Updated At":now
      }));

    return { success:true, applicantId:selected.applicantId, fullName:selected.fullName, grade, drawId, lotteryOrder:selected.lotteryOrder, waitlistPosition:selected.waitlistPosition || selected.lotteryOrder };
  } finally { lock.releaseLock(); }
}

function closeInterviewWaitlistApplicant(applicantId, reasonValue) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  const reason = (reasonValue || "").toString().trim();
  if (!id) throw new Error("Applicant ID is required.");
  if (!reason) throw new Error("Enter a reason for closing this waiting-list case.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview Selection module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const schema = getInterviewSchemaFast_(ss);
    const row = findApplicantRow_(schema.applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");
    const applicant = getRowObject_(schema.applicantsSheet, row);
    if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW_SELECTION ||
        normalizeUpper_(applicant["Interview Selection Status"]) !== INTERVIEW_SELECTION_STATUSES.RESERVE ||
        normalizeUpper_(applicant["Waitlist Type"]) !== WAITLIST_TYPES.INTERVIEW ||
        normalizeUpper_(applicant["Waitlist Status"]) !== WAITLIST_STATUSES.ACTIVE) {
      throw new Error("This applicant is not currently active on the Interview Waiting List.");
    }
    const drawId = (applicant["Interview Selection Draw ID"] || applicant["Waitlist Source ID"] || "").toString().trim();
    const now = new Date();
    skipPendingWorkflowQueue_(ss, id, "WAITLIST_INTERVIEW", drawId, "Interview Waiting List case closed by staff.");
    exitApplicantWaitlist_(schema, row, applicant, WAITLIST_TYPES.INTERVIEW, reason, admin.email, now);
    updateRowFields_(schema.applicantsSheet, row, {
      "Current Stage":STAGES.FINAL_DECISION,
      "Final Decision":FINAL_DECISIONS.WITHDRAWN,
      "Updated At":now
    });
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), id, admin.email, "INTERVIEW_WAITLIST_CASE_CLOSED", drawId, "CLOSED", reason);
    return { success:true, applicantId:id, drawId, reason };
  } finally { lock.releaseLock(); }
}

function resetInterviewSelection(gradeValue, reasonValue) {
  const admin = requireRole_("SUPER_ADMIN");
  if (selectionRecoveryEnabled_()) selectionJournalFail_("RECOVERY_REQUIRED","use the recoverable Interview Selection reset controls.");
  const grade = normalizeEntryExamGrade_(gradeValue);
  const reason = (reasonValue || "").toString().trim();
  if (!reason) throw new Error("Enter a reason for resetting this Interview Selection round.");

  if (!grade || !isActiveAdmissionsGrade_(grade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error(
      "The Interview Selection module is currently being updated. Please try again."
    );
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGuard_(ss);
    const schema = getInterviewSchemaFast_(ss);
    const gradeDraws = getInterviewSelectionDraws_(schema.interviewSelectionDrawsSheet)
      .filter(item => item.grade === grade);
    const draw = gradeDraws.length ? gradeDraws[0] : null;

    if (!draw || ![ "FINALIZED", INTERVIEW_DRAW_IN_PROGRESS ].includes(draw.status)) {
      throw new Error(
        `${grade} does not have a latest finalized Interview Selection round that can be reset. Older rounds are preserved as immutable history.`
      );
    }
    if (selectionFenceSnapshot_(ss).state && selectionJournalFindOperation_(ss,op=>op.phase==="COMMITTED" && op.claim.drawId===draw.drawId)) {
      selectionJournalFail_("RESET_UNAVAILABLE","reset of a journaled selection requires the separately approved Step 6 engine.");
    }

    const selectedRows = getInterviewSelectionApplicantRows_(schema, grade)
      .filter(item => item.selectionDrawId === draw.drawId);

    const progressed = selectedRows.filter(
      item =>
        item.interviewGroupId ||
        item.interviewInvitationSentAt ||
        item.waitlistEmailSentAt
    );

    if (progressed.length) {
      throw new Error(
        `This draw cannot be reset because ${progressed.length} applicant(s) already received workflow communication or have an Interview Group. Use the waiting-list promotion workflow instead of rerunning the lottery.`
      );
    }

    const recordApplicantIds = {};

    if (schema.interviewRecordsSheet.getLastRow() >= 2) {
      const recordHeaders =
        getSheetHeaderMap_(schema.interviewRecordsSheet);
      const applicantIndex = requireHeaderIndex_(
        recordHeaders,
        "Applicant ID"
      );

      schema.interviewRecordsSheet
        .getRange(
          2,
          applicantIndex + 1,
          schema.interviewRecordsSheet.getLastRow() - 1,
          1
        )
        .getDisplayValues()
        .flat()
        .forEach(id => {
          recordApplicantIds[(id || "").toString().trim()] = true;
        });
    }

    const withRecords = selectedRows.filter(
      item => recordApplicantIds[item.applicantId]
    );

    if (withRecords.length) {
      throw new Error(
        `This draw cannot be reset because ${withRecords.length} applicant(s) already have Interview records.`
      );
    }

    const now = new Date();

    const selectedIds = new Set(selectedRows.map(item => item.applicantId));
    const resetIdRows = (sheet, keep) => {
      if (!sheet || sheet.getLastRow() < 2) return [];
      const h = getSheetHeaderMap_(sheet), idIndex = requireHeaderIndex_(h, "Applicant ID"), found = [];
      sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getDisplayValues().forEach((row, i) => {
        if (selectedIds.has((row[idIndex] || "").toString().trim()) && keep(row, h)) found.push(i + 2);
      });
      return found;
    };
    const waitlistRows = resetIdRows(schema.waitingListSheet, (row, h) =>
      normalizeUpper_(row[requireHeaderIndex_(h, "Waitlist Type")]) === WAITLIST_TYPES.INTERVIEW &&
      normalizeUpper_(row[requireHeaderIndex_(h, "Status")]) === WAITLIST_STATUSES.ACTIVE);
    batchUpdateRowsByFields_(schema.waitingListSheet, waitlistRows.map(row => ({ row, updates:{
      "Status":WAITLIST_STATUSES.EXITED,
      "Exited At":now,
      "Exit Reason":"Interview Selection draw reset.",
      "Updated At":now
    } })), null, true);

    const emailQueueSheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
    const queueRows = resetIdRows(emailQueueSheet, (row, h) => {
      const status = normalizeUpper_(row[requireHeaderIndex_(h, "Status")]);
      return normalizeUpper_(row[requireHeaderIndex_(h, "Email Type")]) === "WAITLIST_INTERVIEW" &&
        (row[requireHeaderIndex_(h, "Exam Group ID")] || "").toString().trim() === draw.drawId &&
        (status === EMAIL_QUEUE_STATUSES.QUEUED || status === EMAIL_QUEUE_STATUSES.PROCESSING);
    });
    batchUpdateRowsByFields_(emailQueueSheet, queueRows.map(row => ({ row, updates:{
      "Status":EMAIL_QUEUE_STATUSES.SKIPPED,
      "Error Message":"Interview Selection draw was reset before waiting-list email delivery."
    } })), null, true);

    const resultRows = resetIdRows(schema.interviewSelectionResultsSheet, (row, h) =>
      (row[requireHeaderIndex_(h, "Draw ID")] || "").toString().trim() === draw.drawId);
    batchUpdateRowsByFields_(schema.interviewSelectionResultsSheet, resultRows.map(row => ({ row, updates:{
      "Selection Status": "RESET",
      "Updated At": now
    } })), null, true);

    // The Draw ID picks who a retry covers, so it clears after everything else.
    batchUpdateRowsByFields_(schema.applicantsSheet, selectedRows.map(item => ({ row:item.row, updates:{
      "Current Stage": STAGES.INTERVIEW_SELECTION,
      "Interview Selection Status":
        INTERVIEW_SELECTION_STATUSES.PENDING,
      "Interview Selection Method": "",
      "Interview Selection Rank": "",
      "Interview Selection Lottery Order": "",
      "Interview Selection At": "",
      "Waitlist Type":"",
      "Waitlist Status":"",
      "Waitlist Position":"",
      "Waitlist Source ID":"",
      "Waitlist Entered At":"",
      "Waitlist Email Sent At":"",
      "Waitlist Promoted At":"",
      "Waitlist Exit At":"",
      "Waitlist Exit Reason":"",
      "Updated At": now,
      "Interview Selection Draw ID": ""
    } })), null, true);

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "INTERVIEW_SELECTION_DRAW_RESET",
      draw.drawId,
      "RESET",
      `${grade}; ${selectedRows.length} applicant selection records returned to pending. Reason: ${reason}`
    );

    const drawRow = findRowByHeaderValue_(
      schema.interviewSelectionDrawsSheet,
      "Draw ID",
      draw.drawId
    );

    if (drawRow) {
      updateRowFields_(schema.interviewSelectionDrawsSheet, drawRow, {
        "Status": "RESET",
        "Reset By": admin.email,
        "Reset At": now,
        "Notes": `${draw.status === INTERVIEW_DRAW_IN_PROGRESS ? `${INTERVIEW_DRAW_INTERRUPTED_NOTE} ${draw.notes}` : draw.notes} Reset reason: ${reason}`,
        "Updated At": now
      });
    }

    return {
      success: true,
      grade,
      drawId: draw.drawId,
      resetCount: selectedRows.length
    };
  } finally {
    lock.releaseLock();
  }
}

// Phase 2A Step 4. Guards/allocation only; no new recovery entry point or commit.
// Final activation requires a separately reviewed source change; no browser,
// Settings field or Script Property can enable this gate.
function selectionRecoveryEnabled_() { return false; }

function selectionFenceSnapshot_(ss, fresh) {
  const key = String(ss.getId());
  if (!fresh && SELECTION_FENCE_MEMO_ && SELECTION_FENCE_MEMO_.key === key) return SELECTION_FENCE_MEMO_;
  const sheet = ss.getSheetByName("Selection Scope State");
  let state = null, token = "ABSENT";
  if (!sheet) {
    ["Selection Operations","Selection Plan","Selection Work Units"].forEach(name=>{
      const other = ss.getSheetByName(name);
      if (other && other.getLastRow()>1) selectionJournalFail_("CORRUPT_CONTROL","the workflow fence is missing beside journal data.");
    });
  } else {
    const range = sheet.getRange(1,1,2,1), values = range.getValues();
    if (sheet.getLastColumn()!==1 || sheet.getLastRow()>2 || values[0][0]!=="Envelope V1" || range.getFormulas().some(row=>row[0])) selectionJournalFail_("CORRUPT_CONTROL","the workflow fence schema is invalid.");
    state = selectionJournalUnpack_(values[1][0],"SCOPE"); token = values[1][0];
    if (!state.binding || state.binding.spreadsheetId!==key || typeof state.binding.cycleId!=="string" || !state.binding.cycleId.trim()) selectionJournalFail_("BINDING","the workflow fence workbook binding is invalid.");
    if (!Number.isSafeInteger(state.generation) || state.generation<0 || !["IDLE","CLAIMED"].includes(state.phase) ||
        (state.phase==="IDLE")!==(state.claim===null) || (state.phase==="IDLE" && (state.reservation!==null || state.preparation))) selectionJournalFail_("CORRUPT_CONTROL","the workflow fence state is invalid.");
    if (state.phase==="IDLE" && ss.getSheetByName("Selection Operations")?.getLastRow()>1) selectionJournalIdleCommit_(ss,state);
    if (state.claim) selectionJournalClaimShape_(state.claim,{spreadsheetId:key,cycleId:String(getAdmissionsConfiguration_().cycleId || "").trim()});
    if (state.reservation) {
      const r = state.reservation;
      selectionJournalReservationSpec_(r.spec,"CORRUPT_CONTROL");
      if (!state.claim || r.operationId!==state.claim.operationId || r.specHash!==selectionJournalHash_(r.spec) || !Array.isArray(r.ranges) || r.ranges.length!==6 || new Set(r.ranges.map(item=>item.name)).size!==6) selectionJournalFail_("CORRUPT_CONTROL","allocation reservation ownership is invalid.");
    }
  }
  if (SELECTION_FENCE_MEMO_ && SELECTION_FENCE_MEMO_.key===key && SELECTION_FENCE_MEMO_.token===token) return SELECTION_FENCE_MEMO_;
  return SELECTION_FENCE_MEMO_ = {key,state,token,allocations:{}};
}

function selectionFenceReject_(fence) {
  const error = new Error(`Interview Selection ${fence.state.claim.operationId} (${fence.state.claim.intent.grade}) is pending. This action is fenced until the selection operation is resolved.`);
  error.code = "SJ_FENCED"; throw error;
}

// Call within the writer's existing ScriptLock, before its first side effect.
// No grade means a global/configuration mutation or an aggregate live reader.
function selectionFenceGuard_(ss, grade) {
  const fence = selectionFenceSnapshot_(ss);
  if (fence.state && fence.state.claim && (!grade || normalizeEntryExamGrade_(grade)===fence.state.claim.intent.grade)) selectionFenceReject_(fence);
  return fence;
}

function selectionFenceApplicants_(ss, applicants) {
  const fence = selectionFenceSnapshot_(ss);
  if (!fence.state || !fence.state.claim) return;
  let objects = applicants || [];
  if (objects.some(item=>typeof item!=="object")) {
    const sheet = requireSheet_(ss,SHEETS.APPLICANTS), slice = getApplicantRowsByIds_(sheet,objects);
    objects = slice.rows.map(entry=>rowToObject_(slice.headerInfo.headers,entry.values));
    if (objects.length!==new Set(applicants.map(String)).size) selectionFenceReject_(fence);
  }
  objects.forEach(app=>{
    const grade = normalizeEntryExamGrade_(app["Entry Exam Grade"] || app.entryExamGrade) || normalizeEntryExamGrade_(app["Applied Grade"] || app.appliedGrade);
    const draw = String(app["Interview Selection Draw ID"] || app.selectionDrawId || "").trim();
    if (!grade || grade===fence.state.claim.intent.grade || draw===fence.state.claim.drawId) selectionFenceReject_(fence);
  });
}

function selectionFenceReadEnd_(ss, token, result) {
  const after = selectionFenceSnapshot_(ss,true);
  if (after.token!==token) {const error=new Error("Interview Selection changed during this read. Refresh and try again.");error.code="SJ_READ_CHANGED";throw error;}
  return result;
}

function selectionFenceRead_(ss, callback, applicants) {
  const before=selectionFenceSnapshot_(ss,true);
  if (applicants) selectionFenceApplicants_(ss,applicants);
  else if (before.state && before.state.claim) selectionFenceReject_(before);
  return selectionFenceReadEnd_(ss,before.token,callback());
}

function selectionFenceGroup_(ss, kind, id, grade) {
  const fence=selectionFenceSnapshot_(ss); if (!fence.state || !fence.state.claim) return;
  if (grade) selectionFenceGuard_(ss,grade);
  if (!id) {if (!grade) selectionFenceReject_(fence);return;}
  const sheet=requireSheet_(ss,kind);
  const group=kind===SHEETS.EXAM_GROUPS?getExamGroupRecordById_(sheet,id):kind===SHEETS.INTERVIEW_GROUPS?getInterviewGroupRecordById_(sheet,id):getCohortMap_(sheet)[id];
  selectionFenceGuard_(ss,group && (group.examGrade || group.grade));
}

function selectionFenceMaintenance_(ss, callback) {
  const lock=LockService.getScriptLock(), owns=!lock.hasLock();
  if (owns && !lock.tryLock(1000)) {const error=new Error("Admissions maintenance is busy. Try again.");error.code="SJ_BUSY";throw error;}
  try {selectionFenceSnapshot_(ss,true);selectionFenceGuard_(ss);return callback();}
  finally {if (owns) {SELECTION_FENCE_MEMO_=null;lock.releaseLock();}}
}

function selectionFenceHistoryRow_(fence, source, row) {
  if (!fence.state || !fence.state.claim) return true;
  const state=fence.state;
  if (String(row["Draw ID"] || row["Source ID"] || "")===state.claim.drawId) return false;
  const range=state.reservation && state.reservation.ranges.find(item=>item.name===source);
  if (!range) return true;
  const id=String(row[range.idHeader] || ""), suffix=id.startsWith(range.prefix)?id.slice(range.prefix.length):"";
  return !/^\d+$/.test(suffix) || Number(suffix)<range.idStart || Number(suffix)>=range.idStart+range.count;
}

// Only the four shared reserved operational tables take this path. The active
// lock, sheet identity and actual header are checked once per target/execution.
function selectionSharedAllocation_(sheet, headerInfo) {
  const names = [SHEETS.INTERVIEW_SELECTION_DRAWS,SHEETS.INTERVIEW_SELECTION_RESULTS,SHEETS.WAITING_LIST,SHEETS.AUDIT_LOG];
  const name = sheet.getName(); if (!names.includes(name)) return null;
  const ss = sheet.getParent(), fence = selectionFenceSnapshot_(ss);
  if (!fence.state || !fence.state.claim) return null;
  if (!LockService.getScriptLock().hasLock()) selectionJournalFail_("LOCK_REQUIRED","shared allocation requires the caller's ScriptLock.");
  if (fence.allocations[name]) return fence.allocations[name];
  const reservation = fence.state.reservation;
  const range = reservation && reservation.ranges.find(item=>item.name===name);
  if (!range) {
    if (reservation) selectionJournalFail_("CORRUPT_CONTROL","a shared allocation descriptor is missing.");
    return null;
  }
  const actual = sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  if (range.sheetId!==String(sheet.getSheetId()) || range.schemaHash!==selectionJournalHash_(actual) ||
      selectionJournalCanonical_(actual)!==selectionJournalCanonical_(headerInfo.headers) ||
      !Number.isSafeInteger(range.start) || range.start<2 || !Number.isSafeInteger(range.count) || range.count<0 ||
      !Number.isSafeInteger(range.idStart) || range.idStart<1 || !Number.isSafeInteger(range.idStart+range.count) || range.start+range.count-1>sheet.getMaxRows()) selectionJournalFail_("RESERVATION_CONFLICT","shared allocation structure changed; preserve reserved locations.");
  const contracts = {[SHEETS.INTERVIEW_SELECTION_DRAWS]:[1,"Draw ID","ISD-"],[SHEETS.INTERVIEW_SELECTION_RESULTS]:[reservation.spec.results,"Selection Result ID","ISR-"],
    [SHEETS.WAITING_LIST]:[reservation.spec.waitlist,"Waitlist Record ID","WLT-"],[SHEETS.AUDIT_LOG]:[1,"Audit ID","AUD-"]};
  if (selectionJournalCanonical_([range.count,range.idHeader,range.prefix])!==selectionJournalCanonical_(contracts[name])) selectionJournalFail_("CORRUPT_CONTROL","shared reservation bounds disagree with the sizing contract.");
  return fence.allocations[name] = {range,maximum:null};
}

function selectionSharedSequence_(sheet, headerInfo, idHeader, prefix) {
  const allocation = selectionSharedAllocation_(sheet,headerInfo); if (!allocation) return null;
  const range = allocation.range;
  if (idHeader!==range.idHeader || prefix!==range.prefix) selectionJournalFail_("RESERVATION_CONFLICT","shared ID schema differs from its reservation.");
  if (allocation.maximum===null) allocation.maximum=selectionJournalMaximumId_(sheet,idHeader,prefix);
  return Math.max(allocation.maximum,range.idStart+range.count-1)+1;
}

function selectionSharedAppendRow_(sheet, headerInfo, records) {
  const allocation = selectionSharedAllocation_(sheet,headerInfo);
  if (!allocation) return sheet.getLastRow()+1;
  const range = allocation.range;
  records.forEach(record=>{
    const id = String(record[range.idHeader] || ""), suffix=id.startsWith(range.prefix)?id.slice(range.prefix.length):"";
    const number = /^\d+$/.test(suffix)?Number(suffix):NaN;
    if (!Number.isSafeInteger(number) || number<1 || (number>=range.idStart && number<range.idStart+range.count)) selectionJournalFail_("RESERVATION_CONFLICT","an append would use a reserved or invalid ID.");
    if (allocation.maximum!==null) allocation.maximum=Math.max(allocation.maximum,number);
  });
  const row = Math.max(sheet.getLastRow()+1,range.start+range.count);
  if (row+records.length-1>sheet.getMaxRows()) selectionJournalFail_("CAPACITY","shared append needs explicit grid expansion beyond reservations.");
  return row;
}

// Audit helpers sometimes run outside a workflow lock. Cover sequence+append
// together; already locked bulk/queue writers must never acquire a nested lock.
function selectionSharedAudit_(sheet, callback) {
  const lock=LockService.getScriptLock(); if (lock.hasLock()) return callback();
  if (!lock.tryLock(1000)) selectionJournalFail_("BUSY","another writer holds shared allocation.");
  try {
    SELECTION_FENCE_MEMO_=null;selectionFenceSnapshot_(sheet.getParent(),true);
    const result=callback();
    if (!SELECTION_FENCE_MEMO_?.state?.claim) SpreadsheetApp.flush();
    return result;
  }
  finally {SELECTION_FENCE_MEMO_=null;lock.releaseLock();}
}


// Phase 2A Step 7 public adapters; activation remains source-gated off.
// Metadata only: never load applicant, result, waitlist or candidate-plan rows.
function getInterviewSelectionOperationStatus(request) {
  requireRole_("ADMIN");
  if (!selectionRecoveryEnabled_()) return {enabled:false,phase:"DISABLED"};
  const input=request==null?{}:request,keys=Object.keys(input);
  if (typeof input!=="object" || Array.isArray(input) || keys.some(key=>!["operationId","requestKey","grade","drawId"].includes(key)) ||
      keys.some(key=>typeof input[key]!=="string" || !input[key] || input[key].length>128) ||
      (input.operationId || input.requestKey) && keys.length!==1 || input.drawId && !input.grade) selectionJournalFail_("INPUT","invalid operation status query.");
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(0)) return {enabled:true,phase:"BUSY"};
  try {
    const ss=SpreadsheetApp.getActiveSpreadsheet(),fence=selectionFenceSnapshot_(ss,true),state=fence.state;
    if (!state || selectionJournalNames_().some(name=>!ss.getSheetByName(name))) return {enabled:true,phase:"NOT_INITIALIZED"};
    const binding={spreadsheetId:String(ss.getId()),cycleId:String(getAdmissionsConfiguration_().cycleId || "").trim()};selectionJournalBinding_(state.binding,binding);
    const matches=claim=>(!input.operationId || claim.operationId===input.operationId) && (!input.requestKey || claim.intent.requestKey===input.requestKey) && (!input.grade || claim.intent.grade===input.grade) && (!input.drawId || claim.drawId===input.drawId && !claim.intent.reset);
    let operation=null,owns=false;
    if (state.claim && matches(state.claim)) {
      owns=true;const text=selectionJournalCell_(ss.getSheetByName(SELECTION_JOURNAL_V1_.operations),state.claim.operationRow);
      operation=text?selectionJournalUnpack_(text,"OPERATION"):{phase:"PREPARING",claim:state.claim};
      if (selectionJournalCanonical_(operation.claim)!==selectionJournalCanonical_(state.claim)) selectionJournalFail_("CORRUPT_CONTROL","status header disagrees with its coordinator.");
    } else if (input.operationId || input.requestKey || input.drawId) {
      operation=selectionJournalFindOperation_(ss,op=>matches(op.claim) && op.claim.intent.binding.cycleId===binding.cycleId);
    } else if (state.lastCommit) {
      const last=selectionJournalIdleCommit_(ss,state);if(matches(last.claim))operation=last;
    }
    const base={enabled:true,generation:state.generation,fenced:Boolean(state.claim)};
    if (!operation) return Object.assign(base,{phase:keys.length?"NOT_FOUND":"IDLE"});
    selectionJournalClaimShape_(operation.claim,binding);
    const committed=operation.phase==="COMMITTED",p=owns?state.preparation:operation.preparation,a=owns?state.application:null;
    if (!["PREPARING","APPLYING","COMMITTED"].includes(operation.phase)) selectionJournalFail_("CORRUPT_CONTROL","unknown status header phase.");
    if (owns && operation.phase!=="PREPARING" && (!a || selectionJournalCanonical_([operation.preparation,operation.reservation,operation.source])!==selectionJournalCanonical_([state.preparation,state.reservation,{inputs:a.inputs,draws:a.draws}]))) selectionJournalFail_("CORRUPT_CONTROL","status application anchors changed.");
    if (!committed && !owns) selectionJournalFail_("CORRUPT_CONTROL","unfinished operation has no coordinator owner.");
    if (p) selectionJournalPreparationShape_({claim:operation.claim,reservation:owns?state.reservation:operation.reservation,preparation:p});
    if (a) selectionJournalApplicationShape_(state);
    let prepared=0;
    if (p?.seal) {if(selectionJournalCanonical_(p.seal)!==selectionJournalCanonical_(selectionJournalPreparationSeal_(p.descriptor)))selectionJournalFail_("CORRUPT_CONTROL","status preparation seal is invalid.");prepared=p.descriptor.count;}
    else if (p) {
      const work=state.reservation.ranges.find(range=>range.name===SELECTION_JOURNAL_V1_.work),sheet=ss.getSheetByName(work.name);selectionJournalHeader_(sheet);
      if (String(sheet.getSheetId())!==work.sheetId || !Number.isSafeInteger(work.start) || work.start<2 || work.start+p.descriptor.units>sheet.getMaxRows()) selectionJournalFail_("CORRUPT_CONTROL","status work bounds changed.");
      const range=sheet.getRange(work.start+1,1,p.descriptor.units,1),values=range.getValues();if(range.getFormulas().some(row=>row[0]))selectionJournalFail_("CORRUPT_CONTROL","status work records cannot be formulas.");
      values.forEach((row,index)=>{if(row[0]==="")return;const unit=selectionJournalUnpack_(row[0],"PREPARATION_UNIT"),count=Math.min(p.descriptor.unitSize,p.descriptor.count-index*p.descriptor.unitSize);
        if(unit.operationId!==operation.claim.operationId || unit.ordinal!==index || unit.count!==count || unit.start!==state.reservation.ranges.find(range=>range.name===SELECTION_JOURNAL_V1_.plan).start+index*p.descriptor.unitSize)selectionJournalFail_("CORRUPT_CONTROL","status work identity is invalid.");prepared+=count;});
    }
    if (committed) selectionJournalCommitShape_(operation,ss);
    return Object.assign(base,{operationId:operation.claim.operationId,drawId:operation.claim.drawId,kind:operation.claim.intent.reset?"RESET":"SELECTION",grade:operation.claim.intent.grade,round:operation.claim.intent.expectedRound,
      phase:committed?"COMMITTED":a?a.phase:p?.seal?"PREPARED":"PREPARING",total:p?.descriptor.count || 0,prepared,applied:a?.cursor || (committed?p.descriptor.count:0),
      cleanupPending:committed && owns,canContinue:owns,summary:committed?operation.manifest.summary:null});
  } finally {lock.releaseLock();}
}

function startInterviewSelectionOperation(request) {
  requireRole_("ADMIN");if(!selectionRecoveryEnabled_())selectionJournalFail_("RECOVERY_DISABLED","recovery activation has not been approved.");
  const input=request || {},reset=input.type==="RESET",allowed=reset?["type","operationId","requestKey"]:["type","grade","expectedRound","requestKey"];
  if (!["SELECTION","RESET"].includes(input.type) || Object.keys(input).some(key=>!allowed.includes(key))) selectionJournalFail_("INPUT","invalid operation start request.");
  try {
    const result=reset?selectionJournalResetBegin_({operationId:input.operationId,requestKey:input.requestKey}):selectionJournalBegin_({grade:input.grade,expectedRound:input.expectedRound,requestKey:input.requestKey});
    return Object.assign(getInterviewSelectionOperationStatus({operationId:result.operationId}),{operationId:result.operationId,joined:result.status==="BUSY"});
  } catch(error) {return {enabled:true,error:{code:error.code || "UNCONFIRMED",message:error.message || String(error),needsStatus:true}};}
}

function continueInterviewSelectionOperation(operationId) {
  requireRole_("ADMIN");if(!selectionRecoveryEnabled_())selectionJournalFail_("RECOVERY_DISABLED","recovery activation has not been approved.");
  if (typeof operationId!=="string" || !/^SEL-[A-Za-z0-9_-]+$/.test(operationId)) selectionJournalFail_("INPUT","invalid continuation identity.");
  try {
    const status=getInterviewSelectionOperationStatus({operationId});
    if (status.phase==="BUSY") return status;
    if (!status.canContinue && status.phase!=="COMMITTED") selectionJournalFail_("IDENTITY_CONFLICT","this operation cannot be continued.");
    if (status.phase==="PREPARING") selectionJournalPrepare_(operationId,{maxUnits:1});
    else selectionJournalApply_(operationId,{batchSize:100,maxBatches:1});
    return getInterviewSelectionOperationStatus({operationId});
  } catch(error) {return {enabled:true,error:{code:error.code || "UNCONFIRMED",message:error.message || String(error),needsStatus:true}};}
}
