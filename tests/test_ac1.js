// Admin correction, same stage only, through the real functions. usage: node test_ac1.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build(where) { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 1, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Assigned Reviewer', 'Current Stage', 'Pre-Application Decision', 'Updated At', 'Gibbon Application Status', 'Gibbon Code', 'Code Match', 'Entry Exam Grade', 'Unique Code'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const R = w.mk(SH.REVIEWS, ['Review ID', 'Applicant ID', 'Review Type', 'Reviewer Email', 'Decision', 'Notes', 'Reviewed At', 'Updated At']);
  const set = (k, v) => { s.A.rows[1][s.A.h(k)] = v; }, get = k => s.A.rows[1][s.A.h(k)];
  set('Assigned Reviewer', 'rev@test.org');
  if (where === 'PRE') { set('Current Stage', 'PRE_APPLICATION_REVIEW'); set('Pre-Application Decision', 'INELIGIBLE'); set('Gibbon Application Status', ''); }
  else { set('Current Stage', 'INVITED'); set('Pre-Application Decision', 'APPROVED'); set('Gibbon Application Status', 'INELIGIBLE'); set('Unique Code', 'R01AAA111'); }
  c.requireRole_ = () => ({ email: 'admin@test.org', role: 'ADMIN' });
  c.isActiveAdmissionsGrade_ = g => g === 'Grade 7'; c.normalizeEntryExamGrade_ = g => (g || '').toString().trim(); c.getActiveGrades_ = () => ['Grade 7']; c.selectionFenceGuard_ = () => {}; c.selectionFenceApplicants_ = () => {};
  return { c, A: s.A, R, set, get, id: s.A.rows[1][0], actions: () => s.L.all().map(r => r.Action) }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const refused = (f, part) => { try { f(); } catch (e) { if (!part || e.message.includes(part)) return; throw new Error('wrong: ' + e.message); } throw new Error('not refused'); };
T('Pre-Application Ineligible becomes Approved and stays at Pre-Application', () => { const t = build('PRE'), r = t.c.adminApproveIneligible(t.id, 'Found eligible'); eq(t.get('Pre-Application Decision'), 'APPROVED', 'decision'); eq(t.get('Current Stage'), 'PRE_APPLICATION_REVIEW', 'stage'); eq(r.currentStage, 'PRE_APPLICATION_REVIEW', 'result'); if (!t.actions().includes('PRE_APPLICATION_INELIGIBLE_APPROVED_BY_ADMIN')) throw new Error('audit'); eq(t.R.all().pop().Decision, 'APPROVED', 'review'); });
T('Gibbon Ineligible moves only to Entry Exam, keeps the code', () => { const t = build('GIB'); t.c.adminApproveIneligible(t.id, 'Found eligible', 'Grade 7'); eq(t.get('Current Stage'), 'ENTRY_EXAM', 'stage'); eq(t.get('Gibbon Application Status'), 'VERIFIED', 'status'); eq(t.get('Gibbon Code'), 'R01AAA111', 'code'); eq(t.get('Entry Exam Grade'), 'Grade 7', 'grade'); if (!t.actions().includes('GIBBON_INELIGIBLE_APPROVED_BY_ADMIN')) throw new Error('audit'); });
T('a reason is required', () => { const t = build('PRE'); refused(() => t.c.adminApproveIneligible(t.id, '  '), 'reason'); eq(t.get('Pre-Application Decision'), 'INELIGIBLE', 'stays'); });
T('Gibbon needs an active grade', () => { const t = build('GIB'); refused(() => t.c.adminApproveIneligible(t.id, 'Reason', 'Grade 99'), 'Entry Exam Grade'); eq(t.get('Current Stage'), 'INVITED', 'stays'); });
T('Gibbon needs a code', () => { const t = build('GIB'); t.set('Unique Code', ''); refused(() => t.c.adminApproveIneligible(t.id, 'Reason', 'Grade 7'), 'code'); eq(t.get('Current Stage'), 'INVITED', 'stays'); });
T('an applicant who is not Ineligible is refused', () => { const t = build('PRE'); t.set('Pre-Application Decision', 'PENDING'); refused(() => t.c.adminApproveIneligible(t.id, 'Reason'), 'not Ineligible'); });
T('a later stage is refused, even with an old Ineligible value', () => { const t = build('GIB'); t.set('Current Stage', 'INTERVIEW'); refused(() => t.c.adminApproveIneligible(t.id, 'Reason', 'Grade 7'), 'not Ineligible'); });
T('a non-Admin is refused', () => { const t = build('PRE'); t.c.requireRole_ = () => { throw new Error('not authorized'); }; refused(() => t.c.adminApproveIneligible(t.id, 'Reason'), 'not authorized'); eq(t.get('Pre-Application Decision'), 'INELIGIBLE', 'stays'); });
T('a write failure leaves the decision and records it', () => { const t = build('PRE'); t.A.failOn = { left: 1 }; refused(() => t.c.adminApproveIneligible(t.id, 'Reason')); eq(t.get('Pre-Application Decision'), 'INELIGIBLE', 'stays'); eq(t.R.all().length, 0, 'no review row'); });
