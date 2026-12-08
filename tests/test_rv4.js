// RV-4 through the real save. usage: node test_rv4.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 1, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Assigned Reviewer', 'Current Stage', 'Pre-Application Decision', 'Updated At'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const R = w.mk(SH.REVIEWS, ['Review ID', 'Applicant ID', 'Review Type', 'Reviewer Email', 'Decision', 'Notes', 'Reviewed At', 'Updated At']);
  const set = (k, v) => { s.A.rows[1][s.A.h(k)] = v; }, get = k => s.A.rows[1][s.A.h(k)];
  set('Assigned Reviewer', 'rev@test.org'); set('Current Stage', 'PRE_APPLICATION_REVIEW'); set('Pre-Application Decision', 'PENDING');
  c.requireRole_ = () => ({ email: 'rev@test.org', role: 'REVIEWER' }); c.getApplicationInvitationQueueStatusForApplicant_ = () => '';
  return { c, R, get, id: s.A.rows[1][0] }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 130)); } };
for (const d of ['INELIGIBLE', 'NEEDS_REVIEW']) {
  for (const [label, notes] of [['empty', ''], ['spaces only', '   ']]) T(`${d} with ${label} notes is refused and saves nothing`, () => { const w = build(); let m = ''; try { w.c.savePreApplicationReview(w.id, d, notes); } catch (e) { m = e.message; } if (!m.includes('Notes are required')) throw new Error('not refused: ' + m); if (w.get('Pre-Application Decision') !== 'PENDING' || w.R.all().length) throw new Error('saved'); });
  T(`${d} with notes saves`, () => { const w = build(); w.c.savePreApplicationReview(w.id, d, 'Reason'); if (w.get('Pre-Application Decision') !== d || w.R.all().length !== 1) throw new Error('not saved'); });
}
T('APPROVED needs no notes', () => { const w = build(); w.c.savePreApplicationReview(w.id, 'APPROVED', ''); if (w.get('Pre-Application Decision') !== 'APPROVED') throw new Error('not saved'); });
