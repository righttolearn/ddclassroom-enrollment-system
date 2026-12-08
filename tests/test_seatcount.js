// Seat counting: same counts as the seat rule, with far fewer Applicants cells read. usage: node test_seatcount.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };

function rng(seedValue) { let x = seedValue; return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; }
const pick = (r, list) => list[Math.floor(r() * list.length)];

function world(total, seedValue, finalShare) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: total, results: 0, audit: 1, sims: 0 }), c = w.ctx;
  ['Enrollment Seat Status', 'Final Decision', 'Interview Result'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  c.normalizeEntryExamGrade_ = g => { const m = String(g || '').match(/(\d+)/); return m ? 'Grade ' + m[1] : ''; };
  const r = rng(seedValue), set = (row, k, v) => { s.A.rows[row][s.A.h(k)] = v; };
  for (let row = 1; row <= total; row++) {
    const late = r() < finalShare;
    set(row, 'Current Stage', late ? pick(r, ['FINAL_DECISION', 'FINAL_DECISION', 'COMPLETED']) : pick(r, ['PRE_APPLICATION_REVIEW', 'INTERVIEW', 'ENTRY_EXAM']));
    set(row, 'Entry Exam Grade', pick(r, ['Grade 6', 'Grade 7', '', 'grade 8']));
    set(row, 'Applied Grade', pick(r, ['Grade 6', 'Grade 9', '']));
    set(row, 'Enrollment Seat Status', pick(r, ['', '', 'OCCUPIED', 'WAITLISTED', 'RELEASED', 'occupied']));
    set(row, 'Interview Result', pick(r, ['PASSED', 'DID_NOT_PASS', 'PENDING', '']));
    set(row, 'Final Decision', pick(r, ['PENDING_ENROLLMENT', 'ACCEPTED', 'NOT_SELECTED', 'WAITLISTED', 'CLOSED', '']));
  }
  return { w, s, c };
}
// The seat rule, written out plainly.
function expected(t, excludeId) {
  const { s, c } = t, counts = {}, A = s.A, v = (row, k) => A.rows[row][A.h(k)];
  for (let row = 1; row < A.rows.length; row++) {
    const stage = c.normalizeWorkflowStage_(v(row, 'Current Stage'));
    if (stage !== 'FINAL_DECISION' && stage !== 'COMPLETED') continue;
    const id = String(v(row, 'Applicant ID') || '').trim(); if (!id || id === excludeId) continue;
    const grade = c.normalizeEntryExamGrade_(v(row, 'Entry Exam Grade')) || c.normalizeEntryExamGrade_(v(row, 'Applied Grade')); if (!grade) continue;
    const seat = String(v(row, 'Enrollment Seat Status') || '').toUpperCase();
    const occupies = seat === 'OCCUPIED' || (!seat && String(v(row, 'Interview Result')).toUpperCase() === 'PASSED' &&
      ['PENDING_ENROLLMENT', 'ACCEPTED'].includes(String(v(row, 'Final Decision')).toUpperCase()));
    if (occupies) counts[grade] = (counts[grade] || 0) + 1;
  }
  return JSON.stringify(Object.keys(counts).sort().map(k => [k, counts[k]]));
}
const actual = (t, excludeId) => { const counts = t.c.getOccupiedEnrollmentSeatCountsByGrade_(t.s.A, excludeId); return JSON.stringify(Object.keys(counts).sort().map(k => [k, counts[k]])); };

[[1, 0.05], [2, 0.4], [3, 0.9], [4, 0.002]].forEach(([seedValue, share]) => {
  T(`counts match the seat rule (seed ${seedValue}, ${share * 100}% in Final Decision)`, () => {
    const t = world(3000, seedValue, share); eq(actual(t), expected(t), 'counts');
    const someone = t.s.A.rows.find((row, i) => i && ['FINAL_DECISION', 'COMPLETED'].includes(row[t.s.A.h('Current Stage')]) && String(row[t.s.A.h('Enrollment Seat Status')]).toUpperCase() === 'OCCUPIED');
    if (someone) eq(actual(t, someone[0]), expected(t, someone[0]), 'counts without one applicant');
  });
});
T('count for one grade matches', () => { const t = world(3000, 5, 0.05); eq(t.c.countOccupiedEnrollmentSeatsByGrade_(t.s.A, 'Grade 7'), JSON.parse(expected(t)).find(x => x[0] === 'Grade 7')?.[1] || 0, 'Grade 7'); });
// Live data (probe 2026-11-06): 615 Final Decision rows in 3 runs; a full 20,000-row column read costs 0.8-2.1 s, a TextFinder 0.44 s.
T('clustered rows: full-column values are never read', () => {
  const total = 20000, t = world(total, 8, 0);
  for (let row = 500; row < 900; row++) t.s.A.rows[row][t.s.A.h('Current Stage')] = row % 5 ? 'FINAL_DECISION' : 'completed';
  const real = t.s.A.getRange.bind(t.s.A); let fullReads = 0;
  t.s.A.getRange = (r, c, nr, nc) => { const g = real(r, c, nr, nc); if (nr >= total - 1) { const v = g.getValues.bind(g), d = g.getDisplayValues.bind(g); g.getValues = () => { fullReads++; return v(); }; g.getDisplayValues = () => { fullReads++; return d(); }; } return g; };
  eq(actual(t), expected(t), 'counts'); eq(fullReads, 0, 'full-column value reads');
});
T('an empty sheet counts nothing', () => { const t = world(0, 7, 0); eq(actual(t), '[]', 'counts'); });
