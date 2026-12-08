// One grade, one label: "Grade 7 - صنف هفتم" (the Form's answer) and "Grade 7" (Settings) are the same grade
// in every grade list, total and filter. usage: node test_grade_labels.js <project>
const fs = require('fs'), path = require('path'), vm = require('vm');
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const html = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
const T = (n, f) => { try { const r = f(); console.log('PASS', n, r === undefined ? '' : r); } catch (e) { console.log('FAIL', n, '->', String(e.message).slice(0, 220)); } };
const eq = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${m}: got ${x}, expected ${y}`); };
const FORM7 = 'Grade 7 - صنف هفتم', FORM11 = 'Grade 11 - صنف یازدهم';

// ---- Server: Applications page counts and filter ----
const world = makeWorld(SRC), c = world.ctx;
const items = () => [FORM7, FORM7, 'Grade 7', FORM11, 'Grade 11', 'Something else'].map((g, i) => ({ applicantId: 'A' + i, appliedGrade: g, assignedReviewer: '', __row: i + 2, _submittedMillis: i + 1 }));
const page = q => c.pageAdminApplicantItems_(items(), Object.assign({ type: 'unassigned', pageSize: 100 }, q));
T('Applications grade totals count each grade once, under its standard name', () => eq(page({}).gradeCounts, { 'Grade 7': 3, 'Grade 11': 2, 'Something else': 1 }, 'counts'));
T('Applications filter "Grade 7" finds applicants who answered "Grade 7 - صنف هفتم"', () => eq(page({ grade: 'Grade 7' }).rows.map(r => r.applicantId), ['A0', 'A1', 'A2'], 'rows'));
T('Applications filter keeps an unrecognised answer as its own group', () => eq(page({ grade: 'Something else' }).rows.map(r => r.applicantId), ['A5'], 'rows'));
T('the large-sheet path (row reader) counts and filters the same way', () => {
  const list = items(), reader = { count: list.length, valueAt: (name, n) => ({ 'Applicant ID': list[n].applicantId, 'Assigned Reviewer': '', 'Applied Grade': list[n].appliedGrade, 'Submitted At': '' })[name] };
  const r = c.pageAdminApplicantItems_(reader, { type: 'unassigned', pageSize: 100, grade: 'Grade 11' }, sel => sel.map(n => list[n].applicantId));
  eq(r.gradeCounts, { 'Grade 7': 3, 'Grade 11': 2, 'Something else': 1 }, 'counts'); eq(r.rows, ['A3', 'A4'], 'rows');
});

T('a cached Applications page filtered by "Grade 7" still accepts "Grade 7 - صنف هفتم" (no needless full re-read)', () => {
  eq([FORM7, 'Grade 7', FORM11].map(g => c.adminPageItemStillMatches_({ assignedReviewer: '', appliedGrade: g }, { grade: 'Grade 7' }, 'unassigned')), [true, true, false], 'matches');
});

// ---- Page: the helper must agree with the server's conversion ----
function fnSource(name) {
  const at = html.indexOf(`function ${name}(`); if (at < 0) throw new Error(`${name} not found in Index.html`);
  let i = html.indexOf('{', at), depth = 0;
  for (; i < html.length; i++) { if (html[i] === '{') depth++; else if (html[i] === '}' && --depth === 0) break; }
  return html.slice(at, i + 1);
}
function page_(activeGrades) {
  const make = tag => { const el = { tag, children: [], attrs: {}, className: '', textContent: '', value: '', appendChild(ch) { this.children.push(ch); return ch; }, setAttribute(k, v) { this.attrs[k] = String(v); } };
    Object.defineProperty(el, 'innerHTML', { set(v) { el.children = []; el.raw = v; }, get() { return el.raw || ''; } });
    Object.defineProperty(el, 'options', { get() { return el.children; } }); return el; };
  const els = {};
  const document = { createElement: make, getElementById: id => (els[id] = els[id] || make('div')) };
  const ctx = { document, console, adminData: null, getCurrentAdmissionsConfig: () => ({ activeGrades }) };
  vm.createContext(ctx);
  vm.runInContext(['gradeLabelForUi', 'sortGradeLabelsForUi', 'renderGradeSummaryBar', 'renderGradeSummaryBarFromCounts', 'populateGradeControls', 'gradeOptionsForEdit'].map(fnSource).join('\n'), ctx);
  const chips = id => els[id].children.filter(ch => /grade-summary-chip/.test(ch.className)).map(ch => ch.children[0].textContent + '=' + ch.children[1].textContent);
  return { ctx, els, chips };
}
T('the page helper gives the same standard grade as the server for every kind of answer', () => {
  const p = page_([]);
  const inputs = [FORM7, FORM11, 'Grade 7', 'grade 7', ' Grade  7 ', 'صنف هفتم', 'صنف یازدهم', 'Grade 11', '7th grade', '11th Grade', 'صنف ۷', 'صنف 11', '7', '۷', 'Grade: 9', 'Grade 13', 'Grade 0', '13', 'Something else', '', 'Grade 7 and 8'];
  const bad = inputs.filter(v => p.ctx.gradeLabelForUi(v) !== (c.normalizeEntryExamGrade_(v) || v.trim()));
  eq(bad.map(v => [v, p.ctx.gradeLabelForUi(v), c.normalizeEntryExamGrade_(v)]), [], 'disagreements');
  return inputs.length + ' inputs';
});
T('"Grade 13" never becomes "Grade 3" on the page', () => eq(page_([]).ctx.gradeLabelForUi('Grade 13'), 'Grade 13', 'label'));

// ---- Page: Grade totals and dropdowns ----
T('Grade totals (from rows) show Grade 7 and Grade 11 once each', () => {
  const p = page_(['Grade 7', 'Grade 11']);
  p.ctx.renderGradeSummaryBar('bar', [{ g: FORM7 }, { g: FORM7 }, { g: 'Grade 7' }, { g: FORM11 }], r => r.g, '', 'sel', () => {});
  eq(p.chips('bar'), ['All grades=4', 'Grade 7=3', 'Grade 11=1'], 'chips');
});
T('Grade totals (from server counts) merge old-style keys into one chip', () => {
  const p = page_(['Grade 7', 'Grade 11']);
  p.ctx.renderGradeSummaryBarFromCounts('bar', { [FORM7]: 2, 'Grade 7': 1, 'Grade 11': 4 }, 'Grade 7', 'sel', () => {});
  eq(p.chips('bar'), ['All grades=7', 'Grade 7=3', 'Grade 11=4'], 'chips');
});
T('Applications grade dropdowns list each grade once', () => {
  const p = page_(['Grade 7', 'Grade 11']);
  p.ctx.adminData = { activeGrades: ['Grade 7', 'Grade 11'], assignmentMeta: { unassignedGradeCounts: { [FORM7]: 1 }, assignedGradeCounts: { 'Grade 7': 2, [FORM11]: 1 } } };
  p.ctx.populateGradeControls();
  eq(p.els.unassignedGrade.children.map(o => o.value), ['Grade 7', 'Grade 11'], 'options');
});

// ---- Page: edit details dropdown keeps the stored answer unless the grade is changed ----
T('edit details lists Grade 7 once and keeps the original answer as its value', () => {
  const p = page_([]);
  eq(p.ctx.gradeOptionsForEdit(['Grade 7', 'Grade 11'], FORM7), [{ value: FORM7, label: 'Grade 7' }, { value: 'Grade 11', label: 'Grade 11' }], 'options');
});
T('edit details still offers an answer that is not an active grade', () => {
  const p = page_([]);
  eq(p.ctx.gradeOptionsForEdit(['Grade 7'], 'Grade 9'), [{ value: 'Grade 7', label: 'Grade 7' }, { value: 'Grade 9', label: 'Grade 9' }], 'options');
});

// ---- Page: Interview and Final Enrollment filters compare standard grades ----
T('Interview and Final Enrollment grade filters use the standard grade', () => {
  const need = [/getInterviewApplicantGrade\(applicant\)\)!==gradeLabelForUi\(grade\)|gradeLabelForUi\(getInterviewApplicantGrade\(applicant\)\)!==grade/, /gradeLabelForUi\(a\.admissionsGrade\|\|a\.entryExamGrade\|\|a\.appliedGrade\)!==grade/, /const gradeOf=a=>gradeLabelForUi\(a\.admissionsGrade\|\|a\.entryExamGrade\|\|a\.appliedGrade\)/];
  const missing = need.filter(re => !re.test(html)); eq(missing.length, 0, 'filters not converted: ' + missing.map(String).join(' '));
});

// ---- Reports page: one row per grade ----
T('the report counts "Grade 7 - صنف هفتم" and "Grade 7" as one Grade 7 row', () => {
  const { seed } = require('./harness');
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 3, results: 0, audit: 1, sims: 0 }), rc = w.ctx;
  ['Applied Grade', 'Entry Exam Grade', 'Submitted At', 'Current Stage', 'Pre-Application Decision'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (i, k, v) => { s.A.rows[i][s.A.h(k)] = v; };
  [[1, FORM7], [2, 'Grade 7'], [3, FORM11]].forEach(([i, g]) => { set(i, 'Applied Grade', g); set(i, 'Entry Exam Grade', ''); set(i, 'Submitted At', new Date('2026-11-08T10:00:00Z')); set(i, 'Current Stage', 'PRE_APPLICATION_REVIEW'); set(i, 'Pre-Application Decision', 'PENDING'); });
  rc.requireRole_ = () => ({ email: 'a@test.org', role: 'ADMIN' }); rc.getActiveGrades_ = () => ['Grade 7', 'Grade 11']; rc.getConfiguredGradeSettings_ = () => ({ enrollmentTarget: 10 });
  rc.getReviewerUsers_ = () => []; rc.selectionFenceRead_ = (ss, f) => f();
  eq(rc.getAdminReportData(true).grades.map(g => [g.grade, g.applicants]), [['Grade 7', 2], ['Grade 11', 1]], 'grades');
});
