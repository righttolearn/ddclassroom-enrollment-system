// Acceptance Email through the real function. usage: node test_em8.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 1, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Current Stage', 'Final Decision', 'Enrollment Cohort', 'Updated At'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const E = w.mk(SH.EMAIL_LOG, ['Email ID', 'Applicant ID', 'Email Type', 'Template ID', 'Recipient Email', 'Subject', 'Sent By', 'Sent At', 'Status', 'Error Message', 'Delivery Key', 'Delivery Hash', 'Reconciled At']);
  const set = (k, v) => { s.A.rows[1][s.A.h(k)] = v; }; set('Current Stage', 'COMPLETED'); set('Final Decision', 'ACCEPTED');
  const as = role => { c.requireRole_ = need => { if (need !== role && !(need === 'ADMIN' && role === 'SUPER_ADMIN')) throw new Error('not authorized'); return { email: 'a@test.org', role }; }; }; as('ADMIN');
  c.getEmailTemplate_ = id => ({ templateId: id, subject: 'Subject', body: '<p>Welcome {{name}}</p>', subjectDari: '', bodyDari: '' }); c.getSetting_ = () => ''; c.selectionJournalHash_ = () => 'a'.repeat(64);
  const sent = []; c.GmailApp = { sendEmail: (...a) => { if (c.__mailFails) throw new Error('mail down'); sent.push(a); } };
  return { c, E, set, id: s.A.rows[1][0], as, sent, actions: () => s.L.all().map(r => r.Action) }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const refused = (f, part) => { try { f(); } catch (e) { if (!part || e.message.includes(part)) return; throw new Error('wrong: ' + e.message); } throw new Error('not refused'); };
const send = (w, r = 'ACC-00000001') => w.c.sendAcceptanceEmail(w.id, r);
T('an enrolled student gets it, logged and audited', () => { const w = build(); send(w); eq(w.sent.length, 1, 'sent'); eq(w.E.all()[0].Status, 'SUCCESS', 'log'); if (!w.actions().includes('ACCEPTANCE_EMAIL_SENT')) throw new Error('audit'); });
T('a second send is refused', () => { const w = build(); send(w); refused(() => send(w, 'ACC-00000002'), 'already sent'); eq(w.sent.length, 1, 'sent'); });
T('the same request is not sent twice', () => { const w = build(); send(w); send(w); eq(w.sent.length, 1, 'sent'); });
T('a reviewer is refused', () => { const w = build(); w.as('REVIEWER'); refused(() => send(w), 'not authorized'); });
T('not enrolled yet is refused', () => { const w = build(); w.set('Current Stage', 'FINAL_DECISION'); refused(() => send(w), 'after enrollment'); });
T('a withdrawn student is refused', () => { const w = build(); w.set('Final Decision', 'WITHDRAWN'); refused(() => send(w), 'after enrollment'); });
T('a mail failure is recorded and blocks an automatic resend', () => { const w = build(); w.c.__mailFails = true; refused(() => send(w), 'uncertain'); if (!w.actions().includes('ACCEPTANCE_EMAIL_FAILED')) throw new Error('audit'); w.c.__mailFails = false; refused(() => send(w, 'ACC-00000002'), 'uncertain'); eq(w.sent.length, 0, 'sent'); });
T('the status helper reports the sent time', () => { const w = build(); send(w); const list = [{ applicantId: w.id, currentStage: 'COMPLETED' }]; w.c.attachAcceptanceEmailStatus_(list); if (!list[0].acceptanceEmailSentAt) throw new Error('missing'); });
