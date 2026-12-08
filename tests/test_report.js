// Report totals through the real function. usage: node test_report.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
function build() {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 3, results: 0, audit: 1, sims: 0 }), c = w.ctx;
  ['Applied Grade', 'Entry Exam Grade', 'Submitted At', 'Assigned Reviewer', 'Current Stage', 'Pre-Application Decision', 'Exam Result', 'Interview Result', 'Enrollment Seat Status', 'Enrollment Cohort'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (i, k, v) => { s.A.rows[i][s.A.h(k)] = v; };
  [1, 2, 3].forEach(i => { set(i, 'Applied Grade', 'Grade 7'); set(i, 'Entry Exam Grade', ''); set(i, 'Submitted At', new Date('2026-07-08T10:00:00Z')); set(i, 'Current Stage', 'PRE_APPLICATION_REVIEW'); set(i, 'Pre-Application Decision', 'PENDING'); set(i, 'Assigned Reviewer', 'r@test.org'); });
  set(1, 'Exam Result', 'PASSED'); set(1, 'Interview Result', 'PASSED'); set(1, 'Enrollment Seat Status', 'OCCUPIED'); set(1, 'Current Stage', 'COMPLETED'); set(1, 'Enrollment Cohort', 'C1'); set(1, 'Pre-Application Decision', 'APPROVED');
  set(2, 'Exam Result', 'DID_NOT_PASS'); set(3, 'Enrollment Seat Status', 'WAITLISTED');
  c.requireRole_ = () => ({ email: 'a@test.org', role: 'ADMIN' }); c.getActiveGrades_ = () => ['Grade 7', 'Grade 8']; c.getConfiguredGradeSettings_ = g => ({ enrollmentTarget: g === 'Grade 7' ? 40 : 30 });
  c.getReviewerUsers_ = () => [{ email: 'r@test.org', name: 'Rev One' }]; c.selectionFenceRead_ = (ss, f) => f();
  return c.getAdminReportData(true);
}
T('grade totals', () => { const g = build().grades.find(x => x.grade === 'Grade 7'); eq(g.applicants, 3, 'applicants'); eq(g.examPassed, 1, 'passed'); eq(g.examNotPassed, 1, 'failed'); eq(g.seats, 1, 'seats'); eq(g.waiting, 1, 'waiting'); eq(g.enrolled, 1, 'enrolled'); eq(g.target, 40, 'target'); });
T('an active grade with no applicants still shows', () => eq(build().grades.find(x => x.grade === 'Grade 8').applicants, 0, 'zero'));
T('reviewer and cohort totals', () => { const r = build(); eq(r.reviewers[0].name, 'Rev One', 'name'); eq(r.reviewers[0].assigned, 3, 'assigned'); eq(r.reviewers[0].approved, 1, 'approved'); eq(r.cohorts[0].enrolled, 1, 'cohort'); });
T('weeks count applications', () => { const r = build(); eq(r.weeks.length, 1, 'weeks'); eq(r.weeks[0].applications, 3, 'count'); });
T('no applicant ID or name in the result', () => { const t = JSON.stringify(build()); if (/DD\d\d-|Applicant ID/.test(t)) throw new Error('identifies an applicant'); });
T('decisions and reviews per week', () => { const r = build(); eq(r.decisions.APPROVED, 1, 'approved'); eq(r.decisions.PENDING, 2, 'pending'); eq(r.weeks[0].reviews, 0, 'no reviews sheet rows'); });
T('months count applications', () => { const r = build(); eq(r.months.length, 1, 'months'); eq(r.months[0].applications, 3, 'count'); });
