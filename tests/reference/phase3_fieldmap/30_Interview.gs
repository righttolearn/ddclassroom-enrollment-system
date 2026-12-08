

// ============================================================================
// INTERVIEW + FINAL ENROLLMENT
// ============================================================================

function getInterviewSchemaFast_(ss) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(INTERVIEW_SCHEMA_CACHE_KEY);
  const preparing = Boolean(selectionFenceSnapshot_(ss).state?.claim);
  const existingSchema = () => ({
    applicantsSheet: requireSheet_(ss, SHEETS.APPLICANTS),
    examResultsSheet: requireSheet_(ss, SHEETS.EXAM_RESULTS),
    interviewGroupsSheet: requireSheet_(ss, SHEETS.INTERVIEW_GROUPS),
    interviewRecordsSheet: requireSheet_(ss, SHEETS.INTERVIEW_RECORDS),
    interviewSelectionDrawsSheet: requireSheet_(ss, SHEETS.INTERVIEW_SELECTION_DRAWS),
    interviewSelectionResultsSheet: requireSheet_(ss, SHEETS.INTERVIEW_SELECTION_RESULTS),
    cohortsSheet: requireSheet_(ss, SHEETS.COHORTS),
    waitingListSheet: requireSheet_(ss, SHEETS.WAITING_LIST)
  });
  if (cached === "1" || preparing) {
    // Keep email-template initialization self-healing even when the sheet schema is cached.
    if (!preparing) ensureInterviewEmailTemplates_(ss);
    return existingSchema();
  }
  let schema;
  try {
    schema = ensureInterviewSchema_(ss);
  } catch (err) {
    // Writers already hold the lock, so only a read can see this. The check runs on a later load.
    if (err && err.code === "SJ_BUSY") return existingSchema();
    throw err;
  }
  try { cache.put(INTERVIEW_SCHEMA_CACHE_KEY, "1", SCHEMA_READY_TTL_SECONDS); } catch (_) {}
  return schema;
}

function ensureInterviewSchema_(ss) {
  return selectionFenceMaintenance_(ss, () => {
  const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
  ensureHeadersOnSheet_(applicantsSheet, [
    "Admissions Cycle",
    "Interview Selection Status",
    "Interview Selection Method",
    "Interview Selection Draw ID",
    "Interview Selection Rank",
    "Interview Selection Lottery Order",
    "Interview Selection At",
    "Interview Group",
    "Interview Result",
    "Interview Participation",
    "Interview Participation Reason",
    "Interview Participation Updated At",
    "Interview Participation Updated By",
    "Interview Invitation Sent At",
    "Interview Invitation Group",
    "Enrollment Cohort",
    "Enrollment Cohort ID",
    "Code of Conduct Sent At",
    "Code of Conduct Accepted At",
    "Code of Conduct File ID Sent",
    "Moodle Exported At",
    "Moodle Exported Cohort ID",
    "Enrollment Completed At",
    "Final Decision",
    "Waitlist Type",
    "Waitlist Status",
    "Waitlist Position",
    "Waitlist Source ID",
    "Waitlist Entered At",
    "Waitlist Email Sent At",
    "Waitlist Promoted At",
    "Waitlist Exit At",
    "Waitlist Exit Reason",
    "Enrollment Seat Status",
    "Enrollment Seat Occupied At",
    "Enrollment Seat Released At",
    "Enrollment Seat Release Reason"
  ]);

  const interviewGroupsSheet = ensureSheetWithHeaders_(ss, SHEETS.INTERVIEW_GROUPS, [
    "Interview Group ID",
    "Group Name",
    "Grade",
    "Interview Date",
    "Start Time",
    "End Time",
    "Meet Link",
    "Calendar Event ID",
    "Calendar Event Link",
    "Capacity",
    "Assigned Interviewer",
    "Assigned Interviewers",
    "Interview Started At",
    "Interview Started By",
    "Active",
    "Notes",
    "Created At",
    "Updated At"
  ]);

  migrateInterviewGroupGrades_(interviewGroupsSheet, applicantsSheet);

  const interviewRecordsSheet = ensureSheetWithHeaders_(ss, SHEETS.INTERVIEW_RECORDS, [
    "Interview Record ID",
    "Applicant ID",
    "Interview Group ID",
    "Attendance",
    "Interview Result",
    "Score",
    "Interviewer Notes",
    "Follow-up Required",
    "Entered By",
    "Entered At",
    "Updated At"
  ]);

  const interviewSelectionDrawHeaders = [
    "Draw ID",
    "Draw Seed",
    "Grade",
    "Round",
    "Enrollment Target",
    "Occupied Seats At Draw",
    "Remaining Seats At Draw",
    "Direct Percent",
    "Lottery Overbook Percent",
    "Selection Rule Version",
    "Interview Invite Buffer Percent",
    "Interview Invite Target",
    "Total Invite Percent",
    "Eligible Count",
    "Direct Count",
    "Lottery Selected Count",
    "Reserve Count",
    "Status",
    "Created By",
    "Created At",
    "Finalized At",
    "Reset By",
    "Reset At",
    "Notes",
    "Updated At"
  ];

  // V11 migration: an earlier schema migration could append a managed header
  // twice when the sheet-header cache was stale. Repair that safely before the
  // normal header validator runs, then ensure all required columns exist.
  const existingInterviewSelectionDrawsSheet = ss.getSheetByName(SHEETS.INTERVIEW_SELECTION_DRAWS);
  if (existingInterviewSelectionDrawsSheet) {
    repairDuplicateManagedHeaders_(existingInterviewSelectionDrawsSheet, interviewSelectionDrawHeaders);
  }
  const interviewSelectionDrawsSheet = ensureSheetWithHeaders_(
    ss,
    SHEETS.INTERVIEW_SELECTION_DRAWS,
    interviewSelectionDrawHeaders
  );

  const interviewSelectionResultsSheet = ensureSheetWithHeaders_(ss, SHEETS.INTERVIEW_SELECTION_RESULTS, [
    "Selection Result ID",
    "Draw ID",
    "Applicant ID",
    "Grade",
    "Exam Score",
    "Rank",
    "Selection Method",
    "Selection Status",
    "Lottery Order",
    "Created At",
    "Promoted At",
    "Updated At"
  ]);

  const cohortsSheet = ensureSheetWithHeaders_(ss, SHEETS.COHORTS, [
    "Cohort ID",
    "Cohort Name",
    "Grade",
    "Moodle Cohort ID",
    "Capacity",
    "Active",
    "Notes",
    "Created At",
    "Updated At"
  ]);

  const waitingListSheet = ensureSheetWithHeaders_(ss, SHEETS.WAITING_LIST, [
    "Waitlist Record ID",
    "Applicant ID",
    "Waitlist Type",
    "Grade",
    "Position",
    "Source ID",
    "Status",
    "Entered At",
    "Email Sent At",
    "Promoted At",
    "Exited At",
    "Exit Reason",
    "Updated At"
  ]);

  ensureInterviewEmailTemplates_(ss);
  return { applicantsSheet, examResultsSheet: requireSheet_(ss, SHEETS.EXAM_RESULTS), interviewGroupsSheet, interviewRecordsSheet, interviewSelectionDrawsSheet, interviewSelectionResultsSheet, cohortsSheet, waitingListSheet };
  });
}

function ensureInterviewEmailTemplates_(ss) {
  const sheet = requireSheet_(ss, SHEETS.EMAIL_TEMPLATES);
  const defaults = [
    {
      id: "TPL-INTERVIEW",
      name: "Interview Invitation",
      type: "INTERVIEW",
      subject: "DD Classroom Interview Invitation – {{afghanistanDate}}",
      body: [
        "<p>Dear {{name}},</p>",
        "<p>You have been invited to a DD Classroom admissions interview.</p>",
        "<p><strong>Interview group:</strong> {{interviewGroup}}</p>",
        "<p><strong>Date (Afghanistan):</strong> {{afghanistanDate}}<br>",
        "<strong>Hijri Shamsi:</strong> {{afghanistanSolarHijriDate}}<br>",
        "<strong>Time (Afghanistan):</strong> {{afghanistanStartTime}} – {{afghanistanEndTime}}</p>",
        "<p><strong>Google Meet:</strong><br><a href=\"{{meetLink}}\">{{meetLink}}</a></p>",
        "<p>Please join the meeting on time and use your full name when joining.</p>",
        "<p>Thank you,<br>DD Classroom Admissions Team</p>"
      ].join("")
    },
    {
      id: "TPL-CODE-OF-CONDUCT",
      name: "Code of Conduct",
      type: "CODE_OF_CONDUCT",
      subject: "Congratulations – You Have Been Accepted to DD Classroom – {{cohortName}}",
      body: [
        "<p>Dear {{name}},</p>",
        "<p>Congratulations! You have been accepted to DD Classroom.</p>",
        "<p>Your assigned cohort is <strong>{{cohortName}}</strong>.</p>",
        "<p>The DD Classroom Code of Conduct is attached to this email. Please read it carefully and keep this email for your records.</p>",
        "<p>Please ask your parent or guardian to read it and confirm using this form: <a href=\"{{acceptanceFormLink}}\">Code of Conduct Acceptance Form</a></p>",
        "<p>Thank you,<br>DD Classroom Admissions Team</p>"
      ].join("")
    },
    {
      id: "TPL-WAITLIST-INTERVIEW",
      name: "Interview Waiting List",
      type: "WAITLIST_INTERVIEW",
      subject: "DD Classroom Admissions – Interview Waiting List",
      body: [
        "<p>Dear {{name}},</p>",
        "<p>You have successfully passed the DD Classroom Entry Exam.</p>",
        "<p>Because the number of applicants is higher than the number of available Interview places, your application has been placed on the <strong>Interview Waiting List</strong> for {{grade}}.</p>",
        "<p>If an Interview place becomes available, the admissions team will contact you with the next steps.</p>",
        "<p>Please keep an eye on your email. Being placed on the waiting list does not guarantee an Interview place.</p>",
        "<p>Thank you,<br>DD Classroom Admissions Team</p>"
      ].join("")
    },
    {
      id: "TPL-WAITLIST-ENROLLMENT",
      name: "Enrollment Waiting List",
      type: "WAITLIST_ENROLLMENT",
      subject: "DD Classroom Admissions – Enrollment Waiting List",
      body: [
        "<p>Dear {{name}},</p>",
        "<p>You have successfully passed the DD Classroom admissions Interview.</p>",
        "<p>All currently available enrollment seats for {{grade}} are occupied, so your application has been placed on the <strong>Enrollment Waiting List</strong>.</p>",
        "<p>If a seat becomes available because another selected student withdraws, declines, or leaves, the admissions team may contact you to continue the enrollment process.</p>",
        "<p>Please keep an eye on your email. Being placed on the waiting list does not guarantee enrollment.</p>",
        "<p>Thank you,<br>DD Classroom Admissions Team</p>"
      ].join("")
    }
  ];

  const h = getSheetHeaderMap_(sheet);
  const idIndex = requireHeaderIndex_(h, "Template ID");
  const ids = sheet.getLastRow() >= 2
    ? sheet.getRange(2, idIndex + 1, sheet.getLastRow() - 1, 1).getDisplayValues().flat()
    : [];
  let changed = false;
  defaults.forEach(t => {
    const offset = ids.findIndex(value => (value || "").toString().trim() === t.id);
    if (offset >= 0) {
      // Upgrade the original system-generated Code of Conduct link template to
      // the attachment wording without overwriting a genuinely customized template.
      if (t.id === "TPL-CODE-OF-CONDUCT") {
        const rowNumber = offset + 2;
        const existing = getRowObject_(sheet, rowNumber);
        const existingBody = (existing["Body"] || "").toString().trim();
        if (existingBody.includes("{{codeOfConductUrl}}") && existingBody.includes("Open Code of Conduct")) {
          updateRowFields_(sheet, rowNumber, { "Body": t.body, "Updated At": new Date() });
          changed = true;
        }
      }
      return;
    }
    appendRecordByHeaders_(sheet, {
      "Template ID": t.id,
      "Template Name": t.name,
      "Email Type": t.type,
      "Subject": t.subject,
      "Body": t.body,
      "Active": "YES",
      "Updated At": new Date()
    });
    changed = true;
  });
  if (changed) CacheService.getScriptCache().remove(CACHE.EMAIL_TEMPLATES);
}

/**
 * Interview group staffing (Release B): legacy groups store one interviewer in
 * "Assigned Interviewer". New groups also store a JSON array in
 * "Assigned Interviewers". Keep the old single-email field for compatibility
 * with historical records and integrations, but use the array for permissions.
 */
function normalizeInterviewGroupInterviewers_(interviewers, legacyInterviewer) {
  let raw = interviewers;
  if (typeof raw === "string") {
    const value = raw.trim();
    if (value.startsWith("[")) {
      try { raw = JSON.parse(value); }
      catch (_) { raw = []; }
    } else {
      // A single plain email is tolerated as a backward-compatible input.
      raw = value ? [value] : [];
    }
  }
  if (!Array.isArray(raw)) raw = [];
  const emails = [];
  const seen = new Set();
  raw.concat(legacyInterviewer ? [legacyInterviewer] : []).forEach(item => {
    const email = normalizeEmail_(item);
    if (!email || seen.has(email)) return;
    seen.add(email);
    emails.push(email);
  });
  return emails;
}

function getAssignedInterviewersForGroup_(group) {
  if (!group) return [];
  return normalizeInterviewGroupInterviewers_(group.assignedInterviewers, group.assignedInterviewer);
}

function isAssignedInterviewerForGroup_(group, email) {
  const normalized = normalizeEmail_(email);
  return Boolean(normalized && getAssignedInterviewersForGroup_(group).includes(normalized));
}

function sameInterviewerSet_(a, b) {
  const sorted = arr => [...new Set(arr)].sort().join("\n");
  return sorted(a) === sorted(b);
}

function getInterviewGroupMap_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const h = getSheetHeaderMap_(sheet);
  const range = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length);
  const rows = range.getValues();
  const display = range.getDisplayValues();
  const idx = name => requireHeaderIndex_(h, name);
  rows.forEach((row, i) => {
    const groupId = (row[idx("Interview Group ID")] || "").toString().trim();
    if (!groupId) return;
    const legacyInterviewer = normalizeEmail_(row[idx("Assigned Interviewer")]);
    // Older deployments may have populated the schema cache before this
    // column was introduced. They still load as single-interviewer groups.
    const groupInterviewersIndex = h.map["Assigned Interviewers"];
    const assignedInterviewers = normalizeInterviewGroupInterviewers_(
      groupInterviewersIndex === undefined ? [] : row[groupInterviewersIndex],
      legacyInterviewer
    );
    map[groupId] = {
      groupId,
      groupName: (row[idx("Group Name")] || "").toString().trim(),
      grade: normalizeEntryExamGrade_(row[idx("Grade")]) || (row[idx("Grade")] || "").toString().trim(),
      interviewDate: normalizeIsoDate_(row[idx("Interview Date")]) || (row[idx("Interview Date")] || "").toString().trim(),
      startTime: normalizeClockTime_(display[i][idx("Start Time")]) || normalizeClockTime_(row[idx("Start Time")]) || "",
      endTime: normalizeClockTime_(display[i][idx("End Time")]) || normalizeClockTime_(row[idx("End Time")]) || "",
      meetLink: (row[idx("Meet Link")] || "").toString().trim(),
      calendarEventId: (row[idx("Calendar Event ID")] || "").toString().trim(),
      calendarEventLink: (row[idx("Calendar Event Link")] || "").toString().trim(),
      capacity: Math.max(0, Number(row[idx("Capacity")]) || 0),
      assignedInterviewer: legacyInterviewer || assignedInterviewers[0] || "",
      assignedInterviewers,
      interviewStartedAt: formatDateForWeb_(row[idx("Interview Started At")]),
      interviewStartedAtMillis: row[idx("Interview Started At")] instanceof Date ? row[idx("Interview Started At")].getTime() : 0,
      interviewStartedBy: normalizeEmail_(row[idx("Interview Started By")]),
      active: normalizeUpper_(row[idx("Active")]) || "YES",
      notes: (row[idx("Notes")] || "").toString().trim()
    };
  });
  return map;
}

function getInterviewGroupAssignedGrades_(applicantsSheet, groupId) {
  const id = (groupId || "").toString().trim();
  if (!id || !applicantsSheet || applicantsSheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(applicantsSheet);
  const count = applicantsSheet.getLastRow() - 1;
  const groupIndex = requireHeaderIndex_(h, "Interview Group");
  const entryIndex = requireHeaderIndex_(h, "Entry Exam Grade");
  const appliedIndex = requireHeaderIndex_(h, "Applied Grade");
  const groups = applicantsSheet.getRange(2, groupIndex + 1, count, 1).getDisplayValues().flat();
  const entryGrades = applicantsSheet.getRange(2, entryIndex + 1, count, 1).getDisplayValues().flat();
  const appliedGrades = applicantsSheet.getRange(2, appliedIndex + 1, count, 1).getDisplayValues().flat();
  const grades = new Set();
  for (let i = 0; i < count; i++) {
    if ((groups[i] || "").toString().trim() !== id) continue;
    const grade = normalizeEntryExamGrade_(entryGrades[i]) || normalizeEntryExamGrade_(appliedGrades[i]);
    if (grade) grades.add(grade);
  }
  return [...grades];
}

function migrateInterviewGroupGrades_(interviewGroupsSheet, applicantsSheet) {
  if (!interviewGroupsSheet || interviewGroupsSheet.getLastRow() < 2) return 0;
  const h = getSheetHeaderMap_(interviewGroupsSheet);
  const rows = interviewGroupsSheet.getRange(2, 1, interviewGroupsSheet.getLastRow() - 1, h.headers.length).getValues();
  const idIndex = requireHeaderIndex_(h, "Interview Group ID");
  const gradeIndex = requireHeaderIndex_(h, "Grade");
  let migrated = 0;
  rows.forEach((row, index) => {
    const groupId = (row[idIndex] || "").toString().trim();
    if (!groupId || normalizeEntryExamGrade_(row[gradeIndex])) return;
    const grades = getInterviewGroupAssignedGrades_(applicantsSheet, groupId);
    if (grades.length !== 1) return;
    updateRowFields_(interviewGroupsSheet, index + 2, { "Grade":grades[0], "Updated At":new Date() });
    migrated++;
  });
  return migrated;
}

function validateInterviewApplicantMatchesGroupGrade_(applicant, group, applicantId) {
  if (!group || !group.grade) throw new Error("This interview group does not have a Grade. Edit the group and select its grade before assigning or inviting applicants.");
  const applicantGrade = getApplicantAdmissionsGrade_(applicant);
  if (!applicantGrade) throw new Error(`${applicantId || applicant["Applicant ID"] || "Applicant"} does not have a valid admissions grade.`);
  if (applicantGrade !== group.grade) {
    throw new Error(`${applicantId || applicant["Applicant ID"] || "Applicant"} is ${applicantGrade} and cannot be assigned to ${group.groupName}, which is a ${group.grade} interview group.`);
  }
  return applicantGrade;
}

function getInterviewGroupRecordById_(sheet, groupId) {
  return getInterviewGroupMap_(sheet)[(groupId || "").toString().trim()] || null;
}
function getInterviewGroupStartMillis_(group) {
  if (!group) return null;
  const dateText = normalizeIsoDate_(group.interviewDate);
  const timeText = normalizeClockTime_(group.startTime);
  if (!dateText || !timeText) return null;
  return parseDateTimeInTimeZone_(`${dateText} ${timeText}:00`, ADMISSIONS_SCHEDULING_TIME_ZONE);
}

function hasInterviewGroupStarted_(group, nowMillis) {
  const startsAtMillis = getInterviewGroupStartMillis_(group);
  if (!startsAtMillis) return false;
  const now = Number.isFinite(nowMillis) ? nowMillis : Date.now();
  return now >= startsAtMillis;
}

// Invitations stay open after the scheduled time until a Reviewer presses Start (which needs every member invited), so nobody is left uninvited.
function interviewInvitationsOpen_(group) {
  return Boolean(group && getInterviewGroupStartMillis_(group) && !(Number(group.interviewStartedAtMillis || 0) > 0));
}

function interviewGroupHasRecords_(recordsSheet, groupId) {
  const id = (groupId || "").toString().trim();
  if (!id || !recordsSheet || recordsSheet.getLastRow() < 2) return false;
  const h = getSheetHeaderMap_(recordsSheet);
  const gi = requireHeaderIndex_(h, "Interview Group ID");
  return recordsSheet.getRange(2, gi + 1, recordsSheet.getLastRow() - 1, 1)
    .getDisplayValues().flat().some(value => (value || "").toString().trim() === id);
}

function getInterviewGroupSessionState_(group, nowMillis, hasInterviewRecords) {
  if (!group) return { assignmentOpen:false, sessionStatus:"UNAVAILABLE", startsAtMillis:null, started:false, manuallyStarted:false };
  const startsAtMillis = getInterviewGroupStartMillis_(group);
  const explicitStartedAtMillis = Number(group.interviewStartedAtMillis || 0) || 0;
  const manuallyStarted = explicitStartedAtMillis > 0;
  const started = manuallyStarted || Boolean(hasInterviewRecords) || hasInterviewGroupStarted_(group, nowMillis);
  const active = normalizeUpper_(group.active) === "YES";
  if (!startsAtMillis && !hasInterviewRecords && !manuallyStarted) return { assignmentOpen:false, sessionStatus:active ? "UNSCHEDULED" : "INACTIVE", startsAtMillis:null, started:false, manuallyStarted:false };
  if (!active) return { assignmentOpen:false, sessionStatus:started ? "INACTIVE_STARTED" : "INACTIVE", startsAtMillis, started, manuallyStarted, explicitStartedAtMillis };
  if (started) return { assignmentOpen:false, sessionStatus:"STARTED", startsAtMillis, started:true, manuallyStarted, explicitStartedAtMillis };
  return { assignmentOpen:true, sessionStatus:"UPCOMING", startsAtMillis, started:false, manuallyStarted:false, explicitStartedAtMillis:0 };
}

function addInterviewHistoricalMembershipFromAudit_(auditSheet, membershipMap) {
  if (!auditSheet || auditSheet.getLastRow() < 2) return;
  const h = getSheetHeaderMap_(auditSheet);
  const count = auditSheet.getLastRow() - 1;
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const actioni = requireHeaderIndex_(h, "Action");
  const newi = requireHeaderIndex_(h, "New Value");

  // Invitations are a small share of the log, so find their rows, then read only those.
  const rows = auditSheet.getRange(2, actioni + 1, count, 1)
    .createTextFinder("INTERVIEW_INVITATION_").findAll().map(match => match.getRow());
  if (!rows.length) return;
  const reader = getSheetProjectionReader_(auditSheet, [h.headers[ai], h.headers[actioni], h.headers[newi]], false, rows);

  for (let i = 0; i < reader.count; i++) {
    const applicantId = (reader.valueAt(h.headers[ai], i) || "").toString().trim();
    if (!applicantId) continue;
    const action = normalizeUpper_(reader.valueAt(h.headers[actioni], i));
    if (!["INTERVIEW_INVITATION_SENT", "INTERVIEW_INVITATION_RESENT"].includes(action)) continue;
    const groupId = (reader.valueAt(h.headers[newi], i) || "").toString().trim();
    if (!groupId || !membershipMap[groupId]) continue;
    membershipMap[groupId].add(applicantId);
  }
}

function getInterviewGroupHistoricalMemberIds_(ss, schema, groupId) {
  const id = (groupId || "").toString().trim();
  const members = new Set();
  if (!id) return members;

  const applicantsSheet = schema.applicantsSheet;
  if (applicantsSheet && applicantsSheet.getLastRow() >= 2) {
    const h = getSheetHeaderMap_(applicantsSheet);
    const count = applicantsSheet.getLastRow() - 1;
    const ai = requireHeaderIndex_(h, "Applicant ID");
    const gi = requireHeaderIndex_(h, "Interview Group");
    const applicantIds = applicantsSheet.getRange(2, ai + 1, count, 1).getDisplayValues().flat();
    const groupIds = applicantsSheet.getRange(2, gi + 1, count, 1).getDisplayValues().flat();
    for (let i = 0; i < count; i++) {
      if ((groupIds[i] || "").toString().trim() !== id) continue;
      const applicantId = (applicantIds[i] || "").toString().trim();
      if (applicantId) members.add(applicantId);
    }
  }

  const recordsSheet = schema.interviewRecordsSheet;
  if (recordsSheet && recordsSheet.getLastRow() >= 2) {
    const h = getSheetHeaderMap_(recordsSheet);
    const count = recordsSheet.getLastRow() - 1;
    const ai = requireHeaderIndex_(h, "Applicant ID");
    const gi = requireHeaderIndex_(h, "Interview Group ID");
    const applicantIds = recordsSheet.getRange(2, ai + 1, count, 1).getDisplayValues().flat();
    const groupIds = recordsSheet.getRange(2, gi + 1, count, 1).getDisplayValues().flat();
    for (let i = 0; i < count; i++) {
      if ((groupIds[i] || "").toString().trim() !== id) continue;
      const applicantId = (applicantIds[i] || "").toString().trim();
      if (applicantId) members.add(applicantId);
    }
  }

  const auditSheet = ss.getSheetByName(SHEETS.AUDIT_LOG);
  if (auditSheet && auditSheet.getLastRow() >= 2) {
    const h = getSheetHeaderMap_(auditSheet);
    const count = auditSheet.getLastRow() - 1;
    const ai = requireHeaderIndex_(h, "Applicant ID");
    const actioni = requireHeaderIndex_(h, "Action");
    const newi = requireHeaderIndex_(h, "New Value");
    const applicantIds = auditSheet.getRange(2, ai + 1, count, 1).getDisplayValues().flat();
    const actions = auditSheet.getRange(2, actioni + 1, count, 1).getDisplayValues().flat();
    const newValues = auditSheet.getRange(2, newi + 1, count, 1).getDisplayValues().flat();
    for (let i = 0; i < count; i++) {
      const action = normalizeUpper_(actions[i]);
      if (!["INTERVIEW_INVITATION_SENT", "INTERVIEW_INVITATION_RESENT"].includes(action)) continue;
      if ((newValues[i] || "").toString().trim() !== id) continue;
      const applicantId = (applicantIds[i] || "").toString().trim();
      if (applicantId) members.add(applicantId);
    }
  }
  return members;
}

function getInterviewGroupHistoricalAssignedGrades_(ss, schema, groupId) {
  const memberIds = getInterviewGroupHistoricalMemberIds_(ss, schema, groupId);
  if (!memberIds.size || !schema.applicantsSheet || schema.applicantsSheet.getLastRow() < 2) return [];
  const slice = getApplicantRowsByIds_(schema.applicantsSheet, [...memberIds]);
  const h = slice.headerInfo;
  const grades = new Set();
  slice.rows.forEach(entry => {
    const applicant = rowToObject_(h.headers, entry.values);
    const grade = getApplicantAdmissionsGrade_(applicant);
    if (grade) grades.add(grade);
  });
  return [...grades];
}

function getInterviewGroupMemberDetails(groupId) {
  requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Interview Group ID is required.");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getInterviewSchemaFast_(ss);
  const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
  if (!group) throw new Error("Interview group could not be found.");

  const historicalIds = getInterviewGroupHistoricalMemberIds_(ss, schema, id);
  const recordMap = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  const groupMap = getInterviewGroupMap_(schema.interviewGroupsSheet);
  const currentMembers = [];
  const pastMembers = [];

  if (schema.applicantsSheet.getLastRow() >= 2 && historicalIds.size) {
    const memberSlice = getApplicantRowsByIds_(schema.applicantsSheet, [...historicalIds]);
    const h = memberSlice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    memberSlice.rows.forEach(entry => {
      const row = entry.values;
      const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId || !historicalIds.has(applicantId)) return;
      const currentGroupId = (row[idx("Interview Group")] || "").toString().trim();
      const currentStage = normalizeWorkflowStage_(row[idx("Current Stage")]);
      const record = recordMap[`${applicantId}|${id}`] || null;
      const stillInThisGroup = currentGroupId === id;
      const member = {
        applicantId,
        fullName: row[idx("Full Name")] || "",
        email: row[idx("Email")] || "",
        grade: normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) || normalizeEntryExamGrade_(row[idx("Applied Grade")]) || "",
        currentStage,
        currentGroupId,
        currentGroupName: currentGroupId && groupMap[currentGroupId] ? groupMap[currentGroupId].groupName : "",
        interviewResult: record ? record.result : (stillInThisGroup ? (normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING) : ""),
        attendance: record ? record.attendance : "",
        score: record ? record.score : "",
        followUpRequired: record ? record.followUpRequired : "NO",
        enteredAt: record ? record.enteredAt : "",
        notes: record ? record.notes : ""
      };
      if (currentStage === STAGES.INTERVIEW && currentGroupId === id) currentMembers.push(member);
      else pastMembers.push(member);
    });
  }

  currentMembers.sort((a,b) => a.applicantId.localeCompare(b.applicantId));
  pastMembers.sort((a,b) => a.applicantId.localeCompare(b.applicantId));
  const hasRecords = [...historicalIds].some(applicantId => !!recordMap[`${applicantId}|${id}`]);
  const state = getInterviewGroupSessionState_(group, undefined, hasRecords);
  return {
    group: Object.assign({}, group, {
      assignmentOpen: state.assignmentOpen,
      sessionStatus: state.sessionStatus,
      historicalAssignedCount: historicalIds.size,
      currentMemberCount: currentMembers.length,
      pastMemberCount: pastMembers.length,
      remainingCapacity: state.assignmentOpen ? Math.max(0, Number(group.capacity || 0) - currentMembers.length) : 0
    }),
    currentMembers,
    pastMembers
  };
  });
}

function getInterviewInvitationArchiveMap_(auditSheet) {
  const map = {};
  if (!auditSheet || auditSheet.getLastRow() < 2) return map;
  const h = getSheetHeaderMap_(auditSheet);
  const rows = auditSheet.getRange(2, 1, auditSheet.getLastRow() - 1, h.headers.length).getValues();
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const actioni = requireHeaderIndex_(h, "Action");
  const newi = requireHeaderIndex_(h, "New Value");
  const ti = requireHeaderIndex_(h, "Timestamp");
  rows.forEach((row, rowIndex) => {
    const action = normalizeUpper_(row[actioni]);
    if (!["INTERVIEW_INVITATION_SENT", "INTERVIEW_INVITATION_RESENT"].includes(action)) return;
    const applicantId = (row[ai] || "").toString().trim();
    const groupId = (row[newi] || "").toString().trim();
    if (!applicantId || !groupId) return;
    const key = `${applicantId}|${groupId}`;
    const timestamp = toTimestamp_(row[ti]);
    const order = timestamp === null ? rowIndex : timestamp;
    const existing = map[key];
    if (existing && existing._order > order) return;
    map[key] = {
      sentAt: row[ti] ? formatDateForWeb_(row[ti]) : "",
      action,
      _order: order
    };
  });
  Object.keys(map).forEach(key => delete map[key]._order);
  return map;
}

function getInterviewArchiveData() {
  return withApplicantRowsMemo_(SpreadsheetApp.getActiveSpreadsheet(), () => getInterviewArchiveDataBuild_());
}

function getInterviewArchiveDataBuild_() {
  const admin = requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getInterviewSchemaFast_(ss);
  const groupMap = getInterviewGroupMap_(schema.interviewGroupsSheet);
  const groups = Object.values(groupMap);
  const applicantsById = {};
  const currentMemberCounts = {};
  const historicalMemberSets = {};
  groups.forEach(group => {
    currentMemberCounts[group.groupId] = 0;
    historicalMemberSets[group.groupId] = new Set();
  });

  const applicantsSheet = schema.applicantsSheet;
  if (applicantsSheet.getLastRow() >= 2) {
    const archiveSlice = getApplicantRowsByCheapFilter_(
      applicantsSheet,
      ["Interview Group"],
      light => Boolean((light["Interview Group"] || "").toString().trim())
    );
    const h = archiveSlice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    archiveSlice.rows.forEach(entry => {
      const row = entry.values;
      const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId) return;
      const interviewGroupId = (row[idx("Interview Group")] || "").toString().trim();
      const currentStage = normalizeWorkflowStage_(row[idx("Current Stage")]);
      const applicant = {
        applicantId,
        fullName: row[idx("Full Name")] || "",
        email: normalizeEmail_(row[idx("Email")]),
        grade: normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) || normalizeEntryExamGrade_(row[idx("Applied Grade")]) || "",
        currentStage,
        currentGroupId: interviewGroupId,
        currentGroupName: interviewGroupId && groupMap[interviewGroupId] ? groupMap[interviewGroupId].groupName : "",
        interviewResult: normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING,
        interviewParticipation: normalizeUpper_(row[idx("Interview Participation")]) || INTERVIEW_PARTICIPATION.ACTIVE,
        interviewParticipationReason: (row[idx("Interview Participation Reason")] || "").toString().trim(),
        interviewParticipationUpdatedAt: row[idx("Interview Participation Updated At")] ? formatDateForWeb_(row[idx("Interview Participation Updated At")]) : "",
        interviewParticipationUpdatedBy: normalizeEmail_(row[idx("Interview Participation Updated By")]),
        invitationSentAt: row[idx("Interview Invitation Sent At")] ? formatDateForWeb_(row[idx("Interview Invitation Sent At")]) : "",
        invitationGroup: (row[idx("Interview Invitation Group")] || "").toString().trim()
      };
      applicantsById[applicantId] = applicant;
      if (interviewGroupId && historicalMemberSets[interviewGroupId]) {
        historicalMemberSets[interviewGroupId].add(applicantId);
        if (currentStage === STAGES.INTERVIEW) currentMemberCounts[interviewGroupId]++;
      }
    });
  }

  const recordByGroupMap = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  const groupsWithRecords = new Set();
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    if (!groupId) return;
    groupsWithRecords.add(groupId);
    if (historicalMemberSets[groupId] && applicantId) historicalMemberSets[groupId].add(applicantId);
  });

  const auditSheet = ss.getSheetByName(SHEETS.AUDIT_LOG);
  addInterviewHistoricalMembershipFromAudit_(auditSheet, historicalMemberSets);
  const invitationMap = getInterviewInvitationArchiveMap_(auditSheet);

  const finalResults = new Set([
    INTERVIEW_RESULTS.PASSED,
    INTERVIEW_RESULTS.DID_NOT_PASS,
    INTERVIEW_RESULTS.ABSENT,
    INTERVIEW_RESULTS.RESCHEDULED
  ]);
  const interviewHistory = [];
  const historyKeys = new Set();

  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    const record = recordByGroupMap[key];
    const result = normalizeUpper_(record && record.result) || INTERVIEW_RESULTS.PENDING;
    const attendance = normalizeUpper_(record && record.attendance) || INTERVIEW_ATTENDANCE.PENDING;
    const attendanceOutcome = attendance === INTERVIEW_ATTENDANCE.ABSENT || attendance === INTERVIEW_ATTENDANCE.RESCHEDULED;
    if (!finalResults.has(result) && !attendanceOutcome) return;
    const applicant = applicantsById[applicantId] || {
      applicantId, fullName:"", email:"", grade:"", currentStage:"", currentGroupId:"", currentGroupName:"", interviewResult:result, invitationSentAt:"", invitationGroup:""
    };
    const group = groupMap[groupId] || null;
    const invitation = invitationMap[key] || null;
    const fallbackInvitation = applicant.invitationGroup === groupId ? applicant.invitationSentAt : "";
    interviewHistory.push({
      applicantId,
      fullName: applicant.fullName || "",
      email: applicant.email || "",
      grade: (group && group.grade) || applicant.grade || "",
      interviewGroupId: groupId,
      interviewGroupName: (group && group.groupName) || groupId,
      interviewDate: (group && group.interviewDate) || "",
      startTime: (group && group.startTime) || "",
      endTime: (group && group.endTime) || "",
      assignedInterviewer: group ? (group.assignedInterviewer || "") : "",
      assignedInterviewers: group ? getAssignedInterviewersForGroup_(group) : [],
      groupActive: group ? (normalizeUpper_(group.active) || "YES") : "NO",
      invitationSentAt: invitation ? invitation.sentAt : (fallbackInvitation || ""),
      historyType: "INTERVIEW_RECORD",
      outcome: result !== INTERVIEW_RESULTS.PENDING ? result : (attendanceOutcome ? attendance : INTERVIEW_RESULTS.PENDING),
      participationStatus: applicant.interviewParticipation || INTERVIEW_PARTICIPATION.ACTIVE,
      attendance,
      result,
      score: record.score,
      notes: record.notes || "",
      followUpRequired: record.followUpRequired === "YES" ? "YES" : "NO",
      enteredBy: record.enteredBy || "",
      enteredAt: record.enteredAt || "",
      currentStage: applicant.currentStage || "",
      currentGroupId: applicant.currentGroupId || "",
      currentGroupName: applicant.currentGroupName || ""
    });
    historyKeys.add(key);
  });

  // Backward compatibility for legacy final Interview Result values that predate
  // the Interview Records sheet. Keep them visible when the applicant still has
  // the historical group reference.
  Object.values(applicantsById).forEach(applicant => {
    const groupId = applicant.currentGroupId || "";
    const result = normalizeUpper_(applicant.interviewResult) || INTERVIEW_RESULTS.PENDING;
    const key = `${applicant.applicantId}|${groupId}`;
    if (!groupId || !finalResults.has(result) || historyKeys.has(key)) return;
    const group = groupMap[groupId] || null;
    const invitation = invitationMap[key] || null;
    interviewHistory.push({
      applicantId: applicant.applicantId,
      fullName: applicant.fullName || "",
      email: applicant.email || "",
      grade: (group && group.grade) || applicant.grade || "",
      interviewGroupId: groupId,
      interviewGroupName: (group && group.groupName) || groupId,
      interviewDate: (group && group.interviewDate) || "",
      startTime: (group && group.startTime) || "",
      endTime: (group && group.endTime) || "",
      assignedInterviewer: group ? (group.assignedInterviewer || "") : "",
      assignedInterviewers: group ? getAssignedInterviewersForGroup_(group) : [],
      groupActive: group ? (normalizeUpper_(group.active) || "YES") : "NO",
      invitationSentAt: invitation ? invitation.sentAt : (applicant.invitationGroup === groupId ? applicant.invitationSentAt : ""),
      historyType: "INTERVIEW_RECORD",
      outcome: result,
      participationStatus: applicant.interviewParticipation || INTERVIEW_PARTICIPATION.ACTIVE,
      attendance: result === INTERVIEW_RESULTS.ABSENT ? INTERVIEW_ATTENDANCE.ABSENT : (result === INTERVIEW_RESULTS.RESCHEDULED ? INTERVIEW_ATTENDANCE.RESCHEDULED : INTERVIEW_ATTENDANCE.PRESENT),
      result,
      score: "",
      notes: "",
      followUpRequired: "NO",
      enteredBy: "",
      enteredAt: "",
      currentStage: applicant.currentStage || "",
      currentGroupId: applicant.currentGroupId || "",
      currentGroupName: applicant.currentGroupName || ""
    });
  });

  // Participation closure is a lifecycle outcome, not a committee Interview result.
  Object.values(applicantsById).forEach(applicant => {
    const participation = normalizeUpper_(applicant.interviewParticipation) || INTERVIEW_PARTICIPATION.ACTIVE;
    if (participation === INTERVIEW_PARTICIPATION.ACTIVE) return;
    const legacyClosureReason = participation === INTERVIEW_PARTICIPATION.DECLINED
      ? "Declined interview"
      : participation === INTERVIEW_PARTICIPATION.WITHDRAWN
        ? "No longer interested"
        : participation === INTERVIEW_PARTICIPATION.NO_SHOW_CLOSED
          ? "Repeated absence / no response"
          : "Closed";
    const closureReason = applicant.interviewParticipationReason || legacyClosureReason;

    const groupId = applicant.currentGroupId || "";
    const group = groupId ? (groupMap[groupId] || null) : null;
    const key = groupId ? `${applicant.applicantId}|${groupId}` : "";
    const record = key ? (recordByGroupMap[key] || null) : null;
    const invitation = key ? (invitationMap[key] || null) : null;

    interviewHistory.push({
      applicantId: applicant.applicantId,
      fullName: applicant.fullName || "",
      email: applicant.email || "",
      grade: (group && group.grade) || applicant.grade || "",
      interviewGroupId: groupId,
      interviewGroupName: (group && group.groupName) || groupId || "Not assigned",
      interviewDate: (group && group.interviewDate) || "",
      startTime: (group && group.startTime) || "",
      endTime: (group && group.endTime) || "",
      assignedInterviewer: group ? (group.assignedInterviewer || "") : "",
      assignedInterviewers: group ? getAssignedInterviewersForGroup_(group) : [],
      groupActive: group ? (normalizeUpper_(group.active) || "YES") : "NO",
      invitationSentAt: invitation ? invitation.sentAt : (applicant.invitationGroup === groupId ? applicant.invitationSentAt : ""),
      historyType: "PARTICIPATION",
      outcome: INTERVIEW_PARTICIPATION.CLOSED,
      participationStatus: INTERVIEW_PARTICIPATION.CLOSED,
      attendance: record ? (normalizeUpper_(record.attendance) || INTERVIEW_ATTENDANCE.PENDING) : INTERVIEW_ATTENDANCE.PENDING,
      result: "",
      score: record ? record.score : "",
      notes: closureReason,
      followUpRequired: "NO",
      enteredBy: applicant.interviewParticipationUpdatedBy || "",
      enteredAt: applicant.interviewParticipationUpdatedAt || "",
      currentStage: applicant.currentStage || "",
      currentGroupId: applicant.currentGroupId || "",
      currentGroupName: applicant.currentGroupName || ""
    });
  });

  interviewHistory.sort((a, b) => {
    const dateCompare = (b.interviewDate || "").localeCompare(a.interviewDate || "");
    if (dateCompare) return dateCompare;
    const groupCompare = (a.interviewGroupName || "").localeCompare(b.interviewGroupName || "", undefined, { sensitivity:"base" });
    if (groupCompare) return groupCompare;
    return (a.applicantId || "").localeCompare(b.applicantId || "");
  });

  const resultSummaryByGroup = {};
  interviewHistory.forEach(item => {
    if (item.historyType === "PARTICIPATION" || !item.interviewGroupId) return;
    if (!resultSummaryByGroup[item.interviewGroupId]) resultSummaryByGroup[item.interviewGroupId] = { total:0, passed:0, didNotPass:0, absent:0, rescheduled:0 };
    const summary = resultSummaryByGroup[item.interviewGroupId];
    const outcome = normalizeUpper_(item.outcome || item.result);
    summary.total++;
    if (outcome === INTERVIEW_RESULTS.PASSED) summary.passed++;
    else if (outcome === INTERVIEW_RESULTS.DID_NOT_PASS) summary.didNotPass++;
    else if (outcome === INTERVIEW_ATTENDANCE.ABSENT) summary.absent++;
    else if (outcome === INTERVIEW_ATTENDANCE.RESCHEDULED) summary.rescheduled++;
  });

  groups.forEach(group => {
    const historicalCount = historicalMemberSets[group.groupId] ? historicalMemberSets[group.groupId].size : 0;
    const currentCount = currentMemberCounts[group.groupId] || 0;
    group.historicalAssignedCount = historicalCount;
    group.currentMemberCount = currentCount;
    group.pastMemberCount = Math.max(0, historicalCount - currentCount);
    group.overCapacityBy = Math.max(0, historicalCount - Number(group.capacity || 0));
    group.resultSummary = resultSummaryByGroup[group.groupId] || { total:0, passed:0, didNotPass:0, absent:0, rescheduled:0 };
    const state = getInterviewGroupSessionState_(group, undefined, groupsWithRecords.has(group.groupId));
    group.assignmentOpen = state.assignmentOpen;
    group.sessionStatus = state.sessionStatus;
    group.remainingCapacity = state.assignmentOpen ? Math.max(0, Number(group.capacity || 0) - currentCount) : 0;
  });
  groups.sort((a, b) => {
    const dateCompare = (b.interviewDate || "").localeCompare(a.interviewDate || "");
    if (dateCompare) return dateCompare;
    return (a.groupName || "").localeCompare(b.groupName || "", undefined, { sensitivity:"base" });
  });

  const admissionsConfig = getAdmissionsConfiguration_();
  return {
    currentUser: admin.email,
    activeGrades: admissionsConfig.activeGrades,
    interviewHistory,
    groups
  };
  });
}

function archiveInterviewGroup(groupId) {
  const admin = requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Interview Group ID is required.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    if (!group) throw new Error("Interview group could not be found.");
    if (normalizeUpper_(group.active) === "NO") {
      return { success:true, groupId:id, message:`${group.groupName} is already archived.` };
    }
    const row = findRowByHeaderValue_(schema.interviewGroupsSheet, "Interview Group ID", id);
    if (!row) throw new Error("Interview group could not be found.");
    updateRowFields_(schema.interviewGroupsSheet, row, { "Active":"NO", "Updated At":new Date() });
    const skippedQueuedInvitations = skipPendingWorkflowQueueForGroup_(
      ss,
      "INTERVIEW",
      id,
      "Interview Group was archived before invitation delivery."
    );
    const hasRecords = interviewGroupHasRecords_(schema.interviewRecordsSheet, id);
    const state = getInterviewGroupSessionState_(Object.assign({}, group, { active:"NO" }), undefined, hasRecords);
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_GROUP_ARCHIVED", "YES", "NO", `${group.groupName}; session ${state.sessionStatus}; skipped ${skippedQueuedInvitations} queued invitation(s). Historical members, records, and external Calendar/Meet resources were preserved.`);
    const queueNote = skippedQueuedInvitations ? ` ${skippedQueuedInvitations} queued invitation(s) were cancelled.` : "";
    return { success:true, groupId:id, sessionStatus:state.sessionStatus, skippedQueuedInvitations, message:`${group.groupName} was archived. Historical members and interview records were preserved.${queueNote}` };
  } finally {
    lock.releaseLock();
  }
}

function restoreArchivedInterviewGroup(groupId) {
  const admin = requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Interview Group ID is required.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    if (!group) throw new Error("Interview group could not be found.");
    if (normalizeUpper_(group.active) === "YES") {
      return { success:true, groupId:id, message:`${group.groupName} is already Active.` };
    }
    const row = findRowByHeaderValue_(schema.interviewGroupsSheet, "Interview Group ID", id);
    if (!row) throw new Error("Interview group could not be found.");
    updateRowFields_(schema.interviewGroupsSheet, row, { "Active":"YES", "Updated At":new Date() });
    const hasRecords = interviewGroupHasRecords_(schema.interviewRecordsSheet, id);
    const state = getInterviewGroupSessionState_(Object.assign({}, group, { active:"YES" }), undefined, hasRecords);
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_GROUP_RESTORED", "NO", "YES", `${group.groupName}; session ${state.sessionStatus}.`);
    const message = state.assignmentOpen
      ? `${group.groupName} was restored to Active and is available for eligible assignments.`
      : `${group.groupName} was restored to Active. Its historical session remains closed to new assignments.`;
    const restoredGroup = Object.assign({}, group, {
      active:"YES",
      assignmentOpen:state.assignmentOpen,
      sessionStatus:state.sessionStatus
    });
    return { success:true, groupId:id, assignmentOpen:state.assignmentOpen, sessionStatus:state.sessionStatus, group:restoredGroup, message };
  } finally {
    lock.releaseLock();
  }
}

function getLatestInterviewRecordMap_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;

  const h = getSheetHeaderMap_(sheet);
  const width=h.headers.length-(h.headers[h.headers.length-1]==="Save State"?1:0);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues();
  const idx = name => requireHeaderIndex_(h, name);

  rows.forEach((row, rowIndex) => {
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    if (!applicantId) return;

    const timestamp = toTimestamp_(row[idx("Entered At")]);
    const order = timestamp === null ? rowIndex : timestamp;
    const existing = map[applicantId];
    if (existing && existing._order > order) return;

    map[applicantId] = {
      recordId: (row[idx("Interview Record ID")] || "").toString().trim(),
      groupId: (row[idx("Interview Group ID")] || "").toString().trim(),
      attendance: normalizeUpper_(row[idx("Attendance")]) || INTERVIEW_ATTENDANCE.PENDING,
      result: normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING,
      score: (row[idx("Score")] === "" || row[idx("Score")] == null) ? "" : Number(row[idx("Score")]),
      notes: (row[idx("Interviewer Notes")] || "").toString().trim(),
      followUpRequired: normalizeUpper_(row[idx("Follow-up Required")]) === "YES" ? "YES" : "NO",
      enteredBy: normalizeEmail_(row[idx("Entered By")]),
      enteredAt: formatDateForWeb_(row[idx("Entered At")]),
      _order: order
    };
  });

  Object.keys(map).forEach(key => delete map[key]._order);
  return map;
}

function getLatestInterviewRecordByGroupMap_(sheet, notesHistoryMap) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;

  const h = getSheetHeaderMap_(sheet);
  const width=h.headers.length-(h.headers[h.headers.length-1]==="Save State"?1:0);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues();
  const idx = name => requireHeaderIndex_(h, name);

  rows.forEach((row, rowIndex) => {
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    const groupId = (row[idx("Interview Group ID")] || "").toString().trim();
    if (!applicantId || !groupId) return;

    const key = `${applicantId}|${groupId}`;
    // Reuse the same Interview Records scan to expose each interviewer's
    // original observations. No second full-sheet query is needed.
    if (notesHistoryMap) {
      const noteText = (row[idx("Interviewer Notes")] || "").toString().trim();
      if (noteText) {
        if (!notesHistoryMap[key]) notesHistoryMap[key] = [];
        notesHistoryMap[key].push({
          notes:noteText,
          enteredBy:normalizeEmail_(row[idx("Entered By")]),
          enteredAt:formatDateForWeb_(row[idx("Entered At")]),
          recordId:(row[idx("Interview Record ID")] || "").toString().trim()
        });
      }
    }
    const timestamp = toTimestamp_(row[idx("Entered At")]);
    const order = timestamp === null ? rowIndex : timestamp;
    const existing = map[key];
    if (existing && existing._order > order) return;

    map[key] = {
      recordId: (row[idx("Interview Record ID")] || "").toString().trim(),
      groupId,
      attendance: normalizeUpper_(row[idx("Attendance")]) || INTERVIEW_ATTENDANCE.PENDING,
      result: normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING,
      score: (row[idx("Score")] === "" || row[idx("Score")] == null) ? "" : Number(row[idx("Score")]),
      notes: (row[idx("Interviewer Notes")] || "").toString().trim(),
      followUpRequired: normalizeUpper_(row[idx("Follow-up Required")]) === "YES" ? "YES" : "NO",
      enteredBy: normalizeEmail_(row[idx("Entered By")]),
      enteredAt: formatDateForWeb_(row[idx("Entered At")]),
      _order: order
    };
  });

  Object.keys(map).forEach(key => delete map[key]._order);
  return map;
}

function getCohortMap_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const idx = name => requireHeaderIndex_(h, name);
  rows.forEach(row => {
    const cohortId = (row[idx("Cohort ID")] || "").toString().trim();
    if (!cohortId) return;
    map[cohortId] = {
      cohortId,
      cohortName: (row[idx("Cohort Name")] || "").toString().trim(),
      grade: (row[idx("Grade")] || "").toString().trim(),
      moodleCohortId: (row[idx("Moodle Cohort ID")] || "").toString().trim(),
      capacity: Math.max(0, Number(row[idx("Capacity")]) || 0),
      active: normalizeUpper_(row[idx("Active")]) || "YES",
      notes: (row[idx("Notes")] || "").toString().trim()
    };
  });
  return map;
}

function getWorkflowEmailQueueSummary_(ss, emailType) {
  const type = normalizeUpper_(emailType);
  const summary = { queued:0, processing:0, failed:0, sentToday:0, pending:0, applicantStatus:{}, groupStatus:{} };
  const sheet = ss.getSheetByName(SHEETS.EMAIL_QUEUE);
  if (!sheet || sheet.getLastRow() < 2) return summary;
  const h = getSheetHeaderMap_(sheet);
  const count = sheet.getLastRow() - 1;
  const readDisplay = name => sheet.getRange(2, requireHeaderIndex_(h, name) + 1, count, 1).getDisplayValues().flat();
  const applicants = readDisplay("Applicant ID");
  const types = readDisplay("Email Type");
  const groups = readDisplay("Exam Group ID");
  const statuses = readDisplay("Status");
  const sentIndex = requireHeaderIndex_(h, "Sent At");
  const sentValues = sheet.getRange(2, sentIndex + 1, count, 1).getValues().flat();
  const today = Utilities.formatDate(new Date(), ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM-dd");
  for (let i = 0; i < count; i++) {
    if (normalizeUpper_(types[i]) !== type) continue;
    const applicantId = (applicants[i] || "").toString().trim();
    const groupId = (groups[i] || "").toString().trim();
    const status = normalizeUpper_(statuses[i]);
    if (!summary.groupStatus[groupId]) summary.groupStatus[groupId] = { queued:0, processing:0, sent:0, failed:0, skipped:0 };
    const g = summary.groupStatus[groupId];
    if (status === EMAIL_QUEUE_STATUSES.QUEUED) { summary.queued++; g.queued++; }
    if (status === EMAIL_QUEUE_STATUSES.PROCESSING) { summary.processing++; g.processing++; }
    if (status === EMAIL_QUEUE_STATUSES.FAILED) { summary.failed++; g.failed++; }
    if (status === EMAIL_QUEUE_STATUSES.SENT) g.sent++;
    if (status === EMAIL_QUEUE_STATUSES.SKIPPED) g.skipped++;
    summary.applicantStatus[applicantId + "|" + groupId] = status;
    const sentAt = sentValues[i];
    if (status === EMAIL_QUEUE_STATUSES.SENT && sentAt) {
      const d = sentAt instanceof Date ? sentAt : new Date(sentAt);
      if (!isNaN(d.getTime()) && Utilities.formatDate(d, ADMISSIONS_SCHEDULING_TIME_ZONE, "yyyy-MM-dd") === today) summary.sentToday++;
    }
  }
  summary.pending = summary.queued + summary.processing;
  return summary;
}


/**
 * Lightweight Interview-only dashboard payload.
 *
 * This intentionally excludes Final Enrollment/cohort/seat/Code-of-Conduct data so
 * Interview actions do not pay the cost of rebuilding the entire downstream module.
 */
function getInterviewWorkspaceData() {
  return withApplicantRowsMemo_(SpreadsheetApp.getActiveSpreadsheet(), () => getInterviewWorkspaceDataBuild_());
}

function getInterviewWorkspaceDataBuild_() {
  const admin = requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getInterviewSchemaFast_(ss);
  const groupMap = getInterviewGroupMap_(schema.interviewGroupsSheet);
  const recordMap = getLatestInterviewRecordMap_(schema.interviewRecordsSheet);
  const recordByGroupMap = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  const interviewQueue = getWorkflowEmailQueueSummary_(ss, "INTERVIEW");
  const groups = Object.values(groupMap);
  const assignedCounts = {};
  const historicalMemberSets = {};
  groups.forEach(group => {
    assignedCounts[group.groupId] = 0;
    historicalMemberSets[group.groupId] = new Set();
  });

  const applicants = [];
  const sheet = schema.applicantsSheet;
  const slice = getApplicantRowsForStages_(sheet, [STAGES.INTERVIEW]);
  if (slice.rows.length) {
    const h = slice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    slice.rows.forEach(entry => {
      const row = entry.values;
      const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId) return;
      const stage = normalizeWorkflowStage_(row[idx("Current Stage")]);
      const interviewGroupId = (row[idx("Interview Group")] || "").toString().trim();
      const interviewResult = normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING;

      if (interviewGroupId && historicalMemberSets[interviewGroupId]) {
        historicalMemberSets[interviewGroupId].add(applicantId);
      }
      if (interviewGroupId && assignedCounts[interviewGroupId] !== undefined) assignedCounts[interviewGroupId]++;

      const invitationSentAt = formatDateForWeb_(row[idx("Interview Invitation Sent At")]);
      const invitationGroup = (row[idx("Interview Invitation Group")] || "").toString().trim();
      applicants.push({
        row: entry.row,
        applicantId,
        fullName: row[idx("Full Name")] || "",
        email: row[idx("Email")] || "",
        appliedGrade: row[idx("Applied Grade")] || "",
        entryExamGrade: row[idx("Entry Exam Grade")] || "",
        admissionsGrade: normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) || normalizeEntryExamGrade_(row[idx("Applied Grade")]) || "",
        assignedReviewer: normalizeEmail_(row[idx("Assigned Reviewer")]),
        interviewSelectionStatus: normalizeUpper_(row[idx("Interview Selection Status")]) || "",
        interviewSelectionMethod: normalizeUpper_(row[idx("Interview Selection Method")]) || "",
        interviewParticipation: normalizeUpper_(row[idx("Interview Participation")]) || INTERVIEW_PARTICIPATION.ACTIVE,
        interviewParticipationReason: (row[idx("Interview Participation Reason")] || "").toString().trim(),
        currentStage: stage,
        interviewGroupId,
        interviewGroupName: interviewGroupId && groupMap[interviewGroupId] ? groupMap[interviewGroupId].groupName : "",
        interviewResult,
        invitationSentAt,
        invitationGroup,
        invitationCurrent: Boolean(invitationSentAt && invitationGroup === interviewGroupId),
        invitationQueueStatus: interviewGroupId ? (interviewQueue.applicantStatus[applicantId + "|" + interviewGroupId] || "") : "",
        latestInterview: interviewGroupId
          ? (recordByGroupMap[`${applicantId}|${interviewGroupId}`] || null)
          : (recordMap[applicantId] || null)
      });
    });
  }

  const groupsWithInterviewRecords = new Set();
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    if (groupId) groupsWithInterviewRecords.add(groupId);
    if (historicalMemberSets[groupId] && applicantId) historicalMemberSets[groupId].add(applicantId);
  });
  addInterviewHistoricalMembershipFromAudit_(ss.getSheetByName(SHEETS.AUDIT_LOG), historicalMemberSets);

  groups.forEach(group => {
    group.assignedCount = assignedCounts[group.groupId] || 0;
    group.activeAssignedCount = group.assignedCount;
    group.historicalAssignedCount = historicalMemberSets[group.groupId] ? historicalMemberSets[group.groupId].size : 0;
    group.pastMemberCount = Math.max(0, group.historicalAssignedCount - group.activeAssignedCount);
    const session = getInterviewGroupSessionState_(group, undefined, groupsWithInterviewRecords.has(group.groupId));
    group.assignmentOpen = session.assignmentOpen;
    group.sessionStatus = session.sessionStatus;
    group.remainingCapacity = session.assignmentOpen ? Math.max(0, Number(group.capacity || 0) - group.activeAssignedCount) : 0;
    group.emailQueue = interviewQueue.groupStatus[group.groupId] || { queued:0, processing:0, sent:0, failed:0, skipped:0 };
  });

  groups.sort((a,b) => `${a.interviewDate} ${a.startTime} ${a.groupName}`.localeCompare(`${b.interviewDate} ${b.startTime} ${b.groupName}`));
  applicants.sort((a,b) => a.applicantId.localeCompare(b.applicantId));
  const admissionsConfig = getAdmissionsConfiguration_();

  return {
    currentUser: admin.email,
    activeGrades: admissionsConfig.activeGrades,
    admissionsConfig,
    reviewers: getActiveReviewers_(),
    groups,
    applicants,
    stats: {
      interviewTotal: applicants.length,
      interviewUnassigned: applicants.filter(a => !a.interviewGroupId).length,
      interviewInvitationPending: applicants.filter(a => a.interviewGroupId && !a.invitationCurrent).length,
      interviewAwaitingResult: applicants.filter(a => !a.interviewResult || a.interviewResult === INTERVIEW_RESULTS.PENDING || a.interviewResult === INTERVIEW_RESULTS.RESCHEDULED || a.interviewResult === INTERVIEW_RESULTS.ABSENT).length
    }
  };
  });
}

function getInterviewAdminData() {
  return withApplicantRowsMemo_(SpreadsheetApp.getActiveSpreadsheet(), () => getInterviewAdminDataBuild_());
}

function getInterviewAdminDataBuild_() {
  const admin = requireRole_("ADMIN");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getInterviewSchemaFast_(ss);
  const groupMap = getInterviewGroupMap_(schema.interviewGroupsSheet);
  const recordMap = getLatestInterviewRecordMap_(schema.interviewRecordsSheet);
  const recordByGroupMap = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  const cohortMap = getCohortMap_(schema.cohortsSheet);
  const interviewQueue = getWorkflowEmailQueueSummary_(ss, "INTERVIEW");
  const cocQueue = getWorkflowEmailQueueSummary_(ss, "CODE_OF_CONDUCT");
  const groups = Object.values(groupMap);
  const cohorts = Object.values(cohortMap);
  const assignedCounts = {};
  const historicalMemberSets = {};
  const cohortCounts = {};
  groups.forEach(g => {
    assignedCounts[g.groupId] = 0;
    historicalMemberSets[g.groupId] = new Set();
  });
  cohorts.forEach(c => cohortCounts[c.cohortId] = 0);

  const applicants = [];
  const enrollmentApplicants = [];
  const seatOccupiedCounts = {};
  const sheet = schema.applicantsSheet;
  const slice = getApplicantRowsForStages_(sheet, [STAGES.INTERVIEW, STAGES.FINAL_DECISION, STAGES.COMPLETED]);
  if (slice.rows.length) {
    const h = slice.headerInfo;
    const idx = name => requireHeaderIndex_(h, name);
    slice.rows.forEach(entry => {
      const row = entry.values;
      const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
      if (!applicantId) return;
      const stage = normalizeWorkflowStage_(row[idx("Current Stage")]);
      const interviewGroupId = (row[idx("Interview Group")] || "").toString().trim();
      const interviewResult = normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING;
      const cohortId = (row[idx("Enrollment Cohort ID")] || "").toString().trim();
      const admissionsGrade = normalizeEntryExamGrade_(row[idx("Entry Exam Grade")]) || normalizeEntryExamGrade_(row[idx("Applied Grade")]) || "";
      const base = {
        row: entry.row,
        applicantId,
        fullName: row[idx("Full Name")] || "",
        email: row[idx("Email")] || "",
        appliedGrade: row[idx("Applied Grade")] || "",
        entryExamGrade: row[idx("Entry Exam Grade")] || "",
        admissionsGrade,
        assignedReviewer: normalizeEmail_(row[idx("Assigned Reviewer")]),
        interviewSelectionStatus: normalizeUpper_(row[idx("Interview Selection Status")]) || "",
        interviewSelectionMethod: normalizeUpper_(row[idx("Interview Selection Method")]) || "",
        interviewParticipation: normalizeUpper_(row[idx("Interview Participation")]) || INTERVIEW_PARTICIPATION.ACTIVE,
        interviewParticipationReason: (row[idx("Interview Participation Reason")] || "").toString().trim(),
        currentStage: stage,
        interviewGroupId,
        interviewGroupName: interviewGroupId && groupMap[interviewGroupId] ? groupMap[interviewGroupId].groupName : "",
        interviewResult,
        invitationSentAt: formatDateForWeb_(row[idx("Interview Invitation Sent At")]),
        invitationGroup: (row[idx("Interview Invitation Group")] || "").toString().trim(),
        latestInterview: interviewGroupId ? (recordByGroupMap[`${applicantId}|${interviewGroupId}`] || null) : (recordMap[applicantId] || null),
        enrollmentCohortId: cohortId,
        enrollmentCohortName: (row[idx("Enrollment Cohort")] || "").toString().trim(),
        codeOfConductSentAt: formatDateForWeb_(row[idx("Code of Conduct Sent At")]),
        codeOfConductAcceptedAt: formatDateForWeb_(row[idx("Code of Conduct Accepted At")]),
        codeOfConductParentName: h.map["Code of Conduct Parent Name"] == null ? "" : (row[h.map["Code of Conduct Parent Name"]] || "").toString(),
        codeOfConductParentRelationship: h.map["Code of Conduct Parent Relationship"] == null ? "" : (row[h.map["Code of Conduct Parent Relationship"]] || "").toString(),
        codeOfConductFileIdSent: (row[idx("Code of Conduct File ID Sent")] || "").toString().trim(),
        moodleExportedAt: formatDateForWeb_(row[idx("Moodle Exported At")]),
        moodleExportedCohortId: (row[idx("Moodle Exported Cohort ID")] || "").toString().trim(),
        enrollmentCompletedAt: formatDateForWeb_(row[idx("Enrollment Completed At")]),
        finalDecision: normalizeUpper_(row[idx("Final Decision")]),
        waitlistType: normalizeUpper_(row[idx("Waitlist Type")]) || "",
        waitlistStatus: normalizeUpper_(row[idx("Waitlist Status")]) || "",
        waitlistPosition: row[idx("Waitlist Position")] === "" ? "" : Number(row[idx("Waitlist Position")]),
        waitlistEnteredAt: formatDateForWeb_(row[idx("Waitlist Entered At")]),
        waitlistEmailSentAt: formatDateForWeb_(row[idx("Waitlist Email Sent At")]),
        waitlistPromotedAt: formatDateForWeb_(row[idx("Waitlist Promoted At")]),
        enrollmentSeatStatus: normalizeUpper_(row[idx("Enrollment Seat Status")]) || "",
        interviewScore: h.map["Interview Score"] == null ? "" : row[h.map["Interview Score"]],
        enrollmentSeatOccupiedAt: formatDateForWeb_(row[idx("Enrollment Seat Occupied At")]),
        enrollmentSeatReleasedAt: formatDateForWeb_(row[idx("Enrollment Seat Released At")]),
        enrollmentSeatReleaseReason: (row[idx("Enrollment Seat Release Reason")] || "").toString().trim(),
        enrollmentSeatReleaseType: h.map["Enrollment Seat Release Type"] == null ? "" : normalizeUpper_(row[h.map["Enrollment Seat Release Type"]]),
        moodleSuspensionStatus: h.map["Moodle Suspension Status"] == null ? "" : normalizeUpper_(row[h.map["Moodle Suspension Status"]]),
        withdrawalEmailSentAt: h.map["Withdrawal Email Sent At"] == null ? "" : formatDateForWeb_(row[h.map["Withdrawal Email Sent At"]])
      };

      if (interviewGroupId && historicalMemberSets[interviewGroupId]) historicalMemberSets[interviewGroupId].add(applicantId);
      if (stage === STAGES.INTERVIEW) {
        if (interviewGroupId && assignedCounts[interviewGroupId] !== undefined) assignedCounts[interviewGroupId]++;
        base.invitationCurrent = Boolean(base.invitationSentAt && base.invitationGroup === interviewGroupId);
        base.invitationQueueStatus = interviewGroupId ? (interviewQueue.applicantStatus[applicantId + "|" + interviewGroupId] || "") : "";
        applicants.push(base);
      }
      if ((stage === STAGES.FINAL_DECISION || stage === STAGES.COMPLETED) && interviewResult === INTERVIEW_RESULTS.PASSED) {
        if (cohortId && cohortCounts[cohortId] !== undefined) cohortCounts[cohortId]++;
        base.codeOfConductQueueStatus = cocQueue.applicantStatus[applicantId + "|" + cohortId] || "";
        enrollmentApplicants.push(base);

        let occupies = base.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.OCCUPIED;
        if (base.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.WAITLISTED || base.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.RELEASED) {
          occupies = false;
        } else if (!base.enrollmentSeatStatus) {
          occupies =
            (base.finalDecision === FINAL_DECISIONS.PENDING_ENROLLMENT || base.finalDecision === FINAL_DECISIONS.ACCEPTED);
        }
        if (occupies && admissionsGrade) seatOccupiedCounts[admissionsGrade] = (seatOccupiedCounts[admissionsGrade] || 0) + 1;
      }
    });
  }

  const groupsWithInterviewRecords = new Set();
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    if (groupId) groupsWithInterviewRecords.add(groupId);
    if (historicalMemberSets[groupId] && applicantId) historicalMemberSets[groupId].add(applicantId);
  });
  addInterviewHistoricalMembershipFromAudit_(ss.getSheetByName(SHEETS.AUDIT_LOG), historicalMemberSets);

  groups.forEach(group => {
    group.assignedCount = assignedCounts[group.groupId] || 0; // Current Interview-stage applicants.
    group.activeAssignedCount = group.assignedCount;
    group.historicalAssignedCount = historicalMemberSets[group.groupId] ? historicalMemberSets[group.groupId].size : 0;
    group.pastMemberCount = Math.max(0, group.historicalAssignedCount - group.activeAssignedCount);
    const session = getInterviewGroupSessionState_(group, undefined, groupsWithInterviewRecords.has(group.groupId));
    group.assignmentOpen = session.assignmentOpen;
    group.sessionStatus = session.sessionStatus;
    group.remainingCapacity = session.assignmentOpen ? Math.max(0, Number(group.capacity || 0) - group.activeAssignedCount) : 0;
    group.emailQueue = interviewQueue.groupStatus[group.groupId] || { queued:0, processing:0, sent:0, failed:0, skipped:0 };
  });
  cohorts.forEach(cohort => {
    cohort.assignedCount = cohortCounts[cohort.cohortId] || 0;
    cohort.remainingCapacity = Math.max(0, cohort.capacity - cohort.assignedCount);
  });
  groups.sort((a,b) => `${a.interviewDate} ${a.startTime} ${a.groupName}`.localeCompare(`${b.interviewDate} ${b.startTime} ${b.groupName}`));
  attachAcceptanceEmailStatus_(enrollmentApplicants);
  cohorts.sort((a,b) => a.cohortName.localeCompare(b.cohortName));
  applicants.sort((a,b) => a.applicantId.localeCompare(b.applicantId));
  enrollmentApplicants.sort((a,b) => {
    const waitA = a.waitlistType === WAITLIST_TYPES.ENROLLMENT && a.waitlistStatus === WAITLIST_STATUSES.ACTIVE;
    const waitB = b.waitlistType === WAITLIST_TYPES.ENROLLMENT && b.waitlistStatus === WAITLIST_STATUSES.ACTIVE;
    if (waitA !== waitB) return waitA ? 1 : -1;
    if (waitA && waitB) {
      const markOf = item => item.interviewScore === "" || item.interviewScore == null || !Number.isFinite(Number(item.interviewScore)) ? -1 : Number(item.interviewScore);
      if (markOf(a) !== markOf(b)) return markOf(b) - markOf(a);
      const posA = Number(a.waitlistPosition) || Number.MAX_SAFE_INTEGER;
      const posB = Number(b.waitlistPosition) || Number.MAX_SAFE_INTEGER;
      if (posA !== posB) return posA - posB;
    }
    return a.applicantId.localeCompare(b.applicantId);
  });

  const waitlistRanks = {};
  enrollmentApplicants.forEach(a => {
    if (a.waitlistType !== WAITLIST_TYPES.ENROLLMENT || a.waitlistStatus !== WAITLIST_STATUSES.ACTIVE) return;
    const rankGrade = normalizeEntryExamGrade_(a.entryExamGrade) || normalizeEntryExamGrade_(a.appliedGrade);
    waitlistRanks[rankGrade] = (waitlistRanks[rankGrade] || 0) + 1;
    a.waitlistRank = waitlistRanks[rankGrade];
  });

  const seatStats = {};
  getActiveGrades_().forEach(grade => {
    const target = getEnrollmentSeatTargetForGrade_(schema, grade);
    const occupied = Number(seatOccupiedCounts[grade] || 0);
    const enrollmentWaitlisted = enrollmentApplicants.filter(a =>
      (normalizeEntryExamGrade_(a.entryExamGrade) || normalizeEntryExamGrade_(a.appliedGrade)) === grade &&
      a.waitlistType === WAITLIST_TYPES.ENROLLMENT &&
      a.waitlistStatus === WAITLIST_STATUSES.ACTIVE
    ).length;
    seatStats[grade] = {
      grade,
      target,
      occupied,
      available:target > 0 ? Math.max(0, target - occupied) : 0,
      enrollmentWaitlisted
    };
  });

  const admissionsConfig = getAdmissionsConfiguration_();
  return {
    currentUser: admin.email,
    activeGrades: admissionsConfig.activeGrades,
    admissionsConfig,
    reviewers: getActiveReviewers_(),
    groups,
    applicants,
    cohorts,
    enrollmentApplicants,
    seatStats,
    codeOfConductFile: getCodeOfConductFileInfo_(),
    stats: {
      interviewTotal: applicants.length,
      interviewUnassigned: applicants.filter(a => !a.interviewGroupId).length,
      interviewInvitationPending: applicants.filter(a => a.interviewGroupId && !a.invitationCurrent).length,
      interviewAwaitingResult: applicants.filter(a => !a.interviewResult || a.interviewResult === INTERVIEW_RESULTS.PENDING || a.interviewResult === INTERVIEW_RESULTS.RESCHEDULED || a.interviewResult === INTERVIEW_RESULTS.ABSENT).length,
      enrollmentReady: enrollmentApplicants.filter(a =>
        a.currentStage === STAGES.FINAL_DECISION &&
        a.finalDecision === FINAL_DECISIONS.PENDING_ENROLLMENT &&
        a.enrollmentSeatStatus !== ENROLLMENT_SEAT_STATUSES.WAITLISTED
      ).length,
      enrollmentWaitlisted: enrollmentApplicants.filter(a =>
        a.waitlistType === WAITLIST_TYPES.ENROLLMENT &&
        a.waitlistStatus === WAITLIST_STATUSES.ACTIVE
      ).length,
      seatOccupied: enrollmentApplicants.filter(a =>
        a.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.OCCUPIED ||
        (!a.enrollmentSeatStatus &&
          (a.finalDecision === FINAL_DECISIONS.PENDING_ENROLLMENT || a.finalDecision === FINAL_DECISIONS.ACCEPTED))
      ).length,
      cohortAssigned: enrollmentApplicants.filter(a => !!a.enrollmentCohortId).length,
      codeOfConductSent: enrollmentApplicants.filter(a => !!a.codeOfConductSentAt).length,
      moodleExported: enrollmentApplicants.filter(a => !!a.moodleExportedAt).length,
      enrolled: enrollmentApplicants.filter(a => a.currentStage === STAGES.COMPLETED).length
    }
  };
  });
}

function saveInterviewGroup(groupData) {
  const admin = requireRole_("ADMIN");
  const data = groupData || {};
  const groupId = (data.groupId || "").toString().trim();
  const groupName = (data.groupName || "").toString().trim();
  const grade = validateActiveGrade_(data.grade);
  const interviewDate = normalizeIsoDate_(data.interviewDate);
  const startTime = normalizeClockTime_(data.startTime);
  const endTime = normalizeClockTime_(data.endTime);
  const meetLink = (data.meetLink || "").toString().trim();
  const capacity = Number(data.capacity);
  const assignedInterviewers = normalizeInterviewGroupInterviewers_(
    data.assignedInterviewers !== undefined ? data.assignedInterviewers : data.assignedInterviewer,
    ""
  );
  const assignedInterviewer = assignedInterviewers[0] || "";
  const active = normalizeUpper_(data.active) === "NO" ? "NO" : "YES";
  const notes = (data.notes || "").toString().trim();
  if (!groupName) throw new Error("Enter an interview group name.");
  if (!interviewDate) throw new Error("Enter a valid interview date.");
  if (!startTime || !endTime || endTime <= startTime) throw new Error("Enter a valid interview start and end time.");
  if (!Number.isInteger(capacity) || capacity < 1) throw new Error("Capacity must be a whole number greater than zero.");
  if (!assignedInterviewers.length) throw new Error("Select at least one active interviewer.");
  const activeReviewers = new Set(getActiveReviewers_().map(r => normalizeEmail_(r.email)));
  // New or changed assignments must use active reviewers. However, an admin
  // may still edit the NAME/NOTES of a historical group whose previously
  // assigned reviewer was subsequently deactivated.

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId,data.grade);
    const schema = getInterviewSchemaFast_(ss);
    const sheet = schema.interviewGroupsSheet;
    // Ensures the new column even if the old fast-schema cache is still live.
    ensureHeadersOnSheet_(sheet, ["Assigned Interviewers"]);
    const duplicate = Object.values(getInterviewGroupMap_(sheet)).find(g => g.groupId !== groupId && g.groupName.toLowerCase() === groupName.toLowerCase());
    if (duplicate) throw new Error(`An interview group named "${groupName}" already exists.`);
    const now = new Date();
    if (groupId) {
      const row = findRowByHeaderValue_(sheet, "Interview Group ID", groupId);
      if (!row) throw new Error("Interview group could not be found.");
      const old = getInterviewGroupRecordById_(sheet, groupId);
      if (assignedInterviewers.some(email => !activeReviewers.has(email)) &&
          !sameInterviewerSet_(getAssignedInterviewersForGroup_(old), assignedInterviewers)) {
        throw new Error("New interviewer assignments must use active reviewer accounts.");
      }
      const historicalMemberIds = getInterviewGroupHistoricalMemberIds_(ss, schema, groupId);
      const assigned = historicalMemberIds.size;
      const assignedGrades = getInterviewGroupHistoricalAssignedGrades_(ss, schema, groupId);
      if (assignedGrades.length > 1) throw new Error("This existing interview group contains historical members from more than one grade. Correct the historical data before editing the group grade.");
      if (assignedGrades.length === 1 && assignedGrades[0] !== grade) throw new Error(`This group already contains ${assignedGrades[0]} historical member(s), so its grade cannot be changed to ${grade}.`);
      if (old && old.grade && old.grade !== grade && assigned > 0) throw new Error(`This group already has historical members and must remain ${old.grade}.`);
      const currentAssigned = countCurrentInterviewApplicantsInGroup_(schema.applicantsSheet, groupId);
      const oldCapacity = Number(old && old.capacity || 0);
      // Historical members remain preserved, but before the session starts only CURRENT
      // active members consume capacity.
      if (capacity < currentAssigned && capacity !== oldCapacity) {
        throw new Error(`Capacity cannot be lower than the ${currentAssigned} current member(s) assigned to this session.`);
      }
      const oldSessionStarted = old && (hasInterviewGroupStarted_(old) || interviewGroupHasRecords_(schema.interviewRecordsSheet, groupId));
      if (oldSessionStarted) {
        const protectedChange =
          old.grade !== grade ||
          old.interviewDate !== interviewDate ||
          old.startTime !== startTime ||
          old.endTime !== endTime ||
          Number(old.capacity || 0) !== capacity ||
          !sameInterviewerSet_(getAssignedInterviewersForGroup_(old), assignedInterviewers);
        if (protectedChange) {
          throw new Error("This interview session has already started. Its grade, schedule, capacity, and interviewer are frozen for history. Create a new Interview Group for another session. You may still update the group name, status, notes, or recover its Meet link.");
        }
      }
      if (old && old.calendarEventId && meetLink && meetLink !== old.meetLink) {
        throw new Error("This interview group is connected to a Google Calendar event. Its Meet link cannot be replaced manually because the Calendar event would still point to the original meeting.");
      }
      updateRowFields_(sheet, row, {
        "Group Name": groupName,
        "Grade": grade,
        "Interview Date": interviewDate,
        "Start Time": startTime,
        "End Time": endTime,
        "Meet Link": meetLink || old.meetLink,
        "Capacity": capacity,
        "Assigned Interviewer": assignedInterviewer,
        "Assigned Interviewers": JSON.stringify(assignedInterviewers),
        "Active": active,
        "Notes": notes,
        "Updated At": now
      });
      const refreshed = getInterviewGroupRecordById_(sheet, groupId);
      let calendarWarning = "";
      if (refreshed.calendarEventId) {
        try { syncInterviewCalendarEvent_(refreshed); } catch (err) { calendarWarning = err.message || String(err); }
      }
      const invitationChanged = old.groupName !== groupName || old.grade !== grade || old.interviewDate !== interviewDate || old.startTime !== startTime || old.endTime !== endTime || (meetLink && old.meetLink !== meetLink);
      const invitationsReset = invitationChanged ? invalidateInterviewInvitationsForGroup_(ss, groupId) : 0;
      appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_GROUP_UPDATED", groupId, groupId, `${groupName}; grade ${grade}; interviewers ${assignedInterviewers.join(", ")}; schedule ${interviewDate} ${startTime}-${endTime}; reset ${invitationsReset} invitation(s).`);
      return { success:true, groupId, updated:true, invitationsReset, calendarWarning, group:refreshed };
    }
    if (assignedInterviewers.some(email => !activeReviewers.has(email))) {
      throw new Error("Select only active reviewer accounts for a new Interview Group.");
    }
    const newGroupId = getNextSequenceId_(sheet, "Interview Group ID", "INT-");
    appendRecordByHeaders_(sheet, {
      "Interview Group ID": newGroupId,
      "Group Name": groupName,
      "Grade": grade,
      "Interview Date": interviewDate,
      "Start Time": startTime,
      "End Time": endTime,
      "Meet Link": meetLink,
      "Capacity": capacity,
      "Assigned Interviewer": assignedInterviewer,
      "Assigned Interviewers": JSON.stringify(assignedInterviewers),
      "Active": active,
      "Notes": notes,
      "Created At": now,
      "Updated At": now
    });
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", admin.email, "INTERVIEW_GROUP_CREATED", "", newGroupId, `${groupName}; grade ${grade}; interviewers ${assignedInterviewers.join(", ")}.`);
    const createdGroup = {
      groupId:newGroupId,
      groupName,
      grade,
      interviewDate,
      startTime,
      endTime,
      meetLink,
      calendarEventId:"",
      calendarEventLink:"",
      capacity,
      assignedInterviewer,
      assignedInterviewers,
      active,
      notes,
      assignedCount:0,
      activeAssignedCount:0,
      historicalAssignedCount:0,
      pastMemberCount:0,
      remainingCapacity:capacity,
      emailQueue:{ queued:0, processing:0, sent:0, failed:0, skipped:0 }
    };
    const createdState = getInterviewGroupSessionState_(createdGroup, undefined, false);
    createdGroup.assignmentOpen = createdState.assignmentOpen;
    createdGroup.sessionStatus = createdState.sessionStatus;
    return { success:true, groupId:newGroupId, updated:false, invitationsReset:0, group:createdGroup };
  } finally { lock.releaseLock(); }
}

function countApplicantsInInterviewGroup_(sheet, groupId) {
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const h = getSheetHeaderMap_(sheet);
  const gi = requireHeaderIndex_(h, "Interview Group");
  return sheet.getRange(2, gi + 1, sheet.getLastRow() - 1, 1).getDisplayValues().flat().filter(v => (v || "").toString().trim() === groupId).length;
}
// Pass an array as uninvited to also collect active members without an invitation for this group.
function getCurrentInterviewGroupMemberIds_(sheet, groupId, uninvited) {
  const ids = new Set();
  if (!sheet || sheet.getLastRow() < 2) return ids;
  const groupIndex = requireHeaderIndex_(getSheetHeaderMap_(sheet), "Interview Group");
  const rowNumbers = [];
  sheet.getRange(2, groupIndex + 1, sheet.getLastRow() - 1, 1).getValues().forEach((row, offset) => {
    if ((row[0] || "").toString().trim() === groupId) rowNumbers.push(offset + 2);
  });
  if (!rowNumbers.length) return ids;
  // A widely scattered group keeps the single large read.
  const headers = ["Applicant ID", "Interview Group", "Current Stage", "Interview Participation"]
    .concat(uninvited ? ["Full Name", "Interview Invitation Sent At", "Interview Invitation Group"] : []);
  const readRuns = rowNumbers.filter((row, i) => !i || row - rowNumbers[i - 1] > 20).length;
  const reader = readRuns <= 40 ? getSheetProjectionReader_(sheet, headers, false, rowNumbers) : getSheetProjectionReader_(sheet, headers);
  for (let i = 0; i < reader.count; i++) {
    if ((reader.valueAt("Interview Group", i) || "").toString().trim() !== groupId) continue;
    if (normalizeWorkflowStage_(reader.valueAt("Current Stage", i)) !== STAGES.INTERVIEW) continue;
    const participation = normalizeUpper_(reader.valueAt("Interview Participation", i)) || INTERVIEW_PARTICIPATION.ACTIVE;
    if (participation !== INTERVIEW_PARTICIPATION.ACTIVE) continue;
    const applicantId = (reader.valueAt("Applicant ID", i) || "").toString().trim();
    if (!applicantId) continue;
    ids.add(applicantId);
    if (uninvited && !(reader.valueAt("Interview Invitation Sent At", i) &&
        (reader.valueAt("Interview Invitation Group", i) || "").toString().trim() === groupId)) {
      const name = (reader.valueAt("Full Name", i) || "").toString().trim();
      uninvited.push(name ? name + " (" + applicantId + ")" : applicantId);
    }
  }
  return ids;
}

function countCurrentInterviewApplicantsInGroup_(sheet, groupId) {
  return getCurrentInterviewGroupMemberIds_(sheet, groupId).size;
}

function createInterviewMeet(groupId) {
  const admin = requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Save the interview group before creating a Meet link.");
  if (typeof Calendar === "undefined" || !Calendar.Events) {
    throw new Error("Google Calendar API is not enabled in this Apps Script project.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Interview module is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const row = findRowByHeaderValue_(schema.interviewGroupsSheet, "Interview Group ID", id);
    if (!row) throw new Error("Interview group could not be found.");

    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    if (hasInterviewGroupStarted_(group) || interviewGroupHasRecords_(schema.interviewRecordsSheet, id)) {
      throw new Error("This interview session has already started. Its Calendar/Meet resources are now historical; create a new Interview Group for a later session.");
    }
    let current = null;
    let meetLink = group.meetLink || "";

    if (group.calendarEventId) {
      try {
        current = Calendar.Events.get("primary", group.calendarEventId);
        meetLink = extractCalendarMeetLink_(current) || meetLink;
      } catch (err) {
        throw new Error(
          `The saved Calendar event (${group.calendarEventId}) could not be opened. Verify it in Google Calendar before creating another event. ${err.message || err}`
        );
      }

      if (!meetLink) {
        try {
          current = Calendar.Events.patch(
            buildInterviewCalendarEventResource_(group, true),
            "primary",
            group.calendarEventId,
            { conferenceDataVersion:1, sendUpdates:"all" }
          );
        } catch (_) {}
      }
    } else {
      current = Calendar.Events.insert(
        buildInterviewCalendarEventResource_(group, true),
        "primary",
        { conferenceDataVersion:1, sendUpdates:"all" }
      );
      if (!current || !current.id) {
        throw new Error("Google Calendar did not return an Event ID.");
      }

      updateRowFields_(schema.interviewGroupsSheet, row, {
        "Calendar Event ID": current.id,
        "Calendar Event Link": current.htmlLink || "",
        "Updated At": new Date()
      });
    }

    if (!current || !current.id) {
      throw new Error("The Calendar event could not be resolved.");
    }

    meetLink = extractCalendarMeetLink_(current) || meetLink;
    for (let i = 0; i < 5 && !meetLink; i++) {
      Utilities.sleep(700);
      try {
        current = Calendar.Events.get("primary", current.id);
        meetLink = extractCalendarMeetLink_(current);
      } catch (_) {}
    }

    const updates = {
      "Calendar Event ID": current.id,
      "Calendar Event Link": current.htmlLink || group.calendarEventLink || "",
      "Updated At": new Date()
    };
    if (meetLink) updates["Meet Link"] = meetLink;
    updateRowFields_(schema.interviewGroupsSheet, row, updates);

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      meetLink ? "INTERVIEW_CALENDAR_MEET_CREATED" : "INTERVIEW_CALENDAR_CREATED_MEET_PENDING",
      "",
      id,
      meetLink
        ? `Calendar event ${current.id}; Meet ${meetLink}.`
        : `Calendar event ${current.id} saved; Google Meet link is still pending.`
    );

    return {
      success:true,
      groupId:id,
      meetLink:meetLink || "",
      calendarEventLink:current.htmlLink || group.calendarEventLink || "",
      pendingMeet:!meetLink
    };
  } finally {
    lock.releaseLock();
  }
}

function buildInterviewCalendarEventResource_(group, includeConferenceRequest) {
  const tz = ADMISSIONS_SCHEDULING_TIME_ZONE;
  const event = {
    summary: `DD Classroom ${group.grade || ""} Interview – ${group.groupName}`.replace(/\s+/g, " ").trim(),
    description: [`DD Classroom Admissions Interview`, `Interview Group: ${group.groupName} (${group.groupId})`, group.grade ? `Grade: ${group.grade}` : "", `Managed by the DD Classroom Admissions system.`].filter(Boolean).join("\n"),
    start: { dateTime:`${group.interviewDate}T${group.startTime}:00`, timeZone:tz },
    end: { dateTime:`${group.interviewDate}T${group.endTime}:00`, timeZone:tz },
    attendees: getAssignedInterviewersForGroup_(group).map(email => ({ email }))
  };
  if (includeConferenceRequest) event.conferenceData = { createRequest:{ requestId:`dd-interview-${group.groupId}-${Date.now()}-${Math.floor(Math.random()*100000)}`, conferenceSolutionKey:{ type:"hangoutsMeet" } } };
  return event;
}

function syncInterviewCalendarEvent_(group) {
  if (!group || !group.calendarEventId) return { updated:false };
  if (typeof Calendar === "undefined" || !Calendar.Events) throw new Error("Calendar API is not enabled.");
  const event = Calendar.Events.patch(buildInterviewCalendarEventResource_(group, false), "primary", group.calendarEventId, { conferenceDataVersion:1, sendUpdates:"all" });
  return { updated:true, event };
}

function assignApplicantsToInterviewGroup(applicantIds, groupId) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  const targetId = (groupId || "").toString().trim();
  if (!ids.length) throw new Error("Select at least one applicant.");
  if (!targetId) throw new Error("Select an interview group.");
  const located = locateApplicantRows_(ids);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,applicantIds);
    const schema = getInterviewSchemaFast_(ss);
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, targetId);
    if (!group || group.active !== "YES") throw new Error("Select an active interview group.");
    const session = getInterviewGroupSessionState_(group, undefined, interviewGroupHasRecords_(schema.interviewRecordsSheet, targetId));
    if (!session.assignmentOpen) {
      throw new Error("This interview session has already started and is closed to new assignments. Create a new Interview Group for the later session.");
    }
    const currentMemberIds = getCurrentInterviewGroupMemberIds_(schema.applicantsSheet, targetId);
    const existingCount = currentMemberIds.size;
    const selectedSlice = readLocatedApplicantRows_(schema.applicantsSheet, ids, located);
    const selectedById = {};
    selectedSlice.rows.forEach(entry => {
      const applicant = rowToObject_(selectedSlice.headerInfo.headers, entry.values);
      const id = (applicant["Applicant ID"] || "").toString().trim();
      if (id) selectedById[id] = { row:entry.row, applicant };
    });
    const rows = ids.map(id => {
      const selected = selectedById[id];
      if (!selected) throw new Error(`Applicant ${id} could not be found.`);
      const row = selected.row;
      const applicant = selected.applicant;
      if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW) throw new Error(`${id} is not currently in Interview.`);
      validateInterviewApplicantMatchesGroupGrade_(applicant, group, id);
      return { id, row, applicant, oldGroup:(applicant["Interview Group"] || "").toString().trim() };
    });
    const netNew = rows.filter(r => !currentMemberIds.has(r.id)).length;
    if (existingCount + netNew > group.capacity) throw new Error(`This assignment would exceed ${group.groupName}'s capacity of ${group.capacity}.`);
    const now = new Date();
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    appendAuditLogsBatch_(auditSheet, rows.map(item => ({
      applicantId: item.id,
      userEmail: admin.email,
      action: "INTERVIEW_GROUP_ASSIGNED",
      previousValue: item.oldGroup,
      newValue: targetId,
      details: `Assigned to ${group.groupName}.`
    })));
    writeApplicantsAfterHistory_(auditSheet, rows, admin.email, "INTERVIEW_GROUP_ASSIGNED", () => {
      skipPendingQueueForGroupChanges_(ss, "INTERVIEW", rows
        .filter(item => item.oldGroup && item.oldGroup !== targetId)
        .map(item => ({ applicantId:item.id, groupId:item.oldGroup, reason:`Applicant moved to ${targetId} before interview invitation delivery.` })));
      batchUpdateRowsByFields_(schema.applicantsSheet, rows.map(item => ({ row:item.row, updates:{
        "Interview Group":targetId,
        "Interview Result":INTERVIEW_RESULTS.PENDING,
        "Interview Participation":INTERVIEW_PARTICIPATION.ACTIVE,
        "Interview Participation Reason":"",
        "Interview Participation Updated At":now,
        "Interview Participation Updated By":admin.email,
        "Interview Invitation Sent At":"",
        "Interview Invitation Group":"",
        "Updated At":now
      } })), null, true);
    });
    return { success:true, count:rows.length, groupId:targetId };
  } finally { lock.releaseLock(); }
}

function removeApplicantsFromInterviewGroup(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one applicant.");
  const located = locateApplicantRows_(ids);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,applicantIds);
    const schema = getInterviewSchemaFast_(ss);
    const selectedSlice = readLocatedApplicantRows_(schema.applicantsSheet, ids, located);
    const selectedById = {};
    selectedSlice.rows.forEach(entry => {
      const applicant = rowToObject_(selectedSlice.headerInfo.headers, entry.values);
      const id = (applicant["Applicant ID"] || "").toString().trim();
      if (id) selectedById[id] = { row:entry.row, applicant };
    });
    const removing = [];
    ids.forEach(id => {
      const selected = selectedById[id];
      if (!selected) return;
      const row = selected.row;
      const applicant = selected.applicant;
      if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW) return;
      const old = (applicant["Interview Group"] || "").toString().trim();
      if (!old) return;
      removing.push({ id, row, old });
    });
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    appendAuditLogsBatch_(auditSheet, removing.map(item => ({
      applicantId: item.id,
      userEmail: admin.email,
      action: "INTERVIEW_GROUP_REMOVED",
      previousValue: item.old,
      details: "Applicant removed from interview group."
    })));
    const now = new Date();
    writeApplicantsAfterHistory_(auditSheet, removing, admin.email, "INTERVIEW_GROUP_REMOVED", () => {
      skipPendingQueueForGroupChanges_(ss, "INTERVIEW", removing.map(item => ({ applicantId:item.id, groupId:item.old, reason:"Applicant removed from interview group before delivery." })));
      batchUpdateRowsByFields_(schema.applicantsSheet, removing.map(item => ({ row:item.row, updates:{ "Interview Group":"", "Interview Result":INTERVIEW_RESULTS.PENDING, "Interview Invitation Sent At":"", "Interview Invitation Group":"", "Updated At":now } })), null, true);
    });
    return { success:true, count:removing.length };
  } finally { lock.releaseLock(); }
}
function closeInterviewApplicantParticipation(applicantId, closureReasonValue, noteValue) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  const reasonCode = normalizeUpper_(closureReasonValue);
  const note = (noteValue || "").toString().trim();
  const reasonLabels = {
    NO_LONGER_INTERESTED: "No longer interested",
    DECLINED_INTERVIEW: "Declined interview",
    REPEATED_ABSENCE: "Repeated absence / no response",
    OTHER: "Other"
  };

  if (!id) throw new Error("Applicant ID is required.");
  if (!reasonLabels[reasonCode]) throw new Error("Select a valid closure reason.");
  if (reasonCode === "OTHER" && !note) throw new Error("Enter a note when Closure Reason is Other.");

  const reason = reasonLabels[reasonCode] + (note ? ` — ${note}` : "");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    const schema = getInterviewSchemaFast_(ss);
    const row = findApplicantRow_(schema.applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");
    const applicant = getRowObject_(schema.applicantsSheet, row);
    if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW) throw new Error("This applicant is no longer in the Interview stage.");
    const currentResult = normalizeUpper_(applicant["Interview Result"]) || INTERVIEW_RESULTS.PENDING;
    if (currentResult === INTERVIEW_RESULTS.PASSED || currentResult === INTERVIEW_RESULTS.DID_NOT_PASS) throw new Error("This applicant already has a final Interview result.");

    const groupId = (applicant["Interview Group"] || "").toString().trim();
    if (groupId) skipPendingWorkflowQueue_(ss, id, "INTERVIEW", groupId, `Application closed before Interview invitation delivery. Reason: ${reason}`);
    const now = new Date();
    if (normalizeUpper_(applicant["Waitlist Type"]) === WAITLIST_TYPES.INTERVIEW) clearApplicantCurrentWaitlistFields_(schema, row, now);

    updateRowFields_(schema.applicantsSheet, row, {
      "Current Stage":STAGES.FINAL_DECISION,
      "Interview Result":INTERVIEW_RESULTS.PENDING,
      "Interview Participation":INTERVIEW_PARTICIPATION.CLOSED,
      "Interview Participation Reason":reason,
      "Interview Participation Updated At":now,
      "Interview Participation Updated By":admin.email,
      "Final Decision":FINAL_DECISIONS.CLOSED,
      "Interview Invitation Sent At":"",
      "Interview Invitation Group":"",
      "Enrollment Seat Status":"",
      "Updated At":now
    });

    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      id,
      admin.email,
      "INTERVIEW_APPLICATION_CLOSED",
      INTERVIEW_PARTICIPATION.ACTIVE,
      INTERVIEW_PARTICIPATION.CLOSED,
      [groupId ? `Group: ${groupId}` : "", `Closure reason: ${reason}`, "Interview Result remains Pending.", "Interview Waiting List promotion remains manual."].filter(Boolean).join("\n")
    );
    return { success:true, applicantId:id, participation:INTERVIEW_PARTICIPATION.CLOSED, reason, reasonCode, groupId, vacancyCreated:Boolean(groupId) };
  } finally {
    lock.releaseLock();
  }
}

function reopenInterviewApplication(applicantId, reasonValue) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  const reason = (reasonValue || "").toString().trim();
  if (!id) throw new Error("Applicant ID is required.");
  if (!reason) throw new Error("Enter a reason for reopening this application.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[id]);
    const applicantsSheet = requireSheet_(ss, SHEETS.APPLICANTS);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const row = findApplicantRow_(applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");
    const applicant = getRowObject_(applicantsSheet, row);

    if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.FINAL_DECISION ||
        normalizeUpper_(applicant["Interview Participation"]) !== INTERVIEW_PARTICIPATION.CLOSED ||
        normalizeUpper_(applicant["Final Decision"]) !== FINAL_DECISIONS.CLOSED) {
      throw new Error("This application is not closed at Interview, or it has already moved on.");
    }
    if (normalizeUpper_(applicant["Enrollment Seat Status"])) throw new Error("This applicant has an enrollment seat status and cannot be reopened here.");

    const groupId = (applicant["Interview Group"] || "").toString().trim();
    const now = new Date();
    appendAuditLog_(auditSheet, id, admin.email, "INTERVIEW_APPLICATION_REOPENED", INTERVIEW_PARTICIPATION.CLOSED, INTERVIEW_PARTICIPATION.ACTIVE,
      [groupId ? `Previous group: ${groupId}` : "", `Reason: ${reason}`].filter(Boolean).join("\n"));

    writeApplicantAfterHistory_(auditSheet, id, admin.email, "INTERVIEW_APPLICATION_REOPENED", () =>
      updateRowFields_(applicantsSheet, row, {
        "Current Stage":STAGES.INTERVIEW,
        "Interview Participation":INTERVIEW_PARTICIPATION.ACTIVE,
        "Interview Participation Reason":"",
        "Interview Participation Updated At":now,
        "Interview Participation Updated By":admin.email,
        "Final Decision":"",
        "Interview Group":"",
        "Updated At":now
      }));

    return { success:true, applicantId:id, previousGroupId:groupId };
  } finally {
    lock.releaseLock();
  }
}

// Corrects a mistaken Did Not Pass: the applicant returns to Interview in the same group with the same invitation,
// and the result is then saved again through saveInterviewApplicantRecord (seat, waiting list and email as usual).
function reopenInterviewResultForCorrection(applicantId, groupIdValue, reasonValue) {
  const admin = requireRole_("ADMIN");
  const id = (applicantId || "").toString().trim();
  const groupId = (groupIdValue || "").toString().trim();
  const reason = (reasonValue || "").toString().trim();
  if (!id || !groupId) throw new Error("Applicant ID and Interview group are required.");
  if (!reason) throw new Error("Enter a reason for correcting this result.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview module is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[id]);
    const schema = getInterviewSchemaFast_(ss);
    const auditSheet = requireSheet_(ss, SHEETS.AUDIT_LOG);
    const row = findApplicantRow_(schema.applicantsSheet, id);
    if (!row) throw new Error("Applicant could not be found.");
    const applicant = getRowObject_(schema.applicantsSheet, row);
    const notCorrectable = "Only an applicant who is still Not Selected after Did Not Pass in this group can be corrected here.";
    if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.FINAL_DECISION ||
        normalizeUpper_(applicant["Final Decision"]) !== FINAL_DECISIONS.NOT_SELECTED ||
        normalizeUpper_(applicant["Interview Result"]) !== INTERVIEW_RESULTS.DID_NOT_PASS) throw new Error(notCorrectable);
    if (normalizeUpper_(applicant["Enrollment Seat Status"]) || normalizeUpper_(applicant["Waitlist Status"]) === WAITLIST_STATUSES.ACTIVE) throw new Error(notCorrectable);
    if ((normalizeUpper_(applicant["Interview Participation"]) || INTERVIEW_PARTICIPATION.ACTIVE) !== INTERVIEW_PARTICIPATION.ACTIVE) throw new Error(notCorrectable);
    if ((applicant["Interview Group"] || "").toString().trim() !== groupId ||
        !applicant["Interview Invitation Sent At"] || (applicant["Interview Invitation Group"] || "").toString().trim() !== groupId) {
      throw new Error("This applicant is no longer in this Interview group with its invitation, so the result cannot be corrected here.");
    }
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, groupId);
    if (!group) throw new Error("Interview group could not be found.");
    if (normalizeUpper_(group.active) !== "YES") throw new Error("This Interview group is inactive. Restore it before correcting a result.");

    const records = getHistoryRowsForApplicant_(schema.interviewRecordsSheet, id);
    if (records.some(record => !normalizeUpper_(record["Interview Result"]))) throw new Error("An Interview save for this applicant is unfinished. Finish or reconcile it first.");
    const latest = records.reduce((best, record) => !best || (toTimestamp_(record["Entered At"]) || 0) >= (toTimestamp_(best["Entered At"]) || 0) ? record : best, null);
    if (!latest || (latest["Interview Group ID"] || "").toString().trim() !== groupId || normalizeUpper_(latest["Interview Result"]) !== INTERVIEW_RESULTS.DID_NOT_PASS) throw new Error(notCorrectable);

    const now = new Date();
    appendAuditLog_(auditSheet, id, admin.email, "INTERVIEW_RESULT_REOPENED", INTERVIEW_RESULTS.DID_NOT_PASS, INTERVIEW_RESULTS.PENDING,
      [`Record: ${latest["Interview Record ID"] || ""}`, `Group: ${group.groupName || groupId} (${groupId})`, `Reason: ${reason}`].join("\n"));
    writeApplicantAfterHistory_(auditSheet, id, admin.email, "INTERVIEW_RESULT_REOPENED", () =>
      updateRowFields_(schema.applicantsSheet, row, {
        "Current Stage":STAGES.INTERVIEW,
        "Interview Result":INTERVIEW_RESULTS.PENDING,
        "Final Decision":"",
        "Updated At":now
      }));
    return { success:true, applicantId:id, groupId };
  } finally {
    lock.releaseLock();
  }
}

function invalidateInterviewInvitationsForGroup_(ss, groupId) {
  const schema = getInterviewSchemaFast_(ss);
  const sheet = schema.applicantsSheet;
  if (sheet.getLastRow() < 2) return 0;

  const h = getSheetHeaderMap_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, h.headers.length).getValues();
  const ai = requireHeaderIndex_(h, "Applicant ID");
  const gi = requireHeaderIndex_(h, "Interview Group");
  const stagei = requireHeaderIndex_(h, "Current Stage");
  const si = requireHeaderIndex_(h, "Interview Invitation Sent At");
  const igi = requireHeaderIndex_(h, "Interview Invitation Group");
  const now = new Date();
  const updates = [];
  let count = 0;

  rows.forEach((row, i) => {
    if ((row[gi] || "").toString().trim() !== groupId) return;
    if (normalizeWorkflowStage_(row[stagei]) !== STAGES.INTERVIEW) return;

    const applicantId = (row[ai] || "").toString().trim();
    const inviteGroup = (row[igi] || "").toString().trim();
    if (inviteGroup && inviteGroup !== groupId) return;

    if (row[si] || inviteGroup) count++;
    updates.push({
      row: i + 2,
      updates: {
        "Interview Invitation Sent At": "",
        "Interview Invitation Group": "",
        "Updated At": now
      }
    });
    skipPendingWorkflowQueue_(
      ss,
      applicantId,
      "INTERVIEW",
      groupId,
      "Interview schedule/details changed before delivery."
    );
  });

  batchUpdateRowsByFields_(sheet, updates);
  return count;
}
function queueInterviewInvitations(applicantIds) {
  const admin = requireRole_("ADMIN");
  const ids = [...new Set((applicantIds || []).map(v => (v || "").toString().trim()).filter(Boolean))];
  if (!ids.length) throw new Error("Select at least one applicant.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const result = queueInterviewInvitationsUnlocked_(ss, ids, admin.email, "");
    result.workerScheduled = result.queued.length
      ? ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS)
      : false;
    return result;
  } finally {
    lock.releaseLock();
  }
}
function sendInterviewGroupInvitations(groupId) {
  const admin = requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Interview Group ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    if (!group || group.active !== "YES") throw new Error("Interview group could not be found or is inactive.");
    if (!interviewInvitationsOpen_(group)) throw new Error("This interview session has already started. Create a new group for a later interview session instead of sending new invitations from this group.");
    if (!group.meetLink) throw new Error("Create the group's Meet link before sending invitations.");

    const applicants = getApplicantsForInterviewGroup_(ss, id, false);
    if (!applicants.length) throw new Error("No applicants are assigned to this interview group.");
    applicants.forEach(item => {
      const applicantRow = findApplicantRow_(schema.applicantsSheet, item.applicantId);
      const applicant = applicantRow ? getRowObject_(schema.applicantsSheet, applicantRow) : null;
      if (!applicant) throw new Error(`Applicant ${item.applicantId} could not be found.`);
      validateInterviewApplicantMatchesGroupGrade_(applicant, group, item.applicantId);
    });

    const result = queueInterviewInvitationsUnlocked_(
      ss,
      applicants.map(a => a.applicantId),
      admin.email,
      id
    );
    result.workerScheduled = result.queued.length
      ? ensureEmailQueueWorkerScheduled_(EMAIL_QUEUE_RETRY_DELAY_MS)
      : false;
    return result;
  } finally {
    lock.releaseLock();
  }
}

function queueInterviewInvitationsUnlocked_(ss, applicantIds, requestedBy, requiredGroupId) {
  selectionFenceApplicants_(ss,applicantIds);
  const schema = getInterviewSchemaFast_(ss);
  const queueSheet = ensureEmailQueueSchema_(ss);
  const pending = getPendingEmailQueueKeyMap_(queueSheet);
  const rows = [], queued = [], skipped = [], failed = [];
  applicantIds.forEach(id => {
    try {
      const row = findApplicantRow_(schema.applicantsSheet, id);
      if (!row) throw new Error(`Applicant ${id} could not be found.`);
      const applicant = getRowObject_(schema.applicantsSheet, row);
      if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW) throw new Error("Applicant is no longer in Interview.");
      const groupId = (applicant["Interview Group"] || "").toString().trim();
      if (!groupId) throw new Error("Applicant is not assigned to an interview group.");
      if (requiredGroupId && groupId !== requiredGroupId) throw new Error("Applicant is not assigned to the selected interview group.");
      const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, groupId);
      if (!group || group.active !== "YES" || !group.meetLink) throw new Error("Interview group is not ready to send invitations.");
      if (!interviewInvitationsOpen_(group)) throw new Error("This interview session has already started. Move the applicant to a new Interview Group for the later session.");
      validateInterviewApplicantMatchesGroupGrade_(applicant, group, id);
      const alreadySent = Boolean(applicant["Interview Invitation Sent At"] && (applicant["Interview Invitation Group"] || "").toString().trim() === groupId);
      if (alreadySent) { skipped.push({ applicantId:id, message:"Interview invitation already sent for this group." }); return; }
      const key = id + "|INTERVIEW|" + groupId;
      if (pending[key]) { skipped.push({ applicantId:id, message:"Interview invitation is already queued." }); return; }
      rows.push({ "Queue ID":makeEmailQueueId_(), "Applicant ID":id, "Email Type":"INTERVIEW", "Exam Group ID":groupId, "Resend":"NO", "Requested By":requestedBy, "Requested At":new Date(), "Status":EMAIL_QUEUE_STATUSES.QUEUED, "Attempts":0, "Last Attempt At":"", "Sent At":"", "Error Message":"" });
      queued.push(id); pending[key] = true;
    } catch (err) { failed.push({ applicantId:id, message:err.message || String(err) }); }
  });
  if (rows.length) appendEmailQueueRecords_(queueSheet, rows);
  return { success:failed.length === 0, queued, skipped, failed };
}
function sendInterviewInvitation(applicantId, resend, requestId) {
  const admin = requireRole_("ADMIN");
  if (resend && !/^[A-Za-z0-9:_-]{8,128}$/.test(String(requestId || ""))) throw new Error("A stable resend request ID is required. Refresh the interface before resending.");
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The email queue is currently being updated. Please try again.");
  try {
    const ss=SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceApplicants_(ss,[applicantId]);
    return sendInterviewInvitationUnlocked_(
      buildInterviewEmailContext_(ss),
      (applicantId || "").toString().trim(),
      Boolean(resend),
      admin.email, requestId
    );
  } finally {
    lock.releaseLock();
  }
}

function buildInterviewEmailContext_(ss) {
  const schema = getInterviewSchemaFast_(ss);
  // The template may be missing in projects upgraded from an earlier Interview build.
  // Verify/create it immediately before reading from the cached Email Templates registry.
  ensureInterviewEmailTemplates_(ss);
  return { ss, applicantsSheet:schema.applicantsSheet, groupsSheet:schema.interviewGroupsSheet, interviewRecordsSheet:schema.interviewRecordsSheet, emailLogSheet:requireSheet_(ss, SHEETS.EMAIL_LOG), auditSheet:requireSheet_(ss, SHEETS.AUDIT_LOG), template:getEmailTemplate_("TPL-INTERVIEW"), systemName:getSetting_("SYSTEM_NAME") || "DD Classroom Admissions" };
}

function sendInterviewInvitationUnlocked_(context, applicantId, resend, actorEmail, deliveryRequestId) {
  if (resend && !/^[A-Za-z0-9:_-]{8,128}$/.test(String(deliveryRequestId || ""))) throw new Error("A stable resend request ID is required. Refresh the interface before resending.");
  if (!applicantId) throw new Error("Applicant ID is required.");
  const row = findApplicantRow_(context.applicantsSheet, applicantId);
  if (!row) throw new Error("Applicant could not be found.");
  const applicant = getRowObject_(context.applicantsSheet, row);
  selectionFenceApplicants_(context.ss,[applicant]);
  if (normalizeWorkflowStage_(applicant["Current Stage"]) !== STAGES.INTERVIEW) throw new Error("Applicant is no longer in Interview.");
  const groupId = (applicant["Interview Group"] || "").toString().trim();
  const group = getInterviewGroupRecordById_(context.groupsSheet, groupId);
  if (!group) throw new Error("Interview group could not be found.");
  if (group.active !== "YES") throw new Error("Interview group is inactive.");
  if (!interviewInvitationsOpen_(group)) throw new Error("This interview session has already started. For a later interview, move the applicant to a new Interview Group before sending an invitation.");
  if (!group.meetLink) throw new Error("Interview group does not have a Meet link.");
  validateInterviewApplicantMatchesGroupGrade_(applicant, group, applicantId);
  const sent = applicant["Interview Invitation Sent At"];
  const sentGroup = (applicant["Interview Invitation Group"] || "").toString().trim();
  const alreadySent = Boolean(sent && sentGroup === groupId);
  if (resend && !alreadySent) throw new Error("Interview invitation can only be resent after it has been sent successfully.");
  if (!resend && alreadySent) throw new Error("Interview invitation has already been sent for this group. Use Resend instead.");
  const recipient = normalizeEmail_(applicant["Email"]);
  if (!recipient) throw new Error("Applicant does not have an email address.");
  const variables = {
    name:applicant["Full Name"] || "",
    applicantId:applicant["Applicant ID"] || "",
    interviewGroup:group.groupName,
    afghanistanDate:formatEntryExamInTimeZone_(group.interviewDate, group.startTime, "Asia/Kabul", "MMMM d, yyyy"),
    afghanistanSolarHijriDate:formatEntryExamSolarHijriDate_(group.interviewDate, group.startTime),
    afghanistanSolarHijriDateDari:formatEntryExamSolarHijriDateDari_(group.interviewDate, group.startTime),
    afghanistanStartTime:formatEntryExamInTimeZone_(group.interviewDate, group.startTime, "Asia/Kabul", "h:mm a"),
    afghanistanEndTime:formatEntryExamInTimeZone_(group.interviewDate, group.endTime, "Asia/Kabul", "h:mm a"),
    meetLink:group.meetLink
  };
  const renderedEmail = renderBilingualEmailTemplate_(context.template, variables);
  const subject = renderedEmail.subject;
  const htmlBody = renderedEmail.htmlBody;
  const emailAttempt = createEmailAttempt_(context.emailLogSheet, applicantId, "INTERVIEW", context.template.templateId, recipient, subject, actorEmail, JSON.stringify(["INTERVIEW",group.groupId,resend ? deliveryRequestId : "INITIAL",emailContentFingerprint_(recipient,subject,htmlBody)]));
  deliverEmailAttempt_(context.emailLogSheet,emailAttempt,recipient,subject,htmlToPlainText_(htmlBody),{htmlBody,name:context.systemName});
  const now = emailAttempt.reconciled ? new Date(emailAttempt.sentAt) : new Date();
  updateRowFields_(context.applicantsSheet, row, { "Interview Invitation Sent At":now, "Interview Invitation Group":groupId, "Updated At":now });
  appendAuditLog_(context.auditSheet, applicantId, actorEmail, resend ? "INTERVIEW_INVITATION_RESENT" : "INTERVIEW_INVITATION_SENT", "", groupId, `${group.groupName} invitation sent to ${recipient}.`);
  return { success:true, applicantId, recipientEmail:recipient, groupId, resent:Boolean(resend), sentAt:formatDateForWeb_(now) };
}

function getApplicantsForInterviewGroup_(ss, groupId, includeCompleted) {
  const schema = getInterviewSchemaFast_(ss);
  const sheet = schema.applicantsSheet;
  if (sheet.getLastRow() < 2) return [];
  const h = getSheetHeaderMap_(sheet);
  const fields=["Applicant ID","Full Name","Email","Applied Grade","Current Stage","Interview Group","Interview Result"];
  const indexes=fields.map(field=>requireHeaderIndex_(h,field)),firstColumn=Math.min(...indexes),width=Math.max(...indexes)-firstColumn+1;
  // Keep the original single applicant snapshot; identity and membership must
  // remain aligned even if a manual sort occurs while the request is running.
  const rows = sheet.getRange(2, firstColumn+1, sheet.getLastRow()-1, width).getValues();
  const idx = name => requireHeaderIndex_(h, name)-firstColumn;
  const records = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  return rows.map((row, i) => {
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    const currentGroupId = (row[idx("Interview Group")] || "").toString().trim();
    const latestInterview = records[`${applicantId}|${groupId}`] || null;
    return {
      row:i+2,
      applicantId,
      fullName:row[idx("Full Name")] || "",
      email:row[idx("Email")] || "",
      appliedGrade:row[idx("Applied Grade")] || "",
      currentStage:normalizeWorkflowStage_(row[idx("Current Stage")]),
      groupId,
      currentGroupId,
      interviewResult:normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING,
      latestInterview
    };
  }).filter(a =>
    a.applicantId &&
    (a.currentGroupId === groupId || (includeCompleted && Boolean(a.latestInterview))) &&
    (includeCompleted || a.currentStage === STAGES.INTERVIEW)
  );
}

// Load notes only when a participant is opened. Never send other groups' notes
// or build the complete Interview Records history for a roster refresh.
function getInterviewApplicantNoteHistory(applicantId, groupId) {
  const user = getCurrentUserRecord_();
  if (!user || !["ADMIN", "SUPER_ADMIN", "REVIEWER"].includes(user.role)) {
    throw new Error("You are not authorized to view interview notes.");
  }
  const id = (applicantId || "").toString().trim();
  const group = (groupId || "").toString().trim();
  if (!id || !group) throw new Error("Applicant ID and Interview Group ID are required.");
  // A read must not initialize schemas or email templates as a side effect.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const schema = {
    applicantsSheet:requireSheet_(ss, SHEETS.APPLICANTS),
    interviewGroupsSheet:requireSheet_(ss, SHEETS.INTERVIEW_GROUPS),
    interviewRecordsSheet:requireSheet_(ss, SHEETS.INTERVIEW_RECORDS)
  };
  const interviewGroup = getInterviewGroupRecordById_(schema.interviewGroupsSheet, group);
  if (!interviewGroup) throw new Error("Interview group could not be found.");
  if (user.role === "REVIEWER" && !isAssignedInterviewerForGroup_(interviewGroup, user.email)) {
    throw new Error("You are not an assigned interviewer for this group.");
  }
  const applicant = getApplicantRowDataById_(schema.applicantsSheet, id);
  if (!applicant) throw new Error("Applicant could not be found.");
  const sheet = schema.interviewRecordsSheet;
  const lastRow = sheet.getLastRow();
  const entries = [];
  if (lastRow >= 2) {
    const h = getSheetHeaderMap_(sheet);
    const idx = name => requireHeaderIndex_(h, name);
    const numbers = sheet.getRange(2, idx("Applicant ID") + 1, lastRow - 1, 1)
      .createTextFinder(id).matchEntireCell(true).matchCase(false).useRegularExpression(false)
      .findAll().map(match => match.getRow()).sort((a, b) => a - b);
    // Coalesce adjacent matches without falling back to a full-table read.
    const runs = [];
    numbers.forEach(row => {
      const last = runs[runs.length - 1];
      if (last && row === last.end + 1) last.end = row;
      else runs.push({ start:row, end:row });
    });
    runs.forEach(run => {
      sheet.getRange(run.start, 1, run.end - run.start + 1, h.headers.length).getValues()
        .forEach((row, offset) => {
          if ((row[idx("Interview Group ID")] || "").toString().trim() !== group) return;
          entries.push({
            recordId:(row[idx("Interview Record ID")] || "").toString().trim(),
            notes:(row[idx("Interviewer Notes")] || "").toString(),
            enteredBy:normalizeEmail_(row[idx("Entered By")]),
            enteredAt:formatDateForWeb_(row[idx("Entered At")]),
            order:toTimestamp_(row[idx("Entered At")]),
            row:run.start + offset
          });
        });
    });
  }
  if ((applicant.rowData.object["Interview Group"] || "").toString().trim() !== group && !entries.length) {
    throw new Error("This applicant is not associated with the requested Interview group.");
  }
  // Undated legacy entries keep sheet order before dated entries; equal times
  // keep sheet order. Preserve duplicate legacy text and its stored attribution.
  entries.sort((a, b) => (a.order === null ? -Infinity : a.order) - (b.order === null ? -Infinity : b.order) || a.row - b.row);
  return { applicantId:id, groupId:group, notes:entries.filter(entry => entry.notes.trim()).map(entry => ({
    recordId:entry.recordId, notes:entry.notes, enteredBy:entry.enteredBy, enteredAt:entry.enteredAt
  })) };
}

function saveInterviewApplicantRecord(applicantId, payload) {
  const user = getCurrentUserRecord_();
  if (!user || (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN" && user.role !== "REVIEWER")) throw new Error("You are not authorized to record interview results.");
  const data = payload || {};
  const id = (applicantId || "").toString().trim();
  const attendance = normalizeUpper_(data.attendance) || INTERVIEW_ATTENDANCE.PENDING;
  let result = normalizeUpper_(data.result) || INTERVIEW_RESULTS.PENDING;
  const scoreText = data.score == null ? "" : data.score.toString().trim();
  const notes = (data.notes || "").toString().trim();
  const followUp = normalizeUpper_(data.followUpRequired) === "YES" ? "YES" : "NO";
  const expectedInterviewGroupId = (data.expectedInterviewGroupId || "").toString().trim();
  const requestId = (data.requestId || "").toString().trim();
  if(requestId && !/^[A-Za-z0-9:_-]{8,128}$/.test(requestId))throw new Error("Invalid Interview save request ID.");
  if (!id) throw new Error("Applicant ID is required.");
  if (!Object.values(INTERVIEW_ATTENDANCE).includes(attendance)) throw new Error("Select a valid attendance status.");
  if (!Object.values(INTERVIEW_RESULTS).includes(result)) throw new Error("Select a valid interview result.");
  let score = "";
  if (scoreText !== "") { score = Number(scoreText); if (!Number.isFinite(score) || score < 0 || score > 100) throw new Error("Interview score must be between 0 and 100."); }
  // Attendance and outcome are separate concepts. An applicant who was Absent,
  // Rescheduled, or is still Pending has not completed the interview, so the
  // result must remain Pending. Do not silently convert a conflicting choice.
  if (
    (attendance === INTERVIEW_ATTENDANCE.ABSENT || attendance === INTERVIEW_ATTENDANCE.RESCHEDULED || attendance === INTERVIEW_ATTENDANCE.PENDING) &&
    result !== INTERVIEW_RESULTS.PENDING
  ) {
    throw new Error("Interview Result must remain Pending until Attendance is Present.");
  }
  if ((result === INTERVIEW_RESULTS.PASSED || result === INTERVIEW_RESULTS.DID_NOT_PASS) && attendance !== INTERVIEW_ATTENDANCE.PRESENT) {
    throw new Error("Passed or Did Not Pass requires Attendance = Present.");
  }
  if (attendance !== INTERVIEW_ATTENDANCE.PRESENT && score !== "") {
    throw new Error("Interview Score can only be recorded when Attendance is Present.");
  }
  // Attendance is independently savable. An empty new-note field must stay
  // empty in the appended record, never copy an earlier interviewer's note.

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("Interview records are currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const schema = getInterviewSchemaFast_(ss);
    const applicantMatch = getApplicantRowDataById_(schema.applicantsSheet, id);
    if (!applicantMatch) throw new Error("Applicant could not be found.");
    const applicantRow = applicantMatch.row;
    const applicantRowData = applicantMatch.rowData;
    const applicant = applicantRowData.object;
    const groupId = (applicant["Interview Group"] || "").toString().trim();
    if (!groupId) throw new Error("Applicant is not assigned to an interview group.");
    if (user.role === "REVIEWER") {
      if (!expectedInterviewGroupId) throw new Error("Interview group context is required. Reopen the group and try again.");
    }
    if (expectedInterviewGroupId && expectedInterviewGroupId !== groupId) {
      throw new Error("This applicant is no longer assigned to the Interview group you opened. Refresh the group before recording an update.");
    }
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, groupId);
    if (!group) throw new Error("Interview group could not be found.");
    validateInterviewApplicantMatchesGroupGrade_(applicant, group, id);
    const invitationGroup = (applicant["Interview Invitation Group"] || "").toString().trim();
    if (!applicant["Interview Invitation Sent At"] || invitationGroup !== groupId) {
      throw new Error("Send the Interview invitation for this group before recording attendance, notes, or results.");
    }
    if (user.role === "REVIEWER" && !isAssignedInterviewerForGroup_(group, user.email)) {
      throw new Error("You are not an assigned interviewer for this group.");
    }
    if (user.role === "REVIEWER") {
      // Manual start or scheduled start can be validated without scanning the
      // Interview Records table. Only scan records for the legacy fallback case.
      let session = getInterviewGroupSessionState_(group, undefined, false);
      if (!session.started) {
        session = getInterviewGroupSessionState_(
          group,
          undefined,
          interviewGroupHasRecords_(schema.interviewRecordsSheet, groupId)
        );
      }
      if (!session.started) throw new Error("Start the Interview session before recording attendance, notes, or results.");
    }
    const stage = normalizeWorkflowStage_(applicant["Current Stage"]);
    const recordsSheet=schema.interviewRecordsSheet;
    if(getSheetHeaderMap_(recordsSheet).map["Save State"]==null) {
      if(stage!==STAGES.INTERVIEW)throw new Error("This applicant is no longer in the Interview stage.");
      selectionFenceApplicants_(ss,[applicant]);
      ensureHeadersOnSheet_(recordsSheet,["Save State"]);
    }
    const digest=selectionJournalHash_([id,groupId,attendance,result,score,notes,followUp]);
    const stable = value => value instanceof Date ? value.toISOString() : value == null ? "" : value;
    const seal = state => JSON.stringify({...state,hash:selectionJournalHash_(state)});
    const history=getHistoryRowsForApplicant_(recordsSheet,id), saved=[];
    history.forEach(record=>{
      if(!record["Save State"]) {
        if(!record.Attendance && !record["Interview Result"] && !record["Interviewer Notes"] && record.Score!==0 && !record.Score)throw new Error("Incomplete Interview history requires reconciliation before another save.");
        return;
      }
      let parsed;try {parsed=JSON.parse(record["Save State"]);} catch (_) {throw new Error("Interview save checkpoint is damaged; reconcile it before retrying.");}
      const {hash,...state}=parsed;
      if(hash!==selectionJournalHash_(state) || state.recordId!==record["Interview Record ID"] || state.applicantId!==id || state.groupId!==record["Interview Group ID"])throw new Error("Interview save checkpoint does not match its record.");
      saved.push({record,state});
    });
    const pending=saved.filter(item=>item.state.phase!=="COMMITTED");
    if(pending.length>1)throw new Error("Conflicting unfinished Interview saves require reconciliation.");
    if(requestId && saved.filter(item=>item.state.key===requestId).length>1)throw new Error("Duplicate Interview request identities require reconciliation.");
    let prior=requestId?saved.find(item=>item.state.key===requestId):pending[0];
    if(prior && (prior.state.actor!==user.email || prior.state.digest!==digest || prior.state.groupId!==groupId))throw new Error("This Interview request belongs to a different assessment. Reopen the participant after reconciliation.");
    if(prior?.state.phase==="COMMITTED") {
      const record=prior.record;
      if(selectionJournalHash_([id,groupId,record.Attendance,record["Interview Result"],record.Score,record["Interviewer Notes"],record["Follow-up Required"]])!==digest || record["Entered By"]!==prior.state.actor || toTimestamp_(record["Entered At"])!==toTimestamp_(prior.state.at))throw new Error("The committed Interview record changed; reconcile it before acknowledging this request.");
      return {...prior.state.reply,notes:record["Interviewer Notes"]};
    }
    if(pending.length && prior!==pending[0])throw new Error("Finish the existing Interview save before recording another assessment.");
    if (stage !== STAGES.INTERVIEW && !prior) throw new Error("This applicant is no longer in the Interview stage.");
    if (result === INTERVIEW_RESULTS.PASSED && !getApplicantAdmissionsGrade_(applicant)) {
      throw new Error("This applicant does not have a valid admissions grade, so an enrollment seat cannot be allocated.");
    }
    selectionFenceApplicants_(ss,[applicant]);
    const now = prior ? new Date(prior.state.at) : new Date();
    const recordId = prior ? prior.state.recordId : getNextSequenceId_(recordsSheet, "Interview Record ID", "INR-");
    const affected=["Interview Result","Current Stage","Final Decision","Enrollment Seat Status","Enrollment Seat Occupied At","Enrollment Seat Released At","Enrollment Seat Release Reason","Enrollment Cohort","Enrollment Cohort ID","Code of Conduct Sent At","Code of Conduct Accepted At","Code of Conduct File ID Sent","Moodle Exported At","Moodle Exported Cohort ID","Enrollment Completed At","Waitlist Type","Waitlist Status","Waitlist Position","Waitlist Source ID","Waitlist Entered At","Waitlist Promoted At","Waitlist Exit At","Waitlist Exit Reason","Waitlist Email Sent At","Updated At"];
    const before=Object.fromEntries(affected.map(field=>[field,stable(applicant[field])]));
    const waitlistHash=selectionJournalHash_(getHistoryRowsForApplicant_(schema.waitingListSheet,id).map(record=>Object.fromEntries(Object.entries(record).map(([key,value])=>[key,stable(value)]))));
    const state=prior?prior.state:{v:1,key:requestId || Utilities.getUuid(),recordId,applicantId:id,actor:user.email,groupId,digest,at:now.toISOString(),before,waitlistHash,phase:"PREPARED"};
    const freshSave=!prior; // A brand-new record ID cannot have an audit row yet.
    if(!prior) {
      if(seal(state).length>45000)throw new Error("Interview checkpoint exceeds the safe record size.");
      // Save the identity/checkpoint first; a partial append cannot duplicate a note.
      appendRecordByHeaders_(recordsSheet,{"Interview Record ID":recordId,"Applicant ID":id,"Interview Group ID":groupId,"Save State":seal(state)});
      SpreadsheetApp.flush();
      const verified=getHistoryRowsForApplicant_(recordsSheet,id).filter(record=>record["Interview Record ID"]===recordId);
      if(verified.length!==1 || verified[0]["Save State"]!==seal(state))throw new Error("Interview save identity could not be verified.");
      prior={record:verified[0],state};
    }
    const recordRow=findRowByValue_(recordsSheet,"Interview Record ID",recordId);
    const recordFields={
      "Interview Record ID":recordId,
      "Applicant ID":id,
      "Interview Group ID":groupId,
      "Attendance":attendance,
      "Interview Result":result,
      "Score":score,
      "Interviewer Notes":notes,
      "Follow-up Required":followUp,
      "Entered By":user.email,
      "Entered At":now,
      "Updated At":now
    };
    if(state.phase==="PREPARED") {
      if(Object.entries(recordFields).some(([field,value])=>prior.record[field]!=="" && prior.record[field]!=null && stable(prior.record[field])!==stable(value)))throw new Error("Interview record changed during preparation; reconcile it before retrying.");
      updateRowFields_(recordsSheet,recordRow,recordFields);
      const verified=getRowObject_(recordsSheet,recordRow);
      if(Object.entries(recordFields).some(([field,value])=>stable(verified[field])!==stable(value)))throw new Error("Interview record preparation could not be verified.");
      state.phase="APPLYING";
      updateRowFields_(recordsSheet,recordRow,{"Save State":seal(state)});SpreadsheetApp.flush();
    } else if(Object.entries(recordFields).some(([field,value])=>stable(prior.record[field])!==stable(value)))throw new Error("Interview record changed after preparation; reconcile it before retrying.");
    const unchanged=selectionJournalHash_(before)===selectionJournalHash_(state.before) && waitlistHash===state.waitlistHash;
    const applied=toTimestamp_(applicant["Updated At"])===now.getTime() && normalizeUpper_(applicant["Interview Result"])===result &&
      (result===INTERVIEW_RESULTS.PASSED ? stage===STAGES.FINAL_DECISION && (normalizeUpper_(applicant["Enrollment Seat Status"])===ENROLLMENT_SEAT_STATUSES.OCCUPIED && normalizeUpper_(applicant["Final Decision"])===FINAL_DECISIONS.PENDING_ENROLLMENT || normalizeUpper_(applicant["Enrollment Seat Status"])===ENROLLMENT_SEAT_STATUSES.WAITLISTED && normalizeUpper_(applicant["Final Decision"])===FINAL_DECISIONS.WAITLISTED) : result===INTERVIEW_RESULTS.DID_NOT_PASS ? stage===STAGES.FINAL_DECISION && normalizeUpper_(applicant["Final Decision"])===FINAL_DECISIONS.NOT_SELECTED && !applicant["Enrollment Seat Status"] : stage===STAGES.INTERVIEW && stable(applicant["Final Decision"])===state.before["Final Decision"]);
    if(!unchanged && !applied)throw new Error("Interview application is partially applied or changed. Reconcile this record before retrying; no second assessment was created.");
    if(applied && result===INTERVIEW_RESULTS.PASSED) {
      const occupied=normalizeUpper_(applicant["Enrollment Seat Status"])===ENROLLMENT_SEAT_STATUSES.OCCUPIED;
      const cleared=occupied?affected.filter(field=>field.indexOf("Waitlist ")===0).concat(["Enrollment Seat Released At","Enrollment Seat Release Reason"]):["Enrollment Seat Occupied At","Enrollment Seat Released At","Enrollment Seat Release Reason","Enrollment Cohort","Enrollment Cohort ID","Code of Conduct Sent At","Code of Conduct Accepted At","Code of Conduct File ID Sent","Moodle Exported At","Moodle Exported Cohort ID","Enrollment Completed At"];
      if(cleared.some(field=>stable(applicant[field])!=="") || occupied && toTimestamp_(applicant["Enrollment Seat Occupied At"])!==now.getTime())throw new Error("Interview seat fields are partially applied; reconcile this record before retrying.");
    }
    let nextStage = STAGES.INTERVIEW;
    let finalDecision = (applicant["Final Decision"] || "").toString().trim();
    let seatOutcome = {
      currentStage:nextStage,
      finalDecision,
      enrollmentSeatStatus:normalizeUpper_(applicant["Enrollment Seat Status"]) || "",
      waitlistType:normalizeUpper_(applicant["Waitlist Type"]) || "",
      waitlistPosition:applicant["Waitlist Position"] || "",
      enrollmentTarget:0,
      occupiedSeats:0,
      waitlistEmailQueued:false
    };

    if(applied) {
      nextStage=stage;
      if(result===INTERVIEW_RESULTS.PASSED && seatOutcome.enrollmentSeatStatus===ENROLLMENT_SEAT_STATUSES.WAITLISTED) {
        const active=getHistoryRowsForApplicant_(schema.waitingListSheet,id).filter(row=>row["Waitlist Type"]===WAITLIST_TYPES.ENROLLMENT && row.Status===WAITLIST_STATUSES.ACTIVE);
        if(active.length!==1 || active[0].Position!==applicant["Waitlist Position"] || active[0]["Source ID"]!==applicant["Waitlist Source ID"])throw new Error("Interview waitlist application requires reconciliation.");
      }
      if(result===INTERVIEW_RESULTS.PASSED) {
        const audit=requireSheet_(ss,SHEETS.AUDIT_LOG),existing=getHistoryRowsForApplicant_(audit,id);
        if(!existing.some(row=>["ENROLLMENT_SEAT_OCCUPIED","ENROLLMENT_WAITLIST_ADDED","INTERVIEW_ALLOCATION_RECONCILED"].includes(row.Action) && toTimestamp_(row.Timestamp)>=now.getTime()))appendAuditLog_(audit,id,user.email,"INTERVIEW_ALLOCATION_RECONCILED",state.before["Enrollment Seat Status"],seatOutcome.enrollmentSeatStatus,`Record: ${recordId}. Reconciled persisted Interview allocation after interruption; original live seat-count summary is unavailable.`);
      }
    } else if (result === INTERVIEW_RESULTS.PASSED) {
      seatOutcome = allocateEnrollmentSeatAfterInterviewPass_(
        ss,
        schema,
        applicantRow,
        applicant,
        user.email,
        now,
        score
      );
      nextStage = seatOutcome.currentStage;
      finalDecision = seatOutcome.finalDecision;
    } else if (result === INTERVIEW_RESULTS.DID_NOT_PASS) {
      nextStage = STAGES.FINAL_DECISION;
      finalDecision = FINAL_DECISIONS.NOT_SELECTED;
      if (normalizeUpper_(applicant["Waitlist Type"]) === WAITLIST_TYPES.INTERVIEW) {
        clearApplicantCurrentWaitlistFields_(schema, applicantRow, now);
      }
      updateRowFields_(schema.applicantsSheet, applicantRow, {
        "Interview Result":result,
        "Current Stage":nextStage,
        "Final Decision":finalDecision,
        "Enrollment Seat Status":"",
        "Updated At":now
      });
    } else {
      updateRowFieldsFromData_(schema.applicantsSheet, applicantRow, applicantRowData, {
        "Interview Result":result,
        "Current Stage":nextStage,
        "Final Decision":finalDecision,
        "Updated At":now
      });
    }

    // PASS is persisted inside allocateEnrollmentSeatAfterInterviewPass_ so the
    // Applicants row does not need a second read/write here.

    const auditSheet=requireSheet_(ss, SHEETS.AUDIT_LOG),reference=`Record: ${recordId}`;
    const logged=freshSave?[]:getHistoryRowsForApplicant_(auditSheet,id).filter(row=>row.Action==="INTERVIEW_RECORD_SAVED" && String(row.Details || "").split("\n").includes(reference));
    if(logged.length>1 || logged.some(row=>row["New Value"]!==`${result} / ${nextStage}`))throw new Error("Interview acknowledgement history is inconsistent.");
    if(!logged.length)appendAuditLog_(
      auditSheet,
      id,
      user.email,
      "INTERVIEW_RECORD_SAVED",
      STAGES.INTERVIEW,
      `${result} / ${nextStage}`,
      [
        reference,
        `Group: ${group.groupName} (${groupId})`,
        `Attendance: ${attendance}`,
        score !== "" ? `Score: ${score}` : "",
        result === INTERVIEW_RESULTS.PASSED && seatOutcome.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.WAITLISTED
          ? `Enrollment Waiting List position: ${seatOutcome.waitlistPosition}`
          : "",
        result === INTERVIEW_RESULTS.PASSED && seatOutcome.enrollmentSeatStatus === ENROLLMENT_SEAT_STATUSES.OCCUPIED
          ? `Enrollment seat occupied${seatOutcome.enrollmentTarget ? ` (${seatOutcome.occupiedSeats}/${seatOutcome.enrollmentTarget})` : ""}`
          : "",
        notes ? `Notes: ${notes}` : "",
        followUp === "YES" ? "Follow-up required" : ""
      ].filter(Boolean).join("\n")
    );

    const reply = {
      success:true,
      applicantId:id,
      recordId,
      result,
      attendance,
      currentStage:nextStage,
      finalDecision,
      enrollmentSeatStatus:seatOutcome.enrollmentSeatStatus || "",
      waitlistType:seatOutcome.waitlistType || "",
      waitlistPosition:seatOutcome.waitlistPosition || "",
      enrollmentTarget:seatOutcome.enrollmentTarget || 0,
      occupiedSeats:seatOutcome.occupiedSeats || 0,
      waitlistEmailQueued:Boolean(seatOutcome.waitlistEmailQueued),
      groupId,
      score,
      notes,
      followUpRequired:followUp,
      enteredAt:formatDateForWeb_(now)
    };
    SpreadsheetApp.flush();
    const verifiedAudit=getHistoryRowsForApplicant_(auditSheet,id).filter(row=>row.Action==="INTERVIEW_RECORD_SAVED" && String(row.Details || "").split("\n").includes(reference));
    if(verifiedAudit.length!==1 || verifiedAudit[0]["New Value"]!==`${result} / ${nextStage}`)throw new Error("Interview acknowledgement could not be verified.");
    const {notes:storedNote,...acknowledgement}=reply; // Note text already lives in its immutable record.
    state.phase="COMMITTED";state.reply=acknowledgement;
    updateRowFields_(recordsSheet,recordRow,{"Save State":seal(state)});SpreadsheetApp.flush();
    return reply;
  } finally { lock.releaseLock(); }
}

function startReviewerInterviewGroup(groupId) {
  const reviewer = requireRole_("REVIEWER");
  const id = (groupId || "").toString().trim();
  if (!id) throw new Error("Interview Group ID is required.");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error("The Interview session is currently being updated. Please try again.");
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    if (!group) throw new Error("Interview group could not be found.");
    if (!isAssignedInterviewerForGroup_(group, reviewer.email)) throw new Error("You are not an assigned interviewer for this group.");
    if (normalizeUpper_(group.active) !== "YES") throw new Error("This Interview group is inactive.");
    if (group.interviewStartedAtMillis) return { success:true, groupId:id, alreadyStarted:true, startedAt:group.interviewStartedAt };
    const uninvited = [];
    const currentRoster = getCurrentInterviewGroupMemberIds_(schema.applicantsSheet, id, uninvited);
    if (!currentRoster.size) throw new Error("This Interview group has no active applicants to interview.");
    // After a start, invitations for this group are refused, so an uninvited member would be stuck.
    if (uninvited.length) throw new Error("Ask an admin to send the Interview invitation before starting. Not invited yet: " +
      uninvited.slice(0, 5).join(", ") + (uninvited.length > 5 ? " and " + (uninvited.length - 5) + " more" : "") + ".");

    const row = findRowByHeaderValue_(schema.interviewGroupsSheet, "Interview Group ID", id);
    if (!row) throw new Error("Interview group could not be found.");
    const now = new Date();
    updateRowFields_(schema.interviewGroupsSheet, row, {
      "Interview Started At":now,
      "Interview Started By":reviewer.email,
      "Updated At":now
    });
    appendAuditLog_(requireSheet_(ss, SHEETS.AUDIT_LOG), "", reviewer.email, "INTERVIEW_GROUP_STARTED", "", id,
      `${group.groupName}; ${group.grade}; session started by assigned interviewer.`);
    return { success:true, groupId:id, alreadyStarted:false, startedAt:formatDateForWeb_(now) };
  } finally { lock.releaseLock(); }
}

function getReviewerInterviewGroups() {
  return withApplicantRowsMemo_(SpreadsheetApp.getActiveSpreadsheet(), () => getReviewerInterviewGroupsBuild_());
}

function getReviewerInterviewGroupsBuild_() {
  const reviewer = requireRole_("REVIEWER");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return selectionFenceRead_(ss, () => {
  const schema = getInterviewSchemaFast_(ss);
  const reviewerEmail = reviewer.email;

  // Performance: load Groups, Interview Records, and Applicants once per request.
  // The previous implementation reread the full Applicants + Interview Records
  // tables once for every assigned group, which became very slow as data grew.
  const allGroups = Object.values(getInterviewGroupMap_(schema.interviewGroupsSheet));
  const groups = allGroups.filter(group => isAssignedInterviewerForGroup_(group, reviewerEmail));
  if (!groups.length) return { currentUser:reviewerEmail, groups:[] };

  const reviewerGroupIds = new Set(groups.map(group => group.groupId));
  const applicantsByGroup = {};
  const applicantIdsByGroup = {};
  groups.forEach(group => {
    applicantsByGroup[group.groupId] = [];
    applicantIdsByGroup[group.groupId] = new Set();
  });

  // Roster needs latest outcomes only. Complete notes load per opened participant.
  const recordByGroupMap = getLatestInterviewRecordByGroupMap_(schema.interviewRecordsSheet);
  const groupsWithRecords = new Set();
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const groupId = key.slice(split + 1);
    if (reviewerGroupIds.has(groupId)) groupsWithRecords.add(groupId);
  });

  // Load current Interview applicants by stage first. Historical applicant rows
  // are fetched only for IDs that actually have records in this reviewer's groups.
  const applicantBaseById = {};
  const sheet = schema.applicantsSheet;
  const h = getSheetHeaderMap_(sheet);
  const idx = name => requireHeaderIndex_(h, name);
  const addBase = entry => {
    const row = entry.values;
    const applicantId = (row[idx("Applicant ID")] || "").toString().trim();
    if (!applicantId) return;
    const currentGroupId = (row[idx("Interview Group")] || "").toString().trim();
    const base = {
      row:entry.row,
      applicantId,
      fullName:row[idx("Full Name")] || "",
      email:row[idx("Email")] || "",
      appliedGrade:row[idx("Applied Grade")] || "",
      currentStage:normalizeWorkflowStage_(row[idx("Current Stage")]),
      currentGroupId,
      interviewResult:normalizeUpper_(row[idx("Interview Result")]) || INTERVIEW_RESULTS.PENDING,
      invitationCurrent:Boolean(row[idx("Interview Invitation Sent At")] &&
        (row[idx("Interview Invitation Group")] || "").toString().trim() === currentGroupId)
    };
    applicantBaseById[applicantId] = base;

    if (!reviewerGroupIds.has(currentGroupId)) return;
    applicantsByGroup[currentGroupId].push(Object.assign({}, base, {
      groupId:currentGroupId,
      latestInterview:recordByGroupMap[`${applicantId}|${currentGroupId}`] || null
    }));
    applicantIdsByGroup[currentGroupId].add(applicantId);
  };

  const currentSlice = getApplicantRowsForStages_(sheet, [STAGES.INTERVIEW]);
  currentSlice.rows.forEach(addBase);

  const historicalIds = new Set();
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    if (reviewerGroupIds.has(groupId) && !applicantBaseById[applicantId]) historicalIds.add(applicantId);
  });
  if (historicalIds.size) {
    getApplicantRowsByIds_(sheet, [...historicalIds]).rows.forEach(addBase);
  }

  // Add historical participants that have a record in an assigned group but
  // are no longer currently assigned to that group.
  Object.keys(recordByGroupMap).forEach(key => {
    const split = key.lastIndexOf("|");
    if (split < 1) return;
    const applicantId = key.slice(0, split);
    const groupId = key.slice(split + 1);
    if (!reviewerGroupIds.has(groupId) || applicantIdsByGroup[groupId].has(applicantId)) return;
    const base = applicantBaseById[applicantId];
    if (!base) return;
    applicantsByGroup[groupId].push(Object.assign({}, base, {
      groupId,
      latestInterview:recordByGroupMap[key] || null
    }));
    applicantIdsByGroup[groupId].add(applicantId);
  });

  const nowMillis = Date.now();
  const resultGroups = groups.map(group => {
    const applicants = applicantsByGroup[group.groupId] || [];
    const session = getInterviewGroupSessionState_(group, nowMillis, groupsWithRecords.has(group.groupId));
    const activeApplicants = applicants.filter(app =>
      app.currentStage === STAGES.INTERVIEW && app.currentGroupId === group.groupId
    );
    const present = applicants.filter(app => normalizeUpper_(app.latestInterview && app.latestInterview.attendance) === INTERVIEW_ATTENDANCE.PRESENT).length;
    const absent = applicants.filter(app => normalizeUpper_(app.latestInterview && app.latestInterview.attendance) === INTERVIEW_ATTENDANCE.ABSENT).length;
    const rescheduled = applicants.filter(app => normalizeUpper_(app.latestInterview && app.latestInterview.attendance) === INTERVIEW_ATTENDANCE.RESCHEDULED).length;
    const passed = applicants.filter(app => normalizeUpper_(app.latestInterview && app.latestInterview.result) === INTERVIEW_RESULTS.PASSED).length;
    const didNotPass = applicants.filter(app => normalizeUpper_(app.latestInterview && app.latestInterview.result) === INTERVIEW_RESULTS.DID_NOT_PASS).length;
    const pending = activeApplicants.filter(app => {
      const latest = app.latestInterview || {};
      return (normalizeUpper_(latest.result) || INTERVIEW_RESULTS.PENDING) === INTERVIEW_RESULTS.PENDING;
    }).length;
    let reviewerStatus = session.sessionStatus;
    if (applicants.length && activeApplicants.length === 0) reviewerStatus = "COMPLETED";

    return Object.assign({}, group, {
      applicants:applicants.map(app => {
        const isCurrentMember = app.currentStage === STAGES.INTERVIEW && app.currentGroupId === group.groupId;
        return Object.assign({}, app, {
          isCurrentMember,
          isHistoricalMember:!isCurrentMember
        });
      }),
      reviewerStatus,
      sessionStarted:Boolean(session.started),
      assignmentOpen:Boolean(session.assignmentOpen),
      rosterCount:activeApplicants.length,
      historicalCount:applicants.length,
      presentCount:present,
      absentCount:absent,
      rescheduledCount:rescheduled,
      passedCount:passed,
      didNotPassCount:didNotPass,
      pendingCount:pending
    });
  });

  resultGroups.sort((a,b) => {
    const priority = status => status === "STARTED" ? 0 : (status === "UPCOMING" ? 1 : (status === "UNSCHEDULED" ? 2 : (status === "COMPLETED" ? 3 : 4)));
    const aStatus = normalizeUpper_(a.reviewerStatus || a.sessionStatus);
    const bStatus = normalizeUpper_(b.reviewerStatus || b.sessionStatus);
    const p = priority(aStatus) - priority(bStatus);
    if (p) return p;
    const aKey = `${a.interviewDate || '9999-99-99'} ${a.startTime || '99:99'}`;
    const bKey = `${b.interviewDate || '9999-99-99'} ${b.startTime || '99:99'}`;
    return aStatus === "COMPLETED" ? bKey.localeCompare(aKey) : aKey.localeCompare(bKey);
  });

  return { currentUser:reviewerEmail, groups:resultGroups };
  });
}

function deleteInterviewGroup(groupId) {
  const admin = requireRole_("ADMIN");
  const id = (groupId || "").toString().trim();

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("The Interview module is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.INTERVIEW_GROUPS,groupId);
    const schema = getInterviewSchemaFast_(ss);
    const historicalMembers = getInterviewGroupHistoricalMemberIds_(ss, schema, id);
    if (historicalMembers.size > 0) {
      throw new Error(`This interview group has ${historicalMembers.size} historical member(s) and cannot be deleted. Set it to Inactive to preserve the session history.`);
    }

    const row = findRowByHeaderValue_(schema.interviewGroupsSheet, "Interview Group ID", id);
    if (!row) throw new Error("Interview group could not be found.");
    const group = getInterviewGroupRecordById_(schema.interviewGroupsSheet, id);
    schema.interviewGroupsSheet.deleteRow(row);
    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "INTERVIEW_GROUP_DELETED",
      id,
      "",
      `${group.groupName} deleted. External Calendar event was left unchanged.`
    );
    return { success:true };
  } finally {
    lock.releaseLock();
  }
}
function saveEnrollmentCohort(cohortData) {
  const admin = requireRole_("ADMIN");
  const data = cohortData || {};
  const cohortId = (data.cohortId || "").toString().trim();
  const cohortName = (data.cohortName || "").toString().trim();
  const grade = normalizeEntryExamGrade_(data.grade) || (data.grade || "").toString().trim();
  const moodleCohortId = (data.moodleCohortId || cohortName).toString().trim();
  const capacity = Number(data.capacity);
  const active = normalizeUpper_(data.active) === "NO" ? "NO" : "YES";
  const notes = (data.notes || "").toString().trim();

  if (!cohortName || !grade) throw new Error("Enter the cohort name and grade.");
  if (!isActiveAdmissionsGrade_(grade)) throw new Error(`Select an active admissions grade: ${getActiveGrades_().join(", ")}.`);
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new Error("Capacity must be a whole number greater than zero.");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error("Final Enrollment is currently being updated. Please try again.");
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    selectionFenceGroup_(ss,SHEETS.COHORTS,cohortId,data.grade);
    const schema = getInterviewSchemaFast_(ss);
    const sheet = schema.cohortsSheet;
    const cohortMap = getCohortMap_(sheet);
    const duplicate = Object.values(cohortMap).find(
      c => c.cohortId !== cohortId && c.cohortName.toLowerCase() === cohortName.toLowerCase()
    );
    if (duplicate) throw new Error("A cohort with this name already exists.");

    const now = new Date();

    if (cohortId) {
      const row = findRowByHeaderValue_(sheet, "Cohort ID", cohortId);
      if (!row) throw new Error("Cohort could not be found.");

      const existingCohort = cohortMap[cohortId];
      const assigned = countApplicantsInCohort_(schema.applicantsSheet, cohortId);
      if (capacity < assigned) {
        throw new Error(`Capacity cannot be lower than the ${assigned} student(s) already assigned.`);
      }

      const existingGrade = normalizeEntryExamGrade_(existingCohort.grade) || existingCohort.grade;
      if (assigned > 0 && existingGrade.toLowerCase() !== grade.toLowerCase()) {
        throw new Error("Cohort grade cannot be changed after students have been assigned.");
      }

      if (existingCohort.moodleCohortId !== moodleCohortId && schema.applicantsSheet.getLastRow() >= 2) {
        const h = getSheetHeaderMap_(schema.applicantsSheet);
        const count = schema.applicantsSheet.getLastRow() - 1;
        const cohortIndex = requireHeaderIndex_(h, "Enrollment Cohort ID");
        const exportedIndex = requireHeaderIndex_(h, "Moodle Exported At");
        const cohortValues = schema.applicantsSheet.getRange(2, cohortIndex + 1, count, 1).getDisplayValues().flat();
        const exportedValues = schema.applicantsSheet.getRange(2, exportedIndex + 1, count, 1).getValues().flat();
        let exportedCount = 0;
        for (let i = 0; i < count; i++) {
          if ((cohortValues[i] || "").toString().trim() === cohortId && exportedValues[i]) exportedCount++;
        }
        if (exportedCount > 0) {
          throw new Error(
            `Moodle Cohort ID cannot be changed because ${exportedCount} assigned student(s) have already been exported to Moodle.`
          );
        }
      }

      updateRowFields_(sheet, row, {
        "Cohort Name":cohortName,
        "Grade":grade,
        "Moodle Cohort ID":moodleCohortId,
        "Capacity":capacity,
        "Active":active,
        "Notes":notes,
        "Updated At":now
      });

      if (existingCohort.cohortName !== cohortName && schema.applicantsSheet.getLastRow() >= 2) {
        const h = getSheetHeaderMap_(schema.applicantsSheet);
        const cohortIndex = requireHeaderIndex_(h, "Enrollment Cohort ID");
        const cohortValues = schema.applicantsSheet
          .getRange(2, cohortIndex + 1, schema.applicantsSheet.getLastRow() - 1, 1)
          .getDisplayValues().flat();
        const updates = [];
        cohortValues.forEach((value, i) => {
          if ((value || "").toString().trim() !== cohortId) return;
          updates.push({
            row:i + 2,
            updates:{
              "Enrollment Cohort":cohortName,
              "Updated At":now
            }
          });
        });
        batchUpdateRowsByFields_(schema.applicantsSheet, updates);
      }

      appendAuditLog_(
        requireSheet_(ss, SHEETS.AUDIT_LOG),
        "",
        admin.email,
        "ENROLLMENT_COHORT_UPDATED",
        cohortId,
        cohortId,
        `${cohortName}; grade ${grade}; Moodle Cohort ID ${moodleCohortId}; capacity ${capacity}; active ${active}.`
      );

      return { success:true, cohortId, updated:true };
    }

    const newId = getNextSequenceId_(sheet, "Cohort ID", "COH-");
    appendRecordByHeaders_(sheet, {
      "Cohort ID":newId,
      "Cohort Name":cohortName,
      "Grade":grade,
      "Moodle Cohort ID":moodleCohortId,
      "Capacity":capacity,
      "Active":active,
      "Notes":notes,
      "Created At":now,
      "Updated At":now
    });
    appendAuditLog_(
      requireSheet_(ss, SHEETS.AUDIT_LOG),
      "",
      admin.email,
      "ENROLLMENT_COHORT_CREATED",
      "",
      newId,
      cohortName
    );
    return { success:true, cohortId:newId, updated:false };
  } finally {
    lock.releaseLock();
  }
}
