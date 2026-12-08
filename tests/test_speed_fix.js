// Import speed (repair job): settings, intakes, Form source, headers and the question set are read once per run, not once per row;
// a lookup miss for an older response does not re-read the Form; runs work longer. usage: node test_speed_fix.js <project>
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 220)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };

// A repair run over 3 waiting rows; `each(row)` is what one row's import does.
function run(each) {
  const w = makeWorld(SRC), c = w.ctx, P = c.PropertiesService.getScriptProperties(), PREFIX = w.K('SUBMISSION_PENDING_PREFIX');
  c.isMaintenanceMode_ = () => false; c.getActiveFormSource_ = () => ({ sourceId: 'SRC-1' }); c.getFormSourceSheet_ = () => ({}); c.checkFormMappingForSheet_ = () => [];
  [2, 3, 4].forEach(r => P.setProperty(PREFIX + r, '0'));
  c.importResponseRowWithLock_ = (ss, sheet, row) => { each(row, c, w); return { ok: true }; };
  return { w, c, go: () => c.processMissedSubmissions_() };
}
T('inside a repair run a value is loaded once; outside a run it is loaded every time', () => {
  let loads = 0; const r = run((row, c) => c.importRunMemo_('k', () => ++loads));
  r.c.importRunMemo_('k', () => ++loads); r.c.importRunMemo_('k', () => ++loads); eq(loads, 2, 'outside a run');
  r.go(); eq(loads, 3, 'three rows, one load');
  r.c.importRunMemo_('k', () => ++loads); eq(loads, 4, 'after the run the value is not kept');
});
T('the open intake for a grade is read once per run and still found', () => {
  let reads = 0; const found = [];
  const r = run((row, c) => found.push(c.findOpenIntakeIdForGrade_(c.SpreadsheetApp.getActiveSpreadsheet(), 'Grade 7 - صنف هفتم')));
  r.c.readIntakeRecords_ = () => { reads++; return [{ intakeId: 'INT-1', status: 'OPEN', grades: ['Grade 7'] }]; };
  r.go(); eq(found, ['INT-1', 'INT-1', 'INT-1'], 'intake'); eq(reads, 1, 'intake reads');
});
T('saving answers for 3 rows checks the question set once and saves each applicant correctly', () => {
  let sets = 0;
  const r = run((row, c, w) => c.captureApplicantAnswers_(c.SpreadsheetApp.getActiveSpreadsheet(), 'DD27-0000' + row, w.__R, row, 'IMPORT'));
  const R = r.w.mk('Form Responses 2', ['Timestamp', 'Email Address', 'Your full name:']); r.w.__R = R;
  [2, 3, 4].forEach(n => R.rows.push(['2026-10-01 10:0' + n, `p${n}@t.org`, 'Child ' + n]));
  r.c.getFormFieldMap_ = () => [{ key: 'TIMESTAMP', questionPrefix: 'Timestamp' }, { key: 'EMAIL', questionPrefix: 'Email Address' }, { key: 'FULL_NAME', questionPrefix: 'Your full name' }];
  const real = r.c.ensureQuestionSet_; r.c.ensureQuestionSet_ = function () { sets++; return real.apply(this, arguments); };
  r.go(); eq(sets, 1, 'question set checks');
  const ss = r.c.SpreadsheetApp.getActiveSpreadsheet();
  eq([2, 3, 4].map(n => r.c.readApplicantAnswers_(ss, 'DD27-0000' + n).answers['2']), ['Child 2', 'Child 3', 'Child 4'], 'saved answers');
});
T('in the repair run, a Form lookup that misses for an older response does not read the Form again', () => {
  let reads = 0; const sheet = { getFormUrl: () => 'https://docs.google.com/forms/d/X/edit' }, old = Date.parse('2026-10-01T10:00:00Z');
  const r = run((row, c) => c.findFormResponseId_(sheet, old + row * 60000, `p${row}@t.org`));
  r.c.FormApp = { openByUrl: () => ({ getResponses: () => { reads++; return []; } }) };
  r.go(); eq(reads, 1, 'Form reads for 3 older misses');
});
T('a run works longer (4-5 minutes, inside Google\'s 6-minute limit) and the safety run starts after it', () => {
  const w = makeWorld(SRC), budget = w.K('SUBMISSION_REPAIR_BUDGET_MS'), safety = w.K('SUBMISSION_REPAIR_SAFETY_DELAY_MS');
  ok(budget >= 4 * 60000 && budget <= 4.5 * 60000, 'budget ' + budget); ok(safety > budget + 60000 + 60000, 'safety ' + safety);
});
