// Review Again starts with empty notes; the list hides the internal Context line. usage: node test_rv7.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 1, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Assigned Reviewer', 'Current Stage', 'Pre-Application Decision', 'Updated At', 'Gibbon Application Status'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const R = w.mk(SH.REVIEWS, ['Review ID', 'Applicant ID', 'Review Type', 'Reviewer Email', 'Decision', 'Notes', 'Reviewed At', 'Updated At']); w.mk(SH.RESPONSES, ['Timestamp']);
  const set = (k, v) => { s.A.rows[1][s.A.h(k)] = v; }, get = k => s.A.rows[1][s.A.h(k)];
  set('Assigned Reviewer', 'rev@test.org'); set('Current Stage', 'PRE_APPLICATION_REVIEW'); set('Pre-Application Decision', 'PENDING');
  const as = (email, role) => { c.requireRole_ = need => { if (need !== role && !(need === 'ADMIN' && role === 'SUPER_ADMIN')) throw new Error('not authorized'); return { email, role }; }; c.getCurrentUserRecord_ = () => ({ email, role }); };
  c.getApplicationInvitationQueueStatusForApplicant_ = () => ''; as('rev@test.org', 'REVIEWER');
  c.getApplicantFormReviewData_ = () => ({ applicant: s.A.obj(2), sections: [], fields: [], answers: [] });
  const id = s.A.rows[1][0]; c.savePreApplicationReview(id, 'INELIGIBLE', 'Old note');
  return { c, get, set, id, as, R }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
T('notes show on a saved decision', () => { const w = build(); eq(w.c.getApplicantReviewData(w.id).currentNotes, 'Old note', 'notes'); });
T('notes are empty on Review Again after a reversal', () => { const w = build(); w.as('admin@test.org', 'ADMIN'); w.c.reversePreApplicationIneligible(w.id, 'ok'); w.as('rev@test.org', 'REVIEWER'); eq(w.c.getApplicantReviewData(w.id).currentNotes, '', 'notes'); });
T('list hides the Context line and keeps the note', () => { const w = build(); w.as('admin@test.org', 'ADMIN'); w.c.reversePreApplicationIneligible(w.id, 'Fine'); w.as('rev@test.org', 'REVIEWER'); w.c.savePreApplicationReview(w.id, 'INELIGIBLE', 'Again'); w.as('admin@test.org', 'ADMIN'); const h = w.c.getIneligibleApplicants().applicants[0].history; eq(h[1].notes, 'Admin note: Fine', 'stripped'); eq(h[0].notes, 'Old note', 'plain'); });
