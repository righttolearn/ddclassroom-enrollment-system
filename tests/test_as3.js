// Reassign through the real functions. usage: node test_as3.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 6, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Assigned Reviewer', 'Review Batch', 'Invitation Sent At', 'Unique Code', 'Updated At', 'Transferred From Reviewer Code'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (i, k, v) => { s.A.rows[i][s.A.h(k)] = v; }, get = (i, k) => s.A.rows[i][s.A.h(k)];
  const N = w.mk(SH.ASSIGNMENTS, ['Assignment ID', 'Applicant ID', 'Reviewer Email', 'Assigned By', 'Assigned At', 'Unassigned At', 'Assignment Status', 'Notes', 'Review Batch']);
  const B = w.mk(SH.REVIEW_BATCHES, ['Batch ID', 'Reviewer Email', 'Start Applicant ID', 'End Applicant ID', 'Assigned By', 'Assigned At', 'Status', 'Notes', 'Updated At']);
  B.add({ 'Batch ID': 'R01', 'Reviewer Email': 'rev@test.org', Status: 'ACTIVE' }); B.add({ 'Batch ID': 'R02', 'Reviewer Email': 'other@test.org', Status: 'ACTIVE' });
  const Q = w.mk(SH.EMAIL_QUEUE, ['Queue ID', 'Applicant ID', 'Email Type', 'Exam Group ID', 'Resend', 'Requested By', 'Requested At', 'Status', 'Attempts', 'Last Attempt At', 'Sent At', 'Error Message']);
  for (let i = 1; i <= 6; i++) { set(i, 'Assigned Reviewer', 'rev@test.org'); set(i, 'Review Batch', 'R01'); set(i, 'Current Stage', 'PRE_APPLICATION_REVIEW'); N.add({ 'Assignment ID': 'ASN-0000' + i, 'Applicant ID': s.A.rows[i][0], 'Reviewer Email': 'rev@test.org', 'Assignment Status': 'ACTIVE' }); }
  set(2, 'Current Stage', 'INVITED'); set(2, 'Unique Code', 'R01AAA111'); set(2, 'Invitation Sent At', new Date());
  set(3, 'Unique Code', 'R01BBB222'); set(4, 'Current Stage', 'ENTRY_EXAM');
  c.requireRole_ = () => ({ email: 'admin@test.org', role: 'ADMIN' });
  const ids = [1, 2, 3, 4, 5, 6].map(i => s.A.rows[i][0]);
  const go = (extra = {}) => c.reassignApplicantsFromWeb(Object.assign({ fromReviewer: 'rev@test.org', toReviewer: 'other@test.org', reason: 'Reviewer left', count: 10 }, extra));
  return { w, c, s, N, Q, set, get, ids, go, actions: () => s.L.all().map(r => r.Action) }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 160)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const refused = (f, part) => { try { f(); } catch (e) { if (!part || e.message.includes(part)) return; throw new Error('wrong: ' + e.message); } throw new Error('not refused'); };
T('moves open applicants and leaves later stages', () => { const t = build(), r = t.go(); eq(r.moved, 5, 'moved'); eq(t.get(1, 'Assigned Reviewer'), 'other@test.org', 'reviewer'); eq(t.get(1, 'Review Batch'), 'R02', 'batch'); eq(t.get(4, 'Assigned Reviewer'), 'rev@test.org', 'exam stays'); });
T('an invited applicant keeps the code and is marked transferred', () => { const t = build(), r = t.go(); eq(t.get(2, 'Unique Code'), 'R01AAA111', 'code'); eq(t.get(2, 'Transferred From Reviewer Code'), 'R01', 'transferred'); eq(r.transferred, 1, 'count'); });
T('an unsent code is cleared for the new prefix', () => { const t = build(); t.go(); eq(t.get(3, 'Unique Code'), '', 'code'); eq(t.get(3, 'Transferred From Reviewer Code') || '', '', 'not transferred'); });
T('history: old assignment closed, new one added, audit written', () => { const t = build(); t.go({ applicantIds: [t.ids[0]] }); const rows = t.N.all().filter(r => r['Applicant ID'] === t.ids[0]); eq(rows.length, 2, 'rows'); eq(rows[0]['Assignment Status'], 'REASSIGNED', 'closed'); eq(rows[1]['Assignment Status'], 'ACTIVE', 'new'); if (!rows[1].Notes.includes('Reviewer left')) throw new Error('reason'); if (!t.actions().includes('REASSIGNED')) throw new Error('audit'); });
T('specific IDs move only those, past-stage ones are reported', () => { const t = build(), r = t.go({ applicantIds: [t.ids[0], t.ids[3], 'DD27-99999'] }); eq(r.moved, 1, 'moved'); eq(r.skipped.length, 1, 'skipped'); eq(r.skipped[0].applicantId, t.ids[3], 'who'); eq(r.notFound, 1, 'missing'); });
T('count limits how many move', () => { const t = build(); eq(t.go({ count: 2 }).moved, 2, 'moved'); });
T('a queued invitation is not moved', () => { const t = build(); t.Q.add({ 'Queue ID': 'Q1', 'Applicant ID': t.ids[0], 'Email Type': 'APPLICATION_INVITATION', 'Exam Group ID': 'R01', Status: 'QUEUED' }); const r = t.go({ applicantIds: [t.ids[0]] }); eq(r.moved, 0, 'moved'); eq(t.get(1, 'Assigned Reviewer'), 'rev@test.org', 'stays'); });
T('a reason is required', () => { const t = build(); refused(() => t.go({ reason: ' ' }), 'reason'); eq(t.get(1, 'Assigned Reviewer'), 'rev@test.org', 'stays'); });
T('same reviewer is refused', () => { const t = build(); refused(() => t.go({ toReviewer: 'rev@test.org' }), 'different'); });
T('a non-reviewer target is refused', () => { const t = build(); refused(() => t.go({ toReviewer: 'admin@test.org' }), 'REVIEWER'); });
T('a non-Admin is refused', () => { const t = build(); t.c.requireRole_ = () => { throw new Error('not authorized'); }; refused(() => t.go(), 'not authorized'); });
T('an applicant write failure records the failure and changes nothing', () => { const t = build(); t.s.A.failOn = { left: 1 }; refused(() => t.go({ applicantIds: [t.ids[0]] })); eq(t.get(1, 'Assigned Reviewer'), 'rev@test.org', 'stays'); if (!t.actions().includes('REASSIGNED_NOT_APPLIED')) throw new Error('not recorded'); });
T('Remove Access is refused while a reviewer has open applicants', () => { const t = build(); t.c.requireRole_ = () => ({ email: 'admin@test.org', role: 'ADMIN' }); refused(() => t.c.removeSystemUserAccess('rev@test.org'), 'Reassign them first'); });
