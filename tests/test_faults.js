// Fault sweep: fail each storage write in finalize in turn, retry once, compare stored state with an uninterrupted run.
// usage: node test_faults.js <project> [F01,F02,...]
const { makeWorld, seed, addSim, LAYOUTS } = require('./harness');
const { applyPatches } = require('./revised_patches');
const SRC = process.argv[2], PATCHES = (process.argv[3] || '').split(',').filter(n => n && n !== 'none'), MANUAL = process.argv[4] === 'manual';
const opt = PATCHES.length ? { transform: applyPatches(PATCHES) } : {};
const build = layout => { const w = makeWorld(SRC, opt), s = seed(w, { groupSize: 6, applicants: 10, results: 3, audit: 3, sims: 2, layout }); Object.assign(w, s);
  addSim(s.S, 1, 75); addSim(s.S, 2, 75); addSim(s.S, 3, 75); addSim(s.S, 4, 40); addSim(s.S, 5, 40); if (MANUAL) { w.ctx.syncEntryExamScores('EG-1'); w.ctx.recordEntryExamResult('DD27-00004', 80, 'PASSED', 'reviewed'); w.ctx.recordEntryExamResult('DD27-00002', 40, 'DID_NOT_PASS', 'reviewed'); } return w; }; // 6 is absent
const state = w => { const o = {}; for (let i = 1; i <= 6; i++) { const a = w.A.obj(i + 1); o[a['Applicant ID']] = `${a['Current Stage']}/${a['Exam Result'] || 'BLANK'}`; } return o; };
const resultRows = w => w.R.all().filter(r => r['Exam Group ID'] === 'EG-1').map(r => r['Form Response ID']).sort().join();
for (const layout of Object.keys(LAYOUTS)) {
  const ref = build(layout); ref.reset(); const refSummary = ref.ctx.finalizeEntryExamResults('EG-1'); const total = ref.C.writes, want = state(ref), wantRows = resultRows(ref);
  let torn = 0, wrongSummary = 0, retryFailed = 0, dupRows = 0, stuck = 0, noFinalAudit = 0; const ex = [];
  for (let k = 1; k <= total; k++) {
    const w = build(layout); w.reset(); w.fault.at = k; w.fault.model = process.env.FAULT_MODEL || 'prefix'; let threw = false, sum = null;
    try { w.ctx.finalizeEntryExamResults('EG-1'); } catch (_) { threw = true; }
    const afterFault = state(w);
    if (threw) { try { sum = w.ctx.finalizeEntryExamResults('EG-1'); } catch (e) { retryFailed++; if (w.G.obj(2)['Quiz Status'] === 'COMPLETED') stuck++; } }
    const now = state(w), diff = Object.keys(want).filter(a => want[a] !== now[a]);
    if (diff.length) { torn++; if (ex.length < 2) ex.push(`write ${k}: ${diff[0]} = ${now[diff[0]]}, expected ${want[diff[0]]}`); }
    if (sum && (sum.passed !== refSummary.passed || sum.didNotPass !== refSummary.didNotPass || sum.absent !== refSummary.absent)) wrongSummary++;
    if (resultRows(w) !== wantRows) dupRows++;
    if (w.G.obj(2)['Quiz Status'] === 'COMPLETED' && !w.L.all().some(r => r.Action === 'ENTRY_EXAM_RESULTS_FINALIZED')) noFinalAudit++;
  }
  console.log(`${layout.padEnd(21)} writes ${String(total).padStart(3)} | wrong final state ${String(torn).padStart(2)} | wrong retry totals ${String(wrongSummary).padStart(2)} | retry refused ${retryFailed} | result rows differ ${dupRows} | COMPLETED without final audit ${noFinalAudit}`);
  ex.forEach(e => console.log('   e.g. ' + e));
}
