// Lottery fairness through the real plan function (algorithm unchanged): uniform chances, fair tie-breaks, same seed gives the same draw,
// counts follow the published rule. usage: node test_lottery.js <project>
const { makeWorld } = require('./harness');
const w = makeWorld(process.argv[2]), c = w.ctx;
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 200)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const pool = (scores) => scores.map((score, i) => ({ applicantId: 'DD27-' + String(i + 1).padStart(5, '0'), score, row: i + 2, sourceOrder: i }));
const plan = (snaps, seed, rules, occupied = 0) => c.selectionJournalLotteryPlan_(snaps, seed, Object.assign({ enrollmentTarget: 10, directPercent: 50, interviewInviteBufferPercent: 25 }, rules), occupied);
const chosen = p => new Set(p.decisions.filter(d => d.status !== 'RESERVE').map(d => d.applicantId));
// Chi-square against equal chances; 99.9% critical values for df=n-1.
const CRIT = { 9: 27.88, 19: 43.82 };
function chi(counts, expected) { return counts.reduce((s, x) => s + (x - expected) ** 2 / expected, 0); }

T('equal scores: every applicant has the same chance in the lottery (3,000 draws, chi-square 99.9%)', () => {
  const snaps = pool(Array(10).fill(70)), n = 3000, hits = Array(10).fill(0);
  for (let k = 0; k < n; k++) { const s = chosen(plan(snaps, 'seed-' + k, { enrollmentTarget: 4, directPercent: 0, interviewInviteBufferPercent: 0 })); snaps.forEach((x, i) => { if (s.has(x.applicantId)) hits[i]++; }); }
  const x2 = chi(hits, n * 4 / 10); if (x2 > CRIT[9]) throw new Error('chi-square ' + x2.toFixed(1) + ' hits ' + hits.join(','));
  return 'chi-square ' + x2.toFixed(1) + ' (limit 27.9), hits ' + Math.min(...hits) + '-' + Math.max(...hits);
});
T('lottery order position is uniform too (who is first on the waiting list)', () => {
  const snaps = pool(Array(20).fill(60)), n = 4000, first = Array(20).fill(0);
  for (let k = 0; k < n; k++) { const p = plan(snaps, 'p' + k, { enrollmentTarget: 2, directPercent: 0, interviewInviteBufferPercent: 0 }); const w1 = p.decisions.find(d => d.waitlistPosition === 1); first[snaps.findIndex(s => s.applicantId === w1.applicantId)]++; }
  const x2 = chi(first, n / 20); if (x2 > CRIT[19]) throw new Error('chi-square ' + x2.toFixed(1)); return 'chi-square ' + x2.toFixed(1) + ' (limit 43.8)';
});
T('direct places go to the highest scores; a tie at the cut-off is broken by the lottery key, not by row order', () => {
  const scores = [95, 90, 80, 80, 80, 80, 60, 50, 40, 30], snaps = pool(scores), wins = { 3: 0, 4: 0, 5: 0, 6: 0 };
  for (let k = 0; k < 2000; k++) { const p = plan(snaps, 't' + k, { enrollmentTarget: 6, directPercent: 50, interviewInviteBufferPercent: 0 });
    const direct = p.decisions.filter(d => d.status === 'DIRECT_SELECTED').map(d => Number(d.applicantId.slice(-5)));
    eq(direct.length, 3, 'direct count'); if (!direct.includes(1) || !direct.includes(2)) throw new Error('top scores not direct');
    direct.filter(i => i > 2).forEach(i => wins[i]++); }
  const v = Object.values(wins), x2 = chi(v, 2000 / 4); if (x2 > 16.27) throw new Error('tie-break biased ' + v.join(',')); return 'tie wins ' + v.join(',');
});
T('the same seed gives exactly the same draw (needed for recovery and audit)', () => {
  const snaps = pool([70, 60, 60, 55, 50, 50, 50, 40, 30, 20]);
  const a = JSON.stringify(plan(snaps, 'fixed-seed', {})), b = JSON.stringify(plan(snaps.map(x => Object.assign({}, x)), 'fixed-seed', {}));
  eq(a, b, 'draws differ');
});
T('a different seed changes the lottery order', () => {
  const snaps = pool(Array(12).fill(50)); const o = s => plan(snaps, s, {}).decisions.map(d => d.applicantId).join();
  if (o('seed-a') === o('seed-b')) throw new Error('order did not change');
});
T('counts follow the rule: direct = ceil(open x direct%), invitations = ceil(open x (100+buffer)%), rest wait', () => {
  const snaps = pool(Array(40).fill(0).map((_, i) => 100 - i)); const p = plan(snaps, 's', { enrollmentTarget: 20, directPercent: 50, interviewInviteBufferPercent: 25 }, 5);
  eq(p.counts.remainingSeatNeed, 15, 'open seats'); eq(p.counts.directCount, 8, 'direct'); eq(p.counts.interviewInviteTarget, 19, 'invitations');
  eq(p.counts.lotterySelectedCount, 11, 'lottery'); eq(p.counts.reserveCount, 21, 'waiting list');
  const waits = p.decisions.filter(d => d.status === 'RESERVE').map(d => d.waitlistPosition); eq(waits.join(), Array.from({ length: 21 }, (_, i) => i + 1).join(), 'waiting positions 1..n');
});
T('fewer applicants than places: everyone is invited, nobody waits', () => {
  const p = plan(pool([70, 60, 50]), 's', { enrollmentTarget: 10 }); eq(p.counts.reserveCount, 0, 'reserve'); eq(chosen(p).size, 3, 'invited');
});
T('a full grade draws nobody', () => {
  const p = plan(pool([70, 60, 50]), 's', { enrollmentTarget: 10 }, 10); eq(p.counts.directCount, 0, 'direct'); eq(p.counts.lotterySelectedCount, 0, 'lottery'); eq(p.counts.reserveCount, 3, 'reserve');
});
T('duplicate or corrupt candidates stop the draw', () => {
  let threw = 0; [[{ applicantId: 'A', score: 1, row: 2, sourceOrder: 0 }, { applicantId: 'A', score: 1, row: 3, sourceOrder: 1 }], [{ applicantId: 'A', score: NaN, row: 2, sourceOrder: 0 }]]
    .forEach(s => { try { plan(s, 's', {}); } catch (_) { threw++; } }); eq(threw, 2, 'refusals');
});
