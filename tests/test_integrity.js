// Regression suite. Each test asserts the CORRECT behaviour and checks stored records, not just return values.
// usage: node test_integrity.js <project> [F01,F02,...]   (no patch list = unmodified baseline)
const { makeWorld, seed, addSim, addForm, LAYOUTS } = require('./harness');
const { applyPatches } = require('./revised_patches');
const SRC = process.argv[2], PATCHES = (process.argv[3] || '').split(',').filter(Boolean);
const results = [];
const opts = extra => Object.assign(PATCHES.length ? { transform: applyPatches(PATCHES) } : {}, extra);
const world = (cfg = {}, o = {}) => { const w = makeWorld(SRC, opts(o)); const s = seed(w, Object.assign({ groupSize: 6, applicants: 20, results: 3, audit: 3, sims: 2 }, cfg)); return Object.assign(w, s); };
const id = i => 'DD27-' + String(i).padStart(5, '0');
const ap = (w, i) => w.A.obj(i + 1);
const st = (w, i) => { const o = ap(w, i); return `${o['Current Stage']}/${o['Exam Result'] || 'BLANK'}`; };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m || 'value'}: expected ${b}, got ${a}`); };
const ok = (c, m) => { if (!c) throw new Error(m); };
const at = n => new Date(Date.parse('2026-10-20T13:00:00Z') + n * 60000);
const fin = w => w.ctx.finalizeEntryExamResults('EG-1'), syn = w => w.ctx.syncEntryExamScores('EG-1'), man = (w, i, s, r, n = 'reviewed') => w.ctx.recordEntryExamResult(id(i), s, r, n);
const T = (name, f) => { try { f(); results.push(['PASS', name, '']); } catch (e) { results.push(['FAIL', name, e.message.slice(0, 120)]); } };
// Persistent-record invariants, applied after every scenario that completes.
function invariants(w, n = 6) {
  const bad = [], sd = {};
  for (let i = 1; i <= n; i++) {
    const o = ap(w, i), s = o['Current Stage'], r = o['Exam Result'];
    if (s === 'INTERVIEW_SELECTION' && r !== 'PASSED') bad.push(`${o['Applicant ID']} advanced with result ${r || 'BLANK'}`);
    if (s === 'FINAL_DECISION' && r !== 'DID_NOT_PASS') bad.push(`${o['Applicant ID']} final-decision with result ${r || 'BLANK'}`);
  }
  const ids = {}; w.R.all().forEach(r => { const k = r['Form Response ID']; if (k) { if (ids[k]) bad.push('duplicate response row ' + k); ids[k] = 1; } const e = r['Exam Result ID']; if (sd[e]) bad.push('duplicate result id ' + e); sd[e] = 1; });
  if (w.G.obj(2)['Quiz Status'] === 'COMPLETED') for (let i = 1; i <= n; i++) { const o = ap(w, i); if (o['Current Stage'] === 'ENTRY_EXAM' && !['ABSENT', 'PASSED', 'DID_NOT_PASS'].includes(o['Exam Result'])) bad.push(`${o['Applicant ID']} unresolved in COMPLETED group`); }
  return bad;
}
const clean = (w, n) => { const b = invariants(w, n); ok(!b.length, b.slice(0, 2).join('; ')); };
const simAll = (w, n, f) => { for (let i = 1; i <= n; i++) { const s = f(i); if (s !== null) addSim(w.S, i, s); } };
const forms = (w, n, f, extra = []) => { const rs = []; for (let i = 1; i <= n; i++) { const s = f(i); if (s !== undefined) rs.push({ id: 'R' + i, at: at(i), email: `a${i}@t.org`, code: 'C' + i, score: s }); } addForm(w, 'F1', rs.concat(extra)); return rs; };

// --- normal flow
for (const n of [6, 50, 200]) T(`T01 normal finalize, ${n} applicants, totals and records agree`, () => {
  const w = world({ groupSize: n, applicants: n + 5 }); simAll(w, n, i => i % 10 === 0 ? null : i % 3 ? 75 : 40); const r = fin(w);
  const absent = Math.floor(n / 10), dnp = Array.from({ length: n }, (_, k) => k + 1).filter(i => i % 10 && i % 3 === 0).length;
  eq(r.absent, absent, 'absent'); eq(r.didNotPass, dnp, 'dnp'); eq(r.passed, n - absent - dnp, 'passed'); eq(w.G.obj(2)['Quiz Status'], 'COMPLETED'); clean(w, n);
  eq(w.R.rows.length - 1 - 3, n, 'one result row per member');
});
T('T02 second finalize is refused and changes nothing', () => { const w = world(); simAll(w, 5, () => 75); fin(w); const b = JSON.stringify(w.A.rows); let e = ''; try { fin(w); } catch (x) { e = x.message; } ok(/Close the exam first/.test(e), 'refused'); eq(JSON.stringify(w.A.rows), b); });
T('T03a sync after finalize leaves finalized applicants unchanged (simulation)', () => { const w = world(); simAll(w, 5, i => i < 3 ? 75 : 40); fin(w); const b = [1, 2, 3, 4, 5].map(i => st(w, i)).join(); syn(w); syn(w); eq([1, 2, 3, 4, 5].map(i => st(w, i)).join(), b); });
T('T03b Forms regrade after finalize does not move a finalized applicant', () => { const w = world({ form: 'F1' }); const rs = forms(w, 6, () => 75); fin(w); rs[0].score = 10; syn(w); eq(st(w, 1), 'INTERVIEW_SELECTION/PASSED'); });

// --- F-01 manual precedence, full matrix over source, automatic outcome, manual outcome
for (const src of ['simulation', 'forms']) for (const [autoS, autoL] of [[75, 'autoPASS'], [40, 'autoFAIL']]) for (const [mS, mR, want] of [[80, 'PASSED', 'INTERVIEW_SELECTION/PASSED'], [40, 'DID_NOT_PASS', 'FINAL_DECISION/DID_NOT_PASS'], ['', 'ABSENT', 'ENTRY_EXAM/ABSENT']])
  T(`T04 ${src} ${autoL} + manual ${mR}`, () => {
    const w = world(src === 'forms' ? { form: 'F1' } : {});
    if (src === 'forms') forms(w, 6, i => i === 1 ? autoS : 75); else simAll(w, 6, i => i === 1 ? autoS : 75);
    syn(w); man(w, 1, mS, mR); const r = fin(w); eq(st(w, 1), want, 'applicant'); clean(w);
    ok(w.R.all().some(x => x['Applicant ID'] === id(1) && x['Verification Status'] !== 'MANUAL'), 'automatic history kept');
    const tot = r.passed + r.didNotPass + r.absent; eq(tot, 6, 'summary totals');
  });
T('T04b Manual PENDING note is not an override: automatic result applies', () => { const w = world(); simAll(w, 6, () => 75); syn(w); man(w, 1, '', 'PENDING', 'still checking'); fin(w); eq(st(w, 1), 'INTERVIEW_SELECTION/PASSED'); });
T('T05 later manual correction wins, both rows kept', () => { const w = world(); simAll(w, 6, () => 75); syn(w); man(w, 1, 80, 'PASSED'); man(w, 1, 40, 'DID_NOT_PASS', 'corrected'); fin(w); eq(st(w, 1), 'FINAL_DECISION/DID_NOT_PASS'); eq(w.R.all().filter(r => r['Applicant ID'] === id(1) && r['Verification Status'] === 'MANUAL').length, 2, 'manual rows'); });
T('T06a Unaudited sheet edit is NOT honoured as an override', () => {
  const w = world(); simAll(w, 6, i => i === 1 ? 40 : 75); syn(w);
  w.A.rows[1][w.A.h('Exam Result')] = 'PASSED'; w.R.add({ 'Exam Result ID': 'EXR-90000', 'Applicant ID': id(1), 'Exam Group ID': 'EG-1', 'Exam Score': 80, 'Exam Result': 'PASSED', 'Verification Status': 'MANUAL', 'Entered By': 'admin@test.org', 'Entered At': new Date() });
  fin(w); eq(st(w, 1), 'FINAL_DECISION/DID_NOT_PASS');
});
T('T06b Automatic result left by an interrupted run is not mistaken for manual', () => { const w = world(); simAll(w, 6, i => i === 1 ? 40 : 75); syn(w); w.A.rows[1][w.A.h('Exam Result')] = 'PASSED'; fin(w); eq(st(w, 1), 'FINAL_DECISION/DID_NOT_PASS'); });
T('T06c Manual row from another exam group is not honoured', () => {
  const w = world(); simAll(w, 6, i => i === 1 ? 40 : 75); syn(w); man(w, 1, 80, 'PASSED');
  w.R.all().forEach((r, k) => { if (r['Verification Status'] === 'MANUAL') w.R.rows[k + 1][w.R.h('Exam Group ID')] = 'EG-X1'; });
  fin(w); eq(st(w, 1), 'FINAL_DECISION/DID_NOT_PASS');
});
T('T07 Forms regrade after manual: manual stands, automatic row still updates', () => { const w = world({ form: 'F1' }); const rs = forms(w, 6, i => i === 1 ? 40 : 75); syn(w); man(w, 1, 80, 'PASSED'); rs[0].score = 55; fin(w); eq(st(w, 1), 'INTERVIEW_SELECTION/PASSED'); const auto = w.R.all().find(r => r['Form Response ID'] === 'R1'); eq(auto['Exam Score'], 55, 'history row regraded'); });
T('T08 Submission newer than the manual decision blocks finalization', () => {
  const w = world({ form: 'F1' }); forms(w, 6, () => 75, []); syn(w); man(w, 1, 80, 'PASSED');
  const rs = []; for (let i = 1; i <= 6; i++) rs.push({ id: 'R' + i, at: at(i), email: `a${i}@t.org`, code: 'C' + i, score: 75 }); rs.push({ id: 'R1z', at: new Date(Date.now() + 3600000), email: 'a1@t.org', code: 'C1', score: 20 }); addForm(w, 'F1', rs);
  let e = ''; try { fin(w); } catch (x) { e = x.message; } ok(/still require/.test(e), 'should block, got ' + (e || st(w, 1)));
});
T('T09 Valid + later invalid + audited manual (S2)', () => { const w = world({ form: 'F1' }); forms(w, 6, i => i === 1 ? 40 : 75, [{ id: 'R1b', at: at(20), email: 'a1@t.org', code: 'WRONG', score: 90 }]); man(w, 1, 80, 'PASSED'); const r = fin(w); eq(st(w, 1), 'INTERVIEW_SELECTION/PASSED'); eq(r.needsReview, 0); clean(w); });
T('T09b History view and applicant agree after manual decision', () => { const w = world(); simAll(w, 6, i => i === 1 ? 40 : 75); syn(w); man(w, 1, 80, 'PASSED'); fin(w); const l = w.ctx.getLatestExamResultMap_(w.R)[id(1)]; eq(l.examResult, ap(w, 1)['Exam Result'], 'latest history vs applicant'); });

// --- submissions and gates
T('T10 Duplicate submissions: latest valid wins, no duplicate rows after retry', () => { const w = world(); simAll(w, 6, () => 40); addSim(w.S, 1, 75, { _s: 'b', 'Submitted At': at(600) }); syn(w); syn(w); fin(w); eq(st(w, 1), 'INTERVIEW_SELECTION/PASSED'); clean(w); });
T('T11a Invalid identity blocks, no applicant moved', () => { const w = world(); simAll(w, 5, () => 75); addSim(w.S, 6, 75, { 'Respondent Email': 'stranger@example.invalid', 'Simulation Outcome': 'IDENTITY_MISMATCH' }); let e = ''; try { fin(w); } catch (x) { e = x.message; } ok(/still require/.test(e)); eq(ap(w, 1)['Current Stage'], 'ENTRY_EXAM'); eq(w.G.obj(2)['Quiz Status'], 'MANUAL_REVIEW'); });
T('T11b Ungraded Forms answer blocks, no applicant moved', () => { const w = world({ form: 'F1' }); forms(w, 6, i => i === 2 ? null : 75); let e = ''; try { fin(w); } catch (x) { e = x.message; } ok(/still require/.test(e)); eq(ap(w, 1)['Current Stage'], 'ENTRY_EXAM'); });
T('T12a F-04 grade cleared between passes: no COMPLETED, no applicant moved', () => {
  const w = world({ form: 'F1' }); const rs = forms(w, 6, () => 75); const real = w.ctx.syncEntryExamScoresUnlocked_;
  w.ctx.syncEntryExamScoresUnlocked_ = function (...a) { if (a[4]) rs[1].score = null; return real.apply(this, a); };
  try { fin(w); } catch (_) {} eq(w.G.obj(2)['Quiz Status'], 'MANUAL_REVIEW', 'group'); eq(ap(w, 1)['Current Stage'], 'ENTRY_EXAM', 'no partial move');
});
T('T12b F-04 equivalent on a simulated row (only reachable by hand-editing the sheet)', () => {
  const w = world(); simAll(w, 6, () => 75); const real = w.ctx.syncEntryExamScoresUnlocked_, ocol = w.S.h('Simulation Outcome');
  w.ctx.syncEntryExamScoresUnlocked_ = function (...a) { if (a[4]) w.S.rows[w.S.rows.length - 1][ocol] = 'PENDING_GRADING'; return real.apply(this, a); };
  try { fin(w); } catch (_) {} eq(w.G.obj(2)['Quiz Status'], 'MANUAL_REVIEW', 'group');
});

// --- reviewers and locks
T('T19a Assigned reviewer can finalize their group', () => { const w = world(); simAll(w, 6, () => 75); w.ctx.__user = 'rev@test.org'; eq(fin(w).success, true); });
T('T19b Unassigned reviewer is refused, no change', () => { const w = world(); simAll(w, 6, () => 75); w.ctx.__user = 'other@test.org'; let e = ''; try { fin(w); } catch (x) { e = x.message; } ok(/not the assigned/.test(e)); eq(ap(w, 1)['Current Stage'], 'ENTRY_EXAM'); });
T('T19c Assigned reviewer cannot bypass the grading gate', () => { const w = world(); simAll(w, 5, () => 75); addSim(w.S, 6, 75, { 'Simulation Outcome': 'PENDING_GRADING' }); w.ctx.__user = 'rev@test.org'; let e = ''; try { fin(w); } catch (x) { e = x.message; } ok(/still require/.test(e)); });
T('T19d Reviewer cannot record a manual result', () => { const w = world(); simAll(w, 6, () => 75); w.ctx.__user = 'rev@test.org'; let e = ''; try { man(w, 1, 80, 'PASSED'); } catch (x) { e = x.message; } ok(/not authorized/.test(e)); });
T('T20 Busy lock: finalize and manual save both refuse cleanly', () => { const w = world(); simAll(w, 6, () => 75); w.busy.on = true; for (const f of [() => fin(w), () => man(w, 1, 80, 'PASSED')]) { let e = ''; try { f(); } catch (x) { e = x.message; } ok(/being updated/.test(e), e); } eq(ap(w, 1)['Current Stage'], 'ENTRY_EXAM'); });

// --- F-06, F-09, F-10
T('T16 F-06 rejected responses are logged once across syncs', () => { const w = world(); addSim(w.S, 1, 75, { 'Respondent Email': 'stranger@example.invalid', 'Simulation Outcome': 'IDENTITY_MISMATCH' }); addSim(w.S, 2, 75, { 'Simulation Outcome': 'PENDING_GRADING' }); syn(w); syn(w); syn(w); const c = a => w.L.all().filter(r => r.Action === a).length; eq(c('ENTRY_EXAM_SIMULATION_RESPONSE_REJECTED'), 1, 'rejected rows'); eq(c('ENTRY_EXAM_SIMULATION_PENDING_GRADING'), 1, 'pending rows'); });
T('T17 F-09 reviewer cannot clear the system cache', () => { const w = world(); w.ctx.__user = 'other@test.org'; let e = ''; try { w.ctx.clearSystemCache(); } catch (x) { e = x.message; } ok(/not authorized/.test(e), 'call succeeded'); });
T('T17b F-09 unlisted user cannot clear the system cache', () => { const w = world(); w.ctx.__user = 'nobody@test.org'; let e = ''; try { w.ctx.clearSystemCache(); } catch (x) { e = x.message; } ok(/not authorized/.test(e), 'call succeeded'); });
T('T18a F-10 59.996 does not pass 60', () => { const w = world(); addSim(w.S, 1, 59.996); fin(w); eq(st(w, 1), 'FINAL_DECISION/DID_NOT_PASS'); });
T('T18b F-10 exactly 60 passes, 59.99 fails', () => { const w = world(); addSim(w.S, 1, 60); addSim(w.S, 2, 59.99); fin(w); eq(st(w, 1), 'INTERVIEW_SELECTION/PASSED'); eq(st(w, 2), 'FINAL_DECISION/DID_NOT_PASS'); });
T('T18c F-10 Forms exact-boundary scores still pass', () => { for (const [e, p, m] of [[57, 100, 57], [7, 25, 28], [3, 5, 60], [29, 50, 58]]) { const w = world({ form: 'F1' }); w.G.rows[1][w.G.h('Pass Mark')] = m; const rs = forms(w, 1, () => e, []); addForm(w, 'F1', rs, 1); w.ctx.getEntryExamPossiblePoints_ = () => p; fin(w); eq(st(w, 1), 'INTERVIEW_SELECTION/PASSED', `${e}/${p} vs ${m}`); } });

// --- F-02 downstream visibility, using the real selection reader
const selRows = w => w.ctx.getInterviewSelectionApplicantRows_({ applicantsSheet: w.A, examResultsSheet: w.R }, 'Grade 7').filter(Boolean);
T('T14a Characterization: a torn record is absent from Interview Selection (why repair is needed)', () => { const w = world(); simAll(w, 6, () => 75); fin(w); const c = w.A.h('Exam Result'); w.A.rows[3][c] = ''; ok(!selRows(w).some(r => r.applicantId === id(3)), 'unexpectedly visible'); ok(selRows(w).some(r => r.applicantId === id(1)), 'healthy row missing'); });
T('T14d Integrity audit reports a torn record', () => { const w = world(); simAll(w, 6, () => 75); fin(w); w.A.rows[3][w.A.h('Exam Result')] = ''; for (const n of Object.keys(w.K('SHEETS'))) if (!w.sheets[w.K('SHEETS')[n]]) w.mk(w.K('SHEETS')[n], n === 'EMAIL_TEMPLATES' ? ['Template ID'] : ['Id']); w.sheets[w.K('SHEETS').USERS].rows[1][2] = 'SUPER_ADMIN'; delete w.store[w.K('CACHE').USERS]; const r = w.ctx.runAdmissionsIntegrityAudit(); ok(JSON.stringify(r).includes('TORN_EXAM_RECORD'), 'not reported'); });
T('T12c Form response deleted between passes must not turn a graded applicant into ABSENT', () => { const w = world({ form: 'F1' }); const rs = forms(w, 6, () => 75); const real = w.ctx.syncEntryExamScoresUnlocked_; w.ctx.syncEntryExamScoresUnlocked_ = function (...a) { if (a[4]) rs[0].deleted = true; return real.apply(this, a); }; try { fin(w); } catch (_) {} ok(ap(w, 1)['Exam Result'] !== 'ABSENT', 'graded applicant became ABSENT with a PASSED history row'); });
T('T12d A deleted response blocks finalize, moves nobody, and names the applicant', () => { const w = world({ form: 'F1' }); const rs = forms(w, 6, () => 75); syn(w); rs[0].deleted = true; let e = ''; try { fin(w); } catch (x) { e = x.message; } ok(e.includes(id(1)) && /Nothing was finalized/.test(e), 'not blocked: ' + e); for (let i = 1; i <= 6; i++) eq(ap(w, i)['Current Stage'], 'ENTRY_EXAM'); });
T('T12e After a person records the result, finalize completes', () => { const w = world({ form: 'F1' }); const rs = forms(w, 6, () => 75); syn(w); rs[0].deleted = true; man(w, 1, 75, 'PASSED', 'checked the saved score'); fin(w); eq(st(w, 1), 'INTERVIEW_SELECTION/PASSED'); });
T('T12f An applicant with no score and no response is still Absent', () => { const w = world({ form: 'F1' }); forms(w, 5, () => 75); fin(w); eq(ap(w, 6)['Exam Result'], 'ABSENT'); });
T('T12g A saved score in another group does not block', () => { const w = world({ form: 'F1' }); forms(w, 5, () => 75); w.R.add({ 'Exam Result ID': 'EXR-90000', 'Applicant ID': id(6), 'Exam Group ID': 'EG-X1', 'Exam Result': 'PASSED', 'Form Response ID': 'OLD' }); fin(w); eq(ap(w, 6)['Exam Result'], 'ABSENT'); });
T('T14b Healthy passed applicants are visible with a usable score', () => { const w = world(); simAll(w, 6, () => 75); fin(w); const r = selRows(w).find(x => x.applicantId === id(1)); ok(r && Number.isFinite(Number(r.examScore)), 'no score'); });
T('T14c Selection score after manual decision matches the applicant result', () => { const w = world(); simAll(w, 6, i => i === 1 ? 40 : 75); syn(w); man(w, 1, 80, 'PASSED'); fin(w); const r = selRows(w).find(x => x.applicantId === id(1)); ok(r, 'manual pass missing from selection'); eq(Number(r.examScore), 80, 'score'); });

// --- F-03 ingestion under a busy lock
function ingestWorld() {
  const w = world(); const SH = w.K('SHEETS'); ['Source Row', 'Submitted At', 'Applied Grade', 'Intake ID', 'Response Key', 'Admissions Cycle', 'Source ID', 'Form Response ID'].forEach(n => { if (w.A.h(n) < 0) w.A.rows[0].push(n); });
  const RS = w.mk(SH.RESPONSES, ['Timestamp', 'Email Address', 'Full Name']); RS.add({ Timestamp: at(0), 'Email Address': 'new@t.org', 'Full Name': 'New' });
  w.mk(SH.FORM_FIELD_MAP, ['Field Key', 'Form Question', 'Display Order', 'Show in Review', 'Applicant Field']).add({ 'Field Key': 'NAME', 'Form Question': 'Full Name', 'Applicant Field': 'Full Name' }); w.ctx.validateRequiredFormMappings_ = () => {}; w.ctx.validateFormFieldMap_ = () => []; w.ctx.getAdmissionsConfiguration_ = () => ({ cycleId: 'C1' }); w.ctx.ensureHeadersOnSheet_ = () => {};
  return Object.assign(w, { RS, ev: { range: { getSheet: () => RS, getRow: () => 2 } } });
}
T('T15a F-03 lock busy past the wait: submission must not be lost', () => { const w = ingestWorld(), n = w.A.rows.length; w.busy.on = true; try { w.ctx.onPreApplicationSubmit(w.ev); } catch (_) {} w.busy.on = false; w.ctx.processMissedSubmissions_(); eq(w.A.rows.length, n + 1, 'applicant rows'); });
T('T15b Re-firing ingestion after a failure creates the applicant exactly once', () => { const w = ingestWorld(), n = w.A.rows.length; w.busy.on = true; try { w.ctx.onPreApplicationSubmit(w.ev); } catch (_) {} w.busy.on = false; w.ctx.onPreApplicationSubmit(w.ev); w.ctx.onPreApplicationSubmit(w.ev); eq(w.A.rows.length, n + 1, 'applicant rows'); });
// --- Phase 3: exact-field safety, recovery and scaling guards (run on the live column layout)
T('T30 Finalize touches only the intended cells: neighbours, formulas and spill cells unchanged', () => {
  const w = world({ layout: 'live' }); simAll(w, 5, i => i < 4 ? 75 : 40);
  const A = w.A, sentinelCols = A.rows[0].map((_, c) => c).filter(c => /^Xd+$/.test(A.rows[0][c]));
  for (let r = 1; r < A.rows.length; r++) sentinelCols.forEach(c => { if (A.rows[r][c] === '' || A.rows[r][c] === undefined) A.rows[r][c] = `=KEEP(${r},${c})`; });
  const before = JSON.stringify(A.rows.map(row => sentinelCols.map(c => row[c]))); const other = JSON.stringify(A.rows.slice(7));
  fin(w); eq(JSON.stringify(A.rows.map(row => sentinelCols.map(c => row[c]))), before, 'non-target cells'); eq(JSON.stringify(A.rows.slice(7)), other, 'non-member rows');
});
T('T31 Manual evidence stays group-scoped: no per-applicant history lookups at 200 applicants', () => {
  const w = world({ groupSize: 200, applicants: 210 }); simAll(w, 200, () => 75); syn(w); for (let i = 1; i <= 20; i++) man(w, i, 40, 'DID_NOT_PASS'); w.reset(); fin(w);
  const n = (w.C.ops['Exam Results:textFinder'] || 0) + (w.C.ops['Audit Log:textFinder'] || 0); ok(n <= 4, `history finders ${n}`); eq(st(w, 1), 'FINAL_DECISION/DID_NOT_PASS');
});
T('T32 No manual decisions in the group: no evidence read at all', () => { const w = world(); simAll(w, 6, () => 75); w.reset(); fin(w); eq((w.C.ops['Audit Log:textFinder'] || 0) + (w.C.ops['Exam Results:textFinder'] || 0), 0, 'finders'); });
T('T33 Hand-added unaudited row cannot disable a real audited decision', () => {
  const w = world(); simAll(w, 6, i => i === 1 ? 40 : 75); syn(w); man(w, 1, 80, 'PASSED');
  w.R.add({ 'Exam Result ID': 'EXR-90001', 'Applicant ID': id(1), 'Exam Group ID': 'EG-1', 'Exam Score': 85, 'Exam Result': 'PASSED', 'Verification Status': 'MANUAL', 'Entered By': 'admin@test.org', 'Entered At': new Date(Date.now() + 60000) });
  fin(w); eq(st(w, 1), 'INTERVIEW_SELECTION/PASSED');
});
T('T35 Audit failure after COMPLETED: retry finishes it, exactly one final audit row', () => {
  const w = world(); simAll(w, 5, () => 75); const ref = world(); simAll(ref, 5, () => 75); ref.reset(); fin(ref); const total = ref.C.writes;
  w.reset(); w.fault.at = total - 1 >= 1 ? total - (ref.G.h('Finalization Token') >= 0 ? 1 : 0) : total; try { fin(w); } catch (_) {}
  try { fin(w); } catch (_) {} eq(w.G.obj(2)['Quiz Status'], 'COMPLETED', 'group'); eq(w.L.all().filter(r => r.Action === 'ENTRY_EXAM_RESULTS_FINALIZED').length, 1, 'final audit rows');
  let e = ''; try { fin(w); } catch (x) { e = x.message; } ok(/Close the exam first/.test(e), 'third call refused');
});
const f = results.filter(r => r[0] === 'FAIL');
console.log(`\n${PATCHES.length ? 'PATCHED ' + PATCHES.join('+') : 'BASELINE (unmodified source)'}: ${results.length - f.length}/${results.length} pass`);
f.forEach(r => console.log('FAIL', r[1], '->', r[2]));
if (process.argv[4] === 'all') results.filter(r => r[0] === 'PASS').forEach(r => console.log('pass', r[1]));
