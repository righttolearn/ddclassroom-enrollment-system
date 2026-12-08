// Notifications: cleared by Reset Test Data, the reviewer is told when an Admin returns a case, and read
// notifications older than 7 days are removed by the daily run. usage: node test_notifications.js <project>
const fs = require('fs'), path = require('path'), vm = require('vm');
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 220)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a).slice(0, 300)}, expected ${JSON.stringify(b).slice(0, 300)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const H = ['Notification ID', 'Recipient', 'Type', 'Message', 'Created At', 'Read At', 'Created By', 'Email Status'];
const DAY = 86400000;

T('Reset Test Data clears notifications with the other test data', () => {
  const w = makeWorld(SRC); ok(w.ctx.getAdmissionsDataCleanupSheetNames_().includes(w.K('SHEETS').NOTIFICATIONS), 'Notifications not in the reset list');
});
T('the assigned reviewer gets a notification when a case is returned to them, with the Admin note', () => {
  const w = makeWorld(SRC), c = w.ctx, SH = w.K('SHEETS');
  const A = w.mk(SH.APPLICANTS, ['Applicant ID', 'Assigned Reviewer']); A.rows.push(['DD27-00012', 'Rev@Test.org']);
  const N = w.mk(SH.NOTIFICATIONS, H);
  c.notifyAssignedReviewerOfReturn_('DD27-00012', 'Please check the grade again.', 'admin@test.org');
  eq(N.all().map(r => [r.Recipient, r.Type, r.Message, r['Created By']]), [['rev@test.org', 'RETURNED', 'An Admin returned DD27-00012 to you: Please check the grade again.', 'admin@test.org']], 'row');
});
T('no reviewer assigned, or any error: nothing is written and the Admin action is never stopped', () => {
  const w = makeWorld(SRC), c = w.ctx, SH = w.K('SHEETS');
  const A = w.mk(SH.APPLICANTS, ['Applicant ID', 'Assigned Reviewer']); A.rows.push(['DD27-00013', '']); const N = w.mk(SH.NOTIFICATIONS, H);
  c.notifyAssignedReviewerOfReturn_('DD27-00013', 'x', 'a@t.org'); c.notifyAssignedReviewerOfReturn_('NOPE', 'x', 'a@t.org'); eq(N.all().length, 0, 'rows');
});
T('returning a Needs Review case and reversing either Ineligible notify the reviewer; other Admin decisions do not', () => {
  const calls = [];
  const ctx = { console, globalThis: null, normalizeUpper_: v => String(v || '').trim().toUpperCase(), notifyAdmins_: () => {}, getCurrentUserRecord_: () => ({ email: 'admin@test.org', fullName: 'Ada' }),
    notifyAssignedReviewerOfReturn_: (id, note, actor) => calls.push([id, note, actor]) };
  ['resolveAdminNeedsReview', 'reverseGibbonIneligible', 'reversePreApplicationIneligible', 'escalateGibbonApplicationToAdmin', 'savePreApplicationReview', 'openEntryExamQuiz', 'closeEntryExamQuiz', 'finalizeEntryExamResults', 'startReviewerInterviewGroup']
    .forEach(n => { ctx[n] = () => ({ success: true }); });
  ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, '99_AdminAlerts.gs'), 'utf8'), ctx);
  ctx.resolveAdminNeedsReview('DD27-1', 'RETURN_TO_REVIEWER', 'note 1'); ctx.resolveAdminNeedsReview('DD27-2', 'APPROVE_PRE_APPLICATION', 'note 2');
  ctx.reverseGibbonIneligible('DD27-3', 'note 3'); ctx.reversePreApplicationIneligible('DD27-4', 'note 4');
  eq(calls, [['DD27-1', 'note 1', 'admin@test.org'], ['DD27-3', 'note 3', 'admin@test.org'], ['DD27-4', 'note 4', 'admin@test.org']], 'notified');
});
T('read notifications older than 7 days are removed; unread and recent ones stay', () => {
  const w = makeWorld(SRC), c = w.ctx, N = w.mk(w.K('SHEETS').NOTIFICATIONS, H), now = Date.now();
  N.rows.push(['n1', 'a@t.org', 'X', 'old read', new Date(now - 20 * DAY), new Date(now - 8 * DAY), '', ''],
    ['n2', 'a@t.org', 'X', 'recent read', new Date(now - 20 * DAY), new Date(now - 2 * DAY), '', ''],
    ['n3', 'a@t.org', 'X', 'old unread', new Date(now - 30 * DAY), '', '', ''],
    ['n4', 'b@t.org', 'X', 'old read 2', new Date(now - 40 * DAY), new Date(now - 30 * DAY), '', '']);
  eq(c.pruneReadNotifications_(), 2, 'removed'); eq(N.all().map(r => r['Notification ID']).filter(Boolean), ['n2', 'n3'], 'kept (freed rows are blank, which Sheets treats as empty)');
  eq(c.notificationSummary_('a@t.org').items.map(i => i.message), ['old unread', 'recent read'], 'the bell still shows the kept ones');
});
T('the daily backup run also removes old read notifications', () => {
  ok(/pruneReadNotifications_\(\)/.test(fs.readFileSync(path.join(SRC, '09_Settings_FieldMap.gs'), 'utf8').match(/function runScheduledBackup_\(\)[\s\S]*?\n\}/)[0]), 'not called by the daily run');
  ok(/const NOTIFICATION_READ_KEEP_DAYS = 7;/.test(fs.readFileSync(path.join(SRC, '00_Config.gs'), 'utf8')), '7 days');
});
