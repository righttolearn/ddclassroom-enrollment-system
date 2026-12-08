// CANDIDATE fixes, applied IN MEMORY by the test suite only. Code.gs on disk is never touched.
// Each patch is a set of exact text edits, so it doubles as the proposed diff.
const SYNC = 'function syncEntryExamScoresUnlocked_(';
function after(src, marker, find, repl) {
  const m = src.indexOf(marker); if (m < 0) throw new Error('marker missing: ' + marker);
  const at = src.indexOf(find, m); if (at < 0) throw new Error('patch target missing: ' + find.slice(0, 60));
  return src.slice(0, at) + repl + src.slice(at + find.length);
}
const P = {
  // F-01 audited manual results outrank automatic results; a newer submission needs a human.
  F01(s) {
    const start = s.indexOf('  Object.keys(unresolvedSubmissionApplicants).forEach(id => {\n    const applicant = applicantMap[id];');
    const endTok = '    if (audited) delete unresolvedSubmissionApplicants[id];\n  });\n';
    const end = s.indexOf(endTok, start) + endTok.length;
    if (start < 0 || end < start) throw new Error('F01 block missing');
    s = s.slice(0, start) + `  const finalExamResults = [ENTRY_EXAM_RESULTS.PASSED,ENTRY_EXAM_RESULTS.DID_NOT_PASS,ENTRY_EXAM_RESULTS.ABSENT];
  const findAuditedManualResult = (id, applicant, afterTimestamp) => {
    const manual = getHistoryRowsForApplicant_(schema.examResultsSheet,id).filter(row => {
      const result = normalizeUpper_(row["Exam Result"]), score = row["Exam Score"];
      return row["Exam Group ID"] === group.groupId && normalizeUpper_(row["Verification Status"]) === "MANUAL" &&
        result === applicant.examResult && normalizeEmail_(row["Entered By"]) &&
        toTimestamp_(row["Entered At"]) > afterTimestamp &&
        (result === ENTRY_EXAM_RESULTS.ABSENT ? score === "" : score !== "" && Number.isFinite(Number(score)) && Number(score) >= 0 && Number(score) <= 100 &&
          (Number(score) >= Number(group.passMark) ? ENTRY_EXAM_RESULTS.PASSED : ENTRY_EXAM_RESULTS.DID_NOT_PASS) === result);
    }).sort((a,b) => toTimestamp_(b["Entered At"]) - toTimestamp_(a["Entered At"]))[0];
    if (!manual) return null;
    const audited = getHistoryRowsForApplicant_(requireSheet_(ss,SHEETS.AUDIT_LOG),id).some(row =>
      row["Action"] === "ENTRY_EXAM_RESULT_RECORDED" && normalizeEmail_(row["User Email"]) === normalizeEmail_(manual["Entered By"]) &&
      row["New Value"] === \`\${applicant.examResult} / \${STAGES.ENTRY_EXAM}\` && toTimestamp_(row["Timestamp"]) >= toTimestamp_(manual["Entered At"]) &&
      String(row["Details"] || "").includes(\`(\${group.groupId})\`));
    return audited ? manual : null;
  };
  Object.keys(unresolvedSubmissionApplicants).forEach(id => {
    const applicant = applicantMap[id];
    if (!applicant || !finalExamResults.includes(applicant.examResult)) return;
    if (findAuditedManualResult(id,applicant,unresolvedSubmissionApplicants[id])) delete unresolvedSubmissionApplicants[id];
  });
  // Only an applicant whose sheet result is already final can hold a manual decision.
  const manualOverrides = {};
  Object.keys(latestValidByApplicant).forEach(id => {
    const applicant = applicantMap[id];
    if (!applicant || !finalExamResults.includes(applicant.examResult)) return;
    if (!findAuditedManualResult(id,applicant,-Infinity)) return;
    const submittedAt = toTimestamp_(latestValidByApplicant[id].submittedAt) ?? Infinity;
    if (findAuditedManualResult(id,applicant,submittedAt)) manualOverrides[id] = true;
    else unresolvedSubmissionApplicants[id] = submittedAt; // Submitted after the decision: a human must look.
  });
` + s.slice(end);
    s = after(s, SYNC, `    if (finalize) {
      const updates = {
        "Exam Result": examResult,
        "Current Stage": examResult === ENTRY_EXAM_RESULTS.PASSED ? STAGES.INTERVIEW_SELECTION : STAGES.FINAL_DECISION,`,
    `    const finalResult = manualOverrides[applicantId] ? applicant.examResult : examResult;
    if (finalize && finalResult !== ENTRY_EXAM_RESULTS.ABSENT) {
      const updates = {
        "Exam Result": finalResult,
        "Current Stage": finalResult === ENTRY_EXAM_RESULTS.PASSED ? STAGES.INTERVIEW_SELECTION : STAGES.FINAL_DECISION,`);
    s = after(s, SYNC, `    if (examResult === ENTRY_EXAM_RESULTS.PASSED) passed++;
    else didNotPass++;
    countedResultApplicantIds.add(applicantId);`, `    if (finalResult === ENTRY_EXAM_RESULTS.PASSED) passed++;
    else if (finalResult === ENTRY_EXAM_RESULTS.DID_NOT_PASS) didNotPass++;
    else if (finalize) absent++;
    countedResultApplicantIds.add(applicantId);`);
    return s;
  },
  // F-02 the result must be durable before the stage moves, whatever the column order.
  F02(s) {
    return after(s, SYNC, 'updateRowFields_(schema.applicantsSheet, applicant.row, updates);',
      `updateRowFields_(schema.applicantsSheet, applicant.row, { "Exam Result":updates["Exam Result"] });
      updateRowFields_(schema.applicantsSheet, applicant.row, { "Current Stage":updates["Current Stage"], "Updated At":now });`);
  },
  // F-04 re-evaluate the gate on the snapshot that will actually be applied, before any applicant write.
  F04(s) {
    return after(s, SYNC, 'let needsReview = Object.keys(unresolvedSubmissionApplicants).length;\n',
      `let needsReview = Object.keys(unresolvedSubmissionApplicants).length;
  if (finalize && needsReview > 0) throw new Error(\`\${needsReview} applicant response(s) changed during finalization and still require manual grading or identity review. Nothing was finalized.\`);
`);
  },
  // F-06 log each rejected or pending response once per action.
  F06(s) {
    s = after(s, SYNC, '  let invalid = 0;\n  let imported = 0;\n', `  let invalid = 0;
  let imported = 0;
  let loggedResponseAudits = null;
  const responseAuditLogged = (action, responseId) => {
    if (!loggedResponseAudits) {
      loggedResponseAudits = new Set();
      const reader = getSheetProjectionReader_(requireSheet_(ss, SHEETS.AUDIT_LOG), ["Action","New Value"]);
      for (let i = 0; i < reader.count; i++) loggedResponseAudits.add(\`\${reader.valueAt("Action",i)}|\${reader.valueAt("New Value",i)}\`);
    }
    return loggedResponseAudits.has(\`\${action}|\${responseId}\`);
  };
`);
    for (const a of ['ENTRY_EXAM_RESPONSE_REJECTED', 'ENTRY_EXAM_RESPONSE_PENDING_GRADING', 'ENTRY_EXAM_SIMULATION_RESPONSE_REJECTED', 'ENTRY_EXAM_SIMULATION_PENDING_GRADING']) {
      const tok = `"${a}"`, at = s.indexOf(tok, s.indexOf(SYNC)), cond = 'if (!importedResponseIds[responseId]) {', c = s.lastIndexOf(cond, at);
      s = s.slice(0, c) + `if (!importedResponseIds[responseId] && !responseAuditLogged(${tok}, responseId)) {` + s.slice(c + cond.length);
    }
    return s;
  },
  // F-13 Quiz Status is the commit point, so it is written last.
  F13(s) {
    return after(s, 'function finalizeEntryExamResults(groupId) {', `updateRowFields_(schema.examGroupsSheet, row, {
      "Quiz Status": ENTRY_EXAM_QUIZ_STATUS.COMPLETED,
      "Last Score Sync At": now,
      "Updated At": now
    });`, `updateRowFields_(schema.examGroupsSheet, row, { "Last Score Sync At":now, "Updated At":now });
    updateRowFields_(schema.examGroupsSheet, row, { "Quiz Status":ENTRY_EXAM_QUIZ_STATUS.COMPLETED });`);
  },
  // F-02b read-only detection of records already torn, reported by the existing integrity audit.
  F02b(s) {
    s = after(s, 'function runAdmissionsIntegrityAudit(', 'duplicateSourceRows:0,', 'duplicateSourceRows:0,\n    tornExamRecords:0,');
    return after(s, 'function runAdmissionsIntegrityAudit(', 'const stage = normalizeWorkflowStage_(row[idx("Current Stage")]);\n', `const stage = normalizeWorkflowStage_(row[idx("Current Stage")]);
    const storedExamResult = normalizeUpper_(row[idx("Exam Result")]);
    if ((row[idx("Exam Group")] || "").toString().trim() &&
        [STAGES.INTERVIEW_SELECTION,STAGES.INTERVIEW,STAGES.FINAL_DECISION,STAGES.COMPLETED].includes(stage) &&
        (!storedExamResult || storedExamResult === ENTRY_EXAM_RESULTS.PENDING)) {
      stats.tornExamRecords++;
      warnings.push({ type:"TORN_EXAM_RECORD", applicantId, row:sheetRow, details:\`Stage \${stage} has no final Entry Exam result.\` });
    }
`);
  },
  // F-09 same role gate as the other admin maintenance entry points.
  F09(s) { return after(s, 'function clearSystemCache() {', '  const cache = CacheService.getScriptCache();', '  requireRole_("ADMIN");\n  const cache = CacheService.getScriptCache();'); },
  // F-10 decide on the unrounded fraction; integer cross-multiplication avoids (57/100)*100 = 56.99999999999999.
  F10(s) {
    return after(s, SYNC, 'const examResult = scorePercent >= Number(group.passMark) ?',
      'const examResult = item.scoreInfo.earned * 100 >= Number(group.passMark) * item.scoreInfo.possible ?');
  }
};
const applyPatches = names => (src, file) => file === 'Code.gs' ? names.reduce((s, n) => P[n](s), src) : src;
module.exports = { P, applyPatches };
