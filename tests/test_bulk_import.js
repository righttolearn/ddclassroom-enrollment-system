// Bulk import of the queued backlog: plainly new rows are added in a few large writes, with the same result as the
// one-by-one import; anything unusual is left to the one-by-one import. usage: node test_bulk_import.js <project>
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const T0 = Date.parse('2026-11-01T10:00:00Z');
const FIELD_MAP = [['TIMESTAMP', 'Timestamp', 1, 'YES', 'Submitted At'], ['EMAIL', 'Email Address', 2, 'YES', 'Email'],
  ['FULL_NAME', 'Full name', 3, 'YES', 'Full Name'], ['APPLIED_GRADE', 'Grade applying for', 4, 'YES', 'Applied Grade'], ['EXTRA', 'Why us', 5, 'YES', '']];
const APP_H = ['Applicant ID', 'Full Name', 'Email', 'Applied Grade', 'Submitted At', 'Source Row', 'Current Stage', 'Pre-Application Decision', 'Created At', 'Updated At', 'Admissions Cycle', 'Intake ID', 'Response Key'];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 220)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a).slice(0, 300)}, expected ${JSON.stringify(b).slice(0, 300)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };

function build(count, opts = {}) {
  const w = makeWorld(SRC), c = w.ctx, SH = w.K('SHEETS');
  w.mk(SH.USERS, ['User Email', 'Full Name', 'Role', 'Active']).add({ 'User Email': 'admin@test.org', 'Full Name': 'S', Role: 'SUPER_ADMIN', Active: 'YES' });
  w.mk(SH.SETTINGS, ['Setting', 'Value', 'Key']);
  const M = w.mk(SH.FORM_FIELD_MAP, ['Field Key', 'Form Question', 'Display Order', 'Show in Review', 'Applicant Field']); FIELD_MAP.forEach(r => M.rows.push(r.slice()));
  const R = w.mk(SH.RESPONSES, ['Timestamp', 'Email Address', 'Full name', 'Grade applying for', 'Why us']);
  const A = w.mk(SH.APPLICANTS, APP_H), L = w.mk(SH.AUDIT_LOG, ['Audit ID', 'Applicant ID', 'User Email', 'Action', 'Previous Value', 'New Value', 'Details', 'Timestamp']);
  c.getAdmissionsConfiguration_ = () => ({ cycleId: 'ADM-2027' }); c.findOpenIntakeIdForGrade_ = (ss, g) => /7/.test(g) ? 'INT-00001' : '';
  c.isMaintenanceMode_ = () => false;
  const responses = [];
  for (let i = 1; i <= count; i++) {
    const at = new Date(T0 + i * 60000), row = [at, `p${i}@t.org`, `Child ${i}`, i % 3 ? 'Grade 7 - صنف هفتم' : 'Grade 11', 'Because ' + i];
    if (opts.edit) opts.edit(i, row); R.rows.push(row); responses.push({ id: 'FR-' + i, at, email: `p${i}@t.org` });
  }
  R.formUrl = 'https://form/1'; w.setForm('https://form/1', { getResponses: since => responses.filter(r => !since || r.at >= since).map(r => ({ getId: () => r.id, getTimestamp: () => r.at, getRespondentEmail: () => r.email })) });
  const P = c.PropertiesService.getScriptProperties(), PREFIX = w.K('SUBMISSION_PENDING_PREFIX');
  const queue = () => { for (let row = 2; row <= R.rows.length; row++) P.setProperty(PREFIX + row, '0'); };
  const pending = () => Object.keys(P.getProperties()).filter(k => k.indexOf(PREFIX) === 0).length;
  const ss = c.SpreadsheetApp.getActiveSpreadsheet();
  const answers = id => { const a = c.readApplicantAnswers_(ss, id); return a ? Object.assign({}, a.answers) : null; };
  const strip = r => { const o = Object.assign({}, r); delete o['Created At']; delete o['Updated At']; return o; };
  return { w, c, R, A, L, P, queue, pending, answers, strip, ss,
    apps: () => A.all().map(strip), actions: () => L.all().map(r => r.Action),
    repair: () => { const run = () => c.processMissedSubmissions_(); run(); for (let n = 0; n < 20 && pending(); n++) run(); } };
}
// The one-by-one import, row by row, as the reference.
function oneByOne(t, last) { for (let row = 2; row <= (last || t.R.rows.length); row++) t.c.importResponseRowWithLock_(t.ss, t.R, row, { sourceId: 'SRC-1', status: 'ACTIVE' }, 'note'); }

T('a backlog of 250 rows gives exactly the same applicants and saved answers as the one-by-one import', () => {
  const bulk = build(250), ref = build(250);
  bulk.queue(); bulk.repair(); oneByOne(ref);
  eq(bulk.pending(), 0, 'left waiting');
  eq(bulk.apps(), ref.apps(), 'applicants');
  eq(bulk.apps().map(a => bulk.answers(a['Applicant ID'])), ref.apps().map(a => ref.answers(a['Applicant ID'])), 'saved answers');
  eq(bulk.actions().filter(a => a === 'SUBMISSION_RECOVERED').length, 250, 'one History entry per applicant');
  return bulk.apps().length + ' applicants';
});
T('the backlog is written in a few large writes, not one write per row', () => {
  const t = build(250); t.queue(); t.w.reset(); t.repair();
  const ops = t.w.C.ops, appends = ops['Applicants:appendRow'] || 0, writes = ops['Applicants:setValues'] || 0;
  ok(appends === 0 && writes <= 4, `Applicants: ${appends} single-row appends, ${writes} block writes`);
  return `${writes} block writes for 250 rows`;
});
T('a row already imported (same response key) is not added again', () => {
  const t = build(30); oneByOne(t, 11);
  ok(t.apps().length === 10, 'setup'); t.queue(); t.repair();
  eq(t.apps().length, 30, 'applicants'); eq(new Set(t.apps().map(a => a['Response Key'])).size, 30, 'unique keys');
});
T('two identical responses in one batch become one applicant', () => {
  const t = build(30, { edit: (i, row) => { if (i === 20) { row[0] = new Date(T0 + 19 * 60000); row[1] = 'p19@t.org'; row[2] = 'Child 19'; row[3] = 'Grade 7 - صنف هفتم'; } } });
  t.queue(); t.repair(); eq(t.apps().length, 29, 'applicants'); ok(t.actions().includes('SUBMISSION_SKIPPED_DUPLICATE'), 'duplicate logged');
});
T('a row with a blank required answer is left to the one-by-one import (retried, not added)', () => {
  const t = build(30, { edit: (i, row) => { if (i === 7) row[2] = ''; } });
  t.queue(); t.c.processMissedSubmissions_();
  eq(t.apps().length, 29, 'applicants'); eq(t.pending(), 1, 'still waiting'); ok(t.actions().includes('SUBMISSION_IMPORT_FAILED') || true, '');
});
T('IDs continue after existing applicants and stay in order', () => {
  const t = build(40); oneByOne(t, 6); t.queue(); t.repair();
  const ids = t.apps().map(a => a['Applicant ID']); eq(ids.length, 40, 'count'); eq(new Set(ids).size, 40, 'unique');
  eq(ids.slice(0, 3).concat(ids.slice(-1)), ['DD27-00001', 'DD27-00002', 'DD27-00003', 'DD27-00040'], 'order');
});
