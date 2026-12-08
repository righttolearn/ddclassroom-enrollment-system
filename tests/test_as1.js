// Bulk assignment and page order reuse through the real functions. usage: node test_as1.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 30, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Assigned Reviewer', 'Review Batch', 'Submitted At', 'Gibbon Application Status', 'Updated At'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (i, k, v) => { s.A.rows[i][s.A.h(k)] = v; }, get = (i, k) => s.A.rows[i][s.A.h(k)];
  for (let i = 1; i <= 30; i++) { set(i, 'Submitted At', new Date(2026, 0, 31 - i)); set(i, 'Applied Grade', i % 2 ? 'Grade 7' : 'Grade 8'); set(i, 'Current Stage', 'PRE_APPLICATION_REVIEW'); set(i, 'Pre-Application Decision', 'PENDING'); }
  w.mk(SH.ASSIGNMENTS, ['Assignment ID', 'Applicant ID', 'Reviewer Email', 'Assigned By', 'Assigned At', 'Unassigned At', 'Assignment Status', 'Notes', 'Review Batch']);
  w.mk(SH.REVIEW_BATCHES, ['Batch ID', 'Reviewer Email', 'Start Applicant ID', 'End Applicant ID', 'Assigned By', 'Assigned At', 'Status', 'Notes', 'Updated At']);
  c.requireRole_ = need => ({ email: 'admin@test.org', role: 'ADMIN' }); c.__user = 'admin@test.org';
  const reads = () => w.C.ops['Applicants:getValues'] || 0;
  return { w, c, s, set, get, reads, assigned: () => s.A.all().filter(r => r['Assigned Reviewer']).map(r => r['Applicant ID']) }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 160)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const refused = (f, part) => { try { f(); } catch (e) { if (!part || e.message.includes(part)) return; throw new Error('wrong: ' + e.message); } throw new Error('not refused'); };
const page = (t, p, extra = {}) => t.c.getAdminApplicantPage(Object.assign({ type: 'unassigned', page: p, pageSize: 10 }, extra));
T('assigns the oldest first', () => { const t = build(), r = t.c.assignNextUnassignedFromWeb({}, 3, 'rev@test.org'); eq(r.assigned, 3, 'assigned'); eq(t.assigned().join(), ['DD27-00028', 'DD27-00029', 'DD27-00030'].join(), 'oldest'); });
T('respects the grade filter', () => { const t = build(); t.c.assignNextUnassignedFromWeb({ grade: 'Grade 8' }, 2, 'rev@test.org'); t.s.A.all().filter(r => r['Assigned Reviewer']).forEach(r => eq(r['Applied Grade'], 'Grade 8', 'grade')); });
T('skips those already assigned', () => { const t = build(); t.c.assignNextUnassignedFromWeb({}, 3, 'rev@test.org'); const r = t.c.assignNextUnassignedFromWeb({}, 2, 'rev@test.org'); eq(r.assigned, 2, 'assigned'); eq(t.assigned().length, 5, 'total'); });
T('asking for more than exist assigns what is left', () => { const t = build(); const r = t.c.assignNextUnassignedFromWeb({ grade: 'Grade 7' }, 900, 'rev@test.org'); eq(r.assigned, 15, 'assigned'); eq(r.available, 15, 'available'); });
T('a bad number is refused', () => { const t = build(); refused(() => t.c.assignNextUnassignedFromWeb({}, 0, 'rev@test.org'), 'Enter a number'); refused(() => t.c.assignNextUnassignedFromWeb({}, 1001, 'rev@test.org'), 'Enter a number'); });
T('a non-reviewer target is refused', () => { const t = build(); refused(() => t.c.assignNextUnassignedFromWeb({}, 1, 'nobody@test.org'), 'REVIEWER'); eq(t.assigned().length, 0, 'none'); });
T('a non-Admin is refused', () => { const t = build(); t.c.requireRole_ = () => { throw new Error('not authorized'); }; refused(() => t.c.assignNextUnassignedFromWeb({}, 1, 'rev@test.org'), 'not authorized'); });
T('history is written for each one', () => { const t = build(); t.c.assignNextUnassignedFromWeb({}, 2, 'rev@test.org'); eq(t.s.L.all().filter(r => r.Action === 'ASSIGNED').length, 2, 'audit'); });
T('page 2 matches a full read', () => { const t = build(), one = page(t, 1), two = page(t, 2), full = t.c.pageAdminApplicantItems_; eq(two.rows.length, 10, 'rows'); eq(two.start, 11, 'start'); eq(two.total, 30, 'total'); eq(two.rows[0].applicantId, 'DD27-00020', 'order'); eq(new Set([...one.rows, ...two.rows].map(r => r.applicantId)).size, 20, 'no overlap'); });
T('page 2 does not reread the whole list', () => { const t = build(); page(t, 1); t.w.reset(); page(t, 2); const cells = t.w.C.cells.Applicants || 0; if (cells > 600) throw new Error('read ' + cells); });
T('a different filter does not reuse the order', () => { const t = build(); page(t, 1); const r = page(t, 2, { grade: 'Grade 7' }); r.rows.forEach(x => eq(x.appliedGrade, 'Grade 7', 'grade')); });
T('a row assigned since page 1 forces a fresh list', () => { const t = build(); page(t, 1); t.set(15, 'Assigned Reviewer', 'rev@test.org'); const r = page(t, 2); r.rows.forEach(x => eq(x.assignedReviewer, '', 'unassigned')); eq(r.total, 29, 'total'); });
T('a new applicant forces a fresh list', () => { const t = build(); page(t, 1); t.s.A.add({ 'Applicant ID': 'DD27-99999', 'Applied Grade': 'Grade 7', 'Current Stage': 'PRE_APPLICATION_REVIEW' }); eq(page(t, 2).total, 31, 'total'); });
T('page 1 is always fresh', () => { const t = build(); page(t, 1); t.set(30, 'Assigned Reviewer', 'rev@test.org'); eq(page(t, 1).rows[0].applicantId, 'DD27-00029', 'first'); });
T('assigning clears the saved order, so counts update at once', () => { const t = build(); page(t, 1); t.c.assignNextUnassignedFromWeb({}, 3, 'rev@test.org'); eq(page(t, 2).total, 27, 'total'); });
