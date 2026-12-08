// Phase 3 Field Map v2: PREFIX/EXACT matching, ambiguity refused, map checks, import held on a
// mapping problem (never imported wrongly), Admin alert once per problem set, Super Admin editor.
// usage: node test_fieldmap.js <project>
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const T0 = Date.parse('2026-11-01T10:00:00Z');

// Head's real Form headers and Field Map (question texts only), read 2026-11-08.
const HEAD_HEADERS = ['Timestamp', 'Email Address', 'Your full name: \nنام مکمل تان (نام و تخلص):',
  'Your date of birth according to your ID:\nتاریخ تولد شما مطابق به تذکره/پاسپورت - به میلادی: ', 'Your gender:\nجنسیت شما:',
  'The last grade you completed:\nآخرین صنفی که تکمیل کرده‌اید:‌',
  'A telephone, Whatsapp, Signal or Viber number where we can reach you:\nشماره‌ی تیلفون، واتس‌آپ، سیگنال و یا وایبر تان که بتوانیم با شما تماس بگیریم: ',
  'Your city, province and country of current residence: \nشهر و ولایتی که اکنون در آنجا زنده‌گی می‌کنید:', 'Are you completing this form yourself?\nآیا این فورم را خودتان خانه‌پری می‌کنید؟',
  'If you answered no, please provide the name of the person completing it on your behalf, along with their relationship to you.\nاگر پاسخ تان، نخیر است، لطفاً نام فردی که این فرم را به جای شما تکمیل می‌کند و نسبت او با خودتان را بنویسید:',
  'How did you hear about DD Classroom?\nدر باره‌ی لیسه‌ی آنلاین درخت دانش چگونه اطلاع حاصل کردید؟', 'Do you agree to the terms and conditions?\nآیا با شرایط و ضوابط موافق هستید؟',
  'Which grade are you applying for:\nبرای کدام صنف درخواست می‌دهید؟  '];
const HEAD_MAP = [['TIMESTAMP', 'Timestamp', 1, 'YES', 'Submitted At'], ['EMAIL', 'Email Address', 2, 'YES', 'Email'], ['FULL_NAME', 'Your full name:', 3, 'YES', 'Full Name'],
  ['DATE_OF_BIRTH', 'Your date of birth according to your ID:', 4, 'YES', ''], ['GENDER', 'Your gender:', 5, 'YES', ''], ['LAST_GRADE', 'The last grade you completed:', 6, 'YES', ''],
  ['APPLIED_GRADE', 'Which grade are you applying for:', 7, 'YES', 'Applied Grade'], ['PHONE', 'A telephone, Whatsapp, Signal or Viber number where we can reach you:', 8, 'YES', ''],
  ['CURRENT_RESIDENCE', 'Your city, province and country of current residence:', 9, 'YES', ''], ['COMPLETED_BY_APPLICANT', 'Are you completing this form yourself?', 10, 'YES', ''],
  ['COMPLETED_ON_BEHALF', 'If you answered no, please provide the name of the person completing it on your behalf, along with their relationship to you.', 11, 'YES', ''],
  ['REFERRAL_SOURCE', 'How did you hear about DD Classroom?', 12, 'YES', ''], ['TERMS_ACCEPTED', 'Do you agree to the terms and conditions?', 13, 'YES', '']];
const HEAD_COLUMNS = [0, 1, 2, 3, 4, 5, 12, 6, 7, 8, 9, 10, 11];

const MAP_H = ['Field Key', 'Form Question', 'Display Order', 'Show in Review', 'Applicant Field'];
const FIELD_MAP = [['TIMESTAMP', 'Timestamp', 1, 'YES', 'Submitted At'], ['EMAIL', 'Email Address', 2, 'YES', 'Email'],
  ['FULL_NAME', 'Full name', 3, 'YES', 'Full Name'], ['APPLIED_GRADE', 'Grade applying for', 4, 'YES', 'Applied Grade'], ['EXTRA', 'Why us', 5, 'YES', '']];
const RESP_H = ['Timestamp', 'Email Address', 'Full name', 'Grade applying for', 'Why us\nچرا ما'];
const APP_H = ['Applicant ID', 'Full Name', 'Email', 'Applied Grade', 'Submitted At', 'Source Row', 'Current Stage', 'Pre-Application Decision', 'Created At', 'Updated At', 'Admissions Cycle', 'Intake ID', 'Response Key'];

function build(opts = {}) {
  const w = makeWorld(SRC), c = w.ctx, SH = w.K('SHEETS');
  const U = w.mk(SH.USERS, ['User Email', 'Full Name', 'Role', 'Active']);
  U.add({ 'User Email': 'super@test.org', 'Full Name': 'S', Role: 'SUPER_ADMIN', Active: 'YES' });
  U.add({ 'User Email': 'admin@test.org', 'Full Name': 'A', Role: 'ADMIN', Active: 'YES' });
  U.add({ 'User Email': 'rev@test.org', 'Full Name': 'R', Role: 'REVIEWER', Active: 'YES' });
  w.mk(SH.SETTINGS, ['Setting', 'Value', 'Key']);
  const M = w.mk(SH.FORM_FIELD_MAP, (opts.mapHeaders || MAP_H).slice()); (opts.map || FIELD_MAP).forEach(r => M.rows.push(r.slice()));
  const R = w.mk(SH.RESPONSES, (opts.headers || RESP_H).slice());
  const A = w.mk(SH.APPLICANTS, APP_H), L = w.mk(SH.AUDIT_LOG, ['Audit ID', 'Applicant ID', 'User Email', 'Action', 'Previous Value', 'New Value', 'Details', 'Timestamp']);
  c.getAdmissionsConfiguration_ = () => ({ cycleId: 'ADM-2027' }); c.findOpenIntakeIdForGrade_ = () => 'INT-00001'; c.isMaintenanceMode_ = () => false;
  c.__user = 'super@test.org';
  const ss = c.SpreadsheetApp.getActiveSpreadsheet();
  const respond = i => { R.rows.push([new Date(T0 + i * 60000), `p${i}@t.org`, `Child ${i}`, 'Grade 7', 'Because']); return R.rows.length; };
  const submit = row => c.onPreApplicationSubmit({ range: { getSheet: () => R, getRow: () => row } });
  const as = (u, f) => { c.__user = u; w.reset(); try { return { value: f() }; } catch (e) { return { error: e.message }; } finally { c.__user = 'super@test.org'; } };
  const notes = () => { const N = w.sheets[w.K('SHEETS').NOTIFICATIONS]; return N ? N.rows.slice(1) : []; };
  return { w, c, ss, M, R, A, L, respond, submit, as, notes, actions: () => L.all().map(r => r.Action), apps: () => A.all(),
    props: () => c.PropertiesService.getScriptProperties().getProperties(), triggers: () => c.ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()) };
}
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 220)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const snapshot = sheet => JSON.stringify(sheet.rows);
const pending = t => Object.keys(t.props()).filter(k => k.startsWith(t.w.K('SUBMISSION_PENDING_PREFIX')));
const rows = t => t.c.getFormFieldMapEditorData().rows;
// Phase 4 saves answers at import; these tests check the response-sheet path, so they clear saved answers (no-op before Phase 4).
const noSaved = t => { const s = t.w.sheets['Applicant Answers']; if (s) s.rows.length = 1; };

// --- Matching ---------------------------------------------------------------
T("Head's 13 mappings: each matches the same single column as before, with no problems (blank Match = PREFIX)", () => {
  const t = build({ map: HEAD_MAP, headers: HEAD_HEADERS }); const map = t.c.getFormFieldMap_();
  eq(map.map(f => t.c.findFormFieldIndex_(HEAD_HEADERS, f.questionPrefix, f.match)), HEAD_COLUMNS, 'columns');
  eq(map.map(f => f.match), HEAD_MAP.map(() => 'PREFIX'), 'match');
  eq(t.c.validateFormFieldMap_(map, HEAD_HEADERS), [], 'problems');
});
T('EXACT matches the whole header only', () => {
  const t = build(); const h = HEAD_HEADERS;
  eq(t.c.findFormFieldIndex_(h, h[2], 'EXACT'), 2, 'full header'); eq(t.c.findFormFieldIndex_(h, 'Your full name:', 'EXACT'), -1, 'first line only');
  eq(t.c.findFormFieldIndex_(h, 'Your full name:', 'PREFIX'), 2, 'prefix');
});
T('an ambiguous question never selects the first column: no match, and the check says why', () => {
  const t = build(); const h = ['Timestamp', 'Email Address', 'Email Address of parent'];
  eq(t.c.findFormFieldIndex_(h, 'Email Address', 'PREFIX'), -1, 'index');
  eq(t.c.getMappedFormValue_(h, ['t', 'kid@x', 'mum@x'], [{ key: 'EMAIL', questionPrefix: 'Email Address', match: 'PREFIX' }], 'EMAIL'), '', 'value');
  eq(t.c.findFormFieldIndex_(h, 'Email Address', 'EXACT'), 1, 'EXACT resolves it');
  const p = t.c.validateFormFieldMap_([{ key: 'EMAIL', questionPrefix: 'Email Address', match: 'PREFIX' }], h).filter(x => x.key === 'EMAIL');
  ok(p.length === 1 && /2 columns/.test(p[0].message), JSON.stringify(p));
});
T('the check reports every kind of problem in plain words', () => {
  const t = build(); const h = ['Timestamp', 'Email Address', 'Full name', 'Grade', 'Why us'];
  const map = [{ key: 'TIMESTAMP', questionPrefix: 'Timestamp', match: 'PREFIX' }, { key: 'EMAIL', questionPrefix: 'Email Address', match: 'PREFIX' },
    { key: 'EMAIL', questionPrefix: 'Email Address', match: 'PREFIX' }, { key: 'EXTRA', questionPrefix: '', match: 'PREFIX' }, { key: 'GONE', questionPrefix: 'Deleted question', match: 'PREFIX' },
    { key: 'SAME', questionPrefix: 'Timestamp', match: 'EXACT' }, { key: 'ODD', questionPrefix: 'Why us', match: 'SOMETIMES' }, { key: 'bad key', questionPrefix: 'Grade', match: 'PREFIX' }];
  const text = t.c.validateFormFieldMap_(map, h).map(p => p.key + ': ' + p.message).join('\n');
  [/FULL_NAME: .*required/i, /APPLIED_GRADE: .*required/i, /EMAIL: .*more than once/i, /EXTRA: .*no Form question/i, /GONE: .*no column/i,
    /SAME: .*same column as TIMESTAMP/i, /ODD: .*Match/i, /bad key: .*field name/i].forEach(re => ok(re.test(text), 'missing ' + re + '\n' + text));
});

// --- Intake guard -------------------------------------------------------------
const freshHeaders = t => { const k = t.c.CacheService.getScriptCache(); k.remove(t.w.K('CACHE').FORM_FIELD_MAP); k.remove(t.c.getSheetHeaderCacheKey_(t.R)); }; // a later execution
const breakExtra = t => { t.R.rows[0].push('Why us (old)'); freshHeaders(t); }; // EXTRA now matches 2 columns
T('a mapping problem holds the response: not imported, marked waiting, one problem alert for Admins (no email)', () => {
  const t = build(); breakExtra(t); const before = snapshot(t.R);
  t.submit(t.respond(1)); t.submit(t.respond(2));
  eq(t.apps().length, 0, 'applicants'); eq(pending(t).length, 2, 'waiting'); eq(t.actions().filter(a => a === 'FORM_MAPPING_PROBLEM').length, 1, 'one problem audit');
  ok(!t.actions().includes('SUBMISSION_IMPORT_FAILED'), 'not logged as an import failure');
  const alerts = t.notes(); eq(alerts.length, 2, 'one alert per Admin/Super Admin'); ok(alerts.every(r => /EXTRA/.test(r[3]) && /Settings/.test(r[3])), alerts.map(r => r[3]).join(' / '));
  ok(!t.triggers().includes(t.w.K('SUBMISSION_REPAIR_HANDLER')), 'no repair run scheduled while the map is wrong');
  eq(JSON.parse(snapshot(t.R)).slice(0, 1), JSON.parse(before).slice(0, 1), 'response headers untouched');
});
T('a required question missing from the Form also holds the response instead of failing', () => {
  const t = build(); t.R.rows[0][2] = 'Name of student'; t.submit(t.respond(1));
  eq(t.apps().length, 0, 'applicants'); eq(pending(t).length, 1, 'waiting'); ok(t.actions().includes('FORM_MAPPING_PROBLEM'), 'audit');
});
T('the repair job waits while the map is wrong: no import, no retries used, not rescheduled', () => {
  const t = build(); breakExtra(t); t.submit(t.respond(1)); const props = JSON.stringify(t.props());
  t.c.processMissedSubmissions_(); t.c.processMissedSubmissions_();
  eq(t.apps().length, 0, 'applicants'); eq(JSON.stringify(t.props()), props, 'attempts unchanged'); ok(!t.actions().includes('SUBMISSION_REPAIR_FAILED'), 'not given up');
  ok(!t.triggers().includes(t.w.K('SUBMISSION_REPAIR_HANDLER')), 'not rescheduled'); eq(t.actions().filter(a => a === 'FORM_MAPPING_PROBLEM').length, 1, 'still one alert');
});
T('the catch-up scan does not import while the map is wrong', () => {
  const t = build(); t.c.PropertiesService.getScriptProperties().setProperty('SUBMISSION_CATCH_UP_SINCE', String(T0 - 1)); breakExtra(t); t.respond(1);
  const r = t.c.runSubmissionCatchUp_(); eq(r.skipped, 'mapping', 'skipped'); eq(t.apps().length, 0, 'applicants');
});
T('after a Super Admin saves a valid map, held responses are imported once and the restore is recorded', () => {
  const t = build(); breakExtra(t); const r1 = t.respond(1), r2 = t.respond(2); t.submit(r1); t.submit(r2);
  const data = t.c.getFormFieldMapEditorData(); const fixed = data.rows.map(r => r.key === 'EXTRA' ? Object.assign({}, r, { question: 'Why us\nچرا ما', match: 'EXACT' }) : r);
  t.c.saveFormFieldMap(fixed, data.version); ok(t.triggers().includes(t.w.K('SUBMISSION_REPAIR_HANDLER')), 'repair scheduled');
  t.c.processMissedSubmissions_(); t.c.processMissedSubmissions_();
  eq(t.apps().map(a => a['Source Row']), [r1, r2], 'imported once each'); eq(pending(t), [], 'nothing waiting');
  ok(t.actions().includes('FORM_MAPPING_RESTORED'), 'restored audit'); eq(t.R.rows.length, 3, 'response rows unchanged');
});
T('a map fixed directly in the sheet is noticed by the next submission, which also resumes held responses', () => {
  const t = build(); breakExtra(t); const r1 = t.respond(1); t.submit(r1);
  t.R.rows[0].pop(); freshHeaders(t);
  const r2 = t.respond(2); t.submit(r2); t.c.processMissedSubmissions_();
  eq(t.apps().map(a => a['Source Row']).sort(), [r1, r2], 'both imported'); ok(t.actions().includes('FORM_MAPPING_RESTORED'), 'restored');
});
T('a healthy map adds no audit rows, alerts or property writes to a normal submission', () => {
  const t = build(); t.submit(t.respond(1)); eq(t.apps().length, 1, 'imported');
  ok(!t.actions().some(a => /FORM_MAPPING/.test(a)), 'no mapping audit'); eq(t.notes().length, 0, 'no alerts'); eq(pending(t), [], 'nothing waiting');
});

// --- Editor (Super Admin) -------------------------------------------------------
T('editor data: Super Admin only; rows with required flags, real headers, unmapped columns and status', () => {
  const t = build({ headers: RESP_H.concat(['New question\nسوال']) });
  ok(/not authorized/i.test(t.as('admin@test.org', () => t.c.getFormFieldMapEditorData()).error || ''), 'Admin refused');
  const d = t.c.getFormFieldMapEditorData();
  eq(d.rows.map(r => [r.key, r.required, r.match, r.column]), [['TIMESTAMP', true, 'PREFIX', 0], ['EMAIL', true, 'PREFIX', 1], ['FULL_NAME', true, 'PREFIX', 2], ['APPLIED_GRADE', true, 'PREFIX', 3], ['EXTRA', false, 'PREFIX', 4]], 'rows');
  eq(d.headers.map(h => h.firstLine), ['Timestamp', 'Email Address', 'Full name', 'Grade applying for', 'Why us', 'New question'], 'headers');
  eq(d.unmapped, [5], 'unmapped'); eq(d.problems, [], 'problems'); ok(d.version, 'version');
});
T('Check mapping writes nothing and reports each row', () => {
  const t = build(); const before = snapshot(t.M); const d = t.c.getFormFieldMapEditorData();
  const r = t.c.checkFormFieldMap(d.rows.concat([{ key: 'DUP', question: 'Full name', match: 'PREFIX', showInReview: true, displayOrder: 6 }]));
  eq(snapshot(t.M), before, 'sheet unchanged'); ok(/same column as FULL_NAME/.test(r.problems.map(p => p.message).join()), JSON.stringify(r.problems));
  eq(r.rows.find(x => x.key === 'EXTRA').column, 4, 'column');
});
T('Save refuses an invalid map, a removed required field, a stale version, and non-Super Admins; the sheet stays unchanged', () => {
  const t = build(); const before = snapshot(t.M); const d = t.c.getFormFieldMapEditorData();
  const tries = [d.rows.map(r => r.key === 'EXTRA' ? Object.assign({}, r, { question: '' }) : r), d.rows.filter(r => r.key !== 'EMAIL')];
  tries.forEach((rs, i) => ok(t.as('super@test.org', () => t.c.saveFormFieldMap(rs, d.version)).error, 'try ' + i + ' saved'));
  ok(/changed/i.test(t.as('super@test.org', () => t.c.saveFormFieldMap(d.rows, 'old-version')).error || ''), 'stale');
  ok(t.as('admin@test.org', () => t.c.saveFormFieldMap(d.rows, d.version)).error, 'Admin saved'); eq(snapshot(t.M), before, 'sheet unchanged');
});
T('Save writes a valid map: Match column added, Applicant Field kept, rows added/removed/reordered, cache cleared, audited', () => {
  const t = build({ headers: RESP_H.concat(['New question\nسوال']) }); t.c.getFormFieldMap_(); const d = t.c.getFormFieldMapEditorData();
  const rows2 = d.rows.filter(r => r.key !== 'EXTRA').map(r => r.key === 'FULL_NAME' ? Object.assign({}, r, { showInReview: false, displayOrder: 9 }) : r)
    .concat([{ key: 'NEW_QUESTION', question: 'New question\nسوال', match: 'EXACT', showInReview: true, displayOrder: 5 }]);
  const res = t.c.saveFormFieldMap(rows2, d.version); ok(res.rows, 'returns editor data');
  const all = t.M.all(); eq(all.map(r => [r['Field Key'], r.Match, r['Applicant Field']]), [['TIMESTAMP', 'PREFIX', 'Submitted At'], ['EMAIL', 'PREFIX', 'Email'], ['FULL_NAME', 'PREFIX', 'Full Name'], ['APPLIED_GRADE', 'PREFIX', 'Applied Grade'], ['NEW_QUESTION', 'EXACT', '']], 'sheet');
  eq([all[2]['Show in Review'], String(all[2]['Display Order'])], ['NO', '9'], 'full name edits');
  const map = t.c.getFormFieldMap_(); eq(map.find(f => f.key === 'NEW_QUESTION').match, 'EXACT', 'cache cleared'); ok(!map.some(f => f.key === 'EXTRA'), 'removed');
  ok(t.L.all().some(r => r.Action === 'FORM_FIELD_MAP_UPDATED' && /NEW_QUESTION/.test(r.Details) && /EXTRA/.test(r.Details)), 'audit');
  t.submit(t.respond(1)); eq(t.apps().length, 1, 'intake works with the new map');
});
T("saving Head's 13 mappings unchanged keeps them working exactly as before", () => {
  const t = build({ map: HEAD_MAP, headers: HEAD_HEADERS }); const d = t.c.getFormFieldMapEditorData(); eq(d.problems, [], 'problems');
  t.c.saveFormFieldMap(d.rows, d.version); const map = t.c.getFormFieldMap_();
  eq(map.map(f => [f.key, f.questionPrefix]), HEAD_MAP.map(r => [r[0], r[1]]), 'same rows'); eq(map.map(f => t.c.findFormFieldIndex_(HEAD_HEADERS, f.questionPrefix, f.match)), HEAD_COLUMNS, 'columns');
});

// --- Screens never show a guessed value -------------------------------------------
T('Admin column export leaves an ambiguous question blank instead of showing another column', () => {
  const t = build(); t.submit(t.respond(1)); noSaved(t); const id = t.apps()[0]['Applicant ID'];
  t.c.__user = 'admin@test.org'; eq(Object.keys(t.c.getApplicantFormColumn([id], 'EXTRA').values).length, 1, 'works when clear');
  breakExtra(t); eq(t.c.getApplicantFormColumn([id], 'EXTRA').values, {}, 'blank when ambiguous');
});
T('Admin edit list leaves out an ambiguous question, so it cannot be edited', () => {
  const t = build(); t.submit(t.respond(1)); noSaved(t); const a = t.apps()[0]; breakExtra(t);
  const f = t.c.getApplicantFormAnswers_(t.R, a); ok(!f.fields.some(x => x.key === 'EXTRA'), JSON.stringify(f.fields));
});

// --- Native finding (2026-11-08): screens read a cached copy of the response headers (30 min). ----------------
T('after Save, screens read a newly mapped Form question straight away (cached response headers are refreshed)', () => {
  const t = build(); t.submit(t.respond(1)); noSaved(t); const id = t.apps()[0]['Applicant ID'];
  t.c.__user = 'admin@test.org'; t.c.getApplicantFormColumn([id], 'EXTRA'); // a screen caches the headers
  t.R.rows[0].push('Favourite subject\nمضمون'); t.R.rows[1].push('Maths');      // a question added in the Form
  t.c.__user = 'super@test.org'; const d = t.c.getFormFieldMapEditorData();
  t.c.saveFormFieldMap(d.rows.concat([{ key: 'FAVOURITE', question: 'Favourite subject', match: 'PREFIX', showInReview: true, displayOrder: 6 }]), d.version);
  t.c.__user = 'admin@test.org'; eq(t.c.getApplicantFormColumn([id], 'FAVOURITE').values[id], 'Maths', 'value right after Save');
});
T('when the map stops or starts matching the Form, the cached response headers are refreshed too', () => {
  const t = build(); t.submit(t.respond(1)); noSaved(t); t.c.__user = 'admin@test.org'; t.c.getApplicantFormColumn([t.apps()[0]['Applicant ID']], 'EXTRA');
  const key = t.c.getSheetHeaderCacheKey_(t.R), cache = t.c.CacheService.getScriptCache(); ok(cache.get(key), 'cached');
  t.c.reportFormMappingStatus_(t.ss, [{ key: 'EXTRA', message: 'x' }]); ok(!cache.get(key), 'cleared on problem');
  t.c.getApplicantFormColumn([t.apps()[0]['Applicant ID']], 'EXTRA'); ok(cache.get(key), 'cached again');
  t.c.reportFormMappingStatus_(t.ss, []); ok(!cache.get(key), 'cleared on restore');
});
