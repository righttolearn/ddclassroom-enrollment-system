// Interview save speed: waiting-list ranking reads (fix A) and Audit Log searches (fix B), through the real functions. usage: node test_ivsave.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };

// A: a large Applicants sheet with a few waiting-list applicants spread through it.
function rankingWorld(total) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: total, results: 0, audit: 1, sims: 0 }), c = w.ctx;
  ['Entry Exam Grade', 'Applied Grade', 'Current Stage', 'Interview Result', 'Final Decision', 'Waitlist Type', 'Waitlist Status', 'Waitlist Position', 'Interview Score', 'Full Name']
    .forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  c.normalizeEntryExamGrade_ = g => (g || '').toString().trim();
  const set = (row, k, v) => { s.A.rows[row][s.A.h(k)] = v; };
  for (let row = 1; row <= total; row++) { set(row, 'Entry Exam Grade', 'Grade 7'); set(row, 'Current Stage', 'PRE_APPLICATION_REVIEW'); }
  const wait = (row, score, position, overrides = {}) => {
    Object.entries(Object.assign({ 'Current Stage': 'FINAL_DECISION', 'Interview Result': 'PASSED', 'Final Decision': 'WAITLISTED', 'Waitlist Type': 'ENROLLMENT', 'Waitlist Status': 'ACTIVE', 'Waitlist Position': position, 'Interview Score': score }, overrides))
      .forEach(([k, v]) => set(row, k, v));
  };
  return { w, s, c, wait, schema: { applicantsSheet: s.A } };
}
const spread = t => {
  t.wait(5, 70, 3); t.wait(400, 90, 1); t.wait(401, 90, 2); t.wait(1200, '', 4); t.wait(1990, 85, 5);
  t.wait(700, 99, 6, { 'Entry Exam Grade': 'Grade 8' });
  t.wait(800, 99, 7, { 'Waitlist Status': 'EXITED' });
  t.wait(900, 99, 8, { 'Waitlist Type': 'INTERVIEW' });
  t.wait(1000, 99, 9, { 'Final Decision': 'ACCEPTED' });
};

T('A: ranking order is by mark, then position, and skips other grades and inactive entries', () => {
  const t = rankingWorld(2000); spread(t);
  const order = t.c.getEnrollmentWaitlistOrder_(t.schema, 'Grade 7').map(x => x.applicantId + '@' + x.row).join(' ');
  eq(order, 'DD27-00400@401 DD27-00401@402 DD27-01990@1991 DD27-00005@6 DD27-01200@1201', 'order');
});
T('A: ranking reads far less than every column of every applicant', () => {
  const t = rankingWorld(2000); spread(t); t.w.reset();
  t.c.getEnrollmentWaitlistOrder_(t.schema, 'Grade 7');
  const cells = t.w.C.cells['Applicants'] || 0;
  if (cells > 2000 * 3) throw new Error('read ' + cells + ' cells, expected at most ' + 2000 * 3);
  return cells + ' cells';
});
T('A: an empty waiting list returns nothing', () => { const t = rankingWorld(50); eq(t.c.getEnrollmentWaitlistOrder_(t.schema, 'Grade 7').length, 0, 'empty'); });

// B: one Interview save through saveInterviewApplicantRecord.
function saveWorld() {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 3, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Current Stage', 'Interview Group', 'Interview Invitation Group', 'Interview Invitation Sent At', 'Interview Result', 'Final Decision', 'Updated At', 'Waitlist Type', 'Entry Exam Grade']
    .forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (k, v) => { s.A.rows[2][s.A.h(k)] = v; };
  set('Current Stage', 'INTERVIEW'); set('Interview Group', 'IG-1'); set('Interview Invitation Group', 'IG-1'); set('Interview Invitation Sent At', new Date('2026-11-01T10:00:00Z')); set('Entry Exam Grade', 'Grade 7');
  const IR = w.mk(SH.INTERVIEW_RECORDS, ['Interview Record ID', 'Applicant ID', 'Interview Group ID', 'Attendance', 'Interview Result', 'Score', 'Interviewer Notes', 'Follow-up Required', 'Entered By', 'Entered At', 'Updated At', 'Save State']);
  const WL = w.mk(SH.WAITING_LIST, ['Waitlist Record ID', 'Applicant ID', 'Waitlist Type', 'Grade', 'Position', 'Status']);
  const schema = { applicantsSheet: s.A, interviewRecordsSheet: IR, waitingListSheet: WL, interviewGroupsSheet: w.mk(SH.INTERVIEW_GROUPS, ['Interview Group ID']) };
  c.getCurrentUserRecord_ = () => ({ email: 'admin@test.org', role: 'ADMIN', fullName: 'A' });
  c.getInterviewSchemaFast_ = () => schema;
  c.getInterviewGroupRecordById_ = () => ({ groupId: 'IG-1', groupName: 'Group 1' });
  c.validateInterviewApplicantMatchesGroupGrade_ = () => {}; c.selectionFenceApplicants_ = () => {};
  const id = s.A.rows[2][0];
  const searches = {};
  const real = c.getHistoryRowsForApplicant_;
  c.getHistoryRowsForApplicant_ = (sheet, applicantId) => { searches[sheet.getName()] = (searches[sheet.getName()] || 0) + 1; return real(sheet, applicantId); };
  const save = key => c.saveInterviewApplicantRecord(id, { expectedInterviewGroupId: 'IG-1', attendance: 'ABSENT', result: 'PENDING', score: '', notes: 'Did not join', followUpRequired: 'NO', requestId: key });
  const audits = () => s.L.all().filter(r => r.Action === 'INTERVIEW_RECORD_SAVED' && r['Applicant ID'] === id).length;
  return { w, s, c, id, IR, searches, save, audits };
}
T('B: a new save searches the Audit Log once, to verify', () => {
  const t = saveWorld(); t.save('REQ-00000001');
  eq(t.audits(), 1, 'audit rows'); eq(t.searches['Audit Log'], 1, 'Audit Log searches');
});
T('B: a retry after a failure that followed the audit row adds no second audit row', () => {
  const t = saveWorld(); const realAudit = t.c.appendAuditLog_; let failed = false;
  t.c.appendAuditLog_ = function () { const r = realAudit.apply(this, arguments); if (!failed && arguments[3] === 'INTERVIEW_RECORD_SAVED') { failed = true; throw new Error('SIMULATED stop after audit'); } return r; };
  let threw = false; try { t.save('REQ-00000002'); } catch (_) { threw = true; }
  eq(threw, true, 'first try stopped');
  const reply = t.save('REQ-00000002');
  eq(t.audits(), 1, 'audit rows after retry'); eq(reply.attendance, 'ABSENT', 'reply');
  eq(t.IR.rows.length, 2, 'one interview record');
});
T('B: a second save of the same request returns the saved reply without new rows', () => {
  const t = saveWorld(); t.save('REQ-00000003'); const again = t.save('REQ-00000003');
  eq(t.audits(), 1, 'audit rows'); eq(t.IR.rows.length, 2, 'one record'); eq(again.attendance, 'ABSENT', 'reply');
});
