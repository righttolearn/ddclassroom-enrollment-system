// Acceptance Email queue through the real functions and worker. usage: node test_em10.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 3, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Current Stage', 'Final Decision', 'Enrollment Cohort', 'Enrollment Cohort ID', 'Updated At'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const E = w.mk(SH.EMAIL_LOG, ['Email ID', 'Applicant ID', 'Email Type', 'Template ID', 'Recipient Email', 'Subject', 'Sent By', 'Sent At', 'Status', 'Error Message', 'Delivery Key', 'Delivery Hash', 'Reconciled At']);
  const Q = w.mk(SH.EMAIL_QUEUE, ['Queue ID', 'Applicant ID', 'Email Type', 'Exam Group ID', 'Resend', 'Requested By', 'Requested At', 'Status', 'Attempts', 'Last Attempt At', 'Sent At', 'Error Message']);
  const set = (i, k, v) => { s.A.rows[i][s.A.h(k)] = v; };
  [1, 2].forEach(i => { set(i, 'Current Stage', 'COMPLETED'); set(i, 'Final Decision', 'ACCEPTED'); set(i, 'Enrollment Cohort ID', 'COH-1'); }); set(3, 'Current Stage', 'FINAL_DECISION');
  const as = role => { c.requireRole_ = need => { if (need !== role && !(need === 'ADMIN' && role === 'SUPER_ADMIN')) throw new Error('not authorized'); return { email: 'a@test.org', role }; }; }; as('ADMIN');
  c.getEmailTemplate_ = id => ({ templateId: id, subject: 'Subject', body: '<p>Welcome {{name}}</p>', subjectDari: '', bodyDari: '' }); c.getSetting_ = () => ''; c.selectionJournalHash_ = () => 'a'.repeat(64);
  c.ensureEmailQueueSchema_ = () => Q; c.ensureEmailQueueWorkerScheduled_ = () => { w.scheduled = (w.scheduled || 0) + 1; return true; }; c.getRemainingEmailQuotaSafe_ = () => 100;
  const sent = []; c.GmailApp = { sendEmail: (...a) => sent.push(a) };
  return { w, c, E, Q, set, ids: [1, 2, 3].map(i => s.A.rows[i][0]), as, sent }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const refused = (f, part) => { try { f(); } catch (e) { if (!part || e.message.includes(part)) return; throw new Error('wrong: ' + e.message); } throw new Error('not refused'); };
const worker = t => t.c.processEmailQueueWorker_({});
T('queues enrolled students, sends nothing yet', () => { const t = build(), r = t.c.queueAcceptanceEmails(t.ids.slice(0, 2)); eq(r.queued.length, 2, 'queued'); eq(t.Q.all().length, 2, 'rows'); eq(t.sent.length, 0, 'sent'); eq(t.w.scheduled, 1, 'worker'); });
T('a reviewer is refused', () => { const t = build(); t.as('REVIEWER'); refused(() => t.c.queueAcceptanceEmails(t.ids), 'not authorized'); eq(t.Q.all().length, 0, 'rows'); });
T('a student who is not enrolled is listed as failed, others still queue', () => { const t = build(), r = t.c.queueAcceptanceEmails(t.ids); eq(r.queued.length, 2, 'queued'); eq(r.failed.length, 1, 'failed'); eq(r.failed[0].applicantId, t.ids[2], 'who'); });
T('queueing twice does not duplicate', () => { const t = build(); t.c.queueAcceptanceEmails(t.ids.slice(0, 1)); const r = t.c.queueAcceptanceEmails(t.ids.slice(0, 1)); eq(r.queued.length, 0, 'queued'); eq(r.skipped.length, 1, 'skipped'); eq(t.Q.all().length, 1, 'rows'); });
T('someone already sent is skipped', () => { const t = build(); t.c.sendAcceptanceEmail(t.ids[0], 'ACC-00000001'); const r = t.c.queueAcceptanceEmails(t.ids.slice(0, 1)); eq(r.queued.length, 0, 'queued'); eq(r.skipped.length, 1, 'skipped'); });
T('the worker sends each once and marks them sent', () => { const t = build(); t.c.queueAcceptanceEmails(t.ids.slice(0, 2)); worker(t); eq(t.sent.length, 2, 'sent'); t.Q.all().forEach(r => eq(r.Status, 'SENT', 'status')); eq(t.E.all().length, 2, 'log'); });
T('a student sent by hand after queueing is skipped by the worker', () => { const t = build(); t.c.queueAcceptanceEmails(t.ids.slice(0, 1)); t.c.sendAcceptanceEmail(t.ids[0], 'ACC-00000001'); worker(t); eq(t.sent.length, 1, 'sent'); eq(t.Q.all()[0].Status, 'SKIPPED', 'status'); });
T('a seat released after queueing is skipped by the worker', () => { const t = build(); t.c.queueAcceptanceEmails(t.ids.slice(0, 1)); t.set(1, 'Final Decision', 'WITHDRAWN'); worker(t); eq(t.sent.length, 0, 'sent'); eq(t.Q.all()[0].Status, 'SKIPPED', 'status'); });
