// L1 and L2: same applicant rows and same audit rows as the old code, far fewer Audit ID reads, safe on failure. usage: node test_l1l2.js <project> <old project>
const { makeWorld, seed } = require('./harness');
const [SRC, OLD] = process.argv.slice(2);
const STUBS = `
function requireRole_() { return { email: "admin@test.org" }; }
function getAdmissionsConfiguration_() { return { reviewerBulkInvitations: "YES", cycleId: "T" }; }
function getEntryExamSchemaFast_(ss) { return { applicantsSheet: requireSheet_(ss, SHEETS.APPLICANTS), examGroupsSheet: requireSheet_(ss, SHEETS.EXAM_GROUPS) }; }
function getInterviewSchemaFast_(ss) { return { applicantsSheet: requireSheet_(ss, SHEETS.APPLICANTS), interviewGroupsSheet: null, interviewRecordsSheet: null, cohortsSheet: null }; }
function getExamGroupRecordById_(sheet, id) { return { groupId: id, groupName: "G", examGrade: "Grade 7", active: "YES", quizStatus: "CLOSED", capacity: 500, examDate: "D", startTime: "S", endTime: "E", quizFormId: "" }; }
function getInterviewGroupRecordById_(sheet, id) { return { groupName: "IG", active: "YES", capacity: 500 }; }
function interviewGroupHasRecords_() { return false; }
function getInterviewGroupSessionState_() { return { assignmentOpen: true }; }
function validateInterviewApplicantMatchesGroupGrade_() {}
function getCohortMap_() { return { "COH-1": { active: "YES", cohortName: "C1", grade: "Grade 7", capacity: 500 } }; }
function countApplicantsInCohort_() { return 0; }
function ensureEmailQueueSchema_(ss) { return ss.getSheetByName(SHEETS.EMAIL_QUEUE); }
function getPendingEmailQueueKeyMap_() { return {}; }
function getSuccessfulEmailApplicantMap_() { return {}; }
function getActiveReviewBatchFromApplicant_() { return "B1"; }
function appendEmailQueueRecords_() {}
function ensureEmailQueueWorkerScheduled_() { return false; }
function getRemainingEmailQuotaSafe_() { return 0; }
`;
const NEED = ['Exam Access Email', 'Exam Invitation Sent At', 'Exam Invitation Group', 'Exam Prefilled URL', 'Updated At', 'Interview Group', 'Interview Result', 'Interview Participation', 'Interview Participation Reason', 'Interview Participation Updated At', 'Interview Participation Updated By', 'Interview Invitation Sent At', 'Interview Invitation Group', 'Interview Selection Status', 'Enrollment Cohort', 'Enrollment Cohort ID', 'Code of Conduct Sent At', 'Code of Conduct Accepted At', 'Code of Conduct File ID Sent', 'Moodle Exported At', 'Moodle Exported Cohort ID', 'Final Decision', 'Enrollment Seat Status', 'Assigned Reviewer', 'Pre-Application Decision', 'Invitation Sent At'];
function build(src, stage, extra = {}) {
  const w = makeWorld(src, { transform: (s, f) => f === 'Code.gs' ? s + '\n' + STUBS : s }), s = seed(w, { groupSize: 0, applicants: 12, results: 0, audit: 3, sims: 0 });
  NEED.forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  w.mk(w.K('SHEETS').EMAIL_LOG, ['Email ID']); w.mk(w.K('SHEETS').EMAIL_QUEUE, ['Queue ID', 'Applicant ID', 'Email Type', 'Exam Group ID', 'Status', 'Error Message']);
  for (let r = 2; r <= s.A.rows.length; r++) { const row = s.A.rows[r - 1]; s.A.rows[0].forEach((n, i) => { if (row[i] === undefined) row[i] = ''; }); row[s.A.h('Current Stage')] = stage; Object.entries(extra).forEach(([k, v]) => row[s.A.h(k)] = v); }
  return Object.assign(w, s, { c: w.ctx, ids: ['DD27-00001', 'DD27-00002', 'DD27-00003', 'DD27-00004'] });
}
const FLOWS = {
  'exam assign': ['ENTRY_EXAM', {}, t => t.c.assignApplicantsToExamGroup(t.ids, 'EG-1')],
  'exam remove': ['ENTRY_EXAM', { 'Exam Group': 'EG-1' }, t => t.c.removeApplicantsFromExamGroup(t.ids)],
  'interview assign': ['INTERVIEW', {}, t => t.c.assignApplicantsToInterviewGroup(t.ids, 'IG-1')],
  'interview remove': ['INTERVIEW', { 'Interview Group': 'IG-1' }, t => t.c.removeApplicantsFromInterviewGroup(t.ids)],
  'cohort assign': ['FINAL_DECISION', { 'Interview Result': 'PASSED', 'Final Decision': 'PENDING_ENROLLMENT' }, t => t.c.assignApplicantsToCohort(t.ids, 'COH-1')],
  queue: ['PRE_APPLICATION_REVIEW', { 'Assigned Reviewer': 'admin@test.org', 'Pre-Application Decision': 'APPROVED' }, t => t.c.queueApplicantInvitations(t.ids)]
};
const clean = v => v instanceof Date ? 'date' : v;
const auditView = t => t.L.all().slice(3).map(r => [r['Applicant ID'], r['User Email'], r.Action, r['Previous Value'], r['New Value'], String(r.Details).replace(/AUD-\d+/g, 'AUD')].join('~')).sort();
const appView = t => t.A.rows.map(row => row.map(clean).join('~'));
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); process.exitCode = 1; } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || 'differs'}: ${JSON.stringify(a).slice(0, 170)} vs ${JSON.stringify(b).slice(0, 170)}`); };
const refused = f => { let threw = false; try { f(); } catch (_) { threw = true; } if (!threw) throw new Error('not refused'); };
const auditIdReads = t => t.C.cells[t.K('SHEETS').AUDIT_LOG] || 0;
Object.entries(FLOWS).forEach(([name, [stage, extra, go]]) => {
  T(`${name}: same applicant and audit rows as the old code`, () => {
    const a = build(OLD, stage, extra), b = build(SRC, stage, extra); a.reset(); b.reset(); const ra = go(a), rb = go(b);
    eq(rb.count ?? rb.queued, ra.count ?? ra.queued, 'result'); eq(auditView(b), auditView(a), 'audit'); eq(appView(b), appView(a), 'applicants');
    if (auditView(b).length < 4) throw new Error('no audit rows');
    return `audit cells read ${auditIdReads(a)} -> ${auditIdReads(b)}`;
  });
  T(`${name}: audit IDs stay unique and in order`, () => {
    const t = build(SRC, stage, extra); go(t); const n = t.L.all().map(r => Number(r['Audit ID'].slice(4)));
    n.forEach((x, i) => { if (x !== i + 1) throw new Error('sequence ' + n.join()); });
  });
});
const group = t => t.ids.map(id => t.A.obj(Number(id.slice(-5)) + 1)['Exam Group']);
T('exam assign failure: history saved, unwritten applicants noted, error reaches the user', () => {
  const [stage, extra, go] = FLOWS['exam assign'], t = build(SRC, stage, extra); t.fault.at = 3; refused(() => go(t));
  const actions = t.L.all().slice(3); eq(actions.filter(r => r.Action === 'ENTRY_EXAM_GROUP_ASSIGNED').length, 4);
  const notes = actions.filter(r => r.Action === 'ENTRY_EXAM_GROUP_ASSIGNED_NOT_APPLIED').map(r => r['Applicant ID']);
  eq(notes, t.ids);
});
T('exam assign: an audit failure changes no applicant', () => {
  const [stage, extra, go] = FLOWS['exam assign'], t = build(SRC, stage, extra); t.L.failOn = { left: 1 }; refused(() => go(t)); eq(group(t), ['', '', '', '']);
});
T('cohort: an unverified intent changes no applicant', () => {
  const [stage, extra, go] = FLOWS['cohort assign'], t = build(SRC, stage, extra); t.L.failOn = { left: 1 }; refused(() => go(t));
  eq(t.ids.map(id => t.A.obj(Number(id.slice(-5)) + 1)['Enrollment Cohort ID']), ['', '', '', '']);
});
T('cohort: a retry after a failed applicant write finishes the same move, no second intent', () => {
  const [stage, extra, go] = FLOWS['cohort assign'], t = build(SRC, stage, extra); t.fault.at = 3; refused(() => go(t)); go(t);
  const started = t.L.all().filter(r => r.Action === 'ENROLLMENT_COHORT_ASSIGNMENT_STARTED').length, done = t.L.all().filter(r => r.Action === 'ENROLLMENT_COHORT_ASSIGNED').length;
  eq([started, done], [4, 4]); eq(t.ids.map(id => t.A.obj(Number(id.slice(-5)) + 1)['Enrollment Cohort ID']), ['COH-1', 'COH-1', 'COH-1', 'COH-1']);
});
const migrate = t => t.c.migrateLegacyPassedApplicantsToInterviewSelection_(t.ss, t.c.getInterviewSchemaFast_(t.ss), 'admin@test.org');
T('L1: nothing to move takes no lock', () => { const t = build(SRC, 'INTERVIEW', { 'Interview Group': 'IG-1', 'Exam Result': 'PASSED' }); t.reset(); eq(migrate(t), 0); eq(t.C.ops['svc:lock.tryLock'] || 0, 0, 'lock taken'); });
T('L1: a busy lock does not delay a normal open', () => { const t = build(SRC, 'INTERVIEW', { 'Interview Group': 'IG-1', 'Exam Result': 'PASSED' }); t.busy.on = true; eq(migrate(t), 0); });
T('L1: a legacy applicant is still moved, once, under the lock', () => {
  const t = build(SRC, 'INTERVIEW', { 'Exam Result': 'PASSED' }); t.reset(); eq(migrate(t), 12); eq(t.C.ops['svc:lock.tryLock'], 1, 'locks');
  eq(t.A.obj(2)['Current Stage'], 'INTERVIEW_SELECTION'); eq(t.L.all().filter(r => r.Action === 'INTERVIEW_SELECTION_LEGACY_MIGRATION').length, 12); eq(migrate(t), 0);
});
T('L1: same result as the old code', () => {
  const a = build(OLD, 'INTERVIEW', { 'Exam Result': 'PASSED' }), b = build(SRC, 'INTERVIEW', { 'Exam Result': 'PASSED' }); migrate(a); migrate(b); eq(appView(b), appView(a)); eq(auditView(b), auditView(a));
});
T('L1: an active draw still blocks the move', () => {
  const t = build(SRC, 'INTERVIEW', { 'Exam Result': 'PASSED' }), real = t.c.selectionFenceSnapshot_; t.c.selectionFenceSnapshot_ = () => ({ state: { claim: {} } }); eq(migrate(t), 0); t.c.selectionFenceSnapshot_ = real; eq(t.A.obj(2)['Current Stage'], 'INTERVIEW');
});

const seedQueue = (t, type, group) => { const q = t.sheets[t.K('SHEETS').EMAIL_QUEUE]; t.ids.forEach((id, i) => q.add({ 'Queue ID': 'Q' + i, 'Applicant ID': id, 'Email Type': type, 'Exam Group ID': group, Status: i === 3 ? 'SENT' : 'QUEUED', 'Error Message': '' })); q.add({ 'Queue ID': 'QX', 'Applicant ID': 'DD27-00009', 'Email Type': type, 'Exam Group ID': group, Status: 'QUEUED', 'Error Message': '' }); return q; };
const queueView = q => q.rows.slice(1).map(r => r.join('~'));
[['exam remove', 'ENTRY_EXAM', 'EG-1'], ['interview remove', 'INTERVIEW', 'IG-1']].forEach(([name, type, group]) => T(`${name}: queue rows match the old code, others untouched`, () => {
  const [stage, extra, go] = FLOWS[name], a = build(OLD, stage, extra), b = build(SRC, stage, extra), qa = seedQueue(a, type, group), qb = seedQueue(b, type, group); go(a); go(b); eq(queueView(qb), queueView(qa));
  eq(qb.rows.filter(r => r.includes('SKIPPED')).length, 3); eq(qb.rows[qb.rows.length - 1].includes('QUEUED'), true);
}));
T('L4: bulk write uses few calls, one per shared value plus emails', () => {
  const [stage, extra, go] = FLOWS['exam assign'], a = build(OLD, stage, extra), b = build(SRC, stage, extra); a.reset(); b.reset(); go(a); go(b);
  const k = b.K('SHEETS').APPLICANTS, sum = w => (w.C.ops[k + ':setValues'] || 0) + (w.C.ops[k + ':rangeList'] || 0); if (sum(b) >= sum(a)) throw new Error(sum(a) + ' vs ' + sum(b)); return sum(a) + ' -> ' + sum(b);
});
T('L4: untouched columns between written ones keep their values', () => {
  const [stage, extra, go] = FLOWS['exam assign'], t = build(SRC, stage, extra), c = t.A.h('X10'); t.A.rows[1][c] = 'keep'; go(t); eq(t.A.rows[1][c], 'keep');
});
T('L4: a date and its text form are not treated as one value', () => {
  const t = build(SRC, 'ENTRY_EXAM'), d = new Date('2026-01-01T00:00:00Z'); t.c.batchUpdateRowsByFields_(t.A, [{ row: 2, updates: { 'Updated At': d } }, { row: 3, updates: { 'Updated At': d } }, { row: 4, updates: { 'Updated At': String(d) } }], null, true);
  eq([typeof t.A.obj(2)['Updated At'], typeof t.A.obj(3)['Updated At'], typeof t.A.obj(4)['Updated At']], ['object', 'object', 'string']);
});
T('L4: a failed bulk write notes every applicant', () => {
  const [stage, extra, go] = FLOWS['exam assign'], t = build(SRC, stage, extra); t.fault.at = 2; refused(() => go(t)); eq(t.L.all().filter(r => r.Action === 'ENTRY_EXAM_GROUP_ASSIGNED_NOT_APPLIED').length, 4);
});
T('L5: duplicate access email in the group is still refused', () => {
  const [stage, extra, go] = FLOWS['exam assign'], t = build(SRC, stage, extra); t.A.rows[10][t.A.h('Exam Group')] = 'EG-1'; t.A.rows[10][t.A.h('Email')] = t.A.obj(2).Email; refused(() => go(t)); eq(t.A.obj(2)['Exam Group'], '');
});
T('L5: duplicate inside the selection is still refused', () => {
  const [stage, extra, go] = FLOWS['exam assign'], t = build(SRC, stage, extra); t.A.rows[2][t.A.h('Email')] = t.A.obj(2).Email; refused(() => go(t));
});
T('L5: capacity counts members found under the lock', () => {
  const [stage, extra] = FLOWS['exam assign'], t = build(SRC, stage, extra); t.c.getExamGroupRecordById_ = () => ({ groupId: 'EG-1', groupName: 'G', examGrade: 'Grade 7', active: 'YES', quizStatus: 'CLOSED', capacity: 5, quizFormId: '' }); for (let r = 7; r <= 8; r++) t.A.rows[r][t.A.h('Exam Group')] = 'EG-1'; refused(() => t.c.assignApplicantsToExamGroup(t.ids, 'EG-1')); eq(t.A.obj(2)['Exam Group'], '');
});
T('L5: rows that moved after being located are found again', () => {
  const [stage, extra, go] = FLOWS['exam assign'], t = build(SRC, stage, extra), real = t.c.locateApplicantRows_; t.c.locateApplicantRows_ = ids => { const m = real(ids); [t.A.rows[1], t.A.rows[5]] = [t.A.rows[5], t.A.rows[1]]; return m; }; go(t); eq(t.A.rows[5][t.A.h('Applicant ID')], 'DD27-00001'); eq(t.A.rows[5][t.A.h('Exam Group')], 'EG-1'); eq(t.A.rows[1][t.A.h('Exam Group')], '');
});
T('L5: a stage changed after being located is refused', () => {
  const [stage, extra, go] = FLOWS['exam assign'], t = build(SRC, stage, extra), real = t.c.locateApplicantRows_; t.c.locateApplicantRows_ = ids => { const m = real(ids); t.A.rows[1][t.A.h('Current Stage')] = 'INTERVIEW'; return m; }; refused(() => go(t)); eq(t.A.obj(3)['Exam Group'], '');
});
T('L5: the ID scan runs before the lock', () => {
  const [stage, extra, go] = FLOWS['exam assign'], t = build(SRC, stage, extra); t.busy.on = true; let scanned = false; const real = t.c.locateApplicantRows_; t.c.locateApplicantRows_ = ids => { scanned = !t.ctx.__locked; return real(ids); }; refused(() => go(t)); eq(scanned, true);
});
T('interview member list matches the old read', () => {
  const t = build(SRC, 'INTERVIEW', { 'Interview Group': 'IG-1' }), o = build(OLD, 'INTERVIEW', { 'Interview Group': 'IG-1' }); [t, o].forEach(w => { w.A.rows[2][w.A.h('Interview Participation')] = 'CLOSED'; w.A.rows[3][w.A.h('Current Stage')] = 'FINAL_DECISION'; w.A.rows[4][w.A.h('Interview Group')] = 'OTHER'; });
  const a = t.K('getCurrentInterviewGroupMemberIds_')(t.A, 'IG-1'), b = o.K('getCurrentInterviewGroupMemberIds_')(o.A, 'IG-1'); eq([...a], [...b]); eq(a.size, 9);
});
