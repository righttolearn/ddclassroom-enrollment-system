// Action-required reasons are edited in Settings (Super Admin): English and Dari text, active or not; never deleted.
// usage: node test_action_reasons.js <project>
const fs = require('fs'), path = require('path');
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const src = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 220)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a).slice(0, 300)}, expected ${JSON.stringify(b).slice(0, 300)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const err = f => { try { f(); return ''; } catch (e) { return e.message; } };
function world() {
  const w = makeWorld(SRC), c = w.ctx, settings = {};
  c.getSetting_ = k => settings[k] || ''; c.setSettingValue_ = (k, v) => { settings[k] = v; };
  c.requireRole_ = () => ({ email: 'super@test.org', role: 'SUPER_ADMIN' });
  const audit = []; c.appendAuditLog_ = (s, id, who, action) => audit.push(action);
  w.mk(w.K('SHEETS').AUDIT_LOG, ['Audit ID', 'Action']);
  return { w, c, settings, audit };
}
const DEFAULT = [['INFORMATION_MISMATCH', 'Information does not match'], ['MISSING_DOCUMENTS', 'Missing documents'], ['INCORRECT_DOCUMENTS', 'Incorrect / unreadable documents'],
  ['INCOMPLETE_APPLICATION', 'Incomplete application'], ['OTHER', 'Other correction required']];

T('with nothing saved, the five built-in reasons are listed and active', () => {
  const t = world(); eq(t.c.getGibbonActionReasonSettings().reasons.map(r => [r.key, r.label, r.active]), DEFAULT.map(([k, l]) => [k, l, true]), 'reasons');
});
T('a Super Admin edits a reason, adds Dari text, adds a new reason and deactivates one', () => {
  const t = world(), list = t.c.getGibbonActionReasonSettings().reasons;
  list[1].label = 'Documents are missing'; list[1].labelDari = 'اسناد کم است'; list[2].active = false;
  list.push({ key: '', label: 'Photo is not clear', labelDari: '', active: true });
  const saved = t.c.saveGibbonActionReasons(list).reasons;
  eq(saved.map(r => [r.key, r.label, r.active]), [['INFORMATION_MISMATCH', 'Information does not match', true], ['MISSING_DOCUMENTS', 'Documents are missing', true],
    ['INCORRECT_DOCUMENTS', 'Incorrect / unreadable documents', false], ['INCOMPLETE_APPLICATION', 'Incomplete application', true], ['OTHER', 'Other correction required', true], ['REASON_6', 'Photo is not clear', true]], 'saved');
  ok(t.audit.includes('ACTION_REASONS_SAVED'), 'History');
  eq(t.c.getGibbonActionReasonLabel_('MISSING_DOCUMENTS'), 'Documents are missing', 'new label used');
  eq(t.c.getGibbonActionReasonDari_('MISSING_DOCUMENTS'), 'اسناد کم است', 'Dari');
  eq(t.c.getGibbonActionReasonDari_('OTHER'), 'Other correction required', 'Dari falls back to English');
  eq(t.c.getGibbonActionReasonLabel_('REASON_6'), 'Photo is not clear', 'new reason accepted');
  ok(/no longer used/i.test(err(() => t.c.getGibbonActionReasonLabel_('INCORRECT_DOCUMENTS'))), 'inactive reason refused for new actions');
});
T('a reason cannot be removed, left blank, or all switched off', () => {
  const t = world(), list = () => t.c.getGibbonActionReasonSettings().reasons;
  ok(/cannot be removed/i.test(err(() => t.c.saveGibbonActionReasons(list().slice(1)))), 'removed');
  const blank = list(); blank[0].label = ' '; ok(/text/i.test(err(() => t.c.saveGibbonActionReasons(blank))), 'blank');
  const off = list().map(r => Object.assign(r, { active: false })); ok(/at least one/i.test(err(() => t.c.saveGibbonActionReasons(off))), 'none active');
  eq(Object.keys(t.settings).length, 0, 'nothing saved');
});
T('only a Super Admin can see or change the reasons', () => {
  const t = world(); t.c.requireRole_ = r => { if (r === 'SUPER_ADMIN') throw new Error('You are not authorized.'); return {}; };
  [() => t.c.getGibbonActionReasonSettings(), () => t.c.saveGibbonActionReasons([])].forEach(f => ok(/not authorized/i.test(err(f)), 'refused'));
});
T('the email gets {{reasonDari}} and the template lists it', () => {
  ok((src('05_Review.gs').match(/reason: reasonLabel,\s*reasonDari: getGibbonActionReasonDari_\(/g) || []).length === 2, 'preview and send');
  ok(/"TPL-GIBBON-ACTION"[\s\S]{0,300}variables:\["name","applicantId","reason","reasonDari","notes"\]/.test(src('07_Email.gs')), 'template variables');
});
T('the Reviewer dropdown is filled from Settings, not built into the page', () => {
  const r = src('Reviewer.html');
  ok(!/<option value="INFORMATION_MISMATCH">/.test(r), 'built-in options removed');
  ok(/populateGibbonActionReasons\(data\.actionReasons \|\| \[\]\);/.test(r), 'filled on load');
  ok(/actionReasons: getGibbonActionReasons_\(\)\.filter\(reason => reason\.active\)/.test(src('05_Review.gs')), 'sent with the reviewer data');
});
T('Settings > Communication has the Action-Required Reasons card', () => {
  const h = src('Index.html');
  ok(/data-settings-tab="communication"[^>]*>\s*<div class="section-heading-row"><div><h3>Action-Required Reasons<\/h3>/.test(h), 'card');
  ok(/function renderSettingsPage\(\)[\s\S]{0,500}loadActionReasons\(\);/.test(h), 'loaded with Settings');
});
