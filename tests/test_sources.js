// Phase 5 Form Sources management: list, connect a new Form, make an archived Form active again,
// refusals that keep data safe, and readers that use each applicant's own response sheet.
// usage: node test_sources.js <project>
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const T0 = Date.parse('2026-11-01T10:00:00Z');
const HEADERS = ['Timestamp', 'Email Address', 'Full name', 'Grade applying for', 'Gender'];
const FIELD_MAP = [['TIMESTAMP', 'Timestamp', 1, 'YES', 'Submitted At'], ['EMAIL', 'Email Address', 2, 'YES', 'Email'],
  ['FULL_NAME', 'Full name', 3, 'YES', 'Full Name'], ['APPLIED_GRADE', 'Grade applying for', 4, 'YES', 'Applied Grade'], ['GENDER', 'Gender', 5, 'YES', '']];
const APP_H = ['Applicant ID', 'Full Name', 'Email', 'Applied Grade', 'Submitted At', 'Source Row', 'Current Stage', 'Pre-Application Decision', 'Created At', 'Updated At', 'Admissions Cycle', 'Intake ID', 'Response Key', 'Assigned Reviewer'];
const AUDIT_H = ['Audit ID', 'Applicant ID', 'User Email', 'Action', 'Previous Value', 'New Value', 'Details', 'Timestamp'];
const URL1 = 'https://docs.google.com/forms/d/F1/edit', URL2 = 'https://docs.google.com/forms/d/F2/edit';

function build(opts = {}) {
  const w = makeWorld(SRC), c = w.ctx, SH = w.K('SHEETS');
  const U = w.mk(SH.USERS, ['User Email', 'Full Name', 'Role', 'Active']);
  U.add({ 'User Email': 'super@test.org', 'Full Name': 'S', Role: 'SUPER_ADMIN', Active: 'YES' });
  U.add({ 'User Email': 'admin@test.org', 'Full Name': 'A', Role: 'ADMIN', Active: 'YES' });
  w.mk(SH.SETTINGS, ['Setting', 'Value', 'Key']);
  const M = w.mk(SH.FORM_FIELD_MAP, ['Field Key', 'Form Question', 'Display Order', 'Show in Review', 'Applicant Field']); FIELD_MAP.forEach(r => M.rows.push(r.slice()));
  const R = w.mk(SH.RESPONSES, HEADERS.slice()); R.formUrl = URL1;
  const A = w.mk(SH.APPLICANTS, APP_H.slice()), L = w.mk(SH.AUDIT_LOG, AUDIT_H.slice());
  c.getAdmissionsConfiguration_ = () => ({ cycleId: 'ADM-2027' }); c.findOpenIntakeIdForGrade_ = () => 'INT-00001'; c.isMaintenanceMode_ = () => false;
  c.getActiveGrades_ = () => ['Grade 7']; c.__user = 'super@test.org';
  c.FormApp.DestinationType = { SPREADSHEET: 'SPREADSHEET' };
  const ss = c.SpreadsheetApp.getActiveSpreadsheet();
  const forms = {};
  // A Google Form mock. dest: the spreadsheet its responses go to (null = none). setDestination creates its response sheet.
  const form = (url, dest, headers = HEADERS, sheetName = 'Form Responses 2') => {
    const f = { url, dest, setCalls: 0, getId: () => 'ID-' + url, getTitle: () => 'Form ' + url, getResponses: () => [], isAcceptingResponses: () => true,
      getPublishedUrl: () => url, getEditUrl: () => url,
      getDestinationId() { if (!f.dest) throw new Error('This form does not currently have a response destination.'); return f.dest; },
      getDestinationType: () => 'SPREADSHEET',
      setDestination(type, id) { f.setCalls++; f.dest = id; f.sheet = w.mk(sheetName, headers.slice()); if (!f.slowLink) f.sheet.formUrl = url; return f; } };
    forms[url] = f; w.setForm(url, f); return f;
  };
  form(URL1, 'SS1').sheet = R;
  const row = (i, extra = {}) => { const r = [new Date(T0 + i * 60000), `p${i}@t.org`, `Child ${i}`, 'Grade 7', i % 2 ? 'Male' : 'Female']; Object.entries(extra).forEach(([k, v]) => r[k] = v); return r; };
  const respond = (sheet, i) => { sheet.rows.push(row(i)); return sheet.rows.length; };
  const submit = (sheet, r) => c.onPreApplicationSubmit({ range: { getSheet: () => sheet, getRow: () => r } });
  for (let i = 1; i <= (opts.applicants == null ? 2 : opts.applicants); i++) submit(R, respond(R, i));
  const as = (u, f) => { const prev = c.__user; c.__user = u; try { return { value: f() }; } catch (e) { return { error: e.message }; } finally { c.__user = prev; } };
  const sources = () => (w.sheets['Form Sources'] ? w.sheets['Form Sources'].all().map(s => [s['Source ID'], s.Status]) : []);
  return { w, c, ss, SH, M, R, A, L, form, forms, respond, submit, as, sources, row,
    apps: () => A.all(), actions: () => L.all().map(r => r.Action), props: () => c.PropertiesService.getScriptProperties().getProperties(),
    dropSaved: id => { const s = w.sheets['Applicant Answers']; if (s) s.rows = s.rows.filter((r, i) => i === 0 || r[s.h('Applicant ID')] !== id); } };
}
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.stack || e).split('\n').slice(0, 2).join(' | ').slice(0, 300)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a).slice(0, 400)}, expected ${JSON.stringify(b).slice(0, 400)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const runAudit = t => { t.c.getEntryExamSchemaFast_ = () => ({ examGroupsSheet: null }); t.c.getInterviewSchemaFast_ = () => ({ applicantsSheet: t.A }); t.c.__user = 'super@test.org';
  for (let i = 0; i < 40; i++) { try { return t.c.runAdmissionsIntegrityAudit(); } catch (e) { const m = /Required column "(.+)" was not found/.exec(e.message); if (!m) throw e; t.A.rows[0].push(m[1]); t.c.CacheService.getScriptCache().remove(t.c.getSheetHeaderCacheKey_(t.A)); } }
  throw new Error('audit columns'); };
const connect = (t, url) => t.as('super@test.org', () => t.c.connectFormSource(url));

// --- List ------------------------------------------------------------------
T('the Form Sources list shows the original Form as active, with its response count', () => {
  const t = build(); const d = t.as('super@test.org', () => t.c.getFormSourcesData()).value;
  eq(d.sources.map(s => [s.sourceId, s.status, s.sheetName, s.responses]), [['SRC-1', 'ACTIVE', t.SH.RESPONSES, 2]], 'sources');
});
T('only a Super Admin can see or change Form Sources', () => {
  const t = build(); t.form(URL2, 'SS1');
  ok(/not authorized/i.test(t.as('admin@test.org', () => t.c.getFormSourcesData()).error || ''), 'list');
  ok(t.as('admin@test.org', () => t.c.connectFormSource(URL2)).error, 'connect'); ok(t.as('admin@test.org', () => t.c.activateFormSource('SRC-1')).error, 'activate');
  eq(t.sources(), [], 'nothing written');
});

// --- Connect ---------------------------------------------------------------
T('connecting a new Form archives the old one, activates the new one and logs it', () => {
  const t = build(); t.form(URL2, null); const r = connect(t, URL2); ok(!r.error, r.error);
  eq(t.sources(), [['SRC-1', 'ARCHIVED'], ['SRC-2', 'ACTIVE']], 'sources'); eq(t.forms[URL2].setCalls, 1, 'destination set once');
  eq([r.value.sourceId, r.value.previousSourceId], ['SRC-2', 'SRC-1'], 'result');
  const log = t.L.all().find(x => x.Action === 'FORM_SOURCE_ACTIVATED'); ok(log && log['Previous Value'] === 'SRC-1' && log['New Value'] === 'SRC-2', 'audit ' + t.actions());
});
T('after connecting, new responses import from the new Form with its Source ID; the old Form is logged, not imported', () => {
  const t = build(); t.form(URL2, null); connect(t, URL2); const S2 = t.forms[URL2].sheet;
  t.submit(S2, t.respond(S2, 3)); const a = t.apps().find(x => x.Email === 'p3@t.org'); ok(a, 'imported'); eq([a['Source ID'], a['Source Row']], ['SRC-2', 2], 'source');
  t.submit(t.R, t.respond(t.R, 4)); ok(!t.apps().some(x => x.Email === 'p4@t.org'), 'old Form not imported'); ok(t.actions().includes('SUBMISSION_UNKNOWN_SOURCE'), 'logged');
});
T('a Form already sending responses to this spreadsheet is connected without changing the Form', () => {
  const t = build(); const f = t.form(URL2, 'SS1'); f.sheet = t.w.mk('Form Responses 2', HEADERS.slice()); f.sheet.formUrl = URL2;
  ok(!connect(t, URL2).error, 'connect'); eq(f.setCalls, 0, 'Form not changed'); eq(t.sources(), [['SRC-1', 'ARCHIVED'], ['SRC-2', 'ACTIVE']], 'sources');
});
T('a Form that sends responses to another spreadsheet is refused and nothing changes', () => {
  const t = build(); const f = t.form(URL2, 'OTHER'); const r = connect(t, URL2);
  ok(/another spreadsheet/i.test(r.error || ''), r.error); eq(f.setCalls, 0, 'Form not changed'); eq(t.sources(), [], 'nothing written');
});
T('a link that is not a Form the account can open is refused', () => {
  const t = build(); ok(/could not be opened|edit link/i.test(connect(t, 'https://example.org/x').error || ''), 'error'); eq(t.sources(), [], 'nothing written');
});
T('connecting the Form that is already active is refused', () => {
  const t = build(); ok(/already the active/i.test(connect(t, URL1).error || ''), 'error');
});
T('connecting an archived Form again makes its existing source active (no second row)', () => {
  const t = build(); t.form(URL2, null); connect(t, URL2); ok(!connect(t, URL1).error, 'reconnect');
  eq(t.sources(), [['SRC-1', 'ACTIVE'], ['SRC-2', 'ARCHIVED']], 'sources');
});

// --- Activate --------------------------------------------------------------
T('Make active switches back to an archived Form', () => {
  const t = build(); t.form(URL2, null); connect(t, URL2); const r = t.as('super@test.org', () => t.c.activateFormSource('SRC-1'));
  ok(!r.error, r.error); eq(t.sources(), [['SRC-1', 'ACTIVE'], ['SRC-2', 'ARCHIVED']], 'sources');
  t.submit(t.R, t.respond(t.R, 5)); ok(t.apps().some(x => x.Email === 'p5@t.org' && x['Source ID'] === 'SRC-1'), 'old Form imports again');
});
T('Make active refuses an unknown source and the source that is already active', () => {
  const t = build(); t.form(URL2, null); connect(t, URL2);
  ok(t.as('super@test.org', () => t.c.activateFormSource('SRC-9')).error, 'unknown'); ok(/already the active/i.test(t.as('super@test.org', () => t.c.activateFormSource('SRC-2')).error || ''), 'active');
});

T('an IGNORED source (another Form in this file) cannot be made active', () => {
  const t = build(); t.as('super@test.org', () => t.c.setupFormSources()); const other = t.w.mk('CoC Responses', ['Timestamp']);
  t.w.sheets['Form Sources'].add({ 'Source ID': 'SRC-2', 'Spreadsheet ID': 'SS1', 'Sheet ID': String(other.id), 'Sheet Name': 'CoC Responses', Status: 'IGNORED' });
  ok(/IGNORED/.test(t.as('super@test.org', () => t.c.activateFormSource('SRC-2')).error || ''), 'refused'); eq(t.sources(), [['SRC-1', 'ACTIVE'], ['SRC-2', 'IGNORED']], 'unchanged');
});

// --- Refusals that protect data -------------------------------------------
T('switching is refused while submissions wait for the repair job; nothing changes', () => {
  const t = build(); t.form(URL2, null); t.c.PropertiesService.getScriptProperties().setProperty('SUBMISSION_PENDING_7', '0');
  const r = connect(t, URL2); ok(/waiting/i.test(r.error || ''), r.error); eq(t.sources(), [], 'nothing written'); eq(t.forms[URL2].setCalls, 0, 'Form not changed');
});
T('switching is refused while the answers backfill is running', () => {
  const t = build(); t.form(URL2, null); t.c.PropertiesService.getScriptProperties().setProperty('ANSWER_BACKFILL_STATE', '{"next":5}');
  ok(/backfill/i.test(connect(t, URL2).error || ''), 'error'); eq(t.sources(), [], 'nothing written');
});
T('a response the old Form trigger missed is imported by the catch-up before the switch', () => {
  const t = build(); t.c.PropertiesService.getScriptProperties().setProperty('SUBMISSION_CATCH_UP_SINCE', String(T0));
  t.respond(t.R, 3); t.form(URL2, null); ok(!connect(t, URL2).error, 'connect');
  const a = t.apps().find(x => x.Email === 'p3@t.org'); ok(a && a['Source ID'] === 'SRC-1', 'imported from the old Form');
});

// --- Responses sent between linking a Form and the switch (hourly catch-up off) ---
const gapWorld = headers => { const t = build(); const f = t.form(URL2, null, headers); f.slowLink = true;
  ok(/not found yet/.test(connect(t, URL2).error || ''), 'first connect waits for the sheet'); const S2 = f.sheet;
  t.submit(S2, t.respond(S2, 7)); ok(!t.apps().some(x => x.Email === 'p7@t.org'), 'not imported before the switch'); S2.formUrl = URL2; return { t, S2 }; };
T('a response sent after the Form was linked but before the switch is recovered by the repair job (catch-up off)', () => {
  const { t } = gapWorld(); ok(!t.props().SUBMISSION_CATCH_UP_SINCE, 'catch-up off'); ok(!connect(t, URL2).error, 'second connect');
  ok('SUBMISSION_PENDING_2' in t.props(), 'queued: ' + Object.keys(t.props())); ok(t.c.ScriptApp.__triggers.some(x => x.getHandlerFunction() === 'processMissedSubmissions_'), 'repair scheduled');
  t.c.processMissedSubmissions_(); const a = t.apps().filter(x => x.Email === 'p7@t.org'); eq(a.map(x => [x['Source ID'], x['Source Row']]), [['SRC-2', 2]], 'imported once from the new Form');
  ok(!Object.keys(t.props()).some(k => k.startsWith('SUBMISSION_PENDING_')), 'queue empty'); ok(!Object.keys(t.props()).some(k => k.startsWith('FORM_SOURCE_LINKED_')), 'link marker cleared');
});
T('a response the trigger already imported after the switch is not imported twice by the repair job', () => {
  const t = build(); t.form(URL2, null); connect(t, URL2); const S2 = t.forms[URL2].sheet; t.submit(S2, t.respond(S2, 8));
  t.c.processMissedSubmissions_(); eq(t.apps().filter(x => x.Email === 'p8@t.org').length, 1, 'one applicant');
});
T('a gap response to a Form that does not match the map is held, not lost', () => {
  const { t } = gapWorld(['Timestamp', 'Email Address', 'Name', 'Grade applying for', 'Gender']); ok(!connect(t, URL2).error, 'connect');
  ok('SUBMISSION_PENDING_2' in t.props(), 'held'); ok(!t.c.ScriptApp.__triggers.some(x => x.getHandlerFunction() === 'processMissedSubmissions_'), 'waits for the map');
});
T('responses already in a manually linked sheet before it was connected are counted, not imported', () => {
  const t = build(); const f = t.form(URL2, 'SS1'); f.sheet = t.w.mk('Form Responses 2', HEADERS.slice()); f.sheet.formUrl = URL2; f.sheet.rows.push(t.row(9));
  const r = connect(t, URL2).value; eq(r.earlierResponses, 1, 'reported'); ok(!t.apps().some(x => x.Email === 'p9@t.org'), 'not imported');
  ok(!Object.keys(t.props()).some(k => k.startsWith('SUBMISSION_PENDING_')), 'not queued');
});

// --- Question map ----------------------------------------------------------
T('a new Form that does not match the question map: switch done, problems returned, responses held and Admins alerted', () => {
  const t = build(); t.form(URL2, null, ['Timestamp', 'Email Address', 'Name', 'Grade applying for', 'Gender']);
  const r = connect(t, URL2); ok(!r.error, r.error); ok(r.value.problems.length > 0, 'problems'); ok(t.actions().includes('FORM_MAPPING_PROBLEM'), 'alert ' + t.actions());
  const S2 = t.forms[URL2].sheet; t.submit(S2, t.respond(S2, 6)); ok(!t.apps().some(x => x.Email === 'p6@t.org'), 'held');
  ok(Object.keys(t.props()).some(k => k.startsWith('SUBMISSION_PENDING_')), 'kept for later');
});
T('a matching new Form returns no problems', () => { const t = build(); t.form(URL2, null); eq(connect(t, URL2).value.problems, [], 'problems'); });

// --- Readers ---------------------------------------------------------------
T('applicants without saved answers read their own Form after a switch (review, edit details, column export)', () => {
  const t = build(); t.form(URL2, null); connect(t, URL2); const S2 = t.forms[URL2].sheet;
  S2.rows.push(['pad']); t.submit(S2, t.respond(S2, 3)); // new applicant on row 3 of the new sheet; old applicants on rows 2-3 of the old sheet
  const ids = t.apps().map(a => a['Applicant ID']); ids.forEach(id => t.dropSaved(id));
  t.c.__user = 'admin@test.org';
  const names = ids.map((id, i) => t.c.getApplicantFormReviewData_(t.A, t.R, i + 2, null, id).fields.find(f => f.key === 'FULL_NAME').value);
  eq(names, ['Child 1', 'Child 2', 'Child 3'], 'review');
  eq(ids.map(id => t.c.getApplicantEditDetails(id).answers.find(f => f.key === 'GENDER').value), ['Male', 'Female', 'Male'], 'edit details');
  eq(t.c.getApplicantFormColumn(ids, 'GENDER').values, { [ids[0]]: 'Male', [ids[1]]: 'Female', [ids[2]]: 'Male' }, 'column export');
});
T('applicants with saved answers are unaffected by a switch', () => {
  const t = build(); t.c.__user = 'admin@test.org'; const id = t.apps()[0]['Applicant ID'];
  const before = t.c.getApplicantEditDetails(id).answers; t.c.__user = 'super@test.org'; t.form(URL2, null); connect(t, URL2);
  t.c.__user = 'admin@test.org'; eq(t.c.getApplicantEditDetails(id).answers, before, 'same answers');
});
T('the linked Form shown in Settings is the active one', () => {
  const t = build(); t.form(URL2, null); connect(t, URL2); eq(t.c.getLinkedPreApplicationFormInfo_(t.ss).formUrl, URL2, 'form');
});
T('integrity audit: the same row number in two Forms is not a duplicate, and only the active Form is checked for responses without an applicant', () => {
  const t = build(); t.form(URL2, null); connect(t, URL2); const S2 = t.forms[URL2].sheet; t.submit(S2, t.respond(S2, 3));
  t.R.rows.push(t.row(9)); // an old-Form response nobody imported: not reported for the archived Form
  const audit = runAudit(t);
  const all = [...audit.issues, ...audit.warnings].map(x => x.type);
  ok(!all.includes('DUPLICATE_SOURCE_ROW'), 'duplicate ' + all); ok(!all.includes('RESPONSE_WITHOUT_APPLICANT'), 'without applicant ' + all);
});
