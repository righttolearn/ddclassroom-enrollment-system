// EM-6 through the real worker, with each email taking 80 s of clock time. usage: node test_em6.js <project>
const vm = require('vm');
const fs = require('fs'), path = require('path');
const SRC = process.argv[2];
const worker = fs.readFileSync(path.join(__dirname, 'test_worker.js'), 'utf8').split('const st = (w, i)')[0].replace(/^const SRC.*$/m, '').replace(/^const \{ makeWorld.*$/m, '');
const { makeWorld, seed } = require('./harness');
const build = new Function('makeWorld', 'seed', 'SRC', worker + '; return build;')(makeWorld, seed, SRC);
const world = (n, secondsEach) => { const w = build(n); w.ctx.__skew = 0; vm.runInContext('Date.now = (r => () => r() + __skew)(Date.now);', w.ctx); w.ctx.__onSend = () => { w.ctx.__skew += secondsEach * 1000; }; return w; };
const T = (name, f) => { try { console.log('PASS', name, f() || ''); } catch (e) { console.log('FAIL', name, '->', e.message.slice(0, 100)); } };
const status = w => w.Q.rows.slice(1).map(r => r[w.Q.h('Status')]);
T('slow batch stops before the limit', () => { const w = world(15, 80); const r = w.ctx.processEmailQueueWorker_(); if (w.ctx.__skew > 300000) throw new Error('ran ' + w.ctx.__skew / 1000 + ' s'); if (!r.timeBudgetReached) throw new Error('budget not reported'); return `sent ${w.sent.length} in ${w.ctx.__skew / 1000} s of clock`; });
T('stopped items stay queued, none stuck in PROCESSING', () => { const w = world(15, 80); w.ctx.processEmailQueueWorker_(); const s = status(w); if (s.includes('PROCESSING')) throw new Error('stuck'); if (s.filter(x => x === 'QUEUED').length !== 15 - w.sent.length) throw new Error(s.join()); });
T('the next run is scheduled', () => { const w = world(15, 80); w.ctx.processEmailQueueWorker_(); if (!w.trig.length) throw new Error('no trigger'); });
T('repeat runs finish all 15 with no repeats', () => { const w = world(15, 80); for (let i = 0; i < 6 && status(w).includes('QUEUED'); i++) { w.ctx.__skew = 0; w.ctx.processEmailQueueWorker_(); } if (w.sent.length !== 15 || new Set(w.sent).size !== 15) throw new Error('sent ' + w.sent.length); });
T('a fast batch is not cut short', () => { const w = world(15, 2); const r = w.ctx.processEmailQueueWorker_(); if (w.sent.length !== 15 || r.timeBudgetReached) throw new Error('sent ' + w.sent.length); });
