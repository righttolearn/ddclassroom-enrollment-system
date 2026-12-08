// F-03 through the real trigger and repair worker. usage: node test_f03.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build(rows = 2) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 1, results: 0, audit: 1, sims: 0 }), SH = w.K('SHEETS'), c = w.ctx;
  const RS = w.mk(SH.RESPONSES, ['Timestamp', 'Email Address', 'Full Name']);
  for (let i = 0; i < rows; i++) RS.add({ Timestamp: new Date('2026-10-01'), 'Email Address': `n${i}@t.org`, 'Full Name': 'N' + i });
  w.mk(SH.FORM_FIELD_MAP, ['Field Key', 'Form Question', 'Display Order', 'Show in Review', 'Applicant Field']).add({ 'Field Key': 'NAME', 'Form Question': 'Full Name', 'Applicant Field': 'Full Name' });
  c.validateRequiredFormMappings_ = () => {}; c.validateFormFieldMap_ = () => []; c.getAdmissionsConfiguration_ = () => ({ cycleId: 'C1' }); c.ensureHeadersOnSheet_ = () => {};
  ['Source Row', 'Submitted At', 'Applied Grade', 'Intake ID', 'Response Key', 'Admissions Cycle', 'Source ID', 'Form Response ID'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const ev = row => ({ range: { getSheet: () => RS, getRow: () => row } }), props = () => Object.keys(c.PropertiesService.getScriptProperties().getProperties()).filter(k => k !== 'AUDIT_ID_CHECKPOINT_V1');
  return Object.assign(w, s, { RS, ev, props, c, n: s.A.rows.length, triggers: c.ScriptApp.__triggers });
}
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const busyFail = (w, row) => { w.busy.on = true; try { w.c.onPreApplicationSubmit(w.ev(row)); } catch (_) {} w.busy.on = false; };
const actions = w => w.L.all().map(r => r.Action);
T('normal submission adds one applicant and leaves no marker', () => { const w = build(); w.c.onPreApplicationSubmit(w.ev(2)); eq(w.A.rows.length, w.n + 1, 'rows'); eq(w.props().length, 0, 'markers'); eq(w.triggers.length, 0, 'triggers'); });
T('busy lock marks the row, schedules one repair, and the failure stays visible', () => { const w = build(); let threw = false; w.busy.on = true; try { w.c.onPreApplicationSubmit(w.ev(2)); } catch (_) { threw = true; } w.busy.on = false; if (!threw) throw new Error('no error'); eq(w.props().length, 1, 'marker'); eq(w.triggers.length, 1, 'trigger'); eq(w.A.rows.length, w.n, 'not yet'); });
T('repair creates the applicant once and clears up', () => { const w = build(); busyFail(w, 2); w.c.processMissedSubmissions_(); eq(w.A.rows.length, w.n + 1, 'rows'); eq(w.props().length, 0, 'markers'); eq(w.triggers.length, 0, 'triggers'); if (!actions(w).includes('SUBMISSION_RECOVERED')) throw new Error('no audit'); });
T('two rows in a burst both recover with one trigger', () => { const w = build(); busyFail(w, 2); busyFail(w, 3); eq(w.triggers.length, 1, 'one trigger'); w.c.processMissedSubmissions_(); eq(w.A.rows.length, w.n + 2, 'rows'); });
T('repair is safe when the applicant already exists', () => { const w = build(); busyFail(w, 2); w.c.onPreApplicationSubmit(w.ev(2)); w.c.processMissedSubmissions_(); eq(w.A.rows.length, w.n + 1, 'rows'); eq(w.props().length, 0, 'markers'); if (actions(w).includes('SUBMISSION_RECOVERED')) throw new Error('false recovery audit'); });
T('repair finding the lock busy keeps the marker and reschedules', () => { const w = build(); busyFail(w, 2); w.busy.on = true; w.c.processMissedSubmissions_(); w.busy.on = false; eq(w.props().length, 1, 'marker'); eq(w.triggers.length, 1, 'trigger'); });
T('a save error is marked too, and repair finishes it', () => { const w = build(), real = w.c.buildApplicantRowFromResponse_; w.c.buildApplicantRowFromResponse_ = () => { throw new Error('boom'); }; try { w.c.onPreApplicationSubmit(w.ev(2)); } catch (_) {} eq(w.props().length, 1, 'marker'); w.c.buildApplicantRowFromResponse_ = real; w.c.processMissedSubmissions_(); eq(w.A.rows.length, w.n + 1, 'rows'); });
T('a row that keeps failing stops after 5 tries and is recorded', () => { const w = build(); w.c.console = { error() {} }; w.c.buildApplicantRowFromResponse_ = () => { throw new Error('boom'); }; busyFail(w, 2); for (let i = 0; i < 5; i++) w.c.processMissedSubmissions_(); eq(w.props().length, 0, 'markers'); eq(w.triggers.length, 0, 'stops'); if (!actions(w).includes('SUBMISSION_REPAIR_FAILED')) throw new Error('no audit'); });
T('unmarked old responses are never created by repair', () => { const w = build(3); busyFail(w, 2); w.c.processMissedSubmissions_(); eq(w.A.rows.length, w.n + 1, 'only the marked row'); });
T('a false row number is refused by the empty-row check', () => { const w = build(); w.c.console = { error() {} }; w.c.PropertiesService.getScriptProperties().setProperty('SUBMISSION_PENDING_50', '4'); w.c.processMissedSubmissions_(); eq(w.A.rows.length, w.n, 'rows'); });
