// N-02: marking notifications read writes once, not once per notification, and touches only the user's unread rows. usage: node test_notifyread.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const HEAD = ['Notification ID', 'Recipient', 'Type', 'Message', 'Created At', 'Read At', 'Created By', 'Email Status'];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };

function build(spec) {
  const w = makeWorld(SRC); seed(w, { groupSize: 0, applicants: 1, results: 0, audit: 1, sims: 0 }); const c = w.ctx;
  const old = new Date('2026-01-01T00:00:00Z');
  const rows = [HEAD.slice()].concat(spec.map((who, i) => ['N-' + i, who.replace('*', ''), 'T', 'm' + i, new Date(), who.endsWith('*') ? old : '', 'x', '']));
  const io = { writes: 0, cells: 0 };
  const sheet = { getLastRow: () => rows.length, getLastColumn: () => HEAD.length,
    getRange: (r, col, n = 1, cols = 1) => ({
      getValues: () => { io.cells += n * cols; return rows.slice(r - 1, r - 1 + n).map(x => x.slice(col - 1, col - 1 + cols)); },
      setValue: v => { io.writes++; rows[r - 1][col - 1] = v; },
      setValues: v => { io.writes++; v.forEach((x, i) => x.forEach((y, j) => { rows[r - 1 + i][col - 1 + j] = y; })); } }) };
  c.getSheetHeaderMap_ = () => ({ headers: HEAD, map: Object.fromEntries(HEAD.map((h, i) => [h, i])) });
  c.requireHeaderIndex_ = (h, n) => HEAD.indexOf(n);
  c.requireRole_ = () => ({ email: 'rev@test.org', role: 'REVIEWER' });
  c.SpreadsheetApp.getActiveSpreadsheet().getSheetByName = () => sheet;
  return { c, rows, io, old };
}
const readAt = (t, i) => t.rows[i + 1][5];

T('20 unread notifications are marked with one write', () => {
  const t = build(Array(20).fill('rev@test.org')); eq(t.c.markReviewerNotificationsRead().marked, 20, 'marked'); eq(t.io.writes, 1, 'writes');
  eq(t.rows.slice(1).every(r => r[5] instanceof Date), true, 'all read');
});
T('other people and already-read rows keep their values', () => {
  const t = build(['rev@test.org', 'other@test.org', 'rev@test.org*', 'REV@test.org', 'other@test.org']);
  eq(t.c.markReviewerNotificationsRead().marked, 2, 'marked');
  eq(readAt(t, 1), '', 'other untouched'); eq(readAt(t, 4), '', 'other untouched 2'); eq(readAt(t, 2), t.old, 'old read date kept');
  eq(readAt(t, 0) instanceof Date && readAt(t, 3) instanceof Date, true, 'own rows read');
});
T('nothing unread writes nothing', () => { const t = build(['rev@test.org*', 'other@test.org']); eq(t.c.markReviewerNotificationsRead().marked, 0, 'marked'); eq(t.io.writes, 0, 'writes'); });
T('only the Recipient and Read At columns are read', () => {
  const t = build(Array(50).fill('other@test.org')); t.c.markReviewerNotificationsRead(); if (t.io.cells > 50 * 2 + 4) throw new Error('read ' + t.io.cells + ' cells');
});
