// Phase 4 answer snapshots: answers saved apart from the Form, readers, Admin corrections, Form edits, backfill.
// usage: node test_answers.js <project>
// Parity tests run the same scenario on the frozen Phase 3 baseline and compare outputs.
const path = require('path');
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const BASE = path.join(__dirname, 'reference', 'phase3_fieldmap');
const T0 = Date.parse('2026-11-01T10:00:00Z');

// Head's real Form headers and Field Map (question texts only).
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
const MAP_H = ['Field Key', 'Form Question', 'Display Order', 'Show in Review', 'Applicant Field'];
const APP_H = ['Applicant ID', 'Full Name', 'Email', 'Applied Grade', 'Submitted At', 'Source Row', 'Current Stage', 'Pre-Application Decision', 'Created At', 'Updated At', 'Admissions Cycle', 'Intake ID', 'Response Key', 'Assigned Reviewer'];
const AUDIT_H = ['Audit ID', 'Applicant ID', 'User Email', 'Action', 'Previous Value', 'New Value', 'Details', 'Timestamp'];

const responseRow = i => [new Date(T0 + i * 60000), `p${i}@t.org`, `Child ${i}`, '2012-01-0' + (i % 9 + 1), i % 2 ? 'Male - مرد' : 'Female - زن', 'Grade 6',
  '07000000' + i, 'Kabul', 'Yes - بلی', '', 'Facebook', 'Yes', 'Grade 7 - صنف هفتم'];

function answersWorld(src = SRC, opts = {}) {
  const w = makeWorld(src), c = w.ctx, SH = w.K('SHEETS');
  const U = w.mk(SH.USERS, ['User Email', 'Full Name', 'Role', 'Active']);
  U.add({ 'User Email': 'super@test.org', 'Full Name': 'S', Role: 'SUPER_ADMIN', Active: 'YES' });
  U.add({ 'User Email': 'admin@test.org', 'Full Name': 'A', Role: 'ADMIN', Active: 'YES' });
  U.add({ 'User Email': 'rev@test.org', 'Full Name': 'R', Role: 'REVIEWER', Active: 'YES' });
  w.mk(SH.SETTINGS, ['Setting', 'Value', 'Key']);
  const M = w.mk(SH.FORM_FIELD_MAP, MAP_H.slice()); HEAD_MAP.forEach(r => M.rows.push(r.slice()));
  const R = w.mk(SH.RESPONSES, HEAD_HEADERS.slice());
  const A = w.mk(SH.APPLICANTS, APP_H.slice()), L = w.mk(SH.AUDIT_LOG, AUDIT_H.slice());
  c.getAdmissionsConfiguration_ = () => ({ cycleId: 'ADM-2027' }); c.findOpenIntakeIdForGrade_ = () => 'INT-00001'; c.isMaintenanceMode_ = () => false;
  c.getActiveGrades_ = () => ['Grade 6', 'Grade 7']; c.__user = 'super@test.org';
  const ss = c.SpreadsheetApp.getActiveSpreadsheet();
  const respond = i => { R.rows.push(responseRow(i)); return R.rows.length; };
  const submit = row => c.onPreApplicationSubmit({ range: { getSheet: () => R, getRow: () => row } });
  for (let i = 1; i <= (opts.applicants == null ? 3 : opts.applicants); i++) submit(respond(i));
  const as = (u, f) => { const prev = c.__user; c.__user = u; w.reset(); try { return { value: f() }; } catch (e) { return { error: e.message }; } finally { c.__user = prev; } };
  const freshHeaders = () => { const k = c.CacheService.getScriptCache(); k.remove(w.K('CACHE').FORM_FIELD_MAP); k.remove(c.getSheetHeaderCacheKey_(R)); };
  return { w, c, ss, SH, M, R, A, L, respond, submit, as, freshHeaders, ids: () => A.all().map(a => a['Applicant ID']),
    actions: () => L.all().map(r => r.Action), answers: () => { const s = w.sheets['Applicant Answers']; return s ? s.all() : []; },
    questions: () => { const s = w.sheets['Answer Questions']; return s ? s.all() : []; } };
}
// What the three answer screens show today, for every applicant.
function screens(t) {
  const out = {};
  t.ids().forEach((id, i) => {
    const row = i + 2;
    t.c.__user = 'admin@test.org';
    const review = t.c.getApplicantFormReviewData_(t.A, t.R, row, null, id).fields.map(f => [f.key, f.label, f.value]);
    const edit = t.c.getApplicantEditDetails(id).answers.map(f => [f.key, f.label, f.value]);
    out[id] = { review, edit };
  });
  t.c.__user = 'admin@test.org'; out.column = t.c.getApplicantFormColumn(t.ids(), 'GENDER').values;
  return out;
}
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 300)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a).slice(0, 400)}, expected ${JSON.stringify(b).slice(0, 400)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const responseSnapshot = t => JSON.stringify(t.R.rows);

// --- Task 1: today's output (parity with the frozen Phase 3 baseline) ---------------------------------
T('fixture imports 3 applicants on both baselines', () => { eq(answersWorld(BASE).ids().length, 3, 'baseline'); eq(answersWorld().ids().length, 3, 'phase 4'); });
T('Reviewer/Admin answers, Admin edit list and column export match the Phase 3 baseline', () => eq(screens(answersWorld()), screens(answersWorld(BASE)), 'screens'));

// --- Task 2: answers saved at import (the first submission is final; Form response editing is off) ----
const saved = (t, id) => { const r = t.answers().find(a => a['Applicant ID'] === id); return r ? Object.assign({}, r, { a: JSON.parse(r['Answers JSON']) }) : null; };
T('import saves one answers row with every column, and its question set with labels and map', () => {
  const t = answersWorld(), rows = t.answers(); eq(rows.length, 3, 'answers rows');
  const s = saved(t, 'DD27-00001'); eq(Object.keys(s.a), ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], 'columns');
  eq([s.a['2'], s.a['4'], s.a['12']], ['Child 1', 'Male - مرد', 'Grade 7 - صنف هفتم'], 'values'); eq([s['Source Row'], s['Saved By']], [2, 'IMPORT'], 'meta');
  const q = t.questions(); eq(q.length, 1, 'one question set'); eq(q[0]['Question Set ID'], s['Question Set ID'], 'set id');
  eq(JSON.parse(q[0]['Headers JSON'])[4], HEAD_HEADERS[4], 'label kept'); eq(JSON.parse(q[0]['Map JSON']).APPLIED_GRADE, 12, 'map');
});
T('a new Form column creates a new question set; earlier applicants keep theirs', () => {
  const t = answersWorld(); const before = saved(t, 'DD27-00001')['Question Set ID'];
  t.R.rows[0].push('Favourite subject\nمضمون'); t.freshHeaders(); const r = t.respond(4); t.R.rows[r - 1].push('Maths'); t.submit(r);
  eq(t.questions().length, 2, 'sets'); eq(saved(t, 'DD27-00001')['Question Set ID'], before, 'old applicant unchanged'); eq(saved(t, 'DD27-00004').a['13'], 'Maths', 'new column saved');
});
T('a re-fired submission adds no second answers row', () => { const t = answersWorld(); t.submit(2); t.submit(3); eq(t.answers().length, 3, 'rows'); });
T('if saving answers fails, the applicant is still imported and the failure is logged', () => {
  const t = answersWorld(); t.c.saveAnswerRow_ = () => { throw new Error('SIMULATED'); }; t.submit(t.respond(4));
  eq(t.ids().length, 4, 'applicants'); ok(t.actions().includes('ANSWER_SAVE_FAILED'), 'logged'); eq(t.answers().length, 3, 'no row');
});
T('an answer too long for one cell is cut, the import succeeds, and history says so', () => {
  const t = answersWorld(); const r = t.respond(4); t.R.rows[r - 1][10] = 'x'.repeat(60000); t.submit(r);
  const s = saved(t, 'DD27-00004'); ok(s && s['Answers JSON'].length <= t.w.K('ANSWER_CELL_MAX'), 'fits'); ok(t.actions().includes('ANSWER_TRUNCATED'), 'logged'); eq(t.ids().length, 4, 'imported');
});
T('a held response (map does not fit the Form) saves no answers', () => {
  const t = answersWorld(); t.R.rows[0][4] = 'Gender renamed'; t.freshHeaders(); t.submit(t.respond(4)); eq(t.answers().length, 3, 'rows');
});
T('a retried or duplicate submission never overwrites saved answers, even if the response row changed', () => {
  const t = answersWorld(); const before = t.answers().find(a => a['Applicant ID'] === 'DD27-00001')['Answers JSON'];
  t.R.rows[1][7] = 'Changed in the sheet'; t.submit(2); t.c.processMissedSubmissions_(); t.c.captureApplicantAnswers_(t.ss, 'DD27-00001', t.R, 2, 'IMPORT');
  eq(t.answers().find(a => a['Applicant ID'] === 'DD27-00001')['Answers JSON'], before, 'unchanged'); eq([t.answers().length, t.ids().length], [3, 3], 'rows');
});

// --- Task 3: readers use saved answers ---------------------------------------------------------------------
const reviewOf = (t, id) => { t.c.__user = 'admin@test.org'; const row = t.ids().indexOf(id) + 2; return t.c.getApplicantFormReviewData_(t.A, t.R, row, null, id).fields; };
T('with saved answers, the screens read nothing from the response sheet', () => {
  const t = answersWorld(); t.w.reset(); screens(t); eq(t.w.C.cells[t.R.name] || 0, 0, 'response cells read');
});
T("renaming a Form question (and re-pointing the map) does not change an existing applicant's answers", () => {
  const t = answersWorld(), before = screens(t);
  t.R.rows[0][4] = 'Gender (renamed):\nجنسیت'; t.M.rows[5][1] = 'Gender (renamed):'; t.R.rows[2][4] = 'changed in sheet'; t.freshHeaders();
  const after = screens(t); eq(after['DD27-00002'].review, before['DD27-00002'].review, 'review'); eq(after['DD27-00002'].edit, before['DD27-00002'].edit, 'edit'); eq(after.column, before.column, 'export');
});
T('duplicate Form headers no longer break screens for applicants with saved answers', () => {
  const t = answersWorld(); t.R.rows[0].push(t.R.rows[0][10]); t.freshHeaders(); const f = reviewOf(t, 'DD27-00001'); eq(f.find(x => x.key === 'REFERRAL_SOURCE').value, 'Facebook', 'value');
});
T('a question added to the map later shows "Not asked when this application was submitted"', () => {
  const t = answersWorld(); t.R.rows[0].push('Favourite subject'); t.M.rows.push(['FAVOURITE', 'Favourite subject', 14, 'YES', '']); t.freshHeaders();
  eq(reviewOf(t, 'DD27-00001').find(x => x.key === 'FAVOURITE').value, 'Not asked when this application was submitted', 'value');
});
T('a question removed from the map is still shown, marked "No longer on the form"', () => {
  const t = answersWorld(); t.M.rows.splice(8, 1); t.freshHeaders(); const f = reviewOf(t, 'DD27-00001').find(x => x.key === 'PHONE');
  ok(f && /No longer on the form/.test(f.label) && f.value === '070000001', JSON.stringify(f));
});
T("without saved answers, all three readers return exactly today's output", () => {
  const t = answersWorld(); const S = t.w.sheets['Applicant Answers']; S.rows.length = 1; eq(screens(t), screens(answersWorld(BASE)), 'screens');
});

// --- Task 4: Admin corrections (response rows never change) --------------------------------------------
const editable = t => { t.c.selectionFenceGuard_ = () => {}; t.c.getApplicationInvitationQueueStatusForApplicant_ = () => ''; t.c.isActiveAdmissionsGrade_ = () => true; return t; };
const correct = (t, id, change) => { t.c.__user = 'admin@test.org'; const d = t.c.getApplicantEditDetails(id);
  return t.c.saveApplicantDetails(Object.assign({ applicantId: id, reason: 'Typing error', fullName: d.fullName, email: d.email, appliedGrade: d.appliedGrade, expected: d }, change)); };
T('an Admin correction changes the saved answers, never the response sheet, and is in history', () => {
  const t = editable(answersWorld()), before = responseSnapshot(t); correct(t, 'DD27-00001', { answers: { CURRENT_RESIDENCE: 'Herat' } });
  eq(saved(t, 'DD27-00001').a['7'], 'Herat', 'saved'); eq(responseSnapshot(t), before, 'response sheet'); ok(t.actions().includes('APPLICANT_DETAILS_EDITED'), 'history');
  t.c.__user = 'admin@test.org'; eq(t.c.getApplicantEditDetails('DD27-00001').answers.find(a => a.key === 'CURRENT_RESIDENCE').value, 'Herat', 'screen');
});
T('the first correction keeps the original answers; a second correction leaves them unchanged', () => {
  const t = editable(answersWorld()); correct(t, 'DD27-00001', { answers: { CURRENT_RESIDENCE: 'Herat' } }); correct(t, 'DD27-00001', { answers: { LAST_GRADE: 'Grade 5' } });
  const s = saved(t, 'DD27-00001'), o = JSON.parse(s['Original Answers']); eq([o['7'], o['5'], s.a['7'], s.a['5']], ['Kabul', 'Grade 6', 'Herat', 'Grade 5'], 'original vs corrected');
});
T('correcting an applicant without saved answers saves them first, then corrects', () => {
  const t = editable(answersWorld()), S = t.w.sheets['Applicant Answers']; S.rows.length = 1; const before = responseSnapshot(t);
  correct(t, 'DD27-00002', { answers: { CURRENT_RESIDENCE: 'Herat' } }); const s = saved(t, 'DD27-00002');
  eq([s.a['7'], JSON.parse(s['Original Answers'])['7'], t.answers().length], ['Herat', 'Kabul', 1], 'saved'); eq(responseSnapshot(t), before, 'response sheet');
});
T('name, email and grade corrections change the applicant and saved answers, not the response row', () => {
  const t = editable(answersWorld()), before = responseSnapshot(t); correct(t, 'DD27-00001', { fullName: 'Child One', email: 'new@t.org', appliedGrade: 'Grade 6' });
  const a = t.A.all()[0], s = saved(t, 'DD27-00001'); eq([a['Full Name'], a.Email, a['Applied Grade']], ['Child One', 'new@t.org', 'Grade 6'], 'applicant');
  eq([s.a['2'], s.a['1'], s.a['12']], ['Child One', 'new@t.org', 'Grade 6'], 'saved'); eq(responseSnapshot(t), before, 'response sheet');
  eq(reviewOf(t, 'DD27-00001').find(f => f.key === 'FULL_NAME').value, 'Child One', 'review shows the correction');
});
T('after an email correction the catch-up scan neither re-imports nor logs a duplicate', () => {
  const t = editable(answersWorld()); t.c.PropertiesService.getScriptProperties().setProperty('SUBMISSION_CATCH_UP_SINCE', String(T0 - 1));
  correct(t, 'DD27-00001', { email: 'new@t.org' }); const n = t.actions().length, r = t.c.runSubmissionCatchUp_();
  eq([r.imported, t.ids().length], [0, 3], 'imports'); ok(!t.actions().slice(n).includes('SUBMISSION_SKIPPED_DUPLICATE'), 'duplicate logged');
});
T('an answer changed by someone else since it was loaded is still refused', () => {
  const t = editable(answersWorld()); t.c.__user = 'admin@test.org'; const d = t.c.getApplicantEditDetails('DD27-00001');
  correct(t, 'DD27-00001', { answers: { CURRENT_RESIDENCE: 'Herat' } });
  let msg = ''; try { t.c.saveApplicantDetails({ applicantId: 'DD27-00001', reason: 'x', fullName: d.fullName, email: d.email, appliedGrade: d.appliedGrade, expected: d, answers: { CURRENT_RESIDENCE: 'Mazar' } }); } catch (e) { msg = e.message; }
  ok(/changed after/.test(msg), msg); eq(saved(t, 'DD27-00001').a['7'], 'Herat', 'kept');
});

// --- Task 5: backfill for existing applicants -------------------------------------------------------------
// Existing applicants without saved answers (as on Head before Phase 4): clear the rows import created.
const withoutSaved = t => { t.w.sheets['Applicant Answers'].rows.length = 1; return t; };
const runBackfill = (t, limits) => {
  if (limits) t.c.answerBackfillLimits_ = () => limits;
  t.c.__user = 'super@test.org'; let r = t.c.backfillApplicantAnswers();
  for (let i = 0; i < 50 && !r.done; i++) r = t.c.runAnswerBackfill_();
  return r;
};
T('backfill saves one answers row per existing applicant, the same as import would', () => {
  const t = answersWorld(), imported = t.answers().map(a => a['Answers JSON']); withoutSaved(t);
  const r = runBackfill(t); eq([r.done, r.saved, r.skipped], [true, 3, 0], 'result'); eq(t.answers().map(a => a['Answers JSON']), imported, 'same answers');
  ok(t.answers().every(a => a['Saved By'] === 'BACKFILL'), 'saved by'); ok(t.actions().includes('ANSWER_BACKFILL_FINISHED'), 'history');
});
T('running the backfill again saves nothing new', () => {
  const t = withoutSaved(answersWorld()); runBackfill(t); const r = runBackfill(t); eq([r.saved, r.existing, t.answers().length], [0, 3, 3], 'second run');
});
T('stopped by its time limit, the backfill continues in the next run and finishes once', () => {
  const t = withoutSaved(answersWorld()); t.c.answerBackfillLimits_ = () => ({ budgetMs: 0, batch: 1 });
  t.c.__user = 'super@test.org'; let r = t.c.backfillApplicantAnswers(); eq(r.done, false, 'first run stops');
  ok(t.c.ScriptApp.getProjectTriggers().some(x => x.getHandlerFunction() === 'runAnswerBackfill_'), 'continuation scheduled');
  for (let i = 0; i < 10 && !r.done; i++) r = t.c.runAnswerBackfill_();
  eq([r.done, t.answers().length, t.actions().filter(a => a === 'ANSWER_BACKFILL_FINISHED').length], [true, 3, 1], 'finished once');
  ok(!t.c.ScriptApp.getProjectTriggers().some(x => x.getHandlerFunction() === 'runAnswerBackfill_'), 'trigger removed');
});
T('a wrong Source Row is matched by the applicant’s identity instead', () => {
  const t = withoutSaved(answersWorld()); t.A.rows[1][t.A.h('Source Row')] = 4; runBackfill(t);
  const s = saved(t, 'DD27-00001'); eq([s['Source Row'], s.a['2']], [2, 'Child 1'], 'matched row');
});
T('two response rows that match one applicant equally are skipped and listed, never guessed', () => {
  const t = withoutSaved(answersWorld()); t.R.rows.push(t.R.rows[1].slice()); t.A.rows[1][t.A.h('Source Row')] = 99;
  const r = runBackfill(t); eq([r.saved, r.skipped], [2, 1], 'result'); eq(saved(t, 'DD27-00001'), null, 'not saved');
  ok(t.L.all().some(x => x.Action === 'ANSWER_BACKFILL_FINISHED' && /DD27-00001/.test(x.Details)), 'listed');
});
T('an applicant imported while the backfill is under way ends with exactly one answers row', () => {
  const t = withoutSaved(answersWorld()); t.c.answerBackfillLimits_ = () => ({ budgetMs: 0, batch: 1 });
  t.c.__user = 'super@test.org'; let r = t.c.backfillApplicantAnswers(); t.submit(t.respond(4));
  for (let i = 0; i < 10 && !r.done; i++) r = t.c.runAnswerBackfill_();
  eq(t.answers().filter(a => a['Applicant ID'] === 'DD27-00004').length, 1, 'rows for the new applicant'); eq(t.answers().length, 4, 'all');
});
T('a failed batch write loses nothing; the next run completes without duplicates', () => {
  const t = withoutSaved(answersWorld()); t.w.sheets['Applicant Answers'].failOn = { left: 1 };
  t.c.__user = 'super@test.org'; let r = t.c.backfillApplicantAnswers(); eq(r.done, false, 'stopped'); ok(t.actions().includes('ANSWER_BACKFILL_RETRY'), 'logged');
  for (let i = 0; i < 10 && !r.done; i++) r = t.c.runAnswerBackfill_();
  eq([r.done, t.answers().length, new Set(t.answers().map(a => a['Applicant ID'])).size], [true, 3, 3], 'complete, no duplicates');
});
T('only a Super Admin can start the backfill', () => {
  const t = withoutSaved(answersWorld()); ['admin@test.org', 'rev@test.org'].forEach(u => ok(/not authorized/i.test(t.as(u, () => t.c.backfillApplicantAnswers()).error || ''), u));
  eq(t.answers().length, 0, 'nothing saved');
});
T('the backfill never changes Applicants or response rows', () => {
  const t = withoutSaved(answersWorld()), a = JSON.stringify(t.A.rows), r = responseSnapshot(t); runBackfill(t); eq(JSON.stringify(t.A.rows), a, 'applicants'); eq(responseSnapshot(t), r, 'responses');
});

// --- Task 6: integrity audit and Reset Test Data ----------------------------------------------------------
const audit = t => { t.c.getEntryExamSchemaFast_ = () => ({ examGroupsSheet: null }); t.c.getInterviewSchemaFast_ = () => ({ applicantsSheet: t.A });
  t.c.__user = 'super@test.org';
  for (let i = 0; i < 40; i++) { // give Applicants every column the audit reads (blank), as the real sheet has
    try { return t.c.runAdmissionsIntegrityAudit(); } catch (e) { const m = /Required column "(.+)" was not found/.exec(e.message); if (!m) throw e; t.A.rows[0].push(m[1]); t.c.CacheService.getScriptCache().remove(t.c.getSheetHeaderCacheKey_(t.A)); }
  }
  throw new Error('audit columns'); };
T('integrity audit: clean when every applicant has one answers row', () => { const r = audit(answersWorld()); eq([r.stats.duplicateAnswerRows, r.stats.applicantsWithoutAnswers], [0, 0], 'stats'); });
T('integrity audit reports a duplicate answers row as an issue and missing answers as a warning', () => {
  const t = answersWorld(), S = t.w.sheets['Applicant Answers']; S.rows.push(S.rows[1].slice()); S.rows.splice(3, 1);
  const r = audit(t); eq([r.stats.duplicateAnswerRows, r.stats.applicantsWithoutAnswers], [1, 1], 'stats');
  ok(r.issues.some(i => i.type === 'DUPLICATE_ANSWER_ROWS' && /DD27-00001/.test(i.details)), 'issue'); ok(r.warnings.some(w => w.type === 'APPLICANTS_WITHOUT_ANSWERS' && /DD27-00003/.test(w.details)), 'warning');
});
T('Reset Test Data clears the saved answers sheets and still keeps users, settings and the question map', () => {
  const names = answersWorld().c.getAdmissionsDataCleanupSheetNames_();
  ok(names.includes('Applicant Answers') && names.includes('Answer Questions'), 'cleared'); ok(!names.some(n => /Users|Settings|Form Field Map/.test(n)), 'kept');
});

// --- Code review findings ---------------------------------------------------------------------------------
T('a correction is refused, with nothing changed, if the answers cannot be saved first', () => {
  const t = editable(withoutSaved(answersWorld())); t.c.captureApplicantAnswers_ = () => false; const a = JSON.stringify(t.A.rows), n = t.actions().length;
  let msg = ''; try { correct(t, 'DD27-00001', { answers: { CURRENT_RESIDENCE: 'Herat' } }); } catch (e) { msg = e.message; }
  ok(/could not be saved/i.test(msg), msg); eq(JSON.stringify(t.A.rows), a, 'applicant unchanged'); ok(!t.actions().slice(n).includes('APPLICANT_DETAILS_EDITED'), 'no history');
});
T('after Reset Test Data empties the question sheet, a new import saves its question set again', () => {
  const t = answersWorld(); t.w.sheets['Applicant Answers'].rows.length = 1; t.w.sheets['Answer Questions'].rows.length = 1;
  t.submit(t.respond(4)); eq(t.questions().length, 1, 'question set saved again');
  const s = saved(t, 'DD27-00004'); t.c.CacheService.getScriptCache().remove('DD_ANSWER_QS_' + s['Question Set ID']);
  ok(t.c.readApplicantAnswers_(t.ss, 'DD27-00004'), 'readable after the cache expires');
});

module.exports = { answersWorld, screens, HEAD_HEADERS, responseRow };
