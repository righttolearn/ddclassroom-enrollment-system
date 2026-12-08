// Reopen a closed Interview application through the real functions. usage: node test_iv3.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 1, results: 0, audit: 1, sims: 0 }), c = w.ctx;
  ['Current Stage', 'Interview Participation', 'Interview Participation Reason', 'Interview Participation Updated At', 'Interview Participation Updated By', 'Final Decision', 'Interview Group', 'Interview Result', 'Enrollment Seat Status', 'Updated At'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (k, v) => { s.A.rows[1][s.A.h(k)] = v; }, get = k => s.A.rows[1][s.A.h(k)];
  set('Current Stage', 'FINAL_DECISION'); set('Interview Participation', 'CLOSED'); set('Interview Participation Reason', 'Repeated absence'); set('Final Decision', 'CLOSED'); set('Interview Group', 'IG-1'); set('Interview Result', 'PENDING'); set('Enrollment Seat Status', '');
  c.requireRole_ = () => ({ email: 'admin@test.org', role: 'ADMIN' }); c.selectionFenceApplicants_ = () => {};
  const id = s.A.rows[1][0];
  return { c, s, set, get, id, go: (r = 'Closed by mistake') => c.reopenInterviewApplication(id, r), actions: () => s.L.all().map(r => r.Action) }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const refused = (f, part) => { try { f(); } catch (e) { if (!part || e.message.includes(part)) return; throw new Error('wrong: ' + e.message); } throw new Error('not refused'); };
T('returns to Interview, active, with no group and no decision', () => { const t = build(), r = t.go(); eq(t.get('Current Stage'), 'INTERVIEW', 'stage'); eq(t.get('Interview Participation'), 'ACTIVE', 'active'); eq(t.get('Final Decision'), '', 'decision'); eq(t.get('Interview Group'), '', 'group'); eq(t.get('Interview Result'), 'PENDING', 'result'); eq(r.previousGroupId, 'IG-1', 'previous'); });
T('the reopen is audited with the reason', () => { const t = build(); t.go(); const a = t.s.L.all().find(r => r.Action === 'INTERVIEW_APPLICATION_REOPENED'); if (!a || !a.Details.includes('Closed by mistake') || !a.Details.includes('IG-1')) throw new Error('audit'); });
T('a reason is required', () => { const t = build(); refused(() => t.go(' '), 'reason'); eq(t.get('Current Stage'), 'FINAL_DECISION', 'stays'); });
T('a non-Admin is refused', () => { const t = build(); t.c.requireRole_ = () => { throw new Error('not authorized'); }; refused(() => t.go(), 'not authorized'); eq(t.get('Current Stage'), 'FINAL_DECISION', 'stays'); });
T('an open application is refused', () => { const t = build(); t.set('Interview Participation', 'ACTIVE'); refused(() => t.go(), 'not closed'); });
T('another final decision is refused', () => { const t = build(); t.set('Final Decision', 'WITHDRAWN'); refused(() => t.go(), 'not closed'); });
T('a completed applicant is refused', () => { const t = build(); t.set('Current Stage', 'COMPLETED'); refused(() => t.go(), 'not closed'); });
T('a seat status is refused', () => { const t = build(); t.set('Enrollment Seat Status', 'OCCUPIED'); refused(() => t.go(), 'seat'); });
T('reopening twice is refused', () => { const t = build(); t.go(); refused(() => t.go(), 'not closed'); });
T('a write failure leaves the applicant and records it', () => { const t = build(); t.s.A.failOn = { left: 1 }; refused(() => t.go()); eq(t.get('Current Stage'), 'FINAL_DECISION', 'stays'); if (!t.actions().some(a => /NOT_APPLIED/.test(a))) throw new Error('not recorded'); });
