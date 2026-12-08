// Intakes through the real functions. usage: node test_in1.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 2, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  const I = w.mk(SH.INTAKES, ['Intake ID', 'Intake Name', 'Grades', 'Class Start Date', 'Applications Open Date', 'Applications Close Date', 'Status', 'Notes', 'Created By', 'Created At', 'Updated At']);
  c.requireRole_ = () => ({ email: 'super@test.org', role: 'SUPER_ADMIN' }); c.ensureSheetWithHeaders_ = () => I.sheet || c.SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH.INTAKES);
  c.getActiveGrades_ = () => ['Grade 7', 'Grade 11']; c.canonicalGradeList_ = list => list; c.normalizeEntryExamGrade_ = g => (g || '').toString().trim();
  const ss = c.SpreadsheetApp.getActiveSpreadsheet();
  const save = (extra = {}) => c.saveIntake(Object.assign({ intakeName: 'Sep Grade 7', grades: ['Grade 7'], status: 'OPEN', classStartDate: '2027-03-21' }, extra));
  return { c, s, I, ss, save, actions: () => s.L.all().map(r => r.Action) }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const refused = (f, part) => { try { f(); } catch (e) { if (!part || e.message.includes(part)) return; throw new Error('wrong: ' + e.message); } throw new Error('not refused'); };
T('an intake is created with an ID and audited', () => { const t = build(), r = t.save(); eq(r.intakeId, 'INT-00001', 'id'); if (!t.actions().includes('INTAKE_CREATED')) throw new Error('audit'); });
T('the open intake for a grade is found', () => { const t = build(); t.save(); eq(t.c.findOpenIntakeIdForGrade_(t.ss, 'Grade 7'), 'INT-00001', 'id'); eq(t.c.findOpenIntakeIdForGrade_(t.ss, 'Grade 11'), '', 'none'); });
T('two grades can run in separate open intakes', () => { const t = build(); t.save(); t.save({ intakeName: 'Nov Grade 11', grades: ['Grade 11'] }); eq(t.c.findOpenIntakeIdForGrade_(t.ss, 'Grade 11'), 'INT-00002', 'id'); });
T('only one open intake per grade', () => { const t = build(); t.save(); refused(() => t.save({ intakeName: 'Second' }), 'already open'); });
T('a finished intake frees the grade for a new one', () => { const t = build(); t.save(); t.save({ intakeId: 'INT-00001', status: 'FINISHED' }); t.save({ intakeName: 'Next' }); eq(t.c.findOpenIntakeIdForGrade_(t.ss, 'Grade 7'), 'INT-00002', 'id'); });
T('a name, grade and valid dates are required', () => { const t = build(); refused(() => t.save({ intakeName: ' ' }), 'name'); refused(() => t.save({ grades: [] }), 'grade'); refused(() => t.save({ classStartDate: '21 March' }), 'YYYY'); refused(() => t.save({ applicationsOpenDate: '2026-10-01', applicationsCloseDate: '2026-09-01' }), 'close before'); });
T('Archived cannot be set by hand', () => { const t = build(); refused(() => t.save({ status: 'ARCHIVED' }), 'close step'); });
T('duplicate names are refused', () => { const t = build(); t.save(); refused(() => t.save({ status: 'REVIEWING' }), 'already exists'); });
T('a non Super Admin is refused', () => { const t = build(); t.c.requireRole_ = () => { throw new Error('not authorized'); }; refused(() => t.save(), 'not authorized'); refused(() => t.c.getIntakeManagerData(), 'not authorized'); });
T('the manager counts applicants and unmatched', () => { const t = build(); t.save(); if (t.s.A.h('Intake ID') < 0) t.s.A.rows[0].push('Intake ID'); t.s.A.rows[1][t.s.A.h('Intake ID')] = 'INT-00001'; t.s.A.rows[2][t.s.A.h('Intake ID')] = ''; const d = t.c.getIntakeManagerData(); eq(d.intakes[0].applicants, 1, 'count'); eq(d.unmatched, 1, 'unmatched'); });
