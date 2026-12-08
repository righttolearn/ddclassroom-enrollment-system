// Pre-Application Ineligible reversal through the real functions. usage: node test_rv6.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 1, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Assigned Reviewer', 'Current Stage', 'Pre-Application Decision', 'Updated At', 'Gibbon Application Status'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const R = w.mk(SH.REVIEWS, ['Review ID', 'Applicant ID', 'Review Type', 'Reviewer Email', 'Decision', 'Notes', 'Reviewed At', 'Updated At']);
  const set = (k, v) => { s.A.rows[1][s.A.h(k)] = v; }, get = k => s.A.rows[1][s.A.h(k)];
  set('Assigned Reviewer', 'rev@test.org'); set('Current Stage', 'PRE_APPLICATION_REVIEW'); set('Pre-Application Decision', 'PENDING');
  const as = (email, role) => { c.requireRole_ = need => { if (need !== role && !(need === 'ADMIN' && role === 'SUPER_ADMIN')) throw new Error('not authorized'); return { email, role }; }; };
  c.getApplicationInvitationQueueStatusForApplicant_ = () => ''; as('rev@test.org', 'REVIEWER');
  const id = s.A.rows[1][0]; c.savePreApplicationReview(id, 'INELIGIBLE', 'Reason');
  return { c, A: s.A, R, L: s.L, get, set, id, as, actions: () => s.L.all().map(r => r.Action) }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const refused = (f, part) => { try { f(); } catch (e) { if (!part || e.message.includes(part)) return; throw new Error('wrong: ' + e.message); } throw new Error('not refused'); };
const admin = w => w.as('admin@test.org', 'ADMIN');
T('a reviewer cannot reverse', () => { const w = build(); refused(() => w.c.reversePreApplicationIneligible(w.id, 'r'), 'not authorized'); eq(w.get('Pre-Application Decision'), 'INELIGIBLE', 'unchanged'); });
T('a reason is required', () => { const w = build(); admin(w); refused(() => w.c.reversePreApplicationIneligible(w.id, '  '), 'reason'); eq(w.get('Pre-Application Decision'), 'INELIGIBLE', 'unchanged'); });
T('Admin reversal returns to Pending, history kept', () => { const w = build(), before = w.R.all().length; admin(w); w.c.reversePreApplicationIneligible(w.id, 'Documents fine'); eq(w.get('Pre-Application Decision'), 'PENDING', 'decision'); eq(w.get('Current Stage'), 'PRE_APPLICATION_REVIEW', 'stage'); eq(w.R.all().length, before + 1, 'reviews'); const r = w.R.all().pop(); eq(r.Decision, 'RETURNED_TO_REVIEWER', 'decision'); if (!r.Notes.includes('Context: PRE_APPLICATION')) throw new Error('context'); if (!w.actions().includes('PRE_APPLICATION_INELIGIBLE_REVERSED')) throw new Error('audit'); });
T('the reviewer can decide again', () => { const w = build(); admin(w); w.c.reversePreApplicationIneligible(w.id, 'ok'); w.as('rev@test.org', 'REVIEWER'); w.c.savePreApplicationReview(w.id, 'APPROVED', ''); eq(w.get('Pre-Application Decision'), 'APPROVED', 'decision'); });
T('a reversed applicant leaves the list', () => { const w = build(); admin(w); eq(w.c.getIneligibleApplicants().applicants.length, 1, 'before'); w.c.reversePreApplicationIneligible(w.id, 'ok'); eq(w.c.getIneligibleApplicants().applicants.length, 0, 'after'); });
T('reversing someone who is not Ineligible is refused', () => { const w = build(); admin(w); w.c.reversePreApplicationIneligible(w.id, 'ok'); refused(() => w.c.reversePreApplicationIneligible(w.id, 'again'), 'not marked'); });
T('reversal is refused after the applicant moves on', () => { const w = build(); w.set('Current Stage', 'INVITED'); admin(w); refused(() => w.c.reversePreApplicationIneligible(w.id, 'r'), 'not marked'); });
T('if the applicant write fails, nothing changes and a retry works', () => { const w = build(); admin(w); w.A.failOn = { left: 1 }; refused(() => w.c.reversePreApplicationIneligible(w.id, 'r')); eq(w.get('Pre-Application Decision'), 'INELIGIBLE', 'unchanged'); if (!w.actions().includes('PRE_APPLICATION_INELIGIBLE_REVERSED_NOT_APPLIED')) throw new Error('not recorded'); w.c.reversePreApplicationIneligible(w.id, 'r'); eq(w.get('Pre-Application Decision'), 'PENDING', 'retry'); });
