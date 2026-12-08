// Final Enrollment completion through the real function: rules, duplicates, and an interrupted run. usage: node test_enroll.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 220)); } };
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
  const set = (id, k, v) => { s.A.rows[Number(id.slice(-5))][s.A.h(k)] = v; };
  const get = (id, k) => s.A.rows[Number(id.slice(-5))][s.A.h(k)];
  const audits = () => s.L.all().filter(r => r.Action === 'FINAL_ENROLLMENT_COMPLETED').map(r => r['Applicant ID']);
  return { w, c, s, set, get, audits, ids: ['DD27-00001', 'DD27-00002', 'DD27-00003'] };
}
const refusal = f => { try { f(); } catch (e) { return e.message; } throw new Error('not refused'); };

T('completes the batch: stage, decision, date and one audit row each', () => {
  const t = build(); eq(t.c.completeFinalEnrollment(t.ids).count, 3, 'count');
  t.ids.forEach(id => { eq(t.get(id, 'Current Stage'), 'COMPLETED', id); eq(t.get(id, 'Final Decision'), 'ACCEPTED', id); });
  eq(t.audits().join(), t.ids.join(), 'audit rows');
});
T('running it twice is refused and writes nothing new', () => {
  const t = build(); t.c.completeFinalEnrollment(t.ids); t.w.reset();
  if (!/not ready/.test(refusal(() => t.c.completeFinalEnrollment(t.ids)))) throw new Error('wrong message'); eq(t.audits().length, 3, 'audit rows');
});
T('one bad applicant stops the whole batch before any write', () => {
  const t = build(); t.set('DD27-00002', 'Enrollment Cohort ID', ''); t.w.reset();
  refusal(() => t.c.completeFinalEnrollment(t.ids)); eq(t.get('DD27-00001', 'Current Stage'), 'FINAL_DECISION', 'first untouched'); eq(t.w.C.writes, 0, 'writes');
});
T('waiting list, wrong grade, no Code of Conduct, old Code of Conduct file are refused', () => {
  const cases = [['Final Decision', 'WAITLISTED', /Waiting List/], ['Code of Conduct Sent At', '', /Code of Conduct/], ['Code of Conduct File ID Sent', 'F0', /current Code of Conduct/], ['Entry Exam Grade', 'Grade 9', /no longer matches/]];
  cases.forEach(([k, v, re]) => { const t = build(); t.set('DD27-00001', k, v); if (k === 'Entry Exam Grade') t.set('DD27-00001', 'Applied Grade', 'Grade 9'); const m = refusal(() => t.c.completeFinalEnrollment(['DD27-00001'])); if (!re.test(m)) throw new Error(k + ': ' + m); });
});
T('the grade target from the draw is enforced', () => {
  const t = build({ target: 2 }); if (!/enrollment target of 2/.test(refusal(() => t.c.completeFinalEnrollment(t.ids)))) throw new Error('not enforced');
});
T('interrupted after the applicant write: every completed applicant still gets an audit row, now or on retry', () => {
  const t = build(); const real = t.c.appendAuditLog_; let n = 0;
  t.c.appendAuditLog_ = (...a) => { if (a[3] === 'FINAL_ENROLLMENT_COMPLETED' && ++n === 2) throw new Error('SIMULATED service failure'); return real(...a); };
  try { t.c.completeFinalEnrollment(t.ids); } catch (_) {}
  t.c.appendAuditLog_ = real; try { t.c.completeFinalEnrollment(t.ids); } catch (_) {}
  const done = t.ids.filter(id => t.get(id, 'Current Stage') === 'COMPLETED');
  const missing = done.filter(id => !t.audits().includes(id));
  if (missing.length) throw new Error(`completed without audit after retry: ${missing.join(', ')} (retry refused: stage is already COMPLETED)`);
});
T('Code of Conduct acceptance is not required to complete (current policy, recorded only)', () => {
  const t = build(); t.ids.forEach(id => t.set(id, 'Code of Conduct Accepted At', '')); eq(t.c.completeFinalEnrollment(t.ids).count, 3, 'count');
});
