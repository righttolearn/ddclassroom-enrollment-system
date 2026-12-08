// EX-1 through the real sendEntryExamInvitationUnlocked_. usage: node test_reinvite.js <project>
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
  const go = () => c.sendEntryExamInvitationUnlocked_(ctx, 'DD27-00001', false, 'admin@test.org');
  const clear = () => { for (const h of ['Exam Invitation Sent At', 'Exam Invitation Group']) s.A.rows[1][s.A.h(h)] = ''; };
  clear(); return Object.assign(w, s, { LOG: L, sent, go, clear }); }
const T = (n, f) => { try { console.log('PASS', n, f() || ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 105)); } };
T('first invitation sends', () => { const w = build(); w.go(); if (w.sent.length !== 1) throw new Error('sent ' + w.sent.length); });
T('date changed: re-invite sends the new date', () => { const w = build(); w.go(); w.clear(); w.G.rows[1][w.G.h('Exam Date')] = '2026-11-09'; w.go(); if (w.sent.length !== 2 || !/11-09/.test(w.sent[1].body)) throw new Error('sent ' + w.sent.length); });
T('corrected access email: re-invite goes to the new address', () => { const w = build(); w.go(); w.clear(); w.A.rows[1][w.A.h('Exam Access Email')] = 'fixed@t.org'; w.go(); if (w.sent.length !== 2 || w.sent[1].to !== 'fixed@t.org') throw new Error('sent ' + JSON.stringify(w.sent)); });
T('exact retry after a lost update never sends twice', () => { const w = build(); w.go(); w.clear(); const r = w.go(); if (w.sent.length !== 1) throw new Error('duplicate sent'); if (!r.success) throw new Error('no success'); });
T('applicant ends up marked invited after a re-invite', () => { const w = build(); w.go(); w.clear(); w.G.rows[1][w.G.h('Exam Date')] = '2026-11-09'; w.go(); if (!w.A.obj(2)['Exam Invitation Sent At']) throw new Error('not marked'); });
T('existing receipts with the old key format do not block', () => { const w = build(); w.go(); const h = w.LOG.h('Delivery Key'); w.LOG.rows[1][h] = JSON.stringify(['ENTRY_EXAM', 'EG-1', 'INITIAL']); w.LOG.rows[1][w.LOG.h('Delivery Hash')] = ''; w.LOG.rows[1][w.LOG.h('Status')] = 'FAILED'; w.clear(); w.go(); if (w.sent.length !== 2) throw new Error('sent ' + w.sent.length); });
