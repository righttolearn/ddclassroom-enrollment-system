// L3: the Audit ID checkpoint always gives the same next number as a full read, and reads far less. usage: node test_l3.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build(audit = 2000) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 3, results: 0, audit, sims: 0 });
  w.ss.getSheets = w.ss.getSheets || (() => Object.values(w.sheets));
  Object.getPrototypeOf(s.L).getParent = Object.getPrototypeOf(s.L).getParent || function () { return w.ss; };
  return Object.assign(w, s, { c: w.ctx, write: () => w.ctx.appendAuditLog_(s.L, 'DD27-00001', 'a@t.org', 'X', '', '', '') });
}
const ids = t => t.L.rows.slice(1).map(r => r[t.L.h('Audit ID')]);
const full = t => Math.max(0, ...ids(t).map(v => { const m = String(v).trim().match(/^AUD-(\d+)$/); return m ? Number(m[1]) : 0; }));
const lastNumber = t => Number(String(t.L.rows[t.L.rows.length - 1][t.L.h('Audit ID')]).slice(4));
const check = (t, label) => { const want = full(t) + 1; t.write(); if (lastNumber(t) !== want) throw new Error(`${label}: got ${lastNumber(t)}, want ${want}`); };
const cells = t => { t.reset(); t.write(); return t.C.cells[t.K('SHEETS').AUDIT_LOG] || 0; };
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); process.exitCode = 1; } };
const prop = t => t.K('AUDIT_CHECKPOINT_PROPERTY'), props = t => t.c.PropertiesService.getScriptProperties();
T('first write does the full read, then the checkpoint is used', () => { const t = build(), a = cells(t), b = cells(t); if (a < 2000 || b > 20) throw new Error(`${a} then ${b}`); return `${a} -> ${b} cells`; });
T('sequence stays correct over many writes', () => { const t = build(50); for (let i = 0; i < 30; i++) check(t, 'write ' + i); });
T('rows added by another path are counted', () => { const t = build(50); t.write(); t.L.add({ 'Audit ID': 'AUD-09000', Action: 'IMPORTED' }); t.L.add({ 'Audit ID': 'AUD-08000', Action: 'IMPORTED' }); check(t, 'tail'); if (lastNumber(t) !== 9001) throw new Error('tail max'); });
T('batch writes are counted', () => { const t = build(50); t.write(); t.c.appendAuditLogsBatch_(t.L, [{ action: 'A' }, { action: 'B' }, { action: 'C' }]); check(t, 'batch'); });
T('deleting the last rows falls back', () => { const t = build(50); t.write(); t.write(); t.L.rows.length -= 2; check(t, 'delete'); });
T('a sort falls back', () => { const t = build(50); t.write(); t.write(); const head = t.L.rows.shift(); t.L.rows.reverse(); t.L.rows.unshift(head); check(t, 'sort'); });
T('a sheet that was reset falls back', () => { const t = build(50); t.write(); t.L.rows.length = 1; t.write(); if (lastNumber(t) !== 1) throw new Error('reset'); check(t, 'after reset'); });
T('a reset that regrew to the same row falls back', () => { const t = build(50); t.write(); const n = t.L.rows.length; t.L.rows.length = 1; for (let i = 1; i < n; i++) t.L.add({ 'Audit ID': 'AUD-' + String(i + 500).padStart(5, '0'), Action: 'X' }); check(t, 'regrow'); });
T('a checkpoint from another spreadsheet is ignored', () => { const t = build(50); t.write(); const p = JSON.parse(props(t).getProperty(prop(t))); p.spreadsheetId = 'OTHER'; p.highest = 1; props(t).setProperty(prop(t), JSON.stringify(p)); check(t, 'copy'); });
T('a damaged checkpoint is ignored', () => { const t = build(50); t.write(); props(t).setProperty(prop(t), '{broken'); check(t, 'damaged'); });
T('a checkpoint with a wrong highest in a bad shape is ignored', () => { const t = build(50); t.write(); const p = JSON.parse(props(t).getProperty(prop(t))); p.highest = 'x'; props(t).setProperty(prop(t), JSON.stringify(p)); check(t, 'shape'); });
T('a failed checkpoint save never stops the audit write', () => { const t = build(50); const real = t.c.PropertiesService.getScriptProperties; t.c.PropertiesService.getScriptProperties = () => ({ getProperty: () => null, setProperty() { throw new Error('quota'); } }); check(t, 'save failure'); t.c.PropertiesService.getScriptProperties = real; });
T('routine full read every 500 uses corrects a hand-typed higher ID', () => { const t = build(50); t.write(); t.L.rows[5][t.L.h('Audit ID')] = 'AUD-70000'; const p = JSON.parse(props(t).getProperty(prop(t))); p.uses = t.K('AUDIT_CHECKPOINT_FULL_READ_EVERY'); props(t).setProperty(prop(t), JSON.stringify(p)); check(t, 'routine'); if (lastNumber(t) !== 70001) throw new Error('not corrected'); });
T('other sequences never use the checkpoint', () => { const t = build(50); t.write(); const before = props(t).getProperty(prop(t)); t.mk('Other', ['Thing ID']).add({ 'Thing ID': 'TH-00007' }); const lock = t.c.LockService.getScriptLock(); lock.tryLock(1); const n = t.c.getNextSequenceNumber_(t.sheets.Other, 'Thing ID', 'TH-'); lock.releaseLock(); if (n !== 8 || props(t).getProperty(prop(t)) !== before) throw new Error('used ' + n); });
T('random mix of writes, imports, deletes and sorts always matches a full read', () => {
  let seedValue = 12345; const rnd = n => (seedValue = (seedValue * 1103515245 + 12345) & 0x7fffffff) % n;
  const t = build(200);
  for (let i = 0; i < 1500; i++) {
    const op = rnd(12);
    if (op === 0) t.L.add({ 'Audit ID': 'AUD-' + String(full(t) + 1 + rnd(5)).padStart(5, '0'), Action: 'IMPORTED' });
    else if (op === 1 && t.L.rows.length > 20) t.L.rows.length -= 1 + rnd(3);
    else if (op === 2) { const head = t.L.rows.shift(); t.L.rows.sort((a, b) => String(a[3]).localeCompare(String(b[3])) || rnd(3) - 1); t.L.rows.unshift(head); }
    check(t, 'step ' + i);
  }
  const seen = new Set(); return `${t.L.rows.length} rows, last ${lastNumber(t)}`;
});
