// The saved applicant copy: same data as the sheet, gone after any app write, never kept if unsafe. usage: node test_page2.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() {
  const w = makeWorld(SRC, { transform: (s, f) => f === 'Code.gs' ? s + '\nfunction requireRole_() { return { email: "admin@test.org", role: "ADMIN" }; }\n' : s }), s = seed(w, { groupSize: 0, applicants: 30, results: 0, audit: 3, sims: 0 }), c = w.ctx;
  ['Full Name', 'Updated At', 'Assigned Reviewer'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  for (let r = 2; r <= s.A.rows.length; r++) { const row = s.A.rows[r - 1]; s.A.rows[0].forEach((n, i) => { if (row[i] === undefined) row[i] = ''; }); row[s.A.h('Full Name')] = 'مسعود ' + r; row[s.A.h('Updated At')] = new Date(2026, 0, r, 8, 30); row[s.A.h('Current Stage')] = 'ENTRY_EXAM'; }
  const u = c.Utilities;
  u.newBlob = (d) => ({ getBytes: () => Array.isArray(d) ? d : [...Buffer.from(String(d), 'utf8')], getDataAsString: () => Buffer.from(d).toString('utf8') });
  u.gzip = b => b; u.ungzip = b => b; u.base64Encode = b => Buffer.from(b).toString('base64'); u.base64Decode = t => [...Buffer.from(t, 'base64')];
  let uuid = 0; u.getUuid = () => 'v' + (++uuid);
  return Object.assign(w, s, { c, memo: f => c.withApplicantRowsMemo_(w.ss, f), reads: () => w.C.ops[w.K('SHEETS').APPLICANTS + ':getValues'] || 0 });
}
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); process.exitCode = 1; } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || 'differs'}: ${JSON.stringify(a).slice(0, 170)} vs ${JSON.stringify(b).slice(0, 170)}`); };
const fullReads = t => { t.reset(); t.memo(() => {}); return t.reads(); };
const name = (t, row) => t.memo(() => t.c.readSheetRowsByNumber_(t.A, t.c.getSheetHeaderMap_(t.A), [row])[0].values[t.A.h('Full Name')]);
T('second read comes from the saved copy', () => { const t = build(); eq(fullReads(t) >= 1, true, 'first'); eq(fullReads(t), 0, 'second'); });
T('saved copy equals the sheet, with Dari text and real dates', () => { const t = build(); t.memo(() => {}); const rows = t.memo(() => t.K('APPLICANT_ROWS_MEMO_').rows.map(r => r.slice())), live = t.A.rows.slice(1); eq(rows, live); if (!(rows[0][t.A.h('Updated At')] instanceof t.c.Date)) throw new Error('date lost'); });
T('an app save retires the copy at once', () => { const t = build(); name(t, 2); t.c.updateRowFields_(t.A, 2, { 'Full Name': 'Saved' }); eq(name(t, 2), 'Saved'); });
T('a bulk save retires the copy', () => { const t = build(); name(t, 2); t.c.batchUpdateRowsByFields_(t.A, [{ row: 2, updates: { 'Full Name': 'B1' } }, { row: 3, updates: { 'Full Name': 'B1' } }], null, true); eq(name(t, 3), 'B1'); });
T('a new row is seen at once', () => { const t = build(); t.memo(() => {}); const r = t.A.rows[1].slice(); t.A.rows.push(r); eq(fullReads(t) >= 1, true); });
T('a changed column layout is not trusted', () => { const t = build(); t.memo(() => {}); t.A.rows[0].push('New Column'); delete t.store[Object.keys(t.store).find(k => /header/i.test(k))]; t.c.getSheetHeaderMap_(t.A, true); eq(fullReads(t) >= 1, true); });
T('a damaged copy falls back to the sheet', () => { const t = build(); t.memo(() => {}); const k = Object.keys(t.store).find(x => x.endsWith('#0')); t.store[k] = '!!!'; eq(fullReads(t) >= 1, true); });
T('a missing piece falls back to the sheet', () => { const t = build(); t.memo(() => {}); delete t.store[Object.keys(t.store).find(x => x.endsWith('#0'))]; eq(fullReads(t) >= 1, true); });
T('a cache failure never stops a page', () => { const t = build(); const real = t.c.CacheService.getScriptCache; let n = 0; t.c.CacheService.getScriptCache = () => { const c = real(); return Object.assign({}, c, { putAll() { throw new Error('too big'); } }); }; eq(t.memo(() => 7), 7); t.c.CacheService.getScriptCache = real; });
T('no copy is saved while a writer holds the lock', () => { const t = build(); t.busy.on = true; t.memo(() => {}); t.busy.on = false; eq(Object.keys(t.store).filter(k => k.startsWith('DD_APPSNAP')).length, 0); });
T('a read that began during a write is never saved', () => { const t = build(), real = t.c.writeApplicantSnapshot_; t.busy.on = true; const check = t.c.applicantWriterIsActive_; t.c.applicantWriterIsActive_ = () => { const a = check(); t.busy.on = false; return a; }; t.memo(() => {}); eq(Object.keys(t.store).filter(k => k.startsWith('DD_APPSNAP')).length, 0); });
T('a new form row is seen on the next page without waiting', () => { const t = build(); t.memo(() => {}); const r = t.A.rows[1].slice(); r[t.A.h('Applicant ID')] = 'DD27-77777'; t.A.rows.push(r); const seen = t.memo(() => t.K('APPLICANT_ROWS_MEMO_').rows.some(x => x[t.A.h('Applicant ID')] === 'DD27-77777')); eq(seen, true); });
T('no copy is saved if the data changed during the read', () => { const t = build(), real = t.c.writeApplicantSnapshot_; t.c.writeApplicantSnapshot_ = function (...a) { t.c.retireApplicantSnapshot_(); return real.apply(this, a); }; t.memo(() => {}); eq(Object.keys(t.store).filter(k => k.startsWith('DD_APPSNAP')).length, 0); });
T('a write during a page drops the shared read', () => { const t = build(); const v = t.memo(() => { t.c.updateRowFields_(t.A, 2, { 'Full Name': 'Mid' }); return t.c.readSheetRowsByNumber_(t.A, t.c.getSheetHeaderMap_(t.A), [2])[0].values[t.A.h('Full Name')]; }); eq(v, 'Mid'); });
T('the shared read ends with the call', () => { const t = build(); t.memo(() => {}); if (t.K('APPLICANT_ROWS_MEMO_') !== null) throw new Error('left on'); });
T('nested use reads once', () => { const t = build(); t.reset(); t.memo(() => t.memo(() => {})); eq(t.reads() <= 1, true); });
T('forced refresh rereads the sheet', () => { const t = build(); t.memo(() => {}); t.c.retireApplicantSnapshot_(); eq(fullReads(t) >= 1, true); });
