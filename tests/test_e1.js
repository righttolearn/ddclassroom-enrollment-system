// E-1: an interrupted Final Enrollment completion can be retried safely: no completed applicant is left without
// its history row, and no applicant ever gets two. usage: node test_e1.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 260)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const NEED = ['Interview Result', 'Final Decision', 'Enrollment Seat Status', 'Enrollment Cohort', 'Enrollment Cohort ID', 'Code of Conduct Sent At', 'Code of Conduct Accepted At', 'Code of Conduct File ID Sent', 'Moodle Exported At', 'Moodle Exported Cohort ID', 'Enrollment Completed At', 'Updated At'];
function build(opts = {}) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 6, results: 0, audit: 2, sims: 0 }), c = w.ctx;
  NEED.forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  for (let r = 2; r <= s.A.rows.length; r++) {
    const row = s.A.rows[r - 1]; s.A.rows[0].forEach((n, i) => { if (row[i] === undefined) row[i] = ''; });
    Object.entries({ 'Current Stage': 'FINAL_DECISION', 'Interview Result': 'PASSED', 'Final Decision': 'PENDING_ENROLLMENT', 'Enrollment Seat Status': 'OCCUPIED',
      'Enrollment Cohort ID': 'COH-1', 'Enrollment Cohort': 'C1', 'Code of Conduct Sent At': new Date('2026-11-01'), 'Code of Conduct File ID Sent': 'F1' }).forEach(([k, v]) => row[s.A.h(k)] = v);
  }
  c.getInterviewSchemaFast_ = () => ({ applicantsSheet: s.A, cohortsSheet: null });
  c.getCohortMap_ = () => ({ 'COH-1': { active: 'YES', cohortName: 'C1', grade: 'Grade 7', capacity: 30 } });
  c.getSetting_ = k => k === 'CODE_OF_CONDUCT_FILE_ID' ? 'F1' : '';
  c.getFinalEnrollmentTargetForGrade_ = () => opts.target || 0;
  const get = (id, k) => s.A.rows[Number(id.slice(-5))][s.A.h(k)];
  const audits = () => s.L.all().filter(r => r.Action === 'FINAL_ENROLLMENT_COMPLETED').map(r => r['Applicant ID']);
  const perId = id => audits().filter(x => x === id).length;
  return { w, c, s, get, audits, perId, ids: ['DD27-00001', 'DD27-00002', 'DD27-00003'] };
}
const msg = f => { try { f(); } catch (e) { return e.message; } return ''; };
// Every history write the completion could use fails once, wherever it happens.
function failHistoryOnce(c) {
  let failed = false; const one = c.appendAuditLog_, many = c.appendAuditLogsBatch_;
  c.appendAuditLog_ = (...a) => { if (!failed && a[3] === 'FINAL_ENROLLMENT_COMPLETED') { failed = true; throw new Error('SIMULATED service failure'); } return one(...a); };
  c.appendAuditLogsBatch_ = (sh, entries) => { if (!failed && (entries || []).some(e => e.action === 'FINAL_ENROLLMENT_COMPLETED')) { failed = true; throw new Error('SIMULATED service failure'); } return many(sh, entries); };
  return () => { c.appendAuditLog_ = one; c.appendAuditLogsBatch_ = many; };
}
const allOnce = t => t.ids.forEach(id => { eq(t.get(id, 'Current Stage'), 'COMPLETED', id + ' stage'); eq(t.perId(id), 1, id + ' history rows'); });

T('history fails after the applicants are saved: the error says to run it again, and the retry records each one exactly once', () => {
  const t = build(); const restore = failHistoryOnce(t.c);
  const m = msg(() => t.c.completeFinalEnrollment(t.ids)); restore();
  if (!/again/i.test(m)) throw new Error('first error does not tell the user to retry: ' + m);
  const r = t.c.completeFinalEnrollment(t.ids); eq(r.count, 3, 'retry count'); allOnce(t);
});
T('no completed applicant is left without history between the failure and the retry being needed (batch is all-or-nothing)', () => {
  const t = build(); const one = t.c.appendAuditLog_, many = t.c.appendAuditLogsBatch_; let n = 0;
  t.c.appendAuditLog_ = (...a) => { if (a[3] === 'FINAL_ENROLLMENT_COMPLETED' && ++n === 2) throw new Error('SIMULATED failure on the second row'); return one(...a); };
  t.c.appendAuditLogsBatch_ = (sh, e) => { if ((e || []).some(x => x.action === 'FINAL_ENROLLMENT_COMPLETED')) throw new Error('SIMULATED batch failure'); return many(sh, e); };
  msg(() => t.c.completeFinalEnrollment(t.ids)); t.c.appendAuditLog_ = one; t.c.appendAuditLogsBatch_ = many;
  const partial = t.ids.filter(id => t.perId(id) > 0).length; if (partial !== 0 && partial !== 3) throw new Error(partial + ' of 3 got history before the failure');
});
T('applicant save fails: nothing is completed, no history, and the retry works once', () => {
  const t = build(); const real = t.c.batchUpdateRowsByFields_; let failed = false;
  t.c.batchUpdateRowsByFields_ = (...a) => { if (!failed) { failed = true; throw new Error('SIMULATED write failure'); } return real(...a); };
  msg(() => t.c.completeFinalEnrollment(t.ids));
  t.ids.forEach(id => { eq(t.get(id, 'Current Stage'), 'FINAL_DECISION', id); eq(t.perId(id), 0, id + ' history'); });
  t.c.completeFinalEnrollment(t.ids); allOnce(t);
});
T('a retry after a full success is still refused and adds no history', () => {
  const t = build(); t.c.completeFinalEnrollment(t.ids); t.w.reset();
  if (!/not ready/.test(msg(() => t.c.completeFinalEnrollment(t.ids)))) throw new Error('not refused'); eq(t.audits().length, 3, 'history rows'); eq(t.w.C.writes, 0, 'writes');
});
T('a batch mixing a fully recorded applicant with new ones is refused before any write', () => {
  const t = build(); t.c.completeFinalEnrollment(['DD27-00001']); t.w.reset();
  msg(() => t.c.completeFinalEnrollment(t.ids)); eq(t.w.C.writes, 0, 'writes'); eq(t.get('DD27-00002', 'Current Stage'), 'FINAL_DECISION', 'second untouched');
});
T('retry with extra applicants: the interrupted ones get their history, the new ones complete, the seat target counts each once', () => {
  const t = build({ target: 3 }); const restore = failHistoryOnce(t.c); msg(() => t.c.completeFinalEnrollment(t.ids.slice(0, 2))); restore();
  eq(t.c.completeFinalEnrollment(t.ids).count, 3, 'count'); allOnce(t);
});
T('the normal path does not read the history sheet (no extra cost when nothing was interrupted)', () => {
  const t = build(); const real = t.c.getHistoryRowsForApplicants_; let calls = 0; t.c.getHistoryRowsForApplicants_ = (...a) => { calls++; return real(...a); };
  t.c.completeFinalEnrollment(t.ids); eq(calls, 0, 'history reads');
});
T('a stranger and a Reviewer are refused before any write', () => {
  ['stranger@test.org', 'rev@test.org'].forEach(u => { const t = build(); t.w.ctx.__user = u; t.w.reset(); msg(() => t.c.completeFinalEnrollment(t.ids)); eq(t.w.C.writes, 0, u + ' writes'); });
});
