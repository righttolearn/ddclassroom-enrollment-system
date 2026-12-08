// IS-1: fail each write of a real draw, then undo and rerun. usage: node test_is1.js <project>
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'scen_selection.js'), 'utf8').split('const stats = w')[0];
const build = new Function('require', 'process', src + '; return build;')(require, process);
const G = 'Grade 7', T = (n, f) => { try { console.log('PASS', n, f() || ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 120)); } };
const sel = w => { const h = w.A.h('Interview Selection Status'), o = {}; for (let i = 1; i < w.A.rows.length; i++) o[w.A.rows[i][0]] = w.A.rows[i][h] || 'blank'; return JSON.stringify(o); };
const last = w => w.D.obj(w.D.rows.length);
const clean = w => { const counts = {}; JSON.parse(sel(w)) && Object.values(JSON.parse(sel(w))).forEach(v => counts[v] = (counts[v] || 0) + 1); if (counts.DIRECT_SELECTED !== 50 || counts.LOTTERY_SELECTED !== 75 || counts.RESERVE !== 75) throw new Error(JSON.stringify(counts)); if (last(w).Status !== 'FINALIZED' || !last(w)['Finalized At']) throw new Error('draw ' + last(w).Status);
  const rh = w.I.h('Selection Status'), live = w.I.rows.slice(1).filter(r => r[rh] !== 'RESET').length; if (live !== 200) throw new Error('result rows ' + live);
  const wh = w.W.h('Status'), wa = w.W.rows.slice(1).filter(r => r[wh] === 'ACTIVE').length; if (wa !== 75) throw new Error('waitlist ' + wa); };
const fresh = () => { const w = build(); w.reset(); return w; };
const ref = fresh(); ref.ctx.runInterviewSelection(G); const total = ref.C.writes, want = sel(ref);
T('an uninterrupted draw ends FINALIZED', () => clean(ref));
T('the draw record exists before any applicant moves', () => { const w = fresh(); const real = w.ctx.batchUpdateRowsByFields_; let seen = null; w.ctx.batchUpdateRowsByFields_ = function (...a) { if (seen === null) seen = w.D.rows.length - 1; return real.apply(this, a); }; w.ctx.runInterviewSelection(G); if (seen !== 1) throw new Error('rows ' + seen); });
T(`failure at each of ${total} writes recovers cleanly`, () => { let refused = 0, sameSeed = 0, stuck = [];
  for (let k = 1; k <= total; k++) { const w = fresh(); w.fault.at = k; let threw = false; try { w.ctx.runInterviewSelection(G); } catch (_) { threw = true; } w.fault.at = 0; if (!threw) continue;
    try { if (w.D.rows.length > 1 && last(w).Status === 'IN_PROGRESS') { let blocked = false; try { w.ctx.runInterviewSelection(G); } catch (e) { blocked = /was interrupted/.test(e.message); } if (!blocked) throw new Error('rerun not refused'); refused++; w.ctx.resetInterviewSelection(G, 'test reason'); w.ctx.runInterviewSelection(G); if (sel(w) === want) sameSeed++; else throw new Error('different lottery'); } else if (w.D.rows.length > 1 && last(w).Status === 'FINALIZED') { /* only the final audit row was lost */ } else w.ctx.runInterviewSelection(G); clean(w); } catch (e) { stuck.push(k + ': ' + e.message.slice(0, 70)); } }
  if (stuck.length) throw new Error(stuck.slice(0, 3).join(' | ')); return `${refused} interrupted, ${sameSeed} rerun to the identical lottery`; });
T('undo twice: an interrupted reset can be run again', () => { const w = fresh(); w.fault.at = 8; try { w.ctx.runInterviewSelection(G); } catch (_) {} w.fault.at = 0; if (last(w).Status !== 'IN_PROGRESS') return 'skipped'; w.fault.at = w.C.writes + 3; try { w.ctx.resetInterviewSelection(G, 'test reason'); } catch (_) {} w.fault.at = 0; w.ctx.resetInterviewSelection(G, 'test reason'); w.ctx.runInterviewSelection(G); clean(w); });
T('a normal reset still gives a new seed', () => { const w = fresh(); w.ctx.runInterviewSelection(G); const s1 = last(w)['Draw Seed']; w.ctx.resetInterviewSelection(G, 'test reason'); w.ctx.runInterviewSelection(G); if (last(w)['Draw Seed'] === s1) throw new Error('same seed'); });
T('reset is offered for an interrupted draw', () => { const code = require('./harness').projectSource(process.argv[2]); if (!/canResetLatestDraw:Boolean\(latestDrawRecord && \["FINALIZED", INTERVIEW_DRAW_IN_PROGRESS\]/.test(code)) throw new Error('not offered'); });
