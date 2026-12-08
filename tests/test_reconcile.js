// F-16, EM-4 through the real guard, reconcile tool and invitation send. usage: node test_reconcile.js <project>
const crypto = require('crypto');
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 2, applicants: 4, results: 1, audit: 1, sims: 1 }), c = w.ctx, SH = w.K('SHEETS');
  c.Utilities.computeDigest = (a, t) => [...crypto.createHash('sha256').update(String(t)).digest()].map(b => b > 127 ? b - 256 : b);
  const L = w.mk(SH.EMAIL_LOG, ['Email ID', 'Applicant ID', 'Email Type', 'Template ID', 'Recipient Email', 'Subject', 'Sent By', 'Sent At', 'Status', 'Error Message', 'Delivery Key', 'Delivery Hash']);
  const sent = []; c.GmailApp = { sendEmail: (to, sub, body) => sent.push({ to, body }) };
  c.FormApp.openById = () => ({ addPublishedReader() {} }); c.prepareEntryExamIdentityFields_ = () => {}; c.buildApplicantPrefilledQuizUrl_ = () => 'url';
  c.formatEntryExamDate_ = v => v; c.formatEntryExamTime_ = v => v; c.formatEntryExamInTimeZone_ = v => v; c.formatEntryExamSolarHijriDate_ = v => v; c.formatEntryExamSolarHijriDateDari_ = v => v; c.formatAdmissionsGradeDari_ = v => v; c.selectionFenceApplicants_ = () => {};
  c.renderBilingualEmailTemplate_ = (t, v) => ({ subject: 'Invite', htmlBody: `<p>Exam ${v.examDate}</p>`, plainBody: `Exam ${v.examDate}` });
  s.G.rows[1][s.G.h('Meet Link')] = 'https://meet'; s.G.rows[1][s.G.h('Quiz Form ID')] = 'F1'; s.G.rows[1][s.G.h('Exam Date')] = '2026-11-01'; s.G.rows[1][s.G.h('Quiz Status')] = 'CLOSED'; // invitations go out before the exam
  const ctx = { ss: w.ss, applicantsSheet: s.A, groupsSheet: s.G, emailLogSheet: L, auditSheet: s.L, template: { templateId: 'TPL-ENTRY-EXAM' }, systemName: 'DD' };
  const clear = () => { for (const h of ['Exam Invitation Sent At', 'Exam Invitation Group']) s.A.rows[1][s.A.h(h)] = ''; };
  const add = (status, opts = {}) => { const row = new Array(L.rows[0].length).fill(''); const set = (k, v) => row[L.h(k)] = v; set('Email ID', opts.id || 'EML-00001'); set('Applicant ID', 'DD27-00001'); set('Email Type', opts.type || 'ENTRY_EXAM'); set('Template ID', 'TPL-ENTRY-EXAM'); set('Recipient Email', 'a@t.org'); set('Sent At', opts.at || new Date('2026-01-01T00:00:00Z')); set('Status', status); if (opts.key) set('Delivery Key', opts.key); L.rows.push(row); };
  clear(); return Object.assign(w, s, { LOG: L, sent, add, clear, go: () => c.sendEntryExamInvitationUnlocked_(ctx, 'DD27-00001', false, 'admin@test.org'), list: () => c.getStuckEmailAttempts(), fix: (id, note) => c.reconcileEmailAttempt(id, note) }); }
const NOTE = 'Checked the Sent folder; nothing there.';
const T = (n, f) => { try { console.log('PASS', n, f() || ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 105)); } };
const refuses = (f, re) => { try { f(); } catch (e) { if (re.test(e.message)) return; throw e; } throw new Error('was not refused'); };
T('legacy receipt blocks, then clears and the send works', () => { const w = build(); w.add('SUCCESS'); refuses(w.go, /legacy accepted receipt/); if (w.list().total !== 1) throw new Error('not listed'); w.fix('EML-00001', NOTE); w.go(); if (w.sent.length !== 1) throw new Error('sent ' + w.sent.length); });
T('interrupted send clears and the send works', () => { const w = build(); w.add('SENDING'); refuses(w.go, /must reconcile/); w.fix('EML-00001', NOTE); w.go(); if (w.sent.length !== 1) throw new Error('sent ' + w.sent.length); });
T('a send under 10 minutes old is not listed or clearable', () => { const w = build(); w.add('SENDING', { at: new Date() }); if (w.list().total) throw new Error('listed'); refuses(() => w.fix('EML-00001', NOTE), /does not need review/); });
T('a good tracked receipt cannot be cleared', () => { const w = build(); w.go(); const id = w.LOG.rows[1][w.LOG.h('Email ID')]; if (w.list().total) throw new Error('listed'); refuses(() => w.fix(id, NOTE), /does not need review/); });
T('duplicate protection stays after a clear', () => { const w = build(); w.add('SUCCESS'); w.fix('EML-00001', NOTE); w.go(); w.clear(); w.go(); if (w.sent.length !== 1) throw new Error('sent ' + w.sent.length); });
T('a short note is refused', () => { const w = build(); w.add('SUCCESS'); refuses(() => w.fix('EML-00001', 'ok'), /at least 10/); });
T('audit row written; status and history unchanged', () => { const w = build(); w.add('SENDING'); const before = w.L.rows.length; w.fix('EML-00001', NOTE); const r = w.LOG.rows[1]; if (r[w.LOG.h('Status')] !== 'SENDING') throw new Error('status changed'); if (w.L.rows.length !== before + 1 || !w.L.rows[before].includes('EMAIL_ATTEMPT_RECONCILED')) throw new Error('no audit'); });
T('repeat clear adds no second audit row', () => { const w = build(); w.add('SENDING'); w.fix('EML-00001', NOTE); const n = w.L.rows.length; const r = w.fix('EML-00001', NOTE); if (!r.alreadyReviewed || w.L.rows.length !== n) throw new Error('repeated'); });
T('a formula note is stored as text', () => { const w = build(); w.add('SENDING'); w.fix('EML-00001', '=IMPORTXML("x") checked'); const v = w.LOG.rows[1][w.LOG.h('Reconciliation Note')]; if (/^[=+\-@]/.test(v)) throw new Error(v); });
T('a reviewer cannot clear', () => { const w = build(); w.add('SENDING'); w.ctx.requireRole_ = () => { throw new Error('not authorized'); }; refuses(() => w.fix('EML-00001', NOTE), /not authorized/); refuses(() => w.list(), /not authorized/); if (w.LOG.rows[1][w.LOG.h('Status')] !== 'SENDING') throw new Error('changed'); });
