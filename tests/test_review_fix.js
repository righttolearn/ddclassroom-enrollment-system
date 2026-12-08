// Review fixes: (1) "Assign next" by grade and the reviewer grade filter use the standard grade, not the raw
// Form answer; (2) connecting a Form with thousands of earlier responses queues them in one write.
// usage: node test_review_fix.js <project>
const fs = require('fs'), path = require('path');
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const FORM7 = 'Grade 7 - صنف هفتم';
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 200)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };

// ---- Assign next N by grade ----
T('"Assign next" for "Grade 7" finds applicants whose Form answer is the two-language Grade 7 label', () => {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 10, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Assigned Reviewer', 'Review Batch', 'Submitted At', 'Gibbon Application Status', 'Updated At'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (i, k, v) => { s.A.rows[i][s.A.h(k)] = v; };
  for (let i = 1; i <= 10; i++) { set(i, 'Submitted At', new Date(2026, 0, 31 - i)); set(i, 'Applied Grade', i % 2 ? FORM7 : 'Grade 8'); set(i, 'Current Stage', 'PRE_APPLICATION_REVIEW'); set(i, 'Pre-Application Decision', 'PENDING'); }
  w.mk(SH.ASSIGNMENTS, ['Assignment ID', 'Applicant ID', 'Reviewer Email', 'Assigned By', 'Assigned At', 'Unassigned At', 'Assignment Status', 'Notes', 'Review Batch']);
  w.mk(SH.REVIEW_BATCHES, ['Batch ID', 'Reviewer Email', 'Start Applicant ID', 'End Applicant ID', 'Assigned By', 'Assigned At', 'Status', 'Notes', 'Updated At']);
  c.requireRole_ = () => ({ email: 'admin@test.org', role: 'ADMIN' }); c.__user = 'admin@test.org';
  const r = c.assignNextUnassignedFromWeb({ grade: 'Grade 7' }, 100, 'rev@test.org');
  eq(r.assigned, 5, 'assigned');
  s.A.all().filter(x => x['Assigned Reviewer']).forEach(x => eq(x['Applied Grade'], FORM7, 'grade'));
});

// ---- Reviewer page grade filter ----
T('the reviewer grade filter and grade chips compare the standard grade', () => {
  const html = fs.readFileSync(path.join(SRC, 'Reviewer.html'), 'utf8');
  ok(!/\.appliedGrade\s*===\s*preAppGradeFilter/.test(html), 'a filter still compares the raw Form answer with the selected grade');
  const m = /function gradeLabelForUi\(value\) \{[\s\S]*?\r?\n\}/.exec(html); ok(m, 'no grade normaliser on the reviewer page');
  const label = new Function(m[0] + '; return gradeLabelForUi;')();
  eq([label(FORM7), label('Grade 7'), label('Grade 11')], ['Grade 7', 'Grade 7', 'Grade 11'], 'labels');
  ok(/const grade = gradeLabelForUi\(applicant\.appliedGrade\);/.test(html), 'grade chips still count by the raw answer');
});

// ---- Connecting a Form that already has many responses ----
T('connecting a Form with 400 earlier responses queues all of them without per-row service calls', () => {
  const HEADERS = ['Timestamp', 'Email Address', 'Full name', 'Grade applying for'];
  const w = makeWorld(SRC), c = w.ctx, SH = w.K('SHEETS');
  const U = w.mk(SH.USERS, ['User Email', 'Full Name', 'Role', 'Active']); U.add({ 'User Email': 'super@test.org', 'Full Name': 'S', Role: 'SUPER_ADMIN', Active: 'YES' });
  w.mk(SH.SETTINGS, ['Setting', 'Value', 'Key']);
  const M = w.mk(SH.FORM_FIELD_MAP, ['Field Key', 'Form Question', 'Display Order', 'Show in Review', 'Applicant Field']);
  [['TIMESTAMP', 'Timestamp', 1, 'YES', 'Submitted At'], ['EMAIL', 'Email Address', 2, 'YES', 'Email'], ['FULL_NAME', 'Full name', 3, 'YES', 'Full Name'], ['APPLIED_GRADE', 'Grade applying for', 4, 'YES', 'Applied Grade']].forEach(r => M.rows.push(r));
  const R = w.mk(SH.RESPONSES, HEADERS.slice()); R.formUrl = 'https://docs.google.com/forms/d/F1/edit';
  w.mk(SH.APPLICANTS, ['Applicant ID', 'Full Name', 'Email', 'Applied Grade', 'Submitted At', 'Source Row', 'Current Stage', 'Pre-Application Decision', 'Created At', 'Updated At', 'Admissions Cycle', 'Intake ID', 'Response Key', 'Assigned Reviewer']);
  w.mk(SH.AUDIT_LOG, ['Audit ID', 'Applicant ID', 'User Email', 'Action', 'Previous Value', 'New Value', 'Details', 'Timestamp']);
  c.getAdmissionsConfiguration_ = () => ({ cycleId: 'ADM-2027' }); c.isMaintenanceMode_ = () => false; c.getActiveGrades_ = () => ['Grade 7']; c.__user = 'super@test.org';
  c.FormApp.DestinationType = { SPREADSHEET: 'SPREADSHEET' };
  const mkForm = (url, dest) => { const f = { dest, getId: () => 'ID-' + url, getTitle: () => 'F', getResponses: () => [], isAcceptingResponses: () => true, getPublishedUrl: () => url, getEditUrl: () => url,
    getDestinationId() { if (!f.dest) throw new Error('no destination'); return f.dest; }, getDestinationType: () => 'SPREADSHEET',
    setDestination(type, id) { f.dest = id; f.sheet = w.mk('Form Responses 2', HEADERS.slice()); f.sheet.formUrl = url;
      for (let i = 0; i < 400; i++) f.sheet.rows.push([new Date(Date.parse('2026-10-01T10:00:00Z') + i * 60000), `p${i}@t.org`, `Child ${i}`, FORM7]); return f; } };
    w.setForm(url, f); return f; };
  mkForm('https://docs.google.com/forms/d/F1/edit', 'SS1'); const URL2 = 'https://docs.google.com/forms/d/F2/edit'; mkForm(URL2, null);
  // Count the script-property and trigger calls a real run pays for one by one.
  const real = c.PropertiesService.getScriptProperties(), calls = { property: 0, triggers: 0 };
  const counted = { getProperty: k => { calls.property++; return real.getProperty(k); }, setProperty: (k, v) => { calls.property++; real.setProperty(k, v); }, deleteProperty: k => { calls.property++; real.deleteProperty(k); },
    getProperties: () => { calls.property++; return real.getProperties(); }, setProperties: o => { calls.property++; Object.keys(o).forEach(k => real.setProperty(k, o[k])); } };
  c.PropertiesService.getScriptProperties = () => counted;
  const listTriggers = c.ScriptApp.getProjectTriggers; c.ScriptApp.getProjectTriggers = () => { calls.triggers++; return listTriggers(); };
  const r = c.connectFormSource(URL2);
  eq(r.queuedResponses, 400, 'queued');
  const pending = Object.keys(real.getProperties()).filter(k => k.startsWith('SUBMISSION_PENDING_'));
  eq(pending.length, 400, 'pending rows');
  ok(c.ScriptApp.__triggers.some(x => x.getHandlerFunction() === 'processMissedSubmissions_'), 'repair not scheduled');
  ok(calls.property + calls.triggers < 60, `${calls.property} property calls and ${calls.triggers} trigger listings for 400 rows (3,800 rows would pass the 6-minute limit and leave rows unqueued)`);
});

// ---- Bulk import: the Form's response list is read once per run, not once per row ----
function lookupWorld(count) {
  const w = makeWorld(SRC), c = w.ctx, base = Date.parse('2026-10-01T10:00:00Z');
  const responses = Array.from({ length: count }, (_, i) => ({ id: 'R' + i, t: base + i * 60000, email: `p${i}@t.org` }));
  const calls = { list: 0 };
  c.FormApp = { openByUrl: () => ({ getResponses(since) { calls.list++; const from = since ? since.getTime() : 0;
    return responses.filter(r => r.t >= from).map(r => ({ getId: () => r.id, getTimestamp: () => new Date(r.t), getRespondentEmail: () => r.email })); } }) };
  const sheet = { getFormUrl: () => 'https://docs.google.com/forms/d/FORM/edit' };
  return { c, responses, calls, sheet, base };
}
T('importing 300 earlier responses reads the Form response list a few times, not 300 times, and finds every ID', () => {
  const t = lookupWorld(300), ids = t.responses.map(r => t.c.findFormResponseId_(t.sheet, r.t, r.email));
  eq(ids, t.responses.map(r => r.id), 'ids'); ok(t.calls.list <= 3, t.calls.list + ' reads of the response list for 300 rows');
});
T('a response that arrives after the list was read is still found (the list is read again)', () => {
  const t = lookupWorld(5); t.c.findFormResponseId_(t.sheet, t.responses[0].t, t.responses[0].email);
  const late = Date.now() + 1000; t.responses.push({ id: 'LATE', t: late, email: 'late@t.org' }); // submitted after the list was read
  eq(t.c.findFormResponseId_(t.sheet, late, 'late@t.org'), 'LATE', 'late response');
});
T('an ambiguous match (two responses, same email, same moment) still gives no ID', () => {
  const t = lookupWorld(3); t.responses.push({ id: 'DUP', t: t.responses[1].t + 1000, email: t.responses[1].email });
  eq(t.c.findFormResponseId_(t.sheet, t.responses[1].t, t.responses[1].email), '', 'ambiguous');
});

// ---- Repair job: a run stopped by Google's time limit must not leave waiting rows unscheduled ----
function repairWorld() {
  const w = makeWorld(SRC), c = w.ctx, P = c.PropertiesService.getScriptProperties(), H = w.K('SUBMISSION_REPAIR_HANDLER'), PREFIX = w.K('SUBMISSION_PENDING_PREFIX'), BUDGET = w.K('SUBMISSION_REPAIR_BUDGET_MS');
  const delays = [], real = c.ScriptApp.newTrigger;
  c.ScriptApp.newTrigger = h => { const b = real(h); return { timeBased: () => { const tb = b.timeBased(); return Object.assign({}, tb, { after: ms => { delays.push(ms); return tb.after(ms); } }); } }; };
  c.isMaintenanceMode_ = () => false; c.getActiveFormSource_ = () => ({ sourceId: 'SRC-1' }); c.getFormSourceSheet_ = () => ({}); c.checkFormMappingForSheet_ = () => [];
  [2, 3, 4].forEach(r => P.setProperty(PREFIX + r, '0'));
  const scheduled = () => c.ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === H).length;
  return { c, P, delays, scheduled, H, BUDGET };
}
T('while the repair job runs, a later run is already scheduled (so a stopped run is picked up again)', () => {
  const t = repairWorld(); const seen = [];
  t.c.importResponseRowWithLock_ = () => { seen.push(t.scheduled()); return { ok: true }; };
  t.c.processMissedSubmissions_();
  eq(seen, [1, 1, 1], 'scheduled during the run');
  ok(t.delays.some(ms => ms > t.BUDGET + 60000), 'the safety run must start after this run can have ended: ' + JSON.stringify(t.delays));
});
T('when every waiting row is imported, no repair run is left scheduled', () => {
  const t = repairWorld(); t.c.importResponseRowWithLock_ = () => ({ ok: true }); t.c.processMissedSubmissions_(); eq(t.scheduled(), 0, 'left scheduled');
});
T('rows held because the question map does not fit leave no repair run scheduled', () => {
  const t = repairWorld(); t.c.importResponseRowWithLock_ = () => { const e = new Error('hold'); e.formMappingHold = true; throw e; };
  t.c.processMissedSubmissions_(); eq(t.scheduled(), 0, 'left scheduled');
});
