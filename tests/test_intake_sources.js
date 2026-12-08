// Phase 2 intake: sources by sheet ID, stable keys, form response IDs, failure logging, catch-up scan.
// usage: node test_intake_sources.js <project>
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const T0 = Date.parse('2026-11-01T10:00:00Z');
const FIELD_MAP = [['TIMESTAMP', 'Timestamp', 1, 'YES', 'Submitted At'], ['EMAIL', 'Email Address', 2, 'YES', 'Email'],
  ['FULL_NAME', 'Full name', 3, 'YES', 'Full Name'], ['APPLIED_GRADE', 'Grade applying for', 4, 'YES', 'Applied Grade'], ['EXTRA', 'Why us', 5, 'YES', '']];
const APP_H = ['Applicant ID', 'Full Name', 'Email', 'Applied Grade', 'Submitted At', 'Source Row', 'Current Stage', 'Pre-Application Decision', 'Created At', 'Updated At', 'Admissions Cycle', 'Intake ID', 'Response Key'];

function build(opts = {}) {
  const w = makeWorld(SRC), c = w.ctx, SH = w.K('SHEETS');
  w.mk(SH.USERS, ['User Email', 'Full Name', 'Role', 'Active']).add({ 'User Email': 'admin@test.org', 'Full Name': 'S', Role: 'SUPER_ADMIN', Active: 'YES' });
  w.mk(SH.SETTINGS, ['Setting', 'Value', 'Key']);
  const M = w.mk(SH.FORM_FIELD_MAP, ['Field Key', 'Form Question', 'Display Order', 'Show in Review', 'Applicant Field']); FIELD_MAP.forEach(r => M.rows.push(r.slice()));
  const R = w.mk(SH.RESPONSES, ['Timestamp', 'Email Address', 'Full name', 'Grade applying for', 'Why us']);
  const A = w.mk(SH.APPLICANTS, APP_H), L = w.mk(SH.AUDIT_LOG, ['Audit ID', 'Applicant ID', 'User Email', 'Action', 'Previous Value', 'New Value', 'Details', 'Timestamp']);
  c.getAdmissionsConfiguration_ = () => ({ cycleId: 'ADM-2027' }); c.findOpenIntakeIdForGrade_ = () => 'INT-00001';
  let maintenance = false; c.isMaintenanceMode_ = () => maintenance;
  const ss = c.SpreadsheetApp.getActiveSpreadsheet();
  const respond = (i, extra = {}) => { const row = [new Date(T0 + i * 60000), `p${i}@t.org`, `Child ${i}`, 'Grade 7', 'Because']; Object.entries(extra).forEach(([k, v]) => row[k] = v); R.rows.push(row); return R.rows.length; };
  const submit = (row, sheet = R) => c.onPreApplicationSubmit({ range: { getSheet: () => sheet, getRow: () => row } });
  const form = rs => { R.formUrl = 'https://form/1'; w.setForm('https://form/1', { getResponses: since => rs.filter(r => r.at >= since).map(r => ({ getId: () => r.id, getTimestamp: () => r.at, getRespondentEmail: () => r.email || '' })) }); };
  return { w, c, SH, ss, R, A, L, M, respond, submit, form, setMaintenance: v => maintenance = v,
    actions: () => L.all().map(r => r.Action), apps: () => A.all(), props: () => c.PropertiesService.getScriptProperties().getProperties() };
}
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 160)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const rename = (t, sheet, name) => { delete t.w.sheets[sheet.name]; sheet.name = name; t.w.sheets[name] = sheet; };

// --- Sources -------------------------------------------------------------
T('a submission creates one applicant with Source ID, a stable key and its row', () => {
  const t = build(); t.submit(t.respond(1)); const a = t.apps(); eq(a.length, 1, 'applicants');
  eq([a[0]['Source ID'], a[0]['Source Row'], a[0].Email], ['SRC-1', 2, 'p1@t.org'], 'fields'); ok(/^K2-[0-9a-f]{24}$/.test(a[0]['Response Key']), 'key ' + a[0]['Response Key']);
});
T('after Form Sources is set up, a renamed response sheet still imports (found by sheet ID)', () => {
  const t = build(); eq(t.c.setupFormSources().created, true, 'setup'); rename(t, t.R, 'Form Responses 1');
  t.submit(t.respond(1)); eq(t.apps().length, 1, 'applicants'); ok(t.actions().includes('FORM_SOURCES_CREATED'), 'audit');
});
T('setupFormSources is safe to run twice', () => { const t = build(); t.c.setupFormSources(); eq(t.c.setupFormSources().created, false, 'second'); eq(t.w.sheets['Form Sources'].rows.length, 2, 'rows'); });
T('a submission to an unknown sheet is logged, not imported and not silently dropped', () => {
  const t = build(); const other = t.w.mk('Form Responses 2', ['Timestamp', 'Email Address']); other.rows.push([new Date(T0), 'x@t.org']);
  t.submit(2, other); eq(t.apps().length, 0, 'applicants'); ok(t.actions().includes('SUBMISSION_UNKNOWN_SOURCE'), 'audit: ' + t.actions());
});
T('an IGNORED source is neither imported nor logged', () => {
  const t = build(); t.c.setupFormSources(); const other = t.w.mk('CoC Responses', ['Timestamp']); other.rows.push([new Date(T0)]);
  t.w.sheets['Form Sources'].add({ 'Source ID': 'SRC-2', 'Sheet ID': String(other.id), 'Sheet Name': 'CoC Responses', Status: 'IGNORED' });
  const before = t.actions().length; t.submit(2, other); eq(t.apps().length, 0, 'applicants'); eq(t.actions().length, before, 'no audit');
});
T('an ARCHIVED source is logged and not imported', () => {
  const t = build(); t.c.setupFormSources(); const FS = t.w.sheets['Form Sources']; FS.rows[1][FS.h('Status')] = 'ARCHIVED';
  t.submit(t.respond(1)); eq(t.apps().length, 0, 'applicants'); ok(t.L.all().some(r => r.Action === 'SUBMISSION_UNKNOWN_SOURCE' && /ARCHIVED/.test(r.Details)), 'audit');
});
T('two ACTIVE sources stop the repair job with a clear error instead of guessing', () => {
  const t = build(); t.c.setupFormSources(); t.w.sheets['Form Sources'].add({ 'Source ID': 'SRC-2', 'Sheet ID': '99', Status: 'ACTIVE' });
  let msg = ''; try { t.c.getActiveFormSource_(t.ss); } catch (e) { msg = e.message; } ok(/exactly one ACTIVE/.test(msg), msg);
});

// --- Duplicates ----------------------------------------------------------
T('the same response twice makes one applicant, and the skip is audited', () => {
  const t = build(); const row = t.respond(1); t.submit(row); t.submit(row); eq(t.apps().length, 1, 'applicants'); ok(t.actions().includes('SUBMISSION_SKIPPED_DUPLICATE'), 'audit');
});
T('a form column added and the row moved: the stable key still finds the duplicate', () => {
  const t = build(); t.submit(t.respond(1));
  t.R.rows[0].push('New question'); t.R.rows[1].push('new answer'); t.R.rows.splice(1, 0, [new Date(T0 - 999999), 'early@t.org', 'Early', 'Grade 7', 'x', 'y']);
  t.c.createApplicantFromResponseRow_(t.ss, t.R, 3); eq(t.apps().length, 1, 'applicants');
});
T('an applicant imported before Phase 2 (whole-row key) is still recognised', () => {
  const t = build(); const row = t.respond(1); const legacy = t.c.submissionResponseKey_(t.R.rows[row - 1]);
  t.A.add({ 'Applicant ID': 'DD27-00001', Email: 'p1@t.org', 'Source Row': 50, 'Submitted At': new Date(T0 + 1), 'Response Key': legacy });
  t.submit(row); eq(t.apps().length, 1, 'applicants');
});
T('an older applicant with no key is still recognised by row and time', () => {
  const t = build(); const row = t.respond(1); t.A.add({ 'Applicant ID': 'DD27-00001', 'Source Row': row, 'Submitted At': new Date(T0 + 60000) });
  t.submit(row); eq(t.apps().length, 1, 'applicants');
});
// Changed 2026-11-08 (fix 2): an ID on another row with edited identity answers no longer proves a duplicate.
T('the Google Form response ID is saved; on a different row with edited answers it is not trusted (logged, kept)', () => {
  const t = build(); t.form([{ id: 'FR-1', at: new Date(T0 + 60000), email: 'p1@t.org' }]); t.submit(t.respond(1));
  eq(t.apps()[0]['Form Response ID'], 'FR-1', 'saved'); t.R.rows[1][2] = 'Edited name'; t.R.rows[1][4] = 'Edited';
  t.R.rows.push(t.R.rows[1].slice()); t.c.createApplicantFromResponseRow_(t.ss, t.R, 3); eq(t.apps().length, 2, 'applicants');
  ok(t.actions().includes('SUBMISSION_ID_MISMATCH'), 'audit'); eq(t.apps()[1]['Form Response ID'], '', 'no second copy of the ID');
});
T('two form responses in the same second with no email: no ID is guessed, import still works', () => {
  const t = build(); t.form([{ id: 'FR-1', at: new Date(T0 + 60000) }, { id: 'FR-2', at: new Date(T0 + 60400) }]); t.submit(t.respond(1));
  eq([t.apps().length, t.apps()[0]['Form Response ID']], [1, ''], 'applicant');
});
T('a form that cannot be opened never blocks the import', () => {
  const t = build(); t.R.formUrl = 'https://form/missing'; t.submit(t.respond(1)); eq(t.apps().length, 1, 'applicants');
});
T('two different children submitted by one parent at the same second are both imported', () => {
  const t = build(); t.submit(t.respond(1)); t.submit(t.respond(1, { 2: 'Sibling 1' })); eq(t.apps().length, 2, 'applicants');
});

// --- Failures --------------------------------------------------------------
T('an import failure is logged and queued for repair', () => {
  const t = build(); const row = t.respond(1, { 1: '' }); let threw = false; try { t.submit(row); } catch (_) { threw = true; }
  ok(threw, 'trigger should fail visibly'); eq(t.apps().length, 0, 'applicants'); ok(t.actions().includes('SUBMISSION_IMPORT_FAILED'), 'audit');
  ok(t.props()['SUBMISSION_PENDING_' + row] === '0', 'pending');
});
T('the repair job imports from the source sheet by ID after a rename', () => {
  const t = build(); t.c.setupFormSources(); rename(t, t.R, 'Renamed'); const row = t.respond(1);
  t.c.markSubmissionPending_(row); t.c.processMissedSubmissions_(); eq(t.apps().length, 1, 'applicants'); ok(t.actions().includes('SUBMISSION_RECOVERED'), 'audit');
});
T('maintenance still queues the submission (unchanged)', () => {
  const t = build(); t.setMaintenance(true); const row = t.respond(1); t.submit(row); eq(t.apps().length, 0, 'applicants'); ok(t.props()['SUBMISSION_PENDING_' + row] === '0', 'pending');
});

// --- Catch-up scan ---------------------------------------------------------
T('first scan: responses from before it are reported once, not imported', () => {
  const t = build(); t.respond(1); t.respond(2); const r = t.c.runSubmissionCatchUp_();
  eq([r.imported, r.older, t.apps().length], [0, 2, 0], 'result'); ok(t.actions().includes('SUBMISSION_GAP_FOUND'), 'audit');
  t.c.runSubmissionCatchUp_(); eq(t.actions().filter(a => a === 'SUBMISSION_GAP_FOUND').length, 1, 'reported once');
});
T('a later response the trigger missed is imported, including a gap between imported rows', () => {
  const t = build(); t.c.PropertiesService.getScriptProperties().setProperty('SUBMISSION_CATCH_UP_SINCE', String(T0));
  t.submit(t.respond(1)); const missed = t.respond(2); t.submit(t.respond(3));
  const r = t.c.runSubmissionCatchUp_(); eq([r.imported, t.apps().length], [1, 3], 'result');
  ok(t.apps().some(a => a['Source Row'] === missed), 'row'); ok(t.actions().includes('SUBMISSION_RECOVERED'), 'audit');
  eq(t.c.runSubmissionCatchUp_().imported, 0, 'second run');
});
T('the scan does nothing in maintenance', () => {
  const t = build(); t.c.PropertiesService.getScriptProperties().setProperty('SUBMISSION_CATCH_UP_SINCE', String(T0)); t.respond(1); t.setMaintenance(true);
  eq(t.c.runSubmissionCatchUp_().skipped, 'maintenance', 'skipped'); eq(t.apps().length, 0, 'applicants');
});
T('a failing row in the scan is queued for repair and the others still import', () => {
  const t = build(); t.c.PropertiesService.getScriptProperties().setProperty('SUBMISSION_CATCH_UP_SINCE', String(T0));
  const bad = t.respond(1, { 2: '' }); t.respond(2); const r = t.c.runSubmissionCatchUp_();
  eq([r.imported, r.failed, t.apps().length], [1, 1, 1], 'result'); ok(t.props()['SUBMISSION_PENDING_' + bad] === '0', 'pending');
});
T('enableSubmissionCatchUp: Super Admin only, one hourly trigger', () => {
  const t = build(); t.c.enableSubmissionCatchUp(); t.c.enableSubmissionCatchUp();
  const hourly = t.c.ScriptApp.getProjectTriggers().filter(x => x.getHandlerFunction() === 'runSubmissionCatchUp_'); eq(hourly.map(x => x.everyHours), [1], 'trigger');
  t.c.__user = 'nobody@test.org'; let msg = ''; try { t.c.enableSubmissionCatchUp(); } catch (e) { msg = e.message; } ok(msg, 'refused');
  t.c.__user = 'admin@test.org'; t.c.disableSubmissionCatchUp(); eq(t.c.ScriptApp.getProjectTriggers().length, 0, 'disabled');
});
T('a broken field map never makes new responses look like duplicates: they are held (Field Map v2), alerted once and wait', () => {
  const t = build(); t.M.rows[1][1] = 'Renamed timestamp question'; t.M.rows[2][1] = 'Renamed email question';
  const r1 = t.respond(1), r2 = t.respond(2); [r1, r2].forEach(r => { try { t.submit(r); } catch (_) {} });
  eq(t.apps().length, 0, 'applicants'); ok(!t.actions().includes('SUBMISSION_SKIPPED_DUPLICATE'), 'skipped as duplicate');
  eq(t.actions().filter(a => a === 'FORM_MAPPING_PROBLEM').length, 1, 'held and alerted once'); ok(t.props()['SUBMISSION_PENDING_' + r2] === '0', 'pending');
});
T('a scan with nothing to import does not take the lock (saves never wait behind it)', () => {
  const t = build(); t.c.PropertiesService.getScriptProperties().setProperty('SUBMISSION_CATCH_UP_SINCE', String(T0)); t.submit(t.respond(1));
  t.w.busy.on = true; const r = t.c.runSubmissionCatchUp_(); t.w.busy.on = false; eq([r.checked, r.imported, r.skipped], [true, 0, undefined], 'result');
  t.respond(2); t.w.busy.on = true; const r2 = t.c.runSubmissionCatchUp_(); t.w.busy.on = false; eq(r2.skipped, 'busy', 'a gap needs the lock');
  eq(t.c.runSubmissionCatchUp_().imported, 1, 'imported once the lock is free');
});

// --- Phase 2 fixes (2026-11-08) --------------------------------------------
const since0 = t => t.c.PropertiesService.getScriptProperties().setProperty('SUBMISSION_CATCH_UP_SINCE', String(T0));
// A form whose getResponses can run a hook (to check the lock, or change data mid-run).
const hookForm = (t, rs, hook) => { t.R.formUrl = 'https://form/1'; t.w.setForm('https://form/1', { getResponses: since => { if (hook) hook(); return rs.filter(r => r.at >= since).map(r => ({ getId: () => r.id, getTimestamp: () => r.at, getRespondentEmail: () => r.email || '' })); } }); };
const lockHeld = t => t.c.LockService.getScriptLock().hasLock();

T('fix 1: scan recovers a missed sibling with the same email and time as an imported one', () => {
  const t = build(); since0(t); t.submit(t.respond(1)); const missed = t.respond(1, { 2: 'Sibling 1' });
  const r = t.c.runSubmissionCatchUp_(); eq([r.imported, t.apps().length], [1, 2], 'result'); ok(t.apps().some(a => a['Source Row'] === missed), 'row');
});
T('fix 1: two imported siblings with the same email and time are not imported again', () => {
  const t = build(); since0(t); t.submit(t.respond(1)); t.submit(t.respond(1, { 2: 'Sibling 1' }));
  eq([t.c.runSubmissionCatchUp_().imported, t.apps().length], [0, 2], 'result');
});
T('fix 1: an applicant from before Phase 2 (no key) still counts for its own row', () => {
  const t = build(); since0(t); const row = t.respond(1); t.respond(1, { 2: 'Sibling 1' });
  t.A.add({ 'Applicant ID': 'DD27-00001', Email: 'p1@t.org', 'Source Row': row, 'Submitted At': new Date(T0 + 60000) });
  const r = t.c.runSubmissionCatchUp_(); eq([r.imported, t.apps().length], [1, 2], 'result'); ok(t.apps().some(a => a['Source Row'] === row + 1), 'sibling row');
});
T('fix 2: no ID from time alone when the form does not collect emails', () => {
  const t = build(); hookForm(t, [{ id: 'FR-1', at: new Date(T0 + 60000) }]); t.submit(t.respond(1)); eq(t.apps()[0]['Form Response ID'], '', 'id');
});
T('fix 2: a borrowed ID never drops an applicant; the mismatch is logged and the ID left blank', () => {
  const t = build(); hookForm(t, [{ id: 'FR-B', at: new Date(T0 + 61000), email: 'p1@t.org' }]); // A's own response is gone from the form
  t.submit(t.respond(1, { 0: new Date(T0 + 61000), 2: 'Child B' })); const a = t.respond(1, { 2: 'Child A' }); t.submit(a);
  const apps = t.apps(); eq(apps.length, 2, 'applicants'); eq(apps.find(x => x['Source Row'] === a)['Form Response ID'], '', 'A id');
  ok(t.actions().includes('SUBMISSION_ID_MISMATCH'), 'audit: ' + t.actions());
});
T('fix 2: a re-fire of the same row after its answers were edited is still one applicant', () => {
  const t = build(); hookForm(t, [{ id: 'FR-1', at: new Date(T0 + 60000), email: 'p1@t.org' }]); const row = t.respond(1); t.submit(row);
  t.R.rows[1][2] = 'Edited name'; t.submit(row); eq(t.apps().length, 1, 'applicants'); ok(!t.actions().includes('SUBMISSION_ID_MISMATCH'), 'no mismatch');
});
T('fix 3: the catch-up import looks up form IDs without holding the lock', () => {
  const t = build(); since0(t); let under = 0; hookForm(t, [{ id: 'FR-2', at: new Date(T0 + 120000), email: 'p2@t.org' }], () => { if (lockHeld(t)) under++; });
  t.respond(2); eq(t.c.runSubmissionCatchUp_().imported, 1, 'imported'); eq(under, 0, 'lookups under the lock'); eq(t.apps()[0]['Form Response ID'], 'FR-2', 'id');
});
T('fix 3: the repair job looks up form IDs without holding the lock', () => {
  const t = build(); let under = 0; hookForm(t, [{ id: 'FR-1', at: new Date(T0 + 60000), email: 'p1@t.org' }], () => { if (lockHeld(t)) under++; });
  const row = t.respond(1); t.c.markSubmissionPending_(row); t.c.processMissedSubmissions_();
  eq(t.apps().length, 1, 'applicants'); eq(under, 0, 'lookups under the lock'); eq(t.apps()[0]['Form Response ID'], 'FR-1', 'id');
});
T('fix 3: a row changed after the lookup gets no stale ID (re-checked under the lock)', () => {
  const t = build(); const row = t.respond(1);
  hookForm(t, [{ id: 'FR-1', at: new Date(T0 + 60000), email: 'p1@t.org' }], () => { t.R.rows[row - 1][1] = 'other@t.org'; });
  t.submit(row); eq([t.apps().length, t.apps()[0]['Form Response ID']], [1, ''], 'applicant');
});
T('fix 3: a source archived while waiting for the lock is not imported, and is logged', () => {
  const t = build(); t.c.setupFormSources(); const FS = t.w.sheets['Form Sources'];
  hookForm(t, [], () => { FS.rows[1][FS.h('Status')] = 'ARCHIVED'; }); t.submit(t.respond(1));
  eq(t.apps().length, 0, 'applicants'); ok(t.actions().includes('SUBMISSION_UNKNOWN_SOURCE'), 'audit');
});

// --- Native-prep fixes (2026-11-08): ambiguous IDs and time-budgeted batches ------------
const countLocks = t => { const base = t.c.LockService.getScriptLock, n = { tries: 0 }; t.c.LockService.getScriptLock = () => { const l = base(); const tl = l.tryLock; l.tryLock = ms => { n.tries++; return tl.call(l, ms); }; return l; }; return n; };
const withClock = (f) => { const real = Date.now; let now = real(); const clock = { tick: ms => now += ms }; Date.now = () => now; try { return f(clock); } finally { Date.now = real; } };
const alerts = t => (t.w.sheets['Notifications'] ? t.w.sheets['Notifications'].all() : []).filter(r => Object.values(r).includes('ADMIN_ALERT'));

T('ambiguous ID (same time and email, another row): saved, ID left blank, logged and Admins alerted in the app', () => {
  const t = build(); t.form([{ id: 'FR-1', at: new Date(T0 + 60000), email: 'p1@t.org' }]); t.submit(t.respond(1));
  const copy = t.respond(1, { 2: 'Edited name' }); t.submit(copy);
  eq(t.apps().length, 2, 'applicants'); ok(t.actions().includes('SUBMISSION_ID_MISMATCH'), 'audit');
  const a = alerts(t); eq(a.length, 1, 'admin alerts'); ok(Object.values(a[0]).some(v => /DD27-\d+/.test(String(v)) && /row 3/.test(String(v))), 'alert names both: ' + JSON.stringify(a[0]));
});
// Changed 2026-11-08 (native run): any ID match on another row with the same email alerts Admins.
T('ID borrowed from a response at another time (same email): saved without the ID, logged, Admins alerted', () => {
  const t = build(); t.form([{ id: 'FR-B', at: new Date(T0 + 61000), email: 'p1@t.org' }]);
  t.submit(t.respond(1, { 0: new Date(T0 + 61000), 2: 'Child B' })); t.submit(t.respond(1, { 2: 'Child A' }));
  eq(t.apps().length, 2, 'applicants'); ok(t.actions().includes('SUBMISSION_ID_MISMATCH'), 'audit'); eq(alerts(t).length, 1, 'alerts');
});
T('scan: the lock is taken once per imported row, so other users can save between rows', () => {
  const t = build(); since0(t); [2, 3, 4].forEach(i => t.respond(i)); const n = countLocks(t);
  eq(t.c.runSubmissionCatchUp_().imported, 3, 'imported'); eq(n.tries, 3, 'lock acquisitions');
});
T('scan: rows past the time budget are queued for the repair job, not held under the lock', () => withClock(clock => {
  const t = build(); since0(t); hookForm(t, [], () => clock.tick(91000)); const rows = [2, 3, 4, 5, 6].map(i => t.respond(i));
  const r = t.c.runSubmissionCatchUp_(); ok(r.imported >= 1 && r.imported < 5, 'imported ' + r.imported);
  const pending = rows.filter(row => t.props()['SUBMISSION_PENDING_' + row] === '0'); eq(pending.length, 5 - r.imported, 'queued for repair');
}));
T('repair job: one lock per row, stops at the time budget and reschedules itself', () => withClock(clock => {
  const t = build(); hookForm(t, [], () => {}); const rows = [1, 2, 3, 4, 5].map(i => t.respond(i));
  const create = t.c.createApplicantFromResponseRow_; t.c.createApplicantFromResponseRow_ = function () { clock.tick(91000); return create.apply(this, arguments); }; // each row takes 91 s
  rows.forEach(row => t.c.markSubmissionPending_(row)); const n = countLocks(t); t.c.processMissedSubmissions_();
  const done = t.apps().length; ok(done >= 1 && done < 5, 'imported ' + done); eq(n.tries, done, 'lock acquisitions');
  ok(t.c.ScriptApp.getProjectTriggers().some(x => x.getHandlerFunction() === 'processMissedSubmissions_'), 'rescheduled');
}));
T('an edited form response (same ID and row, new time) is still one applicant', () => {
  const t = build(); const rs = [{ id: 'FR-1', at: new Date(T0 + 60000), email: 'p1@t.org' }]; t.form(rs); const row = t.respond(1); t.submit(row);
  rs[0].at = new Date(T0 + 900000); t.R.rows[row - 1][0] = new Date(T0 + 900000); t.R.rows[row - 1][4] = 'Edited answer'; t.submit(row);
  eq(t.apps().length, 1, 'applicants'); ok(t.actions().includes('SUBMISSION_SKIPPED_DUPLICATE'), 'skipped');
});
T('a copy of an edited response (same ID and email, new time, another row) alerts Admins', () => {
  const t = build(); const rs = [{ id: 'FR-1', at: new Date(T0 + 60000), email: 'p1@t.org' }]; t.form(rs); const row = t.respond(1); t.submit(row);
  rs[0].at = new Date(T0 + 900000); t.R.rows[row - 1][0] = new Date(T0 + 900000); const copy = t.respond(1, { 0: new Date(T0 + 900000), 2: 'Copied' }); t.submit(copy);
  eq(t.apps().length, 2, 'applicants'); eq(alerts(t).length, 1, 'admin alerts');
});
