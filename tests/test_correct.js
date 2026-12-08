// Correct a mistaken Did Not Pass: reopen to Interview in the same group, then save the result again. usage: node test_correct.js <project>
const fs = require('fs'), path = require('path'), vm = require('vm');
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };

function world() {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 3, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Current Stage', 'Interview Group', 'Interview Invitation Group', 'Interview Invitation Sent At', 'Interview Result', 'Final Decision', 'Updated At',
   'Waitlist Type', 'Waitlist Status', 'Entry Exam Grade', 'Enrollment Seat Status', 'Interview Participation']
    .forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const get = k => s.A.rows[2][s.A.h(k)], set = (k, v) => { s.A.rows[2][s.A.h(k)] = v; };
  set('Current Stage', 'INTERVIEW'); set('Interview Group', 'IG-1'); set('Interview Invitation Group', 'IG-1');
  set('Interview Invitation Sent At', new Date('2026-11-01T10:00:00Z')); set('Entry Exam Grade', 'Grade 7'); set('Interview Participation', 'ACTIVE');
  const IR = w.mk(SH.INTERVIEW_RECORDS, ['Interview Record ID', 'Applicant ID', 'Interview Group ID', 'Attendance', 'Interview Result', 'Score', 'Interviewer Notes', 'Follow-up Required', 'Entered By', 'Entered At', 'Updated At', 'Save State']);
  const WL = w.mk(SH.WAITING_LIST, ['Waitlist Record ID', 'Applicant ID', 'Waitlist Type', 'Grade', 'Position', 'Status']);
  const IG = w.mk(SH.INTERVIEW_GROUPS, ['Interview Group ID']);
  const schema = { applicantsSheet: s.A, interviewRecordsSheet: IR, waitingListSheet: WL, interviewGroupsSheet: IG };
  const group = { groupId: 'IG-1', groupName: 'Group 1', grade: 'Grade 7', active: 'YES' };
  c.getCurrentUserRecord_ = () => ({ email: 'admin@test.org', role: 'ADMIN', fullName: 'A' });
  c.requireRole_ = () => ({ email: 'admin@test.org', role: 'ADMIN' });
  c.getInterviewSchemaFast_ = () => schema;
  c.getInterviewGroupRecordById_ = (sheet, id) => id === 'IG-1' ? group : null;
  c.validateInterviewApplicantMatchesGroupGrade_ = () => {}; c.selectionFenceApplicants_ = () => {}; c.notifyAdmins_ = () => {};
  c.allocateEnrollmentSeatAfterInterviewPass_ = (ss, sc, row, applicant, actor, now) => {
    c.updateRowFields_(sc.applicantsSheet, row, { 'Interview Result': 'PASSED', 'Current Stage': 'FINAL_DECISION', 'Final Decision': 'PENDING_ENROLLMENT', 'Enrollment Seat Status': 'OCCUPIED', 'Updated At': now });
    return { currentStage: 'FINAL_DECISION', finalDecision: 'PENDING_ENROLLMENT', enrollmentSeatStatus: 'OCCUPIED', waitlistType: '', waitlistPosition: '', enrollmentTarget: 10, occupiedSeats: 1, waitlistEmailQueued: false };
  };
  const id = s.A.rows[2][0];
  let n = 0;
  const save = (result, notes, score) => c.saveInterviewApplicantRecord(id, { expectedInterviewGroupId: 'IG-1', attendance: 'PRESENT', result, score: score == null ? '' : score, notes, followUpRequired: 'NO', requestId: 'REQ-0000000' + (++n) });
  const reopen = (reason, groupId) => c.reopenInterviewResultForCorrection(id, groupId || 'IG-1', reason);
  const tryReopen = (reason, groupId) => { try { reopen(reason, groupId); return ''; } catch (e) { return e.message; } };
  const audits = action => s.L.all().filter(r => r.Action === action && r['Applicant ID'] === id);
  return { w, s, c, id, IR, group, get, set, save, reopen, tryReopen, audits };
}
const notPassed = () => { const t = world(); t.save('DID_NOT_PASS', 'Wrong button'); return t; };

T('setup: a Did Not Pass save leaves the applicant Not Selected', () => {
  const t = notPassed(); eq(t.get('Current Stage'), 'FINAL_DECISION', 'stage'); eq(t.get('Final Decision'), 'NOT_SELECTED', 'decision');
});
T('reopen returns the applicant to Interview in the same group with the invitation kept', () => {
  const t = notPassed(); t.reopen('Interviewer pressed the wrong result');
  eq(t.get('Current Stage'), 'INTERVIEW', 'stage'); eq(t.get('Interview Result'), 'PENDING', 'result'); eq(t.get('Final Decision'), '', 'decision');
  eq(t.get('Interview Group'), 'IG-1', 'group'); eq(t.get('Interview Invitation Group'), 'IG-1', 'invitation group'); eq(Boolean(t.get('Interview Invitation Sent At')), true, 'invitation');
  const a = t.audits('INTERVIEW_RESULT_REOPENED'); eq(a.length, 1, 'audit rows'); eq(/wrong result/.test(a[0].Details), true, 'reason in audit');
});
T('after reopening, a Passed save works and leaves both records in history', () => {
  const t = notPassed(); t.reopen('Wrong result'); t.save('PASSED', 'Corrected');
  eq(t.get('Final Decision'), 'PENDING_ENROLLMENT', 'decision'); eq(t.get('Enrollment Seat Status'), 'OCCUPIED', 'seat');
  eq(t.IR.rows.length - 1, 2, 'interview records');
});
T('after reopening, a Passed save with no score works (score is optional)', () => {
  const t = notPassed(); t.reopen('Wrong result'); t.save('PASSED', 'Corrected', ''); eq(t.get('Final Decision'), 'PENDING_ENROLLMENT', 'decision');
});
T('a reason is required', () => { const t = notPassed(); eq(/reason/i.test(t.tryReopen('  ')), true, 'refused'); eq(t.get('Current Stage'), 'FINAL_DECISION', 'unchanged'); });
T('an applicant still in Interview is refused', () => { const t = world(); eq(t.tryReopen('x') !== '', true, 'refused'); });
T('a Passed applicant is refused', () => {
  const t = world(); t.save('PASSED', 'ok'); eq(t.tryReopen('x') !== '', true, 'refused'); eq(t.get('Final Decision'), 'PENDING_ENROLLMENT', 'unchanged');
});
T('an applicant with a seat status is refused', () => { const t = notPassed(); t.set('Enrollment Seat Status', 'OCCUPIED'); eq(t.tryReopen('x') !== '', true, 'refused'); });
T('an applicant on an active waiting list is refused', () => { const t = notPassed(); t.set('Waitlist Status', 'ACTIVE'); eq(t.tryReopen('x') !== '', true, 'refused'); });
T('a different group than the applicant is in is refused', () => { const t = notPassed(); eq(t.tryReopen('x', 'IG-9') !== '', true, 'refused'); });
T('an inactive group is refused', () => { const t = notPassed(); t.group.active = 'NO'; eq(/inactive/i.test(t.tryReopen('x')), true, 'refused'); });
T('an invitation for another group is refused', () => { const t = notPassed(); t.set('Interview Invitation Group', 'IG-0'); eq(t.tryReopen('x') !== '', true, 'refused'); });
T('an unfinished save for the applicant is refused', () => {
  const t = notPassed(); t.IR.rows.push(['INR-999', t.id, 'IG-1', '', '', '', '', '', '', '', '', '{}']);
  eq(/unfinished|finish/i.test(t.tryReopen('x')), true, 'refused');
});
T('a second reopen is refused once the applicant is back in Interview', () => {
  const t = notPassed(); t.reopen('x'); eq(t.tryReopen('again') !== '', true, 'refused'); eq(t.audits('INTERVIEW_RESULT_REOPENED').length, 1, 'audit rows');
});

// The History button shows only where the server would allow the correction.
const html = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
const grab = name => { const i = html.indexOf('function ' + name + '('); if (i < 0) return ''; let d = 0, j = html.indexOf('{', i); for (; j < html.length; j++) { if (html[j] === '{') d++; else if (html[j] === '}' && --d === 0) break; } return html.slice(i, j + 1); };
const ui = vm.createContext({}); vm.runInContext(grab('canCorrectInterviewResult'), ui);
const item = o => Object.assign({ historyType: 'INTERVIEW_RECORD', result: 'DID_NOT_PASS', currentStage: 'FINAL_DECISION', interviewGroupId: 'IG-1', currentGroupId: 'IG-1', groupActive: 'YES' }, o);
T('History shows Correct result on a current Did Not Pass row', () => eq(ui.canCorrectInterviewResult(item({})), true, 'shown'));
T('History hides Correct result for Passed, moved or inactive rows', () => {
  eq(ui.canCorrectInterviewResult(item({ result: 'PASSED' })), false, 'passed');
  eq(ui.canCorrectInterviewResult(item({ currentGroupId: 'IG-2' })), false, 'moved');
  eq(ui.canCorrectInterviewResult(item({ groupActive: 'NO' })), false, 'inactive');
  eq(ui.canCorrectInterviewResult(item({ currentStage: 'INTERVIEW' })), false, 'back in interview');
  eq(ui.canCorrectInterviewResult(item({ historyType: 'PARTICIPATION' })), false, 'participation');
});
