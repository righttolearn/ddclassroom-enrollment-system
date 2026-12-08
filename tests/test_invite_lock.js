// Entry Exam invitations are refused once the group's exam is closed (Manual Review) or finalized (Completed).
// usage: node test_invite_lock.js <project>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 220)); } };
const ok = (v, m) => { if (!v) throw new Error(m); };
const err = f => { try { f(); return ''; } catch (e) { return e.message; } };
function build(status) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 2, applicants: 4, results: 1, audit: 1, sims: 1 }), c = w.ctx, SH = w.K('SHEETS');
  c.Utilities.computeDigest = (a, t) => [...crypto.createHash('sha256').update(String(t)).digest()].map(b => b > 127 ? b - 256 : b);
  const L = w.mk(SH.EMAIL_LOG, ['Email ID', 'Applicant ID', 'Email Type', 'Template ID', 'Recipient Email', 'Subject', 'Sent By', 'Sent At', 'Status', 'Error Message', 'Delivery Key', 'Delivery Hash']);
  const sent = []; c.GmailApp = { sendEmail: (to, sub, body) => sent.push({ to, body }) };
  c.FormApp.openById = () => ({ addPublishedReader() {} }); c.prepareEntryExamIdentityFields_ = () => {}; c.buildApplicantPrefilledQuizUrl_ = () => 'url';
  c.formatEntryExamDate_ = v => v; c.formatEntryExamTime_ = v => v; c.formatEntryExamInTimeZone_ = v => v; c.formatEntryExamSolarHijriDate_ = v => v; c.formatEntryExamSolarHijriDateDari_ = v => v; c.formatAdmissionsGradeDari_ = v => v; c.selectionFenceApplicants_ = () => {};
  c.renderBilingualEmailTemplate_ = (t, v) => ({ subject: 'Invite', htmlBody: '<p>x</p>', plainBody: 'x' });
  s.G.rows[1][s.G.h('Meet Link')] = 'https://meet'; s.G.rows[1][s.G.h('Quiz Form ID')] = 'F1'; s.G.rows[1][s.G.h('Quiz Status')] = status;
  for (const h of ['Exam Invitation Sent At', 'Exam Invitation Group']) s.A.rows[1][s.A.h(h)] = '';
  const ctx = { ss: w.ss, applicantsSheet: s.A, groupsSheet: s.G, emailLogSheet: L, auditSheet: s.L, template: { templateId: 'TPL-ENTRY-EXAM' }, systemName: 'DD' };
  return { c, s, sent, send: () => c.sendEntryExamInvitationUnlocked_(ctx, 'DD27-00001', false, 'admin@test.org') };
}
for (const status of ['MANUAL_REVIEW', 'COMPLETED']) {
  T(`no invitation is sent once the exam is ${status}`, () => {
    const b = build(status); ok(/exam is closed/i.test(err(b.send)), 'not refused'); ok(b.sent.length === 0, 'email sent');
  });
  T(`queued (bulk / group) invitations are refused once the exam is ${status}`, () => {
    const b = build(status); b.c.getRemainingEmailQuotaSafe_ = () => 100;
    if (!b.s.sheets) {} const r = b.c.queueEntryExamInvitationsUnlocked_(b.c.SpreadsheetApp.getActiveSpreadsheet(), ['DD27-00001'], 'admin@test.org', '');
    ok(r.queued.length === 0 && r.failed.some(f => /exam is closed/i.test(f.message || f.error || JSON.stringify(f))), 'not refused: ' + JSON.stringify(r).slice(0, 200));
  });
}
for (const status of ['CLOSED', 'OPEN']) {
  T(`invitations still send before and during the exam (${status})`, () => { const b = build(status); b.send(); ok(b.sent.length === 1, 'not sent'); });
}
T('the Send Invite / Resend button is disabled once the exam is closed or finalized', () => {
  const h = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
  ok(/const examClosed = \['MANUAL_REVIEW', 'COMPLETED'\]\.includes\(String\(applicantGroup && applicantGroup\.quizStatus \|\| ''\)\.toUpperCase\(\)\);/.test(h), 'closed check');
  ok(/emailButton\.disabled = examClosed \|\|/.test(h), 'button disabled');
});
T('Send Selected Invitations is disabled unless every selected applicant has an open exam group', () => {
  const h = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
  ok(/<button class="success-button" id="sendSelectedExamInvitationsButton" onclick="sendSelectedExamInvitations\(\)" disabled/.test(h), 'button id, disabled by default');
  ok(/sendButton\.disabled = !selectedApplicants\.length \|\| ungroupedForSend \|\| closedForSend;/.test(h), 'disable rule');
});
