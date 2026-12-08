// Settings page tabs: related cards together, one tab shown at a time. usage: node test_settings_tabs.js <project>
// Reads <project>/Index.html. Runs the page's own tab functions against a small stand-in DOM built from the markup.
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = process.argv[2];
const html = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
const T = (n, f) => { try { const r = f(); console.log('PASS', n, r === undefined ? '' : r); } catch (e) { console.log('FAIL', n, '->', String(e.message).slice(0, 220)); } };
const eq = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${m}: got ${x}, expected ${y}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };

// Top-level blocks of the Settings grid, in page order.
function settingsBlocks(text) {
  const lines = text.split('\n');
  const content = lines.findIndex(l => l.includes('id="settingsContent"'));
  const gridLine = lines.findIndex((l, k) => k > content && l.includes('class="settings-grid"'));
  let depth = 0, cur = null; const out = [];
  for (let k = gridLine; k < lines.length; k++) {
    const l = lines[k], opens = (l.match(/<div\b/g) || []).length, closes = (l.match(/<\/div>/g) || []).length;
    if (k === gridLine) { depth = opens - closes; continue; }
    if (depth === 1 && opens > 0 && !cur) cur = { first: l, text: [] };
    depth += opens - closes;
    if (cur) cur.text.push(l);
    if (cur && depth === 1) {
      const body = cur.text.join('\n'), h3 = body.match(/<h3>(?:<span[^>]*>\d+<\/span>)?([^<]+)/);
      const attr = name => { const m = cur.first.match(new RegExp(name + '="([^"]*)"')); return m ? m[1] : null; };
      out.push({ title: h3 ? h3[1].trim() : (/settings-save-bar/.test(cur.first) ? 'SAVE BAR' : /settings-nav/.test(cur.first) ? 'NAV' : 'HEADER'),
        tab: attr('data-settings-tab'), id: attr('id'), isTitle: /settings-section-title/.test(cur.first), body });
      cur = null;
    }
    if (depth <= 0) break;
  }
  return out;
}
const blocks = settingsBlocks(html);
const content = blocks.filter(b => b.title !== 'NAV' && b.title !== 'HEADER');

const EXPECTED = [
  ['setup', 'Admissions Setup'], ['setup', 'Admissions Cycle'], ['setup', 'Active Grades & Selection Rules'], ['setup', 'Workflow Defaults'], ['setup', 'SAVE BAR'], ['setup', 'Intakes'],
  ['form', 'Application Form'], ['form', 'Form Sources'], ['form', 'Pre-Application Form Questions'],
  ['communication', 'Communication'], ['communication', 'Communication Settings'], ['communication', 'Email Templates'], ['communication', 'Action-Required Reasons'],
  ['enrollment', 'Final Enrollment'], ['enrollment', 'Final Enrollment Documents'],
  ['access', 'Users & Access'], ['access', 'Users & Permissions'],
  ['system', 'System & Maintenance'], ['system', 'Maintenance & Email Delivery'], ['system', 'System Health & Integrity'], ['system', 'Backup & Data Management'], ['system', 'Google Drive Folders'], ["system", "Pre-Test Import (last year's waiting list)"],
  ['testing', 'Testing Tools'], ['testing', 'Test Data Generator'], ['testing', 'Entry Exam Simulation — Test Only'], ['testing', 'Danger Zone — Test Data Cleanup']
];
const TABS = ['setup', 'form', 'communication', 'enrollment', 'access', 'system', 'testing'];

T('cards are in the agreed order, each in its tab', () => eq(content.map(b => [b.tab, b.title]), EXPECTED, 'order'));
T('section titles are numbered 1-7 in tab order', () => eq(content.filter(b => b.isTitle).map(b => (b.body.match(/settings-section-number">(\d+)</) || [])[1]), ['1', '2', '3', '4', '5', '6', '7'], 'numbers'));
T('the header and the tab buttons stay visible on every tab (no tab attribute)', () => eq(blocks.filter(b => b.title === 'NAV' || b.title === 'HEADER').map(b => b.tab), [null, null], 'tabs'));

// One Save button per group: its fields must be in the same tab as the button.
const tabOfId = id => { const b = content.find(x => new RegExp(`id="${id}"`).test(x.body)); return b ? b.tab : 'MISSING'; };
T('every field saved by "Save Admissions Configuration" is on the Admissions Setup tab', () => {
  const save = content.find(b => /Save Admissions Configuration/.test(b.body)); ok(save && save.tab === 'setup', 'save button tab');
  const ids = ['settingsAdmissionsYear', 'settingsCycleId', 'settingsCycleName', 'settingsCycleStatus', 'settingsApplicationsOpen', 'settingsSystemName', 'settingsContactEmail', 'settingsApplicantIdPrefix', 'settingsUniqueCodeLength', 'settingsGibbonUrl'];
  eq(ids.map(tabOfId), ids.map(() => 'setup'), 'field tabs');
});
T('Maintenance and Email Delivery stay together under System & Maintenance; Communication points to it', () => {
  const card = content.find(b => b.title === 'Maintenance & Email Delivery'); ok(/Maintenance Mode/.test(card.body) && /Email Delivery/.test(card.body), 'one card');
  ok(/System &amp; Maintenance|System & Maintenance/.test(content.find(b => b.title === 'Communication').body), 'pointer in Communication');
});

// No element id lost or duplicated by the move (compared with the release candidate).
const ids = text => [...text.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]).sort();
T('every element id from the release is still present exactly once', () => {
  const before = ids(fs.readFileSync(path.join(__dirname, 'reference', 'release_candidate_2026-11-08', 'Index.html'), 'utf8'));
  const after = ids(html), missing = before.filter(x => !after.includes(x)), dup = after.filter((x, i) => after.indexOf(x) !== i);
  eq({ missing, dup }, { missing: [], dup: [] }, 'ids'); return after.length - before.length + ' new id(s)';
});

// Behaviour: the page's own functions, run against a stand-in DOM.
function fnSource(name) {
  const at = html.indexOf(`function ${name}(`); ok(at >= 0, `${name} not found`);
  let i = html.indexOf('{', at), depth = 0;
  for (; i < html.length; i++) { if (html[i] === '{') depth++; else if (html[i] === '}' && --depth === 0) break; }
  return html.slice(at, i + 1);
}
function constSource(name) { const m = html.match(new RegExp(`const ${name}\\s*=[^;]+;`)); ok(m, `${name} not found`); return m[0]; }
function makePage(storage) {
  const classes = () => { const s = new Set(); return { add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c), toggle: (c, on) => { if (on === undefined ? !s.has(c) : on) s.add(c); else s.delete(c); return s.has(c); } }; };
  const els = content.map(b => ({ tab: b.tab, id: b.id, title: b.title, classList: classes(), attrs: { 'data-settings-tab': b.tab }, scrolled: 0 }));
  els.forEach(e => { e.getAttribute = n => e.attrs[n] ?? null; e.closest = () => e; e.scrollIntoView = () => { e.scrolled++; }; });
  const navHtml = blocks.find(b => b.title === 'NAV').body;
  const buttons = [...navHtml.matchAll(/data-settings-tab-button="([^"]+)"/g)].map(m => ({ attrs: { 'data-settings-tab-button': m[1], 'aria-pressed': 'false' }, classList: classes() }));
  buttons.forEach(b => { b.getAttribute = n => b.attrs[n] ?? null; b.setAttribute = (n, v) => { b.attrs[n] = String(v); }; });
  const document = {
    querySelectorAll: sel => /data-settings-tab-button/.test(sel) ? buttons : /data-settings-tab/.test(sel) ? els : [],
    getElementById: id => els.find(e => e.id === id) || null
  };
  const ctx = { document, window: { sessionStorage: storage }, console };
  vm.createContext(ctx);
  vm.runInContext([constSource('SETTINGS_TAB_STORAGE_KEY'), constSource('SETTINGS_TABS'), fnSource('showSettingsTab'), fnSource('restoreSettingsTab'), fnSource('scrollToSettingsSection')].join('\n'), ctx);
  const shown = () => els.filter(e => !e.classList.contains('settings-tab-hidden')).map(e => e.title);
  const active = () => buttons.filter(b => b.classList.contains('active')).map(b => b.attrs['data-settings-tab-button']);
  return { ctx, els, buttons, shown, active };
}
const memory = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
const titlesOf = tab => EXPECTED.filter(x => x[0] === tab).map(x => x[1]);

T('there is one button per tab plus Show all', () => eq(makePage(memory()).buttons.map(b => b.attrs['data-settings-tab-button']), TABS.concat('all'), 'buttons'));
T('each tab shows only its own cards and highlights its button', () => {
  TABS.forEach(tab => { const p = makePage(memory()); p.ctx.showSettingsTab(tab); eq(p.shown(), titlesOf(tab), tab); eq(p.active(), [tab], tab + ' button');
    eq(p.buttons.filter(b => b.attrs['aria-pressed'] === 'true').map(b => b.attrs['data-settings-tab-button']), [tab], tab + ' aria'); });
});
T('Show all shows every card in order', () => { const p = makePage(memory()); p.ctx.showSettingsTab('form'); p.ctx.showSettingsTab('all'); eq(p.shown(), EXPECTED.map(x => x[1]), 'all'); eq(p.active(), ['all'], 'button'); });
T('the page opens on Admissions Setup the first time', () => { const p = makePage(memory()); p.ctx.restoreSettingsTab(); eq(p.active(), ['setup'], 'tab'); eq(p.shown(), titlesOf('setup'), 'cards'); });
T('the last tab viewed is reopened', () => { const s = memory(); makePage(s).ctx.showSettingsTab('system'); const p = makePage(s); p.ctx.restoreSettingsTab(); eq(p.active(), ['system'], 'tab'); });
T('blocked browser storage still opens Admissions Setup and switching still works', () => {
  const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  const p = makePage(broken); p.ctx.restoreSettingsTab(); eq(p.active(), ['setup'], 'open'); p.ctx.showSettingsTab('access'); eq(p.shown(), titlesOf('access'), 'switch');
});
T('an unknown stored tab falls back to Admissions Setup', () => { const s = memory(); s.setItem('ddcSettingsTab', 'nonsense'); const p = makePage(s); p.ctx.restoreSettingsTab(); eq(p.active(), ['setup'], 'tab'); });
T('a link to a section on another tab opens that tab and scrolls to it', () => {
  const p = makePage(memory()); p.ctx.showSettingsTab('setup'); p.ctx.scrollToSettingsSection('settingsSystem');
  eq(p.active(), ['system'], 'tab'); eq(p.els.find(e => e.id === 'settingsSystem').scrolled, 1, 'scrolled');
});
T('the Settings page restores the tab when it renders', () => ok(/function renderSettingsPage\(\)\s*\{\s*if\(!settingsData\)return;\s*restoreSettingsTab\(\);/.test(html), 'renderSettingsPage does not call restoreSettingsTab first'));
T('the selected tab looks like the other selected bubbles (Grade totals), not solid black', () => {
  const rule = sel => { const at = html.indexOf(sel + ' {'); ok(at >= 0, sel + ' missing'); const m = [null, html.slice(html.indexOf('{', at) + 1, html.indexOf('}', at))]; return Object.fromEntries(m[1].split(';').map(x => x.split(':').map(y => y.trim())).filter(x => x[0])); };
  const tab = rule('.settings-nav button.active'), chip = rule('.grade-summary-chip.active');
  eq(['background', 'border-color', 'color'].map(k => tab[k]), ['background', 'border-color', 'color'].map(k => chip[k]), 'style');
});
