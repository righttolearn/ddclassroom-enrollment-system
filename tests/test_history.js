// History-first saves (AS-3, NR-2, RV-3, IS-7, FE-9). Each flow: normal run, a failed applicant write, then a retry. usage: node test_history.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const NEED = ['Assigned Reviewer', 'Review Batch', 'Updated At', 'Current Stage', 'Pre-Application Decision', 'Gibbon Application Status', 'Waitlist Status', 'Waitlist Type', 'Waitlist Position', 'Waitlist Promoted At', 'Interview Selection Status', 'Interview Selection Method', 'Interview Selection At', 'Interview Selection Draw ID', 'Interview Participation', 'Interview Participation Reason', 'Interview Participation Updated At', 'Interview Participation Updated By', 'Interview Result', 'Final Decision', 'Enrollment Seat Status', 'Enrollment Seat Occupied At', 'Enrollment Seat Released At', 'Enrollment Seat Release Reason'];
function build() {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 3, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  NEED.forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const As = w.mk(SH.ASSIGNMENTS, ['Assignment ID', 'Applicant ID', 'Reviewer Email', 'Assigned By', 'Assigned At', 'Unassigned At', 'Assignment Status', 'Notes', 'Review Batch']);
  const B = w.mk(SH.REVIEW_BATCHES, ['Batch ID', 'Reviewer Email', 'Start Applicant ID', 'End Applicant ID', 'Assigned By', 'Assigned At', 'Status', 'Notes', 'Updated At']);
  const Rv = w.mk(SH.REVIEWS, ['Review ID', 'Applicant ID', 'Review Type', 'Reviewer Email', 'Decision', 'Notes', 'Reviewed At', 'Updated At']);
  const Wl = w.mk(SH.WAITING_LIST, ['Waitlist ID', 'Applicant ID', 'Waitlist Type', 'Status', 'Position', 'Promoted At', 'Updated At']);
  const D = w.mk(SH.INTERVIEW_SELECTION_RESULTS, ['Draw ID', 'Applicant ID', 'Selection Method', 'Selection Status', 'Promoted At', 'Updated At']);
  const id = s.A.rows[1][0], set = (k, v) => { s.A.rows[1][s.A.h(k)] = v; }, get = k => s.A.rows[1][s.A.h(k)];
  s.A.rows.forEach((r, i) => { if (i) { r[s.A.h('Assigned Reviewer')] = ''; r[s.A.h('Review Batch')] = ''; } });
  c.requireRole_ = () => ({ email: 'rev@test.org', role: 'ADMIN' }); c.selectionFenceApplicants_ = () => {}; c.selectionFenceGuard_ = () => {}; c.invalidateAdminApplicantIndex_ = () => {};
  c.getUserByEmail_ = e => ({ email: e, role: e === 'rev@test.org' ? 'REVIEWER' : 'ADMIN' });
  // Fails only the next write to one sheet, like a Sheets service error.
  const failNext = sheet => { sheet.failOn = { left: 1 }; };
  const actions = () => s.L.all().map(r => r.Action);
  return Object.assign(w, s, { As, B, Rv, Wl, D, id, set, get, failNext, actions, c });
}
const T = (n, f) => { try { console.log('PASS', n, f() || ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const threw = f => { try { f(); } catch (_) { return true; } return false; };

for (const [label, go] of [['selected', (w, r) => w.c.assignSelectedApplicants_([w.id], r, 'admin@test.org')], ['range', (w, r) => w.c.assignApplicantRange_(w.id, w.id, r, 'admin@test.org')]]) {
  T(`assign ${label}: normal run saves everything`, () => { const w = build(); eq(go(w, 'rev@test.org').assigned, 1, 'assigned'); eq(w.get('Assigned Reviewer'), 'rev@test.org', 'reviewer'); eq(w.As.all().length, 1, 'assignments'); eq(w.B.all().length, 1, 'batches'); eq(w.actions().filter(a => a === 'ASSIGNED').length, 1, 'audit'); });
  T(`assign ${label}: applicant failure keeps the reviewer code and a retry works`, () => { const w = build(); w.failNext(w.A); if (!threw(() => go(w, 'rev@test.org'))) throw new Error('no failure raised'); eq(w.B.all().length, 1, 'batch saved'); eq(w.get('Assigned Reviewer'), '', 'not assigned'); if (!w.actions().includes('ASSIGNED_NOT_APPLIED')) throw new Error('failure not recorded'); const code = w.B.all()[0]['Batch ID']; eq(go(w, 'rev@test.org').batchId, code, 'code reused'); eq(w.get('Assigned Reviewer'), 'rev@test.org', 'assigned on retry'); eq(w.B.all().length, 1, 'one batch'); });
  T(`assign ${label}: history failure leaves the applicant unassigned`, () => { const w = build(); w.failNext(w.As); if (!threw(() => go(w, 'rev@test.org'))) throw new Error('no failure raised'); eq(w.get('Assigned Reviewer'), '', 'not assigned'); });
}

const rv = w => { w.set('Current Stage', 'PRE_APPLICATION_REVIEW'); w.set('Pre-Application Decision', 'PENDING'); w.set('Assigned Reviewer', 'rev@test.org'); return () => w.c.savePreApplicationReview(w.id, 'APPROVED', 'ok'); };
T('review: normal run saves everything', () => { const w = build(); rv(w)(); eq(w.get('Pre-Application Decision'), 'APPROVED', 'decision'); eq(w.Rv.all().length, 1, 'review'); eq(w.actions().filter(a => a === 'PRE_APPLICATION_REVIEW').length, 1, 'audit'); });
T('review: applicant failure leaves a record and a retry works', () => { const w = build(), go = rv(w); w.failNext(w.A); if (!threw(go)) throw new Error('no failure raised'); eq(w.get('Pre-Application Decision'), 'PENDING', 'unchanged'); eq(w.Rv.all().length, 1, 'review saved'); if (!w.actions().includes('PRE_APPLICATION_REVIEW_NOT_APPLIED')) throw new Error('failure not recorded'); go(); eq(w.get('Pre-Application Decision'), 'APPROVED', 'retry'); });
T('review: history failure leaves the decision unchanged', () => { const w = build(), go = rv(w); w.failNext(w.Rv); if (!threw(go)) throw new Error('no failure raised'); eq(w.get('Pre-Application Decision'), 'PENDING', 'unchanged'); });

const nr = w => { w.set('Current Stage', 'PRE_APPLICATION_REVIEW'); w.set('Pre-Application Decision', 'NEEDS_REVIEW'); w.Rv.rows.push(['REV-00001', w.id, 'PRE_APPLICATION', 'rev@test.org', 'NEEDS_REVIEW', 'check', new Date('2026-10-01'), new Date('2026-10-01')]); return () => w.c.resolveAdminNeedsReview(w.id, 'APPROVE_PRE_APPLICATION', 'fine', '', 'REV-00001'); };
T('needs review: normal run saves everything', () => { const w = build(); nr(w)(); eq(w.get('Pre-Application Decision'), 'APPROVED', 'decision'); eq(w.Rv.all().length, 2, 'review'); eq(w.actions().filter(a => a === 'ADMIN_REVIEW_RESOLVED').length, 1, 'audit'); });
T('needs review: applicant failure does not close the case, and a retry works', () => { const w = build(), go = nr(w); w.failNext(w.A); if (!threw(go)) throw new Error('no failure raised'); eq(w.get('Pre-Application Decision'), 'NEEDS_REVIEW', 'unchanged'); eq(w.Rv.all().length, 1, 'no closing review row'); if (!w.actions().includes('ADMIN_REVIEW_RESOLVED_NOT_APPLIED')) throw new Error('failure not recorded'); go(); eq(w.get('Pre-Application Decision'), 'APPROVED', 'retry'); eq(w.Rv.all().length, 2, 'review on retry'); });
T('needs review: review failure leaves the change on the audit trail', () => { const w = build(), go = nr(w); w.failNext(w.Rv); if (!threw(go)) throw new Error('no failure raised'); eq(w.get('Pre-Application Decision'), 'APPROVED', 'applied'); if (!w.actions().includes('ADMIN_REVIEW_RESOLVED')) throw new Error('no audit'); });

const schema = w => ({ applicantsSheet: w.A, waitingListSheet: w.Wl, interviewSelectionResultsSheet: w.D, examResultsSheet: w.R });
const is = w => { w.c.getInterviewSchemaFast_ = () => schema(w); w.c.getActiveInterviewReserveRowsForGrade_ = () => w.get('Waitlist Status') === 'ACTIVE' ? [{ row: 2, applicantId: w.id, fullName: '', selectionDrawId: 'ISD-1', lotteryOrder: 1, waitlistPosition: 1 }] : [];
  w.Wl.add({ 'Waitlist ID': 'W1', 'Applicant ID': w.id, 'Waitlist Type': 'INTERVIEW', Status: 'ACTIVE' }); w.D.add({ 'Draw ID': 'ISD-1', 'Applicant ID': w.id, 'Selection Status': 'RESERVE' }); w.set('Waitlist Status', 'ACTIVE'); return () => w.c.promoteNextInterviewReserve('Grade 7'); };
T('reserve: normal run saves everything', () => { const w = build(); is(w)(); eq(w.get('Waitlist Status'), 'PROMOTED', 'applicant'); eq(w.Wl.all()[0].Status, 'PROMOTED', 'waitlist'); eq(w.D.all()[0]['Selection Status'], 'PROMOTED', 'result'); eq(w.actions().filter(a => a === 'INTERVIEW_WAITLIST_PROMOTED').length, 1, 'audit'); });
T('reserve: applicant failure can retry and finishes the promotion', () => { const w = build(), go = is(w); w.failNext(w.A); if (!threw(go)) throw new Error('no failure raised'); eq(w.get('Waitlist Status'), 'ACTIVE', 'unchanged'); if (!w.actions().includes('INTERVIEW_WAITLIST_PROMOTED_NOT_APPLIED')) throw new Error('failure not recorded'); go(); eq(w.get('Current Stage'), 'INTERVIEW', 'retry'); });

const fe = w => { w.c.getInterviewSchemaFast_ = () => schema(w); w.c.getEnrollmentSeatTargetForGrade_ = () => 5; w.c.countOccupiedEnrollmentSeatsByGrade_ = () => 1; w.Wl.add({ 'Waitlist ID': 'W2', 'Applicant ID': w.id, 'Waitlist Type': 'ENROLLMENT', Status: 'ACTIVE' });
  w.set('Current Stage', 'FINAL_DECISION'); w.set('Interview Result', 'PASSED'); w.set('Final Decision', 'WAITLISTED'); w.set('Waitlist Type', 'ENROLLMENT'); w.set('Waitlist Status', 'ACTIVE'); w.set('Waitlist Position', 1); return () => w.c.promoteNextEnrollmentWaitlist('Grade 7'); };
T('enrollment: normal run saves everything', () => { const w = build(); fe(w)(); eq(w.get('Enrollment Seat Status'), 'OCCUPIED', 'seat'); eq(w.Wl.all()[0].Status, 'PROMOTED', 'waitlist'); eq(w.actions().filter(a => a === 'ENROLLMENT_WAITLIST_PROMOTED').length, 1, 'audit'); });
T('enrollment: applicant failure can retry and gives the seat', () => { const w = build(), go = fe(w); w.failNext(w.A); if (!threw(go)) throw new Error('no failure raised'); eq(w.get('Enrollment Seat Status') || '', '', 'no seat yet'); if (!w.actions().includes('ENROLLMENT_WAITLIST_PROMOTED_NOT_APPLIED')) throw new Error('failure not recorded'); go(); eq(w.get('Enrollment Seat Status'), 'OCCUPIED', 'retry'); });
T('enrollment: audit failure changes nothing', () => { const w = build(), go = fe(w); w.failNext(w.L); if (!threw(go)) throw new Error('no failure raised'); eq(w.Wl.all()[0].Status, 'ACTIVE', 'waitlist untouched'); eq(w.get('Enrollment Seat Status') || '', '', 'no seat'); });
