// User review list, server side, through the real functions. usage: node test_ui2.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };

function editWorld() {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 2, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Full Name', 'Email', 'Applied Grade', 'Current Stage', 'Submitted At', 'Source Row', 'Updated At', 'Exam Access Email', 'Exam Group', 'Moodle Exported At'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (k, v) => { s.A.rows[1][s.A.h(k)] = v; };
  set('Full Name', 'Old Name'); set('Email', 'old@test.org'); set('Applied Grade', 'Grade 6'); set('Current Stage', 'PRE_APPLICATION_REVIEW'); set('Source Row', 2); set('Submitted At', '');
  const R = w.mk(SH.RESPONSES, ['Timestamp', 'Name', 'Mail', 'Grade', 'Date of birth', 'Last grade']);
  R.add({ Timestamp: '', Name: 'Old Name', Mail: 'old@test.org', Grade: 'Grade 6', 'Date of birth': '2012-01-01', 'Last grade': 'Grade 5' });
  c.getFormFieldMap_ = () => [
    { key: 'TIMESTAMP', questionPrefix: 'Timestamp', displayOrder: 1, showInReview: false }, { key: 'FULL_NAME', questionPrefix: 'Name', displayOrder: 2, showInReview: true },
    { key: 'EMAIL', questionPrefix: 'Mail', displayOrder: 3, showInReview: true }, { key: 'APPLIED_GRADE', questionPrefix: 'Grade', displayOrder: 4, showInReview: true },
    { key: 'DOB', questionPrefix: 'Date of birth', displayOrder: 5, showInReview: true }, { key: 'LAST_GRADE', questionPrefix: 'Last grade', displayOrder: 6, showInReview: true }];
  c.validateRequiredFormMappings_ = () => {};
  c.requireRole_ = () => ({ email: 'admin@test.org', role: 'ADMIN' });
  c.isActiveAdmissionsGrade_ = () => true; c.normalizeEntryExamGrade_ = g => (g || '').toString().trim(); c.getActiveGrades_ = () => ['Grade 6', 'Grade 7']; c.selectionFenceGuard_ = () => {}; c.selectionFenceApplicants_ = () => {};
  c.getApplicationInvitationQueueStatusForApplicant_ = () => '';
  const id = s.A.rows[1][0];
  // Phase 4: corrections go to the saved answers (column numbers in the response sheet above); the form row is kept as submitted.
  const savedAnswer = k => { const a = c.readApplicantAnswers_(c.SpreadsheetApp.getActiveSpreadsheet(), id); return a ? a.answers[String(R.h(k))] : undefined; };
  return { c, s, R, id, cell: k => R.rows[1][R.h(k)], savedAnswer };
}

T('load returns form answers but not name, email or grade', () => { const t = editWorld(), d = t.c.getApplicantEditDetails(t.id); eq(d.answers.map(a => a.key).join(), 'DOB,LAST_GRADE', 'keys'); eq(d.answers[0].value, '2012-01-01', 'dob'); });
T('date of birth is saved in the saved answers (form row unchanged) and is audited', () => { const t = editWorld(), d = t.c.getApplicantEditDetails(t.id);
  const r = t.c.saveApplicantDetails({ applicantId: t.id, reason: 'Typo', fullName: d.fullName, email: d.email, appliedGrade: d.appliedGrade, expected: d, answers: { DOB: '2012-02-02', LAST_GRADE: 'Grade 5' } });
  eq(t.savedAnswer('Date of birth'), '2012-02-02', 'dob'); eq(t.cell('Date of birth'), '2012-01-01', 'form row unchanged'); eq(r.changed.join(), 'Date of birth', 'changed'); eq(t.s.L.all().filter(x => x.Action === 'APPLICANT_DETAILS_EDITED').length, 1, 'audit'); });
T('a grade edit reaches the saved answers (form row unchanged), so the application still opens', () => { const t = editWorld(), d = t.c.getApplicantEditDetails(t.id);
  t.c.saveApplicantDetails({ applicantId: t.id, reason: 'Wrong grade', fullName: d.fullName, email: d.email, appliedGrade: 'Grade 7', expected: d });
  eq(t.savedAnswer('Grade'), 'Grade 7', 'saved grade'); eq(t.cell('Grade'), 'Grade 6', 'form row unchanged'); eq(t.c.getApplicantEditDetails(t.id).answersUnavailable, false, 'still matches'); });
T('an answer changed by someone else is refused', () => { const t = editWorld(), d = t.c.getApplicantEditDetails(t.id); t.R.rows[1][t.R.h('Date of birth')] = '2000-01-01';
  try { t.c.saveApplicantDetails({ applicantId: t.id, reason: 'x', fullName: d.fullName, email: d.email, appliedGrade: d.appliedGrade, expected: d, answers: { DOB: '2012-02-02' } }); } catch (e) { if (e.message.includes('changed after')) return; throw e; } throw new Error('not refused'); });
T('an answer starting with = is saved as typed and never written into the sheet', () => { const t = editWorld(), d = t.c.getApplicantEditDetails(t.id);
  t.c.saveApplicantDetails({ applicantId: t.id, reason: 'x', fullName: d.fullName, email: d.email, appliedGrade: d.appliedGrade, expected: d, answers: { LAST_GRADE: '=1+1' } }); eq(t.savedAnswer('Last grade'), '=1+1', 'saved'); eq(t.cell('Last grade'), 'Grade 5', 'form row unchanged'); });
T('extra column returns the answer for each applicant on the page', () => { const t = editWorld(), r = t.c.getApplicantFormColumn([t.id], 'LAST_GRADE'); eq(r.values[t.id], 'Grade 5', 'value'); });
T('extra column hides an answer whose row is for another person', () => { const t = editWorld(); t.R.rows[1][t.R.h('Mail')] = 'someone@test.org'; eq(t.c.getApplicantFormColumn([t.id], 'LAST_GRADE').values[t.id], undefined, 'value'); });

function moveWorld() {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 3, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Assigned Reviewer', 'Review Batch', 'Invitation Sent At', 'Unique Code', 'Updated At', 'Transferred From Reviewer Code'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  w.mk(SH.ASSIGNMENTS, ['Assignment ID', 'Applicant ID', 'Reviewer Email', 'Assigned By', 'Assigned At', 'Unassigned At', 'Assignment Status', 'Notes', 'Review Batch']);
  const B = w.mk(SH.REVIEW_BATCHES, ['Batch ID', 'Reviewer Email', 'Start Applicant ID', 'End Applicant ID', 'Assigned By', 'Assigned At', 'Status', 'Notes', 'Updated At']);
  B.add({ 'Batch ID': 'R01', 'Reviewer Email': 'one@test.org', Status: 'ACTIVE' }); B.add({ 'Batch ID': 'R02', 'Reviewer Email': 'two@test.org', Status: 'ACTIVE' }); B.add({ 'Batch ID': 'R03', 'Reviewer Email': 'three@test.org', Status: 'ACTIVE' });
  w.mk(SH.EMAIL_QUEUE, ['Queue ID', 'Applicant ID', 'Email Type', 'Exam Group ID', 'Resend', 'Requested By', 'Requested At', 'Status', 'Attempts', 'Last Attempt At', 'Sent At', 'Error Message']);
  const set = (i, k, v) => { s.A.rows[i][s.A.h(k)] = v; };
  [['one@test.org', 'R01'], ['two@test.org', 'R02'], ['three@test.org', 'R03']].forEach(([e, b], n) => { set(n + 1, 'Assigned Reviewer', e); set(n + 1, 'Review Batch', b); set(n + 1, 'Current Stage', 'PRE_APPLICATION_REVIEW'); });
  c.requireRole_ = () => ({ email: 'admin@test.org', role: 'ADMIN' });
  c.getUserByEmail_ = e => ({ email: e, role: 'REVIEWER' });
  return { c, s, ids: [1, 2, 3].map(i => s.A.rows[i][0]), get: (i, k) => s.A.rows[i][s.A.h(k)] };
}
T('ticked applicants from different reviewers move together', () => { const t = moveWorld(), r = t.c.reassignApplicantsFromWeb({ toReviewer: 'three@test.org', reason: 'Left', applicantIds: t.ids });
  eq(r.moved, 2, 'moved'); eq(r.skipped.length, 1, 'skipped'); eq(r.skipped[0].message, 'Already with this reviewer.', 'why'); eq(t.get(1, 'Assigned Reviewer'), 'three@test.org', 'one'); eq(t.get(2, 'Assigned Reviewer'), 'three@test.org', 'two');
  const prev = t.s.L.all().filter(x => x.Action === 'REASSIGNED').map(x => x['Previous Value']).join(); eq(prev, 'one@test.org,two@test.org', 'history'); });
T('moving by count still needs a current reviewer', () => { const t = moveWorld(); try { t.c.reassignApplicantsFromWeb({ toReviewer: 'three@test.org', reason: 'x', count: 2 }); } catch (e) { if (e.message.includes('current reviewer')) return; throw e; } throw new Error('not refused'); });
