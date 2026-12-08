// Runs the real runInterviewSelection / resetInterviewSelection in the mock. usage: node scen_selection.js <project>
const crypto = require('crypto');
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build(passed = 200, target = 100) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: passed, results: 0, audit: 1, sims: 0, layout: 'live' });
  const c = w.ctx; const SH = w.K('SHEETS');
  c.Utilities.computeDigest = (a, t) => [...crypto.createHash('sha256').update(String(t)).digest()].map(b => b > 127 ? b - 256 : b);
  let n = 0; c.Utilities.getUuid = () => 'seed-' + (++n);
  ['setFrozenRows', 'setFrozenColumns', 'autoResizeColumns', 'setColumnWidth', 'hideSheet', 'protect'].forEach(m => { const p = Object.getPrototypeOf(s.A); if (!p[m]) p[m] = function () { return this; }; });
  c.ensureInterviewEmailTemplates_ = () => {}; c.migrateInterviewGroupGrades_ = () => {}; c.repairDuplicateManagedHeaders_ = () => {};
  c.getConfiguredGradeSettings_ = () => ({ enrollmentTarget: target, directPercent: 50, interviewInviteBufferPercent: 25 });
  c.validateActiveGrade_ = g => g; c.isActiveAdmissionsGrade_ = () => true;
  c.getAdmissionsConfiguration_ = () => ({ cycleId: 'C1', activeGrades: ['Grade 7'], gradeSettings: {} });
  c.ensureInterviewSchema_(w.ss);
  w.store[w.K('INTERVIEW_SCHEMA_CACHE_KEY')] = '1';
  const A = s.A, R = s.R, cols = n => A.h(n), when = new Date('2026-10-20T12:00:00Z');
  for (let i = 1; i <= passed; i++) {
    const row = A.rows[i]; row[cols('Current Stage')] = 'INTERVIEW_SELECTION'; row[cols('Exam Result')] = 'PASSED'; row[cols('Entry Exam Grade')] = 'Grade 7';
    row[cols('Interview Selection Status')] = 'PENDING';
    R.add({ 'Exam Result ID': 'EXR-' + i, 'Applicant ID': row[0], 'Exam Group ID': 'EG-1', 'Exam Score': 100 - (i % 40), 'Exam Result': 'PASSED', 'Entered At': when, 'Entered By': 'x' });
  }
  w.ctx.requireRole_ = () => ({ email: 'admin@test.org', role: 'SUPER_ADMIN' });
  return Object.assign(w, s, { SH, D: w.sheets[SH.INTERVIEW_SELECTION_DRAWS], I: w.sheets[SH.INTERVIEW_SELECTION_RESULTS], W: w.sheets[SH.WAITING_LIST] });
}
const stats = w => { const h = w.A.h('Interview Selection Status'), o = {}; for (let i = 1; i < w.A.rows.length; i++) { const v = w.A.rows[i][h] || 'blank'; o[v] = (o[v] || 0) + 1; } return o; };
const direct = w => { const h = w.A.h('Interview Selection Status'), out = []; for (let i = 1; i < w.A.rows.length; i++) if (/LOTTERY_SELECTED/.test(w.A.rows[i][h])) out.push(w.A.rows[i][0]); return out.join(); };
{ const w = build(); w.reset(); const r = w.ctx.runInterviewSelection('Grade 7'); console.log('A 200 passed, 100 seats:', JSON.stringify({ direct: r.directCount, lottery: r.lotterySelectedCount, reserve: r.reserveCount, invited: r.totalInvited }), JSON.stringify(stats(w)), `writes ${w.C.writes}`);
  const first = direct(w); w.ctx.resetInterviewSelection('Grade 7', 'test reason'); w.ctx.runInterviewSelection('Grade 7'); console.log('B reset then redraw by an Admin: lottery result', first === direct(w) ? 'SAME' : 'DIFFERENT', '| draws recorded', w.D.rows.length - 1); }
{ const w = build(30); const r = w.ctx.runInterviewSelection('Grade 7'); console.log('C only 30 passed, 100 seats:', JSON.stringify({ direct: r.directCount, lottery: r.lotterySelectedCount, reserve: r.reserveCount })); }
{ const ref = build(); ref.reset(); ref.ctx.runInterviewSelection('Grade 7'); const total = ref.C.writes; let bad = {}, ex = [];
  for (let k = 1; k <= total; k++) { const w = build(); w.reset(); w.fault.at = k; let threw = false; try { w.ctx.runInterviewSelection('Grade 7'); } catch (_) { threw = true; }
    if (!threw) continue; const st = stats(w), moved = (w.A.rows.length - 1) - (st.PENDING || 0), drawRows = w.D.rows.length - 1; let retry = 'ok'; try { w.ctx.runInterviewSelection('Grade 7'); } catch (e) { retry = 'REFUSED: ' + e.message.slice(0, 52); }
    let reset = 'ok'; try { w.ctx.resetInterviewSelection('Grade 7', 'test reason'); } catch (e) { reset = 'REFUSED: ' + e.message.slice(0, 52); }
    const key = `moved ${moved ? 'some' : 'none'}, draw record ${drawRows ? 'yes' : 'NO'}`; bad[key] = (bad[key] || 0) + 1; if (moved && !drawRows && ex.length < 1) ex.push(`write ${k}: ${moved} applicants changed, no draw record; retry ${retry}; reset ${reset}`); }
  console.log(`D failure at each of ${total} writes:`, JSON.stringify(bad)); ex.forEach(e => console.log('  ' + e)); }
