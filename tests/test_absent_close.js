// Admin "Close as Absent": finalized Absent applicants move to Final Decision with a reason; others can still re-sit.
// usage: node test_absent_close.js <project>
const fs = require('fs'), path = require('path');
const { makeWorld, seed, addSim } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 240)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const err = f => { try { f(); return ''; } catch (e) { return e.message; } };
const ID = n => 'DD27-' + String(n).padStart(5, '0');

// Group of 4, pass mark 60: 1 fails (40), 2 passes (75), 3 and 4 absent; group finalized.
function world() {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 4, applicants: 5, results: 1, audit: 1, sims: 0 });
  addSim(s.S, 1, 40); addSim(s.S, 2, 75); w.ctx.finalizeEntryExamResults('EG-1');
  return { w, s, c: w.ctx, ap: n => s.A.obj(n + 1) };
}
const st = a => a['Exam Result'] + '/' + a['Current Stage'];

T('closing Absent applicants moves them to Final Decision and records the reason in History', () => {
  const { s, c, ap } = world();
  const r = c.closeAbsentEntryExamApplicants([ID(3), ID(4)], 'Did not attend; no re-sit');
  eq(r.count, 2, 'count'); eq([st(ap(3)), st(ap(4))], ['ABSENT/FINAL_DECISION', 'ABSENT/FINAL_DECISION'], 'applicants');
  const a = s.L.all().filter(x => x.Action === 'ENTRY_EXAM_ABSENT_CLOSED');
  eq(a.map(x => x['Applicant ID']), [ID(3), ID(4)], 'History rows');
  ok(a.every(x => /ABSENT \/ ENTRY_EXAM/.test(x['Previous Value']) && /ABSENT \/ FINAL_DECISION/.test(x['New Value']) && /no re-sit/.test(x.Details)), 'History detail');
});
T('an Absent applicant who is not closed can still be assigned to another group to re-sit', () => {
  const { s, c, ap } = world(); c.closeAbsentEntryExamApplicants([ID(3)], 'No re-sit');
  s.G.add({ 'Exam Group ID': 'EG-2', 'Group Name': 'G2', 'Exam Grade': 'Grade 7', Capacity: 10, 'Pass Mark': 60, 'Quiz Status': 'CLOSED', Active: 'YES' });
  c.assignApplicantsToExamGroup([ID(4)], 'EG-2'); eq(ap(4)['Exam Group'], 'EG-2', 're-sit assigned');
  ok(/no longer in the Entry Exam stage/.test(err(() => c.assignApplicantsToExamGroup([ID(3)], 'EG-2'))), 'closed one cannot re-sit');
});
T('a reason is required, and nothing changes if any selected applicant is not a finalized Absent', () => {
  const { c, ap } = world();
  ok(/reason/i.test(err(() => c.closeAbsentEntryExamApplicants([ID(3)], ' '))), 'reason');
  ok(/DD27-00001/.test(err(() => c.closeAbsentEntryExamApplicants([ID(3), ID(1)], 'x'))), 'failed applicant named');
  ok(/DD27-00002/.test(err(() => c.closeAbsentEntryExamApplicants([ID(2)], 'x'))), 'passed applicant named');
  ok(/DD27-00005/.test(err(() => c.closeAbsentEntryExamApplicants([ID(5)], 'x'))), 'not in exam named');
  eq(st(ap(3)), 'ABSENT/ENTRY_EXAM', 'unchanged');
});
T('refused while the exam group is not finalized', () => {
  const { s, c, ap } = world(); s.G.rows[1][s.G.h('Quiz Status')] = 'MANUAL_REVIEW';
  ok(/finaliz/i.test(err(() => c.closeAbsentEntryExamApplicants([ID(3)], 'x'))), 'refused'); eq(st(ap(3)), 'ABSENT/ENTRY_EXAM', 'unchanged');
});
T('only an Admin can close', () => {
  const { c } = world(); c.requireRole_ = () => { throw new Error('You are not authorized.'); };
  ok(/not authorized/.test(err(() => c.closeAbsentEntryExamApplicants([ID(3)], 'x'))), 'refused');
});
T('a closed Absent applicant can still get Correct result (e.g. sat on paper)', () => {
  const { c, ap } = world(); c.closeAbsentEntryExamApplicants([ID(3)], 'x');
  c.correctEntryExamResult(ID(3), 'EG-1', 80, 'Paper exam found'); eq(st(ap(3)), 'PASSED/INTERVIEW_SELECTION', 'corrected');
});
T('Applicants tab has a Close as Absent button with a reason, enabled only for Absent selections', () => {
  const h = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
  ok(/id="closeAbsentExamButton"/.test(h) && /id="examCloseAbsentReason"/.test(h), 'button and reason');
  ok(/\.closeAbsentEntryExamApplicants\(/.test(h), 'server call');
  ok(/selectedApplicants\.every\(applicant => applicant\.examResult === 'ABSENT'\)/.test(h), 'enabled only for Absent');
  ok(h.includes("item.examResult === 'ABSENT' && (item.currentStage === 'ENTRY_EXAM' || item.currentStage === 'FINAL_DECISION')"), 'History Correct result also for closed Absent');
});
T('an Absent row in a finalized group has its own Close as Absent button (no checkbox needed)', () => {
  const h = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
  ok(/applicant\.examResult === 'ABSENT' && applicantGroup && String\(applicantGroup\.quizStatus \|\| ''\)\.toUpperCase\(\) === 'COMPLETED'/.test(h), 'row condition');
  ok(/closeButton\.onclick = \(\) => openCloseAbsentPanel\(\[applicant\.applicantId\]\)/.test(h), 'row opens panel for that applicant');
  ok(/function openCloseAbsentPanel\(applicantIds\)/.test(h) && /closeAbsentPendingIds/.test(h), 'panel takes the applicant list');
});
