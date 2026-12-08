// L-03: a page load must survive a busy lock when the schema check is cold. usage: node test_busy.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 2, applicants: 4, results: 1, audit: 1, sims: 1 }); const c = w.ctx;
  ['setFrozenRows', 'setFrozenColumns', 'autoResizeColumns', 'setColumnWidth', 'hideSheet'].forEach(m => { const p = Object.getPrototypeOf(s.A); if (!p[m]) p[m] = function () { return this; }; });
  c.ensureInterviewEmailTemplates_ = () => {}; c.migrateInterviewGroupGrades_ = () => {}; c.repairDuplicateManagedHeaders_ = () => {}; c.ensureEntryExamTemplate_ = () => {}; c.getAdmissionsConfiguration_ = () => ({ cycleId: 'C1' });
  c.ensureInterviewSchema_(w.ss); return w; }
const T = (n, f) => { try { console.log('PASS', n, f() || ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 90)); } };
const IK = w => w.K('INTERVIEW_SCHEMA_CACHE_KEY'), EK = w => w.K('ENTRY_EXAM_SCHEMA_CACHE_KEY');
T('interview page, cold check, lock busy: loads', () => { const w = build(); delete w.store[IK(w)]; w.busy.on = true; const s = w.ctx.getInterviewSchemaFast_(w.ss); if (!s.applicantsSheet) throw new Error('no schema'); if (w.store[IK(w)]) throw new Error('marked ready without checking'); });
T('entry exam page, cold check, lock busy: loads', () => { const w = build(); delete w.store[EK(w)]; w.busy.on = true; const s = w.ctx.getEntryExamSchemaFast_(w.ss); if (!s.examGroupsSheet) throw new Error('no schema'); if (w.store[EK(w)]) throw new Error('marked ready without checking'); });
T('lock free: check runs and is remembered', () => { const w = build(); delete w.store[IK(w)]; delete w.store[EK(w)]; w.ctx.getInterviewSchemaFast_(w.ss); w.ctx.getEntryExamSchemaFast_(w.ss); if (w.store[IK(w)] !== '1' || w.store[EK(w)] !== '1') throw new Error('not remembered'); });
T('missing sheet is still reported, not hidden', () => { const w = build(); delete w.store[EK(w)]; w.busy.on = true; delete w.sheets[w.K('SHEETS').EXAM_RESULTS]; let e = ''; try { w.ctx.getEntryExamSchemaFast_(w.ss); } catch (x) { e = x.message; } if (!/was not found/.test(e)) throw new Error('got: ' + e); });
T('other errors are not swallowed', () => { const w = build(); delete w.store[IK(w)]; w.ctx.ensureInterviewSchema_ = () => { throw new Error('real failure'); }; let e = ''; try { w.ctx.getInterviewSchemaFast_(w.ss); } catch (x) { e = x.message; } if (e !== 'real failure') throw new Error('got: ' + e); });
