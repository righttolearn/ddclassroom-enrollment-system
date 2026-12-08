// One-stage pre-test import (15_PreTestImport.gs): last year's Grade 7 waiting list straight to Entry Exam.
// usage: node test_pretest_import.js <project>
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 300)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const err = f => { try { f(); return ''; } catch (e) { return e.message; } };

const MAP_H = ['Field Key', 'Form Question', 'Display Order', 'Show in Review', 'Applicant Field'];
const MAP = [['TIMESTAMP', 'Timestamp', 1, 'YES', 'Submitted At'], ['EMAIL', 'Email Address', 2, 'YES', 'Email'], ['FULL_NAME', 'Your full name:', 3, 'YES', 'Full Name'],
  ['DATE_OF_BIRTH', 'Your date of birth according to your ID:', 4, 'YES', ''], ['GENDER', 'Your gender:', 5, 'YES', ''], ['LAST_GRADE', 'The last grade you completed:', 6, 'YES', ''],
  ['APPLIED_GRADE', 'Which grade are you applying for:', 7, 'YES', 'Applied Grade'], ['PHONE', 'A telephone, Whatsapp, Signal or Viber number where we can reach you:', 8, 'YES', ''],
  ['CURRENT_RESIDENCE', 'Your city, province and country of current residence:', 9, 'YES', ''], ['REFERRAL_SOURCE', 'How did you hear about DD Classroom?', 12, 'YES', '']];
const APP_H = ['Applicant ID', 'Full Name', 'Email', 'Applied Grade', 'Entry Exam Grade', 'Submitted At', 'Source Row', 'Current Stage', 'Pre-Application Decision',
  'Created At', 'Updated At', 'Admissions Cycle', 'Unique Code', 'Assigned Reviewer', 'Review Batch', 'Exam Group', 'Exam Result'];
const AUDIT_H = ['Audit ID', 'Applicant ID', 'User Email', 'Action', 'Previous Value', 'New Value', 'Details', 'Timestamp'];
// The staff list as it is today (their header spellings), plus the three optional columns and the status columns.
const LIST_H = ['Email', 'Full Name', 'Date of Birth', 'Lasst Grade', 'Parents email Address', 'Contact Number', 'Province', 'Last Year Unique Code', 'Notes', 'Match Checked', 'Import Status', 'Import Message', 'New Applicant ID'];

function world(opts = {}) {
  const w = makeWorld(SRC), c = w.ctx, SH = w.K('SHEETS');
  const U = w.mk(SH.USERS, ['User Email', 'Full Name', 'Role', 'Active']);
  U.add({ 'User Email': 'super@test.org', 'Full Name': 'S', Role: 'SUPER_ADMIN', Active: 'YES' });
  U.add({ 'User Email': 'admin@test.org', 'Full Name': 'A', Role: 'ADMIN', Active: 'YES' });
  w.mk(SH.SETTINGS, ['Setting', 'Value', 'Key']);
  const M = w.mk(SH.FORM_FIELD_MAP, MAP_H.slice()); MAP.forEach(r => M.rows.push(r.slice()));
  const A = w.mk(SH.APPLICANTS, APP_H.slice()), L = w.mk(SH.AUDIT_LOG, AUDIT_H.slice());
  w.mk(SH.EMAIL_QUEUE, ['Queue ID', 'Applicant ID', 'Email Type', 'Status']);
  A.add({ 'Applicant ID': 'DD27-00001', 'Full Name': 'This Year', Email: 'taken@gmail.com', 'Current Stage': 'PRE_APPLICATION_REVIEW', 'Unique Code': 'R01ABCDEF' });
  A.add({ 'Applicant ID': 'DD27-00002', 'Full Name': 'Mariam  Ahmadi', Email: 'mariam.new@gmail.com', 'Current Stage': 'PRE_APPLICATION_REVIEW' });
  const QS = w.K('ANSWER_SHEETS');
  const Q = w.mk(QS.QUESTIONS, ['Question Set ID', 'Headers JSON', 'Map JSON', 'Created At']); Q.add({ 'Question Set ID': 'QS-T', 'Headers JSON': JSON.stringify(['Timestamp', 'Phone']), 'Map JSON': JSON.stringify({ TIMESTAMP: 0, PHONE: 1 }) });
  const AN = w.mk(QS.ANSWERS, ['Applicant ID', 'Source Row', 'Question Set ID', 'Answers JSON', 'Original Answers', 'Saved By', 'Saved At', 'Updated At']);
  AN.add({ 'Applicant ID': 'DD27-00001', 'Question Set ID': 'QS-T', 'Answers JSON': JSON.stringify({ 0: '', 1: '0093-70-111-2222' }) });
  c.__user = 'super@test.org';
  const S = opts.ownHeaders ? w.mk('Pre-Test Import', LIST_H.slice()) : (c.setupPreTestImportSheet(), w.sheets['Pre-Test Import']);
  const H = S.rows[0];
  const row = (i, extra = {}) => {
    const base = { Email: `s${i}@gmail.com`, 'Full Name': `Student ${i}`, 'Date of Birth': new Date(2014, 2, 21), 'Last Grade': 'Grade 6', 'Parents Email Address': `p${i}@gmail.com`,
      'Contact Number': '+93 70 000 00' + i, Province: 'Kabul' };
    const rec = Object.assign(base, extra);
    if (opts.ownHeaders) { rec['Lasst Grade'] = rec['Last Grade']; rec['Parents email Address'] = rec['Parents Email Address']; }
    S.rows.push(H.map(h => h in rec ? rec[h] : ''));
  };
  const as = (u, f) => { const prev = c.__user; c.__user = u; try { return f(); } finally { c.__user = prev; } };
  const app = id => A.all().find(r => r['Applicant ID'] === id);
  return { w, c, A, L, S, row, as, app, SH };
}

T('Check reads only, counts ready rows and the rows that give an age', () => {
  const x = world(); x.row(1); x.row(2, { 'Date of Birth': 'Age 12' }); x.row(3, { 'Date of Birth': '' });
  const before = [x.A.rows.length, x.L.rows.length, JSON.stringify(x.S.rows)];
  const r = x.c.checkPreTestImport();
  eq([r.total, r.ready, r.errors, r.ages, r.missingDob], [3, 3, 0, 1, 1], 'counts');
  eq([x.A.rows.length, x.L.rows.length, JSON.stringify(x.S.rows)], before, 'nothing written');
});
T('Check lists each problem and skips blank rows', () => {
  const x = world();
  x.row(1, { 'Full Name': '' }); x.row(2, { Email: 'not-an-email' }); x.row(3, { Email: 'taken@gmail.com' });
  x.row(4); x.row(5, { Email: 's4@gmail.com' }); x.row(6, { 'Parents Email Address': 'bad' });
  x.S.rows.push(x.S.rows[0].map(() => ''));
  const r = x.c.checkPreTestImport(), msg = n => (r.rows.find(i => i.row === n + 1) || {}).message || '';
  eq(r.total, 6, 'blank row skipped');
  ok(/Full name is missing/.test(msg(1)), 'name'); ok(/Email looks wrong/.test(msg(2)), 'email');
  ok(/already belongs to DD27-00001/.test(msg(3)), 'applied again'); ok(/Same email as sheet row 5/.test(msg(5)), 'dup ' + msg(5));
  ok(/Parents email looks wrong/.test(msg(6)), 'parent email');
  eq(r.ready, 1, 'only row 4 ready');
});
T('Import is all or nothing: one bad row stops it, and the sheet shows why', () => {
  const x = world(); x.row(1); x.row(2, { Email: '' });
  const before = [x.A.rows.length, x.L.rows.length];
  ok(/Nothing was imported: 1 row/.test(err(() => x.c.importPreTestStudents())), 'refused');
  eq([x.A.rows.length, x.L.rows.length], before, 'no applicants or history');
  eq(x.S.all().map(s => s['Import Status']), ['', 'ERROR'], 'sheet marks the bad row');
});
T('the template example row is skipped', () => {
  const x = world(); x.row(1, { Email: 'example.student@gmail.com', Notes: 'EXAMPLE ROW - delete before importing' }); x.row(2);
  eq(x.c.checkPreTestImport().total, 1, 'example skipped');
});
T('a column named Unique Code is used as the student code; a code already in use is refused', () => {
  const w = world({ ownHeaders: true }); w.S.rows[0][w.S.rows[0].indexOf('Last Year Unique Code')] = 'Unique Code';
  w.row(1); w.S.rows[1][w.S.rows[0].indexOf('Unique Code')] = 'r05abc111'; w.row(2); w.S.rows[2][w.S.rows[0].indexOf('Unique Code')] = 'R01ABCDEF';
  const r = w.c.checkPreTestImport(); ok(/already used/.test(r.rows[1].message), 'used code refused ' + r.rows[1].message);
  w.S.rows.pop(); w.c.importPreTestStudents(); eq(w.app('DD27-00003')['Unique Code'], 'R05ABC111', 'code kept (normalized)');
});
T('a possible match (same name or same phone) blocks the import until Match Checked is filled in', () => {
  const x = world(); x.row(1, { 'Full Name': 'Ahmadi Mariam' }); x.row(2, { 'Contact Number': '+93 70 111 2222' }); x.row(3);
  const r = x.c.checkPreTestImport(), msg = n => (r.rows.find(i => i.row === n + 1) || {}).message || '';
  eq([r.ready, r.errors, r.matches], [1, 2, 2], 'counts');
  ok(/Possible match: same name as DD27-00002/.test(msg(1)) && /Match Checked/.test(msg(1)), 'name ' + msg(1));
  ok(/Possible match: same phone as DD27-00001/.test(msg(2)), 'phone ' + msg(2));
  eq(msg(3), '', 'no match');
  const before = x.A.rows.length;
  ok(/Nothing was imported: 2 row/.test(err(() => x.c.importPreTestStudents())), 'blocked');
  eq(x.A.rows.length, before, 'nothing imported');
});
T('after staff write OK in Match Checked, the row imports and keeps the match note', () => {
  const x = world(); x.row(1, { 'Full Name': 'Ahmadi Mariam', 'Match Checked': 'OK - different student' }); x.row(2);
  const r = x.c.checkPreTestImport();
  eq([r.ready, r.errors, r.matches], [2, 0, 1], 'counts');
  x.c.importPreTestStudents();
  const imported = x.A.all().filter(a => a['Prior Year'] === '2026');
  eq(imported.length, 2, 'imported');
  ok(/Possible match with this year's application: DD27-00002/.test(imported[0]['Prior Year Details']) && /checked: OK - different student/.test(imported[0]['Prior Year Details']), imported[0]['Prior Year Details']);
});
T('students imported earlier by this tool are not reported as matches', () => {
  const x = world(); x.row(1); x.c.importPreTestStudents(); x.row(2, { 'Full Name': 'Student 1', Email: 'other@gmail.com' });
  const r = x.c.checkPreTestImport(); eq(r.matches, 0, 'own imports ignored');
});
T('the Gibbon application number column is gone from the import sheet', () => {
  const x = world(); ok(!x.S.rows[0].includes('Gibbon Application Number'), 'no column');
});
T('Prepare Import Sheet on a sheet with the staff list headers adds only missing columns', () => {
  const x = world({ ownHeaders: true }); const H = x.S.rows[0]; H.splice(H.indexOf('Match Checked'), 1);
  x.c.setupPreTestImportSheet(); const after = x.S.rows[0];
  ok(!after.includes('Last Grade') && !after.includes('Parents Email Address') && after.includes('Match Checked'), after.join('|'));
});
T('only a Super Admin can check or import', () => {
  const x = world(); x.row(1);
  ok(/not authorized/.test(err(() => x.as('admin@test.org', () => x.c.checkPreTestImport()))), 'check');
  ok(/not authorized/.test(err(() => x.as('admin@test.org', () => x.c.importPreTestStudents()))), 'import');
});
T('Import puts every student at Entry Exam, Grade 7, with a code, history and saved answers, and sends no email', () => {
  const x = world(); x.row(1, { 'Last Year Unique Code': 'R05ABC123' }); x.row(2, { 'Date of Birth': 'Age 12', Notes: 'Sister of s1' });
  const r = x.c.importPreTestStudents();
  eq([r.importedNow, r.imported], [2, 2], 'result');
  const a = x.app('DD27-00003'), b = x.app('DD27-00004');
  const K = ['Current Stage', 'Applied Grade', 'Entry Exam Grade', 'Pre-Application Decision', 'Gibbon Application Status', 'Prior Year', 'Prior Year Stage', 'Exam Group'];
  eq(K.map(k => a[k]), ['ENTRY_EXAM', 'Grade 7', 'Grade 7', 'APPROVED', 'VERIFIED', '2026', 'PRE_TEST', ''], 'fields');
  eq([a['Unique Code'], a.Email, a['Full Name']], ['R05ABC123', 's1@gmail.com', 'Student 1'], 'code');
  ok(/^PY[A-Z2-9]{6}$/.test(b['Unique Code']), 'new code ' + b['Unique Code']);
  ok(/Date of birth \/ age: Age 12/.test(b['Prior Year Details']) && /Parents email: p2@gmail.com/.test(b['Prior Year Details']) && /Notes: Sister of s1/.test(b['Prior Year Details']), 'details');
  eq(x.L.all().filter(l => l.Action === 'PRIOR_YEAR_IMPORTED').map(l => l['Applicant ID']), ['DD27-00003', 'DD27-00004'], 'history');
  eq(x.w.sheets['Email Queue'].rows.length, 1, 'no email queued');
  eq(x.S.all().map(s => [s['Import Status'], s['New Applicant ID']]), [['IMPORTED', 'DD27-00003'], ['IMPORTED', 'DD27-00004']], 'sheet');
});
T('running Import again adds nobody', () => {
  const x = world(); x.row(1); x.row(2); x.c.importPreTestStudents();
  const n = x.A.rows.length, r = x.c.importPreTestStudents();
  eq([r.importedNow, r.imported, x.A.rows.length], [0, 2, n], 'idempotent');
});
T('the staff list can be pasted with its own header spellings ("Lasst Grade", "Parents email Address")', () => {
  const x = world({ ownHeaders: true }); x.row(1, { 'Last Grade': 'Grade 6' });
  x.c.importPreTestStudents();
  const a = x.app('DD27-00003');
  ok(/Last grade: Grade 6/.test(a['Prior Year Details']) && /Parents email: p1@gmail.com/.test(a['Prior Year Details']), a['Prior Year Details']);
});
T('the usual answer screens show date of birth or age, last grade, phone and province', () => {
  const x = world(); x.row(1); x.row(2, { 'Date of Birth': 'Age 12' }); x.c.importPreTestStudents();
  const resp = x.w.mk(x.SH.RESPONSES, ['Timestamp']);
  const f = (id, k) => (x.c.getApplicantFormAnswers_(resp, x.app(id)).fields.find(i => i.key === k) || {}).value;
  eq([String(f('DD27-00003', 'DATE_OF_BIRTH')).slice(0, 10), f('DD27-00004', 'DATE_OF_BIRTH'), f('DD27-00003', 'LAST_GRADE'), f('DD27-00003', 'PHONE'), f('DD27-00003', 'CURRENT_RESIDENCE')],
    ['2014-03-21', 'Age 12', 'Grade 6', '+93 70 000 001', 'Kabul'], 'answers');
  ok(!x.c.getApplicantFormAnswers_(resp, x.app('DD27-00003')).fields.some(i => i.key === 'REFERRAL_SOURCE' || i.key === 'GENDER'), 'questions not in the list are left out');
});
T('Settings has the Pre-Test Import card', () => {
  const h = require('fs').readFileSync(require('path').join(SRC, 'Index.html'), 'utf8');
  ok(/\.setupPreTestImportSheet\(/.test(h) && /\.checkPreTestImport\(/.test(h) && /\.importPreTestStudents\(/.test(h), 'calls');
  ok(!/getPriorYearStudents|movePriorYearStudents/.test(h), 'none of the old multi-stage screens');
});
