// Assignment email and Reviewer notifications through the real functions. usage: node test_notify.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const HEAD = ['Notification ID', 'Recipient', 'Type', 'Message', 'Created At', 'Read At', 'Created By', 'Email Status'];
function build() {
  const w = makeWorld(SRC); seed(w, { groupSize: 0, applicants: 1, results: 0, audit: 1, sims: 0 }); const c = w.ctx;
  const rows = [HEAD.slice()], mails = [];
  const sheet = { getLastRow: () => rows.length, appendRow: r => rows.push(r),
    getRange: (r, col, n, cols) => ({ getValues: () => rows.slice(r - 1, r - 1 + n).map(x => x.slice(col - 1, col - 1 + cols)), setValue: v => { rows[r - 1][col - 1] = v; }, setValues: v => v.forEach((x, i) => x.forEach((y, j) => { rows[r - 1 + i][col - 1 + j] = y; })) }) };
  c.ensureSheetWithHeaders_ = () => sheet;
  c.getSheetHeaderMap_ = () => ({ headers: HEAD, map: {} });
  c.requireHeaderIndex_ = (h, n) => HEAD.indexOf(n);
  c.GmailApp = { sendEmail: (to, subject) => mails.push([to, subject]) };
  c.ScriptApp.getService = () => ({ getUrl: () => 'https://app' });
  c.requireRole_ = () => ({ email: 'rev@test.org', role: 'REVIEWER' });
  c.SpreadsheetApp.getActiveSpreadsheet().getSheetByName = () => sheet;
  return { c, rows, mails };
}
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
T('one summary email and one row per assignment', () => { const t = build(); t.c.notifyReviewerOfAssignment_('Rev@test.org', 300, 'a@test.org'); eq(t.mails.length, 1, 'mails'); eq(t.rows.length, 2, 'rows'); eq(t.rows[1][1], 'rev@test.org', 'recipient'); eq(/300 new applications/.test(t.mails[0][1]), true, 'subject'); });
T('nothing assigned sends nothing', () => { const t = build(); t.c.notifyReviewerOfAssignment_('rev@test.org', 0, 'a'); eq(t.mails.length, 0, 'mails'); eq(t.rows.length, 1, 'rows'); });
T('a failed email is recorded and the bell still gets it', () => { const t = build(); t.c.GmailApp.sendEmail = () => { throw new Error('quota'); }; t.c.notifyReviewerOfAssignment_('rev@test.org', 2, 'a'); eq(/^FAILED: quota/.test(t.rows[1][7]), true, 'status'); });
T('a broken notification sheet never fails the assignment', () => { const t = build(); t.c.ensureSheetWithHeaders_ = () => { throw new Error('no'); }; t.c.notifyReviewerOfAssignment_('rev@test.org', 2, 'a'); const r = { assigned: 3 }; eq(t.c.notifyAfterAssignment_(r, 'rev@test.org', 'a'), r, 'result'); });
T('a Reviewer sees only their own, newest first', () => { const t = build(); t.c.notifyReviewerOfAssignment_('rev@test.org', 1, 'a'); t.c.notifyReviewerOfAssignment_('other@test.org', 5, 'a'); t.c.notifyReviewerOfAssignment_('rev@test.org', 2, 'a'); const d = t.c.getReviewerNotifications(); eq(d.unread, 2, 'unread'); eq(d.items.length, 2, 'items'); eq(/^2 new/.test(d.items[0].message), true, 'order'); });
T('marking read clears only their own', () => { const t = build(); t.c.notifyReviewerOfAssignment_('rev@test.org', 1, 'a'); t.c.notifyReviewerOfAssignment_('other@test.org', 5, 'a'); eq(t.c.markReviewerNotificationsRead().marked, 1, 'marked'); eq(t.c.getReviewerNotifications().unread, 0, 'unread'); eq(!t.rows[2][5], true, 'other untouched'); });
const admins = t => { t.c.getUsers_ = () => [{ email:'a1@test.org', role:'ADMIN', active:'YES' }, { email:'a2@test.org', role:'SUPER_ADMIN', active:'YES' }, { email:'old@test.org', role:'ADMIN', active:'NO' }, { email:'rev@test.org', role:'REVIEWER', active:'YES' }]; t.rows.splice(1); t.c.getRange = null; };
T('an admin alert reaches every active admin except the one who acted', () => { const t = build(); admins(t); const sheet = t.c.ensureSheetWithHeaders_(); sheet.getRange = (r, col, n, cols) => ({ setValues: v => v.forEach(x => t.rows.push(x)), getValues: () => t.rows.slice(r - 1, r - 1 + n).map(x => x.slice(col - 1, col - 1 + cols)), setValue: v => { t.rows[r - 1][col - 1] = v; } }); t.c.notifyAdmins_('X opened Entry Exam group EG-1.', 'a1@test.org'); eq(t.rows.length, 2, 'rows'); eq(t.rows[1][1], 'a2@test.org', 'recipient'); });
T('the exam, interview and escalation actions are wrapped with the alert', () => { const t = build(); ['escalateGibbonApplicationToAdmin', 'openEntryExamQuiz', 'closeEntryExamQuiz', 'finalizeEntryExamResults', 'startReviewerInterviewGroup'].forEach(n => eq(/notifyAdmins_/.test(String(t.c[n])), true, n)); });
T('a failed action sends no alert', () => { const w = require('./harness').makeWorld(SRC); let sent = 0; w.ctx.notifyAdmins_ = () => { sent++; }; let threw = false; try { w.ctx.openEntryExamQuiz('NOPE'); } catch (_) { threw = true; } eq(threw, true, 'threw'); eq(sent, 0, 'sent'); });
T('Needs Further Review alerts admins, other decisions do not', () => { const w = require('./harness').makeWorld(SRC); const sent = []; w.ctx.notifyAdmins_ = m => sent.push(m); const ev = w.K('ADMIN_ALERT_EVENTS').find(e => e[0] === 'savePreApplicationReview'); eq(/Needs Further Review/.test(ev[1]('R', ['DD27-1', 'NEEDS_REVIEW'])), true, 'needs'); eq(ev[1]('R', ['DD27-1', 'APPROVED']), '', 'approved'); });
