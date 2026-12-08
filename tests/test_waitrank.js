// F2: Enrollment Waiting List order is the same, without reading whole Applicants columns. usage: node test_waitrank.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
function rng(v) { let x = v; return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; }
const pick = (r, list) => list[Math.floor(r() * list.length)];

function world(total, seedValue, share, cluster) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: total, results: 0, audit: 1, sims: 0 }), c = w.ctx;
  ['Final Decision', 'Interview Result', 'Waitlist Type', 'Waitlist Status', 'Waitlist Position', 'Interview Score'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  c.normalizeEntryExamGrade_ = g => { const m = String(g || '').match(/(\d+)/); return m ? 'Grade ' + m[1] : ''; };
  const r = rng(seedValue), set = (row, k, v) => { s.A.rows[row][s.A.h(k)] = v; };
  for (let row = 1; row <= total; row++) {
    const waiting = cluster ? (row >= cluster[0] && row < cluster[1]) : r() < share;
    set(row, 'Current Stage', waiting ? pick(r, ['FINAL_DECISION', 'FINAL_DECISION', 'final_decision', 'INTERVIEW']) : pick(r, ['INTERVIEW', 'ENTRY_EXAM', 'FINAL_DECISION']));
    set(row, 'Entry Exam Grade', pick(r, ['Grade 6', 'Grade 7', '']));
    set(row, 'Applied Grade', pick(r, ['Grade 6', 'Grade 7']));
    set(row, 'Interview Result', waiting ? pick(r, ['PASSED', 'PASSED', 'passed', 'DID_NOT_PASS']) : pick(r, ['PENDING', 'PASSED', '']));
    set(row, 'Final Decision', waiting ? pick(r, ['WAITLISTED', 'WAITLISTED', 'PENDING_ENROLLMENT']) : pick(r, ['', 'NOT_SELECTED', 'WAITLISTED']));
    set(row, 'Waitlist Type', waiting ? pick(r, ['ENROLLMENT', 'ENROLLMENT', 'enrollment', 'INTERVIEW']) : pick(r, ['', '', 'INTERVIEW', 'ENROLLMENT']));
    set(row, 'Waitlist Status', waiting ? pick(r, ['ACTIVE', 'ACTIVE', 'active', 'EXITED']) : pick(r, ['', 'ACTIVE', 'EXITED']));
    set(row, 'Waitlist Position', pick(r, ['', 1, 2, 3, 4, 5, 7]));
    set(row, 'Interview Score', pick(r, ['', 60, 75, 75, 90, 'x']));
  }
  return { w, s, c };
}
// The order rule, written out plainly.
function expected(t, grade) {
  const { s, c } = t, A = s.A, v = (row, k) => A.rows[row][A.h(k)], up = x => String(x == null ? '' : x).trim().toUpperCase(), out = [];
  for (let row = 1; row < A.rows.length; row++) {
    const id = String(v(row, 'Applicant ID') || '').trim();
    const g = c.normalizeEntryExamGrade_(v(row, 'Entry Exam Grade')) || c.normalizeEntryExamGrade_(v(row, 'Applied Grade'));
    if (!id || g !== grade || c.normalizeWorkflowStage_(v(row, 'Current Stage')) !== 'FINAL_DECISION' || up(v(row, 'Interview Result')) !== 'PASSED' ||
      up(v(row, 'Final Decision')) !== 'WAITLISTED' || up(v(row, 'Waitlist Type')) !== 'ENROLLMENT' || up(v(row, 'Waitlist Status')) !== 'ACTIVE') continue;
    const raw = v(row, 'Interview Score');
    out.push({ row: row + 1, id, score: raw === '' || raw == null || !Number.isFinite(Number(raw)) ? -1 : Number(raw), pos: Number(v(row, 'Waitlist Position')) || Number.MAX_SAFE_INTEGER });
  }
  out.sort((a, b) => b.score - a.score || a.pos - b.pos || a.id.localeCompare(b.id));
  return out.map(x => x.row + ':' + x.id).join(',');
}
const actual = (t, grade) => t.c.getEnrollmentWaitlistOrder_({ applicantsSheet: t.s.A }, grade).map(x => x.row + ':' + x.applicantId).join(',');
const spy = (t, total) => { const real = t.s.A.getRange.bind(t.s.A), n = { full: 0 }; t.s.A.getRange = (r, c, nr, nc) => { const g = real(r, c, nr, nc); if (nr >= total - 1) { const v = g.getValues.bind(g), d = g.getDisplayValues.bind(g); g.getValues = () => { n.full++; return v(); }; g.getDisplayValues = () => { n.full++; return d(); }; } return g; }; return n; };

[[1, 0.02], [2, 0.3], [3, 0.8]].forEach(([sv, share]) => T(`order matches the rule (seed ${sv}, ${share * 100}% waiting)`, () => {
  const t = world(2000, sv, share); ['Grade 6', 'Grade 7'].forEach(g => eq(actual(t, g), expected(t, g), g));
}));
T('nobody waiting returns an empty list', () => { const t = world(500, 4, 0); t.s.A.rows.slice(1).forEach(row => { row[t.s.A.h('Waitlist Status')] = 'EXITED'; }); eq(actual(t, 'Grade 6'), '', 'order'); });
T('an empty sheet returns an empty list', () => { const t = world(0, 5, 0); eq(actual(t, 'Grade 6'), '', 'order'); });
T('20,000 rows, clustered waiting list: whole columns are never read', () => {
  const total = 20000, t = world(total, 6, 0, [12000, 12150]); const n = spy(t, total);
  const got = actual(t, 'Grade 6'); eq(got, expected(t, 'Grade 6'), 'order'); eq(n.full, 0, 'full-column value reads');
});
T('inside a rows memo the order is the same', () => {
  const t = world(1500, 7, 0.2); const want = expected(t, 'Grade 7');
  eq(t.c.withApplicantRowsMemo_({ getSheetByName: () => t.s.A }, () => actual(t, 'Grade 7')), want, 'memo order');
});
