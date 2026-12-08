// F3 (C-01): cohort assignment refuses on grade, eligibility and capacity before it searches the Audit Log. usage: node test_cohortfirst.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const NEED = ['Interview Result', 'Final Decision', 'Enrollment Seat Status', 'Enrollment Cohort', 'Enrollment Cohort ID', 'Code of Conduct Sent At', 'Code of Conduct Accepted At', 'Code of Conduct File ID Sent', 'Moodle Exported At', 'Moodle Exported Cohort ID', 'Updated At'];

function build(cohort = {}) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 8, results: 0, audit: 3, sims: 0 }), c = w.ctx;
  NEED.forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  for (let r = 2; r <= s.A.rows.length; r++) {
    const row = s.A.rows[r - 1]; s.A.rows[0].forEach((n, i) => { if (row[i] === undefined) row[i] = ''; });
    Object.entries({ 'Current Stage': 'FINAL_DECISION', 'Interview Result': 'PASSED', 'Final Decision': 'PENDING_ENROLLMENT', 'Enrollment Seat Status': 'OCCUPIED' }).forEach(([k, v]) => row[s.A.h(k)] = v);
  }
  const n = { history: 0, count: 0 };
  c.requireRole_ = () => ({ email: 'admin@test.org' });
  c.getInterviewSchemaFast_ = ss => ({ applicantsSheet: s.A, cohortsSheet: null });
  c.getCohortMap_ = () => ({ 'COH-1': Object.assign({ active: 'YES', cohortName: 'C1', grade: 'Grade 7', capacity: 30 }, cohort) });
  const count = c.countApplicantsInCohort_, history = c.getHistoryRowsForApplicants_;
  c.countApplicantsInCohort_ = (...a) => { n.count++; return count(...a); };
  c.getHistoryRowsForApplicants_ = (...a) => { n.history++; return history(...a); };
  const set = (id, k, v) => { s.A.rows[Number(id.slice(-5))][s.A.h(k)] = v; };
  const get = (id, k) => s.A.rows[Number(id.slice(-5))][s.A.h(k)];
  return { c, s, n, set, get, ids: ['DD27-00001', 'DD27-00002', 'DD27-00003'] };
}
const refusal = f => { try { f(); } catch (e) { return e.message; } throw new Error('not refused'); };

T('wrong grade is refused without an Audit Log search', () => {
  const t = build({ grade: 'Grade 10' }); const m = refusal(() => t.c.assignApplicantsToCohort(t.ids, 'COH-1'));
  eq(/cannot be assigned to C1/.test(m), true, 'message ' + m); eq(t.n.history, 0, 'audit searches');
});
T('an applicant who has not passed is refused without an Audit Log search', () => {
  const t = build(); t.set('DD27-00002', 'Interview Result', 'DID_NOT_PASS'); const m = refusal(() => t.c.assignApplicantsToCohort(t.ids, 'COH-1'));
  eq(/has not passed/.test(m), true, 'message ' + m); eq(t.n.history, 0, 'audit searches');
});
T('a waiting-list applicant is refused without an Audit Log search', () => {
  const t = build(); t.set('DD27-00003', 'Final Decision', 'WAITLISTED'); const m = refusal(() => t.c.assignApplicantsToCohort(t.ids, 'COH-1'));
  eq(/Waiting List/.test(m), true, 'message ' + m); eq(t.n.history, 0, 'audit searches');
});
T('over capacity is refused without an Audit Log search', () => {
  const t = build({ capacity: 2 }); const m = refusal(() => t.c.assignApplicantsToCohort(t.ids, 'COH-1'));
  eq(/exceed C1's capacity of 2/.test(m), true, 'message ' + m); eq(t.n.history, 0, 'audit searches');
});
T('an unknown applicant is refused without an Audit Log search', () => {
  const t = build(); const m = refusal(() => t.c.assignApplicantsToCohort(['DD27-00001', 'NOPE-1'], 'COH-1'));
  eq(/NOPE-1/.test(m), true, 'message ' + m); eq(t.n.history, 0, 'audit searches');
});
T('a valid assignment still writes the cohort and audit rows', () => {
  const t = build(); const r = t.c.assignApplicantsToCohort(t.ids, 'COH-1');
  eq(r.count, 3, 'count'); t.ids.forEach(id => eq(t.get(id, 'Enrollment Cohort ID'), 'COH-1', id));
  eq(t.s.L.all().filter(x => x.Action === 'ENROLLMENT_COHORT_ASSIGNED').length, 3, 'audit rows');
});
T('capacity counts only applicants new to the cohort', () => {
  const t = build({ capacity: 3 }); t.set('DD27-00001', 'Enrollment Cohort ID', 'COH-1');
  eq(t.c.assignApplicantsToCohort(t.ids, 'COH-1').count >= 2, true, 'assigned');
});
T('a move without confirmation is still refused', () => {
  const t = build(); t.set('DD27-00001', 'Enrollment Cohort ID', 'COH-9');
  eq(/Confirm the move/.test(refusal(() => t.c.assignApplicantsToCohort(t.ids, 'COH-1'))), true, 'message');
});
T('an applicant already in this cohort skips the early checks (an unfinished move may need finishing)', () => {
  const t = build(); t.set('DD27-00001', 'Enrollment Cohort ID', 'COH-1'); t.set('DD27-00001', 'Current Stage', 'COMPLETED');
  // With no unfinished move in history, the original rule still refuses it after the history search.
  const m = refusal(() => t.c.assignApplicantsToCohort(['DD27-00001'], 'COH-1'));
  eq(/not ready for final enrollment/.test(m), true, 'message ' + m); eq(t.n.history, 1, 'audit searches');
});
