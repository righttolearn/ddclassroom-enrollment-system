// Admin "Correct exam result" after an Entry Exam group is finalized. usage: node test_exam_correction.js <project>
const fs = require('fs'), path = require('path');
const { makeWorld, seed, addSim } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 240)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const err = f => { try { f(); return ''; } catch (e) { return e.message; } };
const ID = n => 'DD27-' + String(n).padStart(5, '0');

// Applicant 1 fails (40), 2 passes (75), 3 is absent; pass mark 60; group finalized.
function world() {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 3, applicants: 4, results: 1, audit: 1, sims: 0 });
  addSim(s.S, 1, 40); addSim(s.S, 2, 75); w.ctx.finalizeEntryExamResults('EG-1');
  const ap = n => s.A.obj(n + 1);
  return { w, s, c: w.ctx, ap };
}
const last = (s, id) => s.R.all().filter(r => r['Applicant ID'] === id).pop();

T('a failed applicant corrected to a passing score moves to Interview Selection, with History kept', () => {
  const { s, c, ap } = world();
  const r = c.correctEntryExamResult(ID(1), 'EG-1', 72, 'Question 4 answer key was wrong');
  eq([ap(1)['Exam Result'], ap(1)['Current Stage']], ['PASSED', 'INTERVIEW_SELECTION'], 'applicant');
  eq(r.examResult, 'PASSED', 'returned');
  const row = last(s, ID(1)); eq([row['Exam Score'], row['Exam Result'], row['Verification Status'], row['Entered By']], [72, 'PASSED', 'MANUAL', 'admin@test.org'], 'result row');
  ok(/answer key was wrong/.test(row.Notes), 'reason in notes');
  eq(s.R.all().filter(x => x['Applicant ID'] === ID(1)).length, 2, 'old result row kept');
  const a = s.L.all().filter(x => x.Action === 'ENTRY_EXAM_RESULT_CORRECTED');
  eq(a.length, 1, 'History rows'); ok(/DID_NOT_PASS/.test(a[0]['Previous Value']) && /PASSED/.test(a[0]['New Value']) && /answer key/.test(a[0].Details), 'History detail');
});
T('the corrected applicant shows in Interview Selection with the corrected score', () => {
  const { w, s, c } = world(); c.correctEntryExamResult(ID(1), 'EG-1', 72, 'Regraded');
  const rows = c.getInterviewSelectionApplicantRows_({ applicantsSheet: s.A, examResultsSheet: s.R }, 'Grade 7').filter(Boolean);
  const me = rows.find(r => r.applicantId === ID(1)); ok(me, 'not listed'); ok(String(me.examScore) === '72' || me.examScore === 72, 'score ' + JSON.stringify(me.examScore));
});
T('a corrected score still below the pass mark stays Did Not Pass in Final Decision', () => {
  const { s, c, ap } = world(); c.correctEntryExamResult(ID(1), 'EG-1', 55, 'Regraded');
  eq([ap(1)['Exam Result'], ap(1)['Current Stage'], last(s, ID(1))['Exam Score']], ['DID_NOT_PASS', 'FINAL_DECISION', 55], 'applicant');
});
T('an Absent applicant can be corrected with a score', () => {
  const { c, ap } = world(); c.correctEntryExamResult(ID(3), 'EG-1', 80, 'Sat the exam on paper');
  eq([ap(3)['Exam Result'], ap(3)['Current Stage']], ['PASSED', 'INTERVIEW_SELECTION'], 'applicant');
});
T('a reason and a 0-100 score are required; nothing changes otherwise', () => {
  const { s, c, ap } = world(), before = s.R.all().length;
  ok(/reason/i.test(err(() => c.correctEntryExamResult(ID(1), 'EG-1', 72, '  '))), 'reason');
  ok(/0 and 100/.test(err(() => c.correctEntryExamResult(ID(1), 'EG-1', 120, 'x'))), 'range');
  ok(/0 and 100/.test(err(() => c.correctEntryExamResult(ID(1), 'EG-1', '', 'x'))), 'blank score');
  eq([s.R.all().length, ap(1)['Exam Result']], [before, 'DID_NOT_PASS'], 'unchanged');
});
T('refused for a passed applicant, one still in the exam, the wrong group, or one already further on', () => {
  const { s, c, ap } = world();
  ok(/Did Not Pass or Absent/i.test(err(() => c.correctEntryExamResult(ID(2), 'EG-1', 90, 'x'))), 'passed');
  ok(/Did Not Pass or Absent/i.test(err(() => c.correctEntryExamResult(ID(4), 'EG-1', 90, 'x'))), 'not in exam');
  ok(/group/i.test(err(() => c.correctEntryExamResult(ID(1), 'EG-X1', 90, 'x'))), 'group');
  s.A.rows[1][s.A.h('Interview Group')] = 'IG-1';
  ok(/already/i.test(err(() => c.correctEntryExamResult(ID(1), 'EG-1', 90, 'x'))), 'moved on');
  eq(ap(1)['Exam Result'], 'DID_NOT_PASS', 'unchanged');
});
T('only an Admin can correct a result', () => {
  const { c } = world(); c.requireRole_ = () => { throw new Error('You are not authorized.'); };
  ok(/not authorized/.test(err(() => c.correctEntryExamResult(ID(1), 'EG-1', 72, 'x'))), 'refused');
});
T('Entry Exam History shows "Correct result" for finalized Did Not Pass and Absent rows', () => {
  const h = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
  ok(/\.correctEntryExamResult\(/.test(h), 'server call'); ok(/id="examCorrectPanel"/.test(h), 'panel');
  ok(/\(item\.examResult === 'DID_NOT_PASS' && item\.currentStage === 'FINAL_DECISION' \|\| item\.examResult === 'ABSENT' && \(?item\.currentStage === 'ENTRY_EXAM'( \|\| item\.currentStage === 'FINAL_DECISION'\))?\) && item\.quizStatus === 'COMPLETED'/.test(h), 'button condition');
});
