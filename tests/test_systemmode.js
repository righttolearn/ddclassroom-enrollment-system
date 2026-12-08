// Maintenance Mode and Email Delivery: one central check each, no bypass. usage: node test_systemmode.js <project>
const fs = require('fs'), path = require('path');
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 900)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const src = require('./harness').projectSource(SRC);
const publics = [...src.matchAll(/^function ([A-Za-z0-9]+)\s*\(/gm)].map(m => m[1]).filter(n => !['doGet', 'authorizeAdmissionsSystem', 'onEdit', 'onPreApplicationSubmit'].includes(n));
const MAINT = /maintenance/i;

function world(settings = {}) {
  const w = makeWorld(SRC), c = w.ctx; seed(w, { groupSize: 0, applicants: 3, results: 0, audit: 2, sims: 0 });
  const S = Object.assign({}, settings); c.getSettingsMap_ = () => S;
  c.setSettingValues_ = o => Object.assign(S, o); c.setSettingValue_ = (k, v) => { S[k] = v; };
  const users = c.getUsers_; c.getUsers_ = () => users().concat([{ email: 'super@test.org', role: 'SUPER_ADMIN', active: 'YES', fullName: 'S' }]);
  const sent = []; c.GmailApp = { sendEmail: (...a) => sent.push(a) }; c.MailApp = { sendEmail: (...a) => sent.push(a), getRemainingDailyQuota: () => 100 };
  c.ScriptApp.getService = () => ({ getUrl: () => 'https://app' });
  const pages = []; const out = h => { const o = { html: h, setTitle: () => o, addMetaTag: () => o }; pages.push(o); return o; };
  c.HtmlService = { createHtmlOutput: h => out(String(h)), createHtmlOutputFromFile: f => out('FILE:' + f), createTemplateFromFile: f => ({ evaluate: () => out('FILE:' + f) }) };
  return { w, c, S, sent, pages };
}
const call = (t, user, name, args) => { t.c.__user = user; t.w.reset(); try { t.c[name](...args); return { msg: '', writes: t.w.C.writes }; } catch (e) { return { msg: e.message, writes: t.w.C.writes }; } };
const ARGS = ['DD27-00001', { applicantId: 'DD27-00001', groupId: 'X', grade: 'Grade 7' }, 'Grade 7', true];

T('every place that sends email goes through the central email check', () => {
  const starts = [...src.matchAll(/^function ([A-Za-z0-9_]+)\s*\(/gm)].map(m => [m[1], m.index]);
  const body = n => { const k = starts.findIndex(s => s[0] === n); return src.slice(starts[k][1], (starts[k + 1] || [0, src.length])[1]); };
  const senders = starts.map(s => s[0]).filter(n => /\b(GmailApp|MailApp)\.send\w*\(|\.createDraft\(/.test(body(n)));
  const ungated = senders.filter(n => n !== 'deliverEmailAttempt_' && !/assertEmailDeliveryAllowed_\(/.test(body(n)));
  if (!/assertEmailDeliveryAllowed_\(/.test(body('createEmailAttempt_'))) ungated.push('createEmailAttempt_ (opens every durable send)');
  if (!/assertEmailDeliveryAllowed_\(/.test(body('deliverEmailAttempt_'))) ungated.push('deliverEmailAttempt_');
  if (ungated.length) throw new Error('not gated: ' + ungated.join(', '));
  return 'send sites: ' + senders.join(', ');
});
for (const [label, user] of [['an Admin', 'admin@test.org'], ['a Reviewer', 'rev@test.org']]) {
  T(`maintenance on: ${label} is stopped by every public function with the maintenance message and nothing is written`, () => {
    const bad = []; publics.forEach(n => { const t = world({ MAINTENANCE_MODE: 'ON' }); const r = call(t, user, n, /EntryExam|EntryExamScores|EntryExamResults/.test(n) ? ['EG-1'] : ARGS); if (!MAINT.test(r.msg) || r.writes || t.sent.length) bad.push(`${n} writes=${r.writes} sent=${t.sent.length} msg=${r.msg.slice(0, 70)}`); });
    if (bad.length) throw new Error(bad.length + ' not stopped:\n    ' + bad.join('\n    '));
    return publics.length + ' functions';
  });
}
T('maintenance on: a Super Admin keeps access (no function refuses with the maintenance message)', () => {
  const bad = []; publics.forEach(n => { const t = world({ MAINTENANCE_MODE: 'ON' }); const r = call(t, 'super@test.org', n, ARGS); if (MAINT.test(r.msg) && !/email/i.test(r.msg)) bad.push(n + ': ' + r.msg.slice(0, 70)); });
  if (bad.length) throw new Error(bad.join('\n    '));
});
T('maintenance on: the page shows the maintenance message to Admins and Reviewers, Super Admins get the app', () => {
  ['admin@test.org', 'rev@test.org'].forEach(u => { const t = world({ MAINTENANCE_MODE: 'ON' }); t.c.__user = u; t.c.doGet(); if (!MAINT.test(t.pages.slice(-1)[0].html)) throw new Error(u + ' got ' + t.pages.slice(-1)[0].html.slice(0, 60)); });
  const t = world({ MAINTENANCE_MODE: 'ON' }); t.c.__user = 'super@test.org'; t.c.doGet(); eq(t.pages.slice(-1)[0].html, 'FILE:Index', 'super admin page');
});
T('maintenance off: Admins are not affected', () => {
  const t = world({ MAINTENANCE_MODE: 'OFF' }); t.c.__user = 'admin@test.org'; t.c.doGet(); eq(t.pages.slice(-1)[0].html, 'FILE:Index', 'admin page');
  eq(MAINT.test(call(t, 'admin@test.org', 'getAdminDashboardData', []).msg), false, 'maintenance message');
});

for (const [label, settings] of [['email paused', { EMAIL_DELIVERY: 'PAUSED' }], ['maintenance on', { MAINTENANCE_MODE: 'ON' }]]) {
  T(`${label}: no public function sends an email, even for a Super Admin`, () => {
    const bad = []; publics.forEach(n => { const t = world(settings); call(t, 'super@test.org', n, ARGS); if (t.sent.length) bad.push(n); });
    if (bad.length) throw new Error('sent by: ' + bad.join(', '));
  });
  T(`${label}: an email attempt is refused before anything is written`, () => {
    const t = world(settings); t.w.reset(); let m = ''; try { t.c.createEmailAttempt_(t.c.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Audit Log'), 'DD27-00001', 'X', 'T', 'a@t.org', 's', 'admin@test.org', '["k"]'); } catch (e) { m = e.message; }
    if (!/paused/i.test(m)) throw new Error('not refused: ' + m); eq(t.w.C.writes, 0, 'writes');
  });
  T(`${label}: the queue worker keeps every queued email and does not reschedule itself`, () => {
    const t = world(settings); let read = 0; t.c.getQueuedEmailQueueRows_ = () => { read++; return [{ applicantId: 'DD27-00001' }]; };
    const r = t.c.processEmailQueueWorker_(); eq(read, 0, 'queue reads'); eq(t.sent.length, 0, 'sent'); eq(t.w.ctx.ScriptApp.__triggers.length, 0, 'triggers'); eq(!!(r && r.paused), true, 'paused result');
  });
  T(`${label}: the reviewer assignment notice is not sent and is recorded as paused`, () => {
    const t = world(settings); let row = null; t.c.ensureSheetWithHeaders_ = () => ({ appendRow: r => { row = r; } });
    t.c.notifyReviewerOfAssignment_('rev@test.org', 2, 'admin@test.org'); eq(t.sent.length, 0, 'sent'); if (!/paused/i.test(String(row && row[7]))) throw new Error('status ' + (row && row[7]));
  });
}
T('email delivery on: the reviewer notice is sent (control)', () => {
  const t = world({}); t.c.ensureSheetWithHeaders_ = () => ({ appendRow: () => {} }); t.c.notifyReviewerOfAssignment_('rev@test.org', 2, 'admin@test.org'); eq(t.sent.length, 1, 'sent');
});

T('maintenance on: form submissions wait for the repair job, which waits until maintenance ends', () => {
  const t = world({ MAINTENANCE_MODE: 'ON' }); let created = 0; t.c.createApplicantFromResponseRow_ = () => { created++; return 'DD27-9'; };
  const sheet = t.c.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Pre-application Responses') || t.w.mk('Pre-application Responses', ['Timestamp']); t.c.onPreApplicationSubmit({ range: { getSheet: () => sheet, getRow: () => 7 } });
  const P = t.c.PropertiesService.getScriptProperties(); if (P.getProperty(t.w.K('SUBMISSION_PENDING_PREFIX') + 7) === null) throw new Error('not kept for repair');
  t.c.processMissedSubmissions_(); eq(created, 0, 'applicants created'); if (P.getProperty(t.w.K('SUBMISSION_PENDING_PREFIX') + 7) === null) throw new Error('pending submission dropped');
});
T('maintenance on: Code of Conduct form responses stay in the form', () => {
  const t = world({ MAINTENANCE_MODE: 'ON' }); let n = 0; t.c.recordCodeOfConductAcceptanceUnlocked_ = () => n++; t.c.readCodeOfConductFormResponse_ = () => ({});
  t.c.onCodeOfConductFormSubmit_({ response: {} }); eq(n, 0, 'recorded');
});

T('only a Super Admin can change the two settings; changes are logged', () => {
  ['admin@test.org', 'rev@test.org', 'stranger@test.org'].forEach(u => { const t = world({}); const r = call(t, u, 'saveSystemModeSettings', [{ maintenanceMode: 'ON', emailDelivery: 'PAUSED' }]); if (!r.msg || t.S.MAINTENANCE_MODE) throw new Error(u + ' changed it'); });
  const t = world({}); t.c.__user = 'super@test.org'; const logged = []; const real = t.c.appendAuditLog_; t.c.appendAuditLog_ = (...a) => { logged.push(a); return real(...a); };
  const r = t.c.saveSystemModeSettings({ maintenanceMode: 'ON', emailDelivery: 'PAUSED' });
  eq(t.S.MAINTENANCE_MODE, 'ON', 'maintenance'); eq(t.S.EMAIL_DELIVERY, 'PAUSED', 'email'); eq(r.maintenanceMode, 'ON', 'returned');
  if (!logged.some(a => a[3] === 'SYSTEM_MODE_CHANGED' && a[2] === 'super@test.org')) throw new Error('not logged');
});
T('bad values are refused', () => {
  const t = world({}); t.c.__user = 'super@test.org'; let m = ''; try { t.c.saveSystemModeSettings({ maintenanceMode: 'MAYBE', emailDelivery: 'ON' }); } catch (e) { m = e.message; } if (!m) throw new Error('accepted');
});
T('turning email back on restarts the queue worker when emails are waiting; ending maintenance restarts the submission repair', () => {
  const t = world({ MAINTENANCE_MODE: 'ON', EMAIL_DELIVERY: 'PAUSED' }); t.c.__user = 'super@test.org';
  t.c.getQueuedEmailQueueRows_ = () => [{ applicantId: 'DD27-00001' }];
  t.c.SpreadsheetApp.getActiveSpreadsheet().insertSheet ? 0 : 0; t.w.mk('Email Queue', ['Queue ID', 'Status']);
  t.c.PropertiesService.getScriptProperties().setProperty(t.w.K('SUBMISSION_PENDING_PREFIX') + 9, '0');
  t.c.saveSystemModeSettings({ maintenanceMode: 'OFF', emailDelivery: 'ON' });
  const h = t.w.ctx.ScriptApp.__triggers.map(x => x.getHandlerFunction());
  if (!h.includes(t.w.K('EMAIL_QUEUE_WORKER_HANDLER'))) throw new Error('queue worker not scheduled: ' + h);
  if (!h.includes(t.w.K('SUBMISSION_REPAIR_HANDLER'))) throw new Error('repair not scheduled: ' + h);
});
T('System Settings shows both settings with safe defaults', () => {
  const t = world({}); t.c.__user = 'super@test.org'; t.c.getAdmissionsConfiguration_ = () => ({}); t.c.getSystemUsersForSettings_ = () => []; t.c.getSystemHealthSummary_ = () => ({}); t.c.getCodeOfConductFileInfo_ = () => ({}); t.c.getAdminEmailTemplatesData = () => ({}); t.c.ensureUsersRoleValidation_ = () => {};
  const d = t.c.getAdminSettingsData(); eq(JSON.stringify(d.systemMode), JSON.stringify({ maintenanceMode: 'OFF', emailDelivery: 'ON' }), 'defaults');
});
