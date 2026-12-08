// Maintenance/Email Delivery follow-ups: paused emails stay recoverable, unreadable settings fail safe, saving is
// retry-safe with one audit row per change. usage: node test_pausefix.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 400)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const LOG_H = ['Email ID', 'Applicant ID', 'Email Type', 'Template ID', 'Recipient Email', 'Subject', 'Status', 'Sent At', 'Sent By', 'Error Message', 'Delivery Key', 'Delivery Hash'];

function world(settings = {}, opts = {}) {
  const w = makeWorld(SRC), c = w.ctx, s = seed(w, { groupSize: 1, applicants: 3, results: 0, audit: 2, sims: 0 });
  const S = Object.assign({}, settings);
  c.getSettingsMap_ = () => { if (opts.broken) throw new Error('Settings could not be read'); return S; };
  c.setSettingValues_ = o => Object.assign(S, o);
  const users = c.getUsers_; c.getUsers_ = () => users().concat([{ email: 'super@test.org', role: 'SUPER_ADMIN', active: 'YES' }]);
  const sent = []; c.GmailApp = { sendEmail: (...a) => sent.push(a) };
  return { w, c, s, S, sent, ss: c.SpreadsheetApp.getActiveSpreadsheet() };
}
const err = f => { try { f(); return ''; } catch (e) { return e.message; } };

// 1. Paused emails stay recoverable.
T('an email attempt stopped by a pause does not block the same email later, and nothing is sent', () => {
  const t = world({}); const log = t.w.mk('Email Log', LOG_H), key = JSON.stringify(['INTERVIEW', 'DD27-00001', 'R1']);
  const a = t.c.createEmailAttempt_(log, 'DD27-00001', 'INTERVIEW', 'TPL', 'a1@t.org', 'Subj', 'admin@test.org', key);
  t.S.EMAIL_DELIVERY = 'PAUSED';
  if (!/paused/i.test(err(() => t.c.deliverEmailAttempt_(log, a, 'a1@t.org', 'Subj', 'Body', { htmlBody: 'B', name: 'N' })))) throw new Error('not refused');
  eq(t.sent.length, 0, 'sent while paused');
  t.S.EMAIL_DELIVERY = 'ON';
  const m = err(() => { const b = t.c.createEmailAttempt_(log, 'DD27-00001', 'INTERVIEW', 'TPL', 'a1@t.org', 'Subj', 'admin@test.org', key); t.c.deliverEmailAttempt_(log, b, 'a1@t.org', 'Subj', 'Body', { htmlBody: 'B', name: 'N' }); });
  if (m) throw new Error('later send blocked: ' + m); eq(t.sent.length, 1, 'sent after resume');
});
T('the stopped attempt is recorded as not sent and cleared, so it is not listed as a stuck email', () => {
  const t = world({}); const log = t.w.mk('Email Log', LOG_H);
  const a = t.c.createEmailAttempt_(log, 'DD27-00001', 'INTERVIEW', 'TPL', 'a1@t.org', 'Subj', 'admin@test.org', '["INTERVIEW","DD27-00001","R2"]');
  t.S.MAINTENANCE_MODE = 'ON'; err(() => t.c.deliverEmailAttempt_(log, a, 'a1@t.org', 'S', 'B', {}));
  const row = log.all().find(r => r['Email ID'] === a.emailId);
  if (!row['Reconciled At']) throw new Error('not cleared'); if (!/paused/i.test(row['Error Message'] + ' ' + row['Reconciliation Note'])) throw new Error('reason missing');
});
T('a queued email stopped by a pause during a worker run goes back to the queue without using up an attempt', () => {
  const t = world({}); const q = t.c.ensureEmailQueueSchema_(t.ss);
  t.c.appendEmailQueueRecords_(q, [{ 'Queue ID': 'Q1', 'Applicant ID': 'DD27-00001', 'Email Type': 'ENTRY_EXAM', 'Exam Group ID': 'EG-1', Status: 'QUEUED', Attempts: 0, 'Requested By': 'admin@test.org' }]);
  t.c.buildEntryExamEmailContext_ = () => ({});
  t.c.sendEntryExamInvitationUnlocked_ = () => { t.S.EMAIL_DELIVERY = 'PAUSED'; t.c.assertEmailDeliveryAllowed_(); };
  t.c.processEmailQueueWorker_();
  const r = q.all().find(x => x['Queue ID'] === 'Q1'); eq(r.Status, 'QUEUED', 'status'); eq(Number(r.Attempts), 0, 'attempts'); eq(t.sent.length, 0, 'sent');
});

// 2. Settings read failures fail safe.
T('unreadable Settings: Admins and Reviewers see the maintenance message, Super Admins keep access', () => {
  const t = world({}, { broken: true });
  ['admin@test.org', 'rev@test.org'].forEach(u => { t.c.__user = u; if (!/maintenance/i.test(err(() => t.c.getCurrentUserRecord_()))) throw new Error(u + ' let in'); });
  t.c.__user = 'super@test.org'; eq(t.c.getCurrentUserRecord_().role, 'SUPER_ADMIN', 'super admin');
});
T('unreadable Settings: email stays paused and the queue worker waits', () => {
  const t = world({}, { broken: true }); if (!err(() => t.c.assertEmailDeliveryAllowed_())) throw new Error('email allowed');
  let read = 0; t.c.getQueuedEmailQueueRows_ = () => { read++; return [1]; }; t.c.processEmailQueueWorker_(); eq(read, 0, 'queue reads');
});
T('unrecognised values fail safe; blank values keep the defaults (maintenance off, email on)', () => {
  let t = world({ MAINTENANCE_MODE: 'YES?', EMAIL_DELIVERY: 'maybe' }); eq(t.c.isMaintenanceMode_(), true, 'odd maintenance'); eq(t.c.isEmailDeliveryPaused_(), true, 'odd email');
  t = world({ MAINTENANCE_MODE: ' off ', EMAIL_DELIVERY: 'on' }); eq(t.c.isMaintenanceMode_(), false, 'off'); eq(t.c.isEmailDeliveryPaused_(), false, 'on');
  t = world({}); eq(t.c.isMaintenanceMode_(), false, 'blank maintenance'); eq(t.c.isEmailDeliveryPaused_(), false, 'blank email');
});

// 3. Saving is retry-safe.
const audits = t => t.s.L.all().filter(r => r.Action === 'SYSTEM_MODE_CHANGED');
T('saving the same values twice (a retry) writes one audit row', () => {
  const t = world({}); t.c.__user = 'super@test.org';
  t.c.saveSystemModeSettings({ maintenanceMode: 'ON', emailDelivery: 'PAUSED' }); t.c.saveSystemModeSettings({ maintenanceMode: 'ON', emailDelivery: 'PAUSED' });
  eq(audits(t).length, 1, 'audit rows');
});
T('settings saved but the audit write failed: the retry adds the missing audit row once', () => {
  const t = world({}); t.c.__user = 'super@test.org'; const real = t.c.appendAuditLog_; let fail = true;
  t.c.appendAuditLog_ = (...a) => { if (fail && a[3] === 'SYSTEM_MODE_CHANGED') { fail = false; throw new Error('SIMULATED'); } return real(...a); };
  err(() => t.c.saveSystemModeSettings({ maintenanceMode: 'ON', emailDelivery: 'ON' })); eq(t.S.MAINTENANCE_MODE, 'ON', 'saved');
  t.c.saveSystemModeSettings({ maintenanceMode: 'ON', emailDelivery: 'ON' }); t.c.saveSystemModeSettings({ maintenanceMode: 'ON', emailDelivery: 'ON' });
  eq(audits(t).length, 1, 'audit rows');
});
T('each real change gets its own audit row with the previous and new values', () => {
  const t = world({}); t.c.__user = 'super@test.org';
  t.c.saveSystemModeSettings({ maintenanceMode: 'ON', emailDelivery: 'ON' }); t.c.saveSystemModeSettings({ maintenanceMode: 'OFF', emailDelivery: 'ON' });
  const a = audits(t); eq(a.length, 2, 'audit rows'); eq(JSON.parse(a[1]['Previous Value']).maintenanceMode, 'ON', 'previous'); eq(JSON.parse(a[1]['New Value']).maintenanceMode, 'OFF', 'new');
});
T('saving takes the script lock and refuses when it is busy, writing nothing', () => {
  const t = world({}); t.c.__user = 'super@test.org'; t.c.LockService = { getScriptLock: () => ({ tryLock: () => false, releaseLock() {}, hasLock: () => false }) };
  if (!err(() => t.c.saveSystemModeSettings({ maintenanceMode: 'ON', emailDelivery: 'ON' }))) throw new Error('not refused'); eq(t.S.MAINTENANCE_MODE, undefined, 'written'); eq(audits(t).length, 0, 'audit rows');
});
