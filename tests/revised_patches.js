// REVISED candidates (Phase 3). Applied IN MEMORY only; Code.gs on disk is never touched.
// R01 replaces F01, R02 replaces F02, R06 replaces F06, R13 replaces F13.
const { P } = require('./proposed_patches');
const SYNC = 'function syncEntryExamScoresUnlocked_(', FIN = 'function finalizeEntryExamResults(groupId) {';
function after(src, marker, find, repl) {
  const m = src.indexOf(marker); if (m < 0) throw new Error('marker missing: ' + marker);
  const at = src.indexOf(find, m); if (at < 0) throw new Error('patch target missing: ' + find.slice(0, 60));
  return src.slice(0, at) + repl + src.slice(at + find.length);
}
const FINDER_HELPER = `function readRowsMatchingColumn_(sheet, matchHeader, text, entireCell, names) {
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

`;
const withFinder = s => s.includes('function readRowsMatchingColumn_(') ? s : s.replace(SYNC, FINDER_HELPER + SYNC);
Object.assign(P, {
  // One group-scoped evidence read, built only when an applicant already holds a final result.
  R01(s) {
    s = withFinder(s);
    s = s.replace(SYNC, `function getExamGroupManualEvidence_(ss, schema, groupId) {
  const evidence = { manualByApplicant:{}, auditByApplicant:{} };
  const manualRows = readRowsMatchingColumn_(schema.examResultsSheet, "Exam Group ID", groupId, true,
    ["Applicant ID","Exam Score","Exam Result","Verification Status","Entered By","Entered At"])
    .filter(row => normalizeUpper_(row["Verification Status"]) === "MANUAL");
  if (!manualRows.length) return evidence;
  manualRows.forEach(row => {
    const id = (row["Applicant ID"] || "").toString().trim();
    (evidence.manualByApplicant[id] = evidence.manualByApplicant[id] || []).push(row);
  });
  readRowsMatchingColumn_(requireSheet_(ss, SHEETS.AUDIT_LOG), "Details", \`(\${groupId})\`, false,
    ["Applicant ID","User Email","Action","New Value","Timestamp"])
    .filter(row => row["Action"] === "ENTRY_EXAM_RESULT_RECORDED")
    .forEach(row => {
      const id = (row["Applicant ID"] || "").toString().trim();
      (evidence.auditByApplicant[id] = evidence.auditByApplicant[id] || []).push(row);
    });
  return evidence;
}

` + SYNC);
    const start = s.indexOf('  Object.keys(unresolvedSubmissionApplicants).forEach(id => {\n    const applicant = applicantMap[id];');
    const endTok = '    if (audited) delete unresolvedSubmissionApplicants[id];\n  });\n', end = s.indexOf(endTok, start) + endTok.length;
    if (start < 0 || end < start) throw new Error('R01 block missing');
    s = s.slice(0, start) + `  const finalExamResults = [ENTRY_EXAM_RESULTS.PASSED,ENTRY_EXAM_RESULTS.DID_NOT_PASS,ENTRY_EXAM_RESULTS.ABSENT];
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
      row["New Value"] === \`\${applicant.examResult} / \${STAGES.ENTRY_EXAM}\` &&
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
    return after(s, SYNC, `    if (examResult === ENTRY_EXAM_RESULTS.PASSED) passed++;
    else didNotPass++;
    countedResultApplicantIds.add(applicantId);`, `    if (finalResult === ENTRY_EXAM_RESULTS.PASSED) passed++;
    else if (finalResult === ENTRY_EXAM_RESULTS.DID_NOT_PASS) didNotPass++;
    else if (finalize) absent++;
    countedResultApplicantIds.add(applicantId);`);
  },
  // Queue applicant changes, then write exact cells phase by phase: results durable before any stage moves.
  R02(s) {
    s = s.replace(SYNC, `function writeFieldsInPhases_(sheet, rowUpdates, phases) {
  if (!rowUpdates.length) return;
  const h = getSheetHeaderMap_(sheet), lastRow = sheet.getLastRow();
  const toColumnLetter = columnNumber => {
    let n = columnNumber, letters = "";
    while (n > 0) { const remainder = (n - 1) % 26; letters = String.fromCharCode(65 + remainder) + letters; n = Math.floor((n - 1) / 26); }
    return letters;
  };
  rowUpdates.forEach(entry => {
    if (!Number.isInteger(entry.row) || entry.row < 2 || entry.row > lastRow) throw new Error(\`Invalid row \${entry.row} while updating \${sheet.getName()}.\`);
  });
  try {
    phases.forEach((fields, phase) => {
      const cells = new Map();
      rowUpdates.forEach(({row, updates}) => fields.forEach(field => {
        if (!Object.prototype.hasOwnProperty.call(updates, field)) return;
        const value = updates[field], key = \`\${field}|\${value instanceof Date ? value.getTime() : value}\`;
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

` + SYNC);
    s = after(s, SYNC, 'const countedResultApplicantIds = new Set();\n', 'const countedResultApplicantIds = new Set();\n  const applicantWrites = [];\n');
    s = after(s, SYNC, 'updateRowFields_(schema.applicantsSheet, applicant.row, updates);', 'applicantWrites.push({ row:applicant.row, updates });');
    s = after(s, SYNC, `updateRowFields_(schema.applicantsSheet, applicant.row, {
          "Current Stage": manualNextStage,
          "Updated At": now
        });`, `applicantWrites.push({ row:applicant.row, updates:{ "Current Stage":manualNextStage, "Updated At":now } });`);
    s = after(s, SYNC, `updateRowFields_(schema.applicantsSheet, applicant.row, {
          "Exam Result": ENTRY_EXAM_RESULTS.PENDING,
          "Updated At": now
        });`, `applicantWrites.push({ row:applicant.row, updates:{ "Exam Result":ENTRY_EXAM_RESULTS.PENDING, "Updated At":now } });`);
    s = after(s, SYNC, 'updateRowFields_(schema.applicantsSheet, applicant.row, { "Exam Result": ENTRY_EXAM_RESULTS.ABSENT, "Updated At": now });',
      'applicantWrites.push({ row:applicant.row, updates:{ "Exam Result":ENTRY_EXAM_RESULTS.ABSENT, "Updated At":now } });');
    return after(s, SYNC, `  if (finalize) {
    // Backward compatibility for results manually resolved`, `  writeFieldsInPhases_(schema.applicantsSheet, applicantWrites, [["Exam Result","Updated At"],["Current Stage"]]);

  if (finalize) {
    // Backward compatibility for results manually resolved`);
  },
  // Group-scoped lookup, shared by both passes of one finalize; the Audit Log stays the only record.
  R06(s) {
    s = withFinder(s);
    s = after(s, SYNC, '  let invalid = 0;\n  let imported = 0;\n', `  let invalid = 0;
  let imported = 0;
  const firstResponseAudit = (action, responseId) => {
    if (!group._responseAudits) {
      group._responseAudits = new Set(readRowsMatchingColumn_(requireSheet_(ss, SHEETS.AUDIT_LOG), "Details", \`\${group.groupId}: \`, false, ["Action","New Value"])
        .map(row => \`\${row["Action"]}|\${row["New Value"]}\`));
    }
    const key = \`\${action}|\${responseId}\`;
    if (group._responseAudits.has(key)) return false;
    group._responseAudits.add(key);
    return true;
  };
`);
    for (const a of ['ENTRY_EXAM_RESPONSE_REJECTED', 'ENTRY_EXAM_RESPONSE_PENDING_GRADING', 'ENTRY_EXAM_SIMULATION_RESPONSE_REJECTED', 'ENTRY_EXAM_SIMULATION_PENDING_GRADING']) {
      const tok = `"${a}"`, at = s.indexOf(tok, s.indexOf(SYNC)), cond = 'if (!importedResponseIds[responseId]) {', c = s.lastIndexOf(cond, at);
      s = s.slice(0, c) + `if (!importedResponseIds[responseId] && firstResponseAudit(${tok}, responseId)) {` + s.slice(c + cond.length);
    }
    return s;
  },
  // A durable token marks a finalization whose audit and cleanup are unfinished; retry completes it exactly once.
  R13(s) {
    s = after(s, 'function getExamGroupMap_(sheet) {', 'Object.defineProperty(map[groupId],"_simulationPending",{value:simulationPending});',
      `Object.defineProperty(map[groupId],"_simulationPending",{value:simulationPending});
    Object.defineProperty(map[groupId],"_finalizationToken",{value:idx("Finalization Token")===undefined ? "" : (row[idx("Finalization Token")] || "").toString().trim()});`);
    s = s.replace(FIN, `function completeEntryExamFinalization_(ss, schema, group, groupRow, token, actorEmail, details, checkExisting) {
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
    \`\${details} Grading editor removals \${editorCleanup.revoked}; warnings \${editorCleanup.failed.join(' | ')||'none'}. Finalization \${token}.\`);
  updateRowFields_(schema.examGroupsSheet, groupRow, { "Finalization Token":"" });
  return editorCleanup;
}

` + FIN);
    s = after(s, FIN, '    if (group.quizStatus !== ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW) {\n      throw new Error("Close the exam first.',
      `    if (group.quizStatus === ENTRY_EXAM_QUIZ_STATUS.COMPLETED && group._finalizationToken) {
      const members = getApplicantsForExamGroupAllStages_(ss, group.groupId);
      const count = result => members.filter(item => item.examResult === result).length;
      const passed = count(ENTRY_EXAM_RESULTS.PASSED), didNotPass = count(ENTRY_EXAM_RESULTS.DID_NOT_PASS), absent = count(ENTRY_EXAM_RESULTS.ABSENT);
      const gradingEditorCleanup = completeEntryExamFinalization_(ss, schema, group, findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", group.groupId),
        group._finalizationToken, user.email, \`\${group.groupName} results finalized (recovered). Passed \${passed}; did not pass \${didNotPass}; absent \${absent}.\`, true);
      return { success:true, groupId:group.groupId, quizStatus:ENTRY_EXAM_QUIZ_STATUS.COMPLETED, recovered:true, gradingEditorCleanup, passed, didNotPass, absent };
    }
    if (group.quizStatus !== ENTRY_EXAM_QUIZ_STATUS.MANUAL_REVIEW) {
      throw new Error("Close the exam first.`);
    const a = s.indexOf('    const summary = syncEntryExamScoresUnlocked_(ss, schema, group, user.email, true);', s.indexOf(FIN));
    const tail = 'return Object.assign({ success: true, groupId: group.groupId, quizStatus: ENTRY_EXAM_QUIZ_STATUS.COMPLETED, gradingEditorCleanup:editorCleanup }, summary);\n';
    const b = s.indexOf(tail, a) + tail.length;
    if (a < 0 || b < a) throw new Error('R13 block missing');
    return s.slice(0, a) + `    ensureHeadersOnSheet_(schema.examGroupsSheet, ["Finalization Token"]);
    const row = findRowByHeaderValue_(schema.examGroupsSheet, "Exam Group ID", group.groupId);
    const token = \`FIN-\${group.groupId}-\${Date.now()}\`;
    updateRowFields_(schema.examGroupsSheet, row, { "Finalization Token":token });
    const summary = syncEntryExamScoresUnlocked_(ss, schema, group, user.email, true);
    const now = new Date();
    updateRowFields_(schema.examGroupsSheet, row, { "Last Score Sync At":now, "Updated At":now });
    updateRowFields_(schema.examGroupsSheet, row, { "Quiz Status":ENTRY_EXAM_QUIZ_STATUS.COMPLETED });
    const editorCleanup = completeEntryExamFinalization_(ss, schema, group, row, token, user.email,
      \`\${group.groupName} results finalized. Passed \${summary.passed}; did not pass \${summary.didNotPass}; absent \${summary.absent}.\`, false);
    return Object.assign({ success: true, groupId: group.groupId, quizStatus: ENTRY_EXAM_QUIZ_STATUS.COMPLETED, gradingEditorCleanup:editorCleanup }, summary);
` + s.slice(b);
  }
});
const applyPatches = names => (src, file) => file === 'Code.gs' ? names.reduce((s, n) => P[n](s), src) : src;
module.exports = { P, applyPatches };
