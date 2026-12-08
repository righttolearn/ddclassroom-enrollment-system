// In-memory Apps Script mock. Loads the UNMODIFIED .gs files; no network, no real services.
const fs = require('fs'), path = require('path'), vm = require('vm');
// A split project lists its .gs files in FILE_ORDER.txt (Apps Script load order); otherwise Code.gs, SelectionRecovery.gs.
function projectFiles(dir) {
  const order = path.join(dir, 'FILE_ORDER.txt');
  return fs.existsSync(order) ? fs.readFileSync(order, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#')) : ['Code.gs', 'SelectionRecovery.gs'];
}
const projectSource = dir => projectFiles(dir).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
function makeWorld(SRC, opts = {}) {
  const C = { ops: {}, cells: {}, readAfterWrite: 0, writes: 0 }; let dirty = false; const fault = { at: 0, model: 'prefix' }; const journal = []; const drop = () => { if (fault.model === 'buffered') while (journal.length) { const [row, col, old] = journal.pop(); row[col] = old; } journal.length = 0; };
  const bump = (k, n = 1) => { C.ops[k] = (C.ops[k] || 0) + n; };
  const svc = k => bump('svc:' + k);
  const rd = (s, op, cells) => { bump(`${s.name}:${op}`); C.cells[s.name] = (C.cells[s.name] || 0) + cells; if (dirty) { C.readAfterWrite++; dirty = false; journal.length = 0; } };
  const fmt = v => v instanceof Date ? new Date(v.getTime()).toISOString().slice(0, 19).replace('T', ' ') : v === null || v === undefined ? '' : String(v);
  class Range {
    constructor(s, r, c, nr, nc) { Object.assign(this, { s, r, c, nr, nc }); }
    _get(f) { const o = []; for (let i = 0; i < this.nr; i++) { const row = this.s.rows[this.r - 1 + i] || []; const out = []; for (let j = 0; j < this.nc; j++) { const v = row[this.c - 1 + j]; out.push(f(v === undefined ? '' : v)); } o.push(out); } return o; }
    getValues() { rd(this.s, 'getValues', this.nr * this.nc); return this._get(v => v); }
    getDisplayValues() { rd(this.s, 'getDisplayValues', this.nr * this.nc); return this._get(fmt); }
    getDataValidation() { return null; } getValue() { return this.getValues()[0][0]; } getDisplayValue() { return this.getDisplayValues()[0][0]; } getFormulas() { rd(this.s, 'getFormulas', this.nr * this.nc); return this._get(() => ''); }
    setValues(v) {
      bump(`${this.s.name}:setValues`); dirty = true; C.writes++; if (fault.at && C.writes === fault.at) { fault.at = 0; drop(); throw new Error('SIMULATED service failure'); }
      if (this.s.failOn && --this.s.failOn.left <= 0) { this.s.failOn = null; throw new Error('SIMULATED service failure'); }
      v.forEach((row, i) => { const t = this.s.rows[this.r - 1 + i] = this.s.rows[this.r - 1 + i] || []; row.forEach((x, j) => { journal.push([t, this.c - 1 + j, t[this.c - 1 + j]]); t[this.c - 1 + j] = x; }); });
      return this;
    }
    createTextFinder(t) { const self = this; let entire = false, cs = false, re = false; return { matchEntireCell(b) { entire = !!b; return this; }, matchCase(b) { cs = !!b; return this; }, ignoreDiacritics() { return this; }, matchFormulaText() { return this; }, useRegularExpression(b) { re = !!b; return this; }, findNext() { const r = this.findAll(); return r[0] || null; }, findAll() { rd(self.s, 'textFinder', self.nr); const n = v => cs ? String(v) : String(v).toLowerCase(), want = n(t), out = []; for (let i = 0; i < self.nr; i++) { const v = n((self.s.rows[self.r - 1 + i] || [])[self.c - 1] ?? ''); if (re ? new RegExp(t, cs ? '' : 'i').test(String((self.s.rows[self.r - 1 + i] || [])[self.c - 1] ?? '')) : entire ? v === want : v.includes(want)) out.push({ getRow: () => self.r + i }); } return out; } }; }
  }
  class Sheet {
    constructor(ss, name, headers, id) { Object.assign(this, { ss, name, id, rows: [headers.slice()] }); }
    appendRow(r) { bump(`${this.name}:appendRow`); this.rows.push(r); return this; } getName() { return this.name; } getSheetId() { return this.id; } getFormUrl() { return this.formUrl || null; } getParent() { return this.ss; }
    getLastRow() { rd(this, 'getLastRow', 0); return this.rows.length; } getLastColumn() { return this.rows[0].length; } getMaxRows() { return this.rows.length + 5000; }
    getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); } getRangeList(list) { const s = this; return { setValue(v) { bump(`${s.name}:rangeList`); dirty = true; C.writes++; const cells = list.map(a => { const m = /^([A-Z]+)(\d+)$/.exec(a); let c = 0; for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64; return [Number(m[2]), c]; }); const failing = fault.at && C.writes === fault.at, upto = failing ? Math.floor(cells.length / 2) : cells.length; cells.slice(0, upto).forEach(([r, c]) => { const t = s.rows[r - 1] = s.rows[r - 1] || []; journal.push([t, c - 1, t[c - 1]]); t[c - 1] = v; }); if (failing) { fault.at = 0; drop(); throw new Error('SIMULATED service failure'); } return this; } }; }
    h(n) { return this.rows[0].indexOf(n); }
    add(obj) { const r = this.rows[0].map(k => k in obj ? obj[k] : ''); this.rows.push(r); return this.rows.length; }
    obj(row) { const o = {}; this.rows[0].forEach((k, i) => o[k] = this.rows[row - 1][i]); return o; }
    all() { const o = []; for (let i = 2; i <= this.rows.length; i++) o.push(this.obj(i)); return o; }
  }
  const sheets = {}, ss = { getId: () => 'SS1', getSheetByName: n => { svc('getSheetByName'); return sheets[n] || null; }, getSheets: () => Object.values(sheets) };
  const mk = (n, h) => sheets[n] = new Sheet(ss, n, h, Object.keys(sheets).length + 1); ss.insertSheet = n => mk(n, ['Id']);
  const store = {}; const cache = { get: k => { svc('cache.get'); return k in store ? store[k] : null; }, put: (k, v) => { svc('cache.put'); store[k] = v; }, remove: k => { svc('cache.remove'); delete store[k]; }, getAll: ks => { svc('cache.getAll'); const o = {}; ks.forEach(k => { if (k in store) o[k] = store[k]; }); return o; }, putAll: o => { svc('cache.putAll'); Object.assign(store, o); }, removeAll: ks => { svc('cache.removeAll'); ks.forEach(k => delete store[k]); } };
  let held = false; const busy = { on: false };
  const mkLock = () => { let mine = false; return { tryLock() { svc('lock.tryLock'); if (busy.on) return false; mine = held = true; return true; }, waitLock() { mine = held = true; }, hasLock() { return opts.hasLockPerObject ? mine : held; }, releaseLock() { mine = held = false; } }; };
  const props = {}, triggers = [];
  let forms = {};
  const ctx = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Map, Set, Error, isNaN, parseInt, parseFloat, Symbol, Promise,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush: () => { svc('flush'); dirty = false; journal.length = 0; } },
    CacheService: { getScriptCache: () => cache, getUserCache: () => cache },
    LockService: { getScriptLock: () => mkLock(), getUserLock: () => mkLock() },
    Session: { getActiveUser: () => ({ getEmail: () => ctx.__user }), getEffectiveUser: () => ({ getEmail: () => ctx.__user }), getScriptTimeZone: () => 'America/Edmonton' },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => k in props ? props[k] : null, setProperty(k, v) { props[k] = String(v); }, deleteProperty(k) { delete props[k]; }, getProperties: () => Object.assign({}, props) }) },
    ScriptApp: { __triggers: triggers, getProjectTriggers: () => triggers.slice(), deleteTrigger: t => { const i = triggers.indexOf(t); if (i >= 0) triggers.splice(i, 1); }, newTrigger: h => ({ timeBased: () => ({ everyHours: n => ({ create: () => { const t = { getHandlerFunction: () => h, everyHours: n }; triggers.push(t); return t; } }), after: () => ({ create: () => { const t = { getHandlerFunction: () => h }; triggers.push(t); return t; } }) }) }) },
    Utilities: { formatDate: d => fmt(d), getUuid: () => 'uuid', sleep() {}, computeDigest: (a, v) => [...require('crypto').createHash('sha256').update(String(v)).digest()], base64Encode: s => String(s), base64EncodeWebSafe: s => Buffer.from(Array.isArray(s) ? s : String(s)).toString('base64url'), DigestAlgorithm: {}, Charset: {} },
    FormApp: { openById: id => { svc('forms.openById'); return forms[id]; }, openByUrl: url => { svc('forms.openByUrl'); if (!forms[url]) throw new Error('No form at ' + url); return forms[url]; }, ItemType: { MULTIPLE_CHOICE: 'MC' } },
    __user: 'admin@test.org'
  };
  vm.createContext(ctx);
  // Stubs some tests append to 'Code.gs' go on the last file of a split project, so they still win.
  const files = projectFiles(SRC), stubTarget = files.includes('Code.gs') ? 'Code.gs' : files[files.length - 1];
  for (const f of files) { let s = fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\r\n/g, '\n'); if (opts.transform) s = opts.transform(s, f === stubTarget ? 'Code.gs' : f); vm.runInContext(s, ctx, { filename: f }); }
  const K = n => vm.runInContext(n, ctx);
  return { C, ctx, ss, sheets, mk, store, K, fault, busy, setForm: (id, f) => forms[id] = f, svc, reset() { C.ops = {}; C.cells = {}; C.readAfterWrite = 0; C.writes = 0; dirty = false; journal.length = 0; } };
}
// Column layout of Applicants is NOT in source (lives in the live sheet). Assumed: ~70 cols with read columns scattered.
const LAYOUTS = { 'live': [5, 14], 'stage-first': [18, 36], 'result-first': [36, 18], 'adjacent-stage-first': [36, 37] };
const APP_HEADERS = (layout = 'stage-first') => { const h = []; for (let i = 0; i < 70; i++) h.push('X' + i); const [st, re] = LAYOUTS[layout]; const set = { 0: 'Applicant ID', 1: 'Full Name', 3: 'Source Row', 4: 'Pre-Application Decision', 6: 'Created At', 7: 'Admissions Cycle', 52: 'Interview Selection Status', 53: 'Interview Selection Method', 54: 'Interview Selection Draw ID', 55: 'Interview Selection Rank', 56: 'Interview Selection Lottery Order', 57: 'Interview Selection At', 58: 'Waitlist Type', 59: 'Waitlist Status', 60: 'Waitlist Position', 61: 'Waitlist Email Sent At', 62: 'Interview Group', 63: 'Interview Invitation Sent At', 5: 'Email', 12: 'Applied Grade', [st]: 'Current Stage', 24: 'Unique Code', 34: 'Exam Group', [re]: 'Exam Result', 42: 'Entry Exam Grade', 50: 'Updated At', 66: 'Exam Invitation Sent At', 67: 'Exam Invitation Group', 68: 'Exam Access Email', 69: 'Exam Prefilled URL' }; if (layout === 'live') { for (const k in set) delete set[k]; Object.assign(set, { 0: 'Applicant ID', 1: 'Source Row', 2: 'Submitted At', 3: 'Full Name', 4: 'Email', 5: 'Current Stage', 7: 'Pre-Application Decision', 8: 'Unique Code', 13: 'Exam Group', 14: 'Exam Result', 18: 'Created At', 19: 'Updated At', 20: 'Applied Grade', 22: 'Entry Exam Grade', 23: 'Exam Invitation Sent At', 24: 'Exam Invitation Group', 40: 'Exam Access Email', 41: 'Admissions Cycle', 52: 'Interview Selection Status', 53: 'Interview Selection Method', 54: 'Interview Selection Draw ID', 55: 'Interview Selection Rank', 56: 'Interview Selection Lottery Order', 57: 'Interview Selection At', 58: 'Waitlist Type', 59: 'Waitlist Status', 60: 'Waitlist Position', 61: 'Waitlist Email Sent At', 62: 'Interview Group', 63: 'Interview Invitation Sent At' }); } for (const k in set) h[k] = set[k]; return h; };
const RESULT_H = ['Exam Result ID', 'Applicant ID', 'Exam Group ID', 'Exam Score', 'Pass Mark', 'Exam Result', 'Form Response ID', 'Respondent Email', 'Score Earned', 'Score Possible', 'Verification Status', 'Entered By', 'Entered At', 'Synced At', 'Notes', 'Updated At'];
const SIM_H = ['Simulation Response ID', 'Applicant ID', 'Exam Group ID', 'Respondent Email', 'Submitted Unique Code', 'Score Percent', 'Simulation Outcome', 'Submitted At', 'Active', 'Resolution Status', 'Notes', 'Created By', 'Created At', 'Updated At'];
const GROUP_H = ['Exam Group ID', 'Group Name', 'Exam Grade', 'Exam Date', 'Start Time', 'End Time', 'Exam Link', 'Meet Link', 'Meet Space Name', 'Calendar Event ID', 'Calendar Event Link', 'Capacity', 'Pass Mark', 'Assigned Exam Reviewer', 'Assigned Exam Reviewers', 'Quiz Template ID', 'Quiz Form ID', 'Quiz Edit URL', 'Quiz URL', 'Quiz Status', 'Quiz Opened At', 'Quiz Closed At', 'Last Score Sync At', 'Active', 'Notes', 'Created At', 'Updated At', 'Simulation State'];
const AUDIT_H = ['Audit ID', 'Applicant ID', 'User Email', 'Action', 'Previous Value', 'New Value', 'Details', 'Timestamp'];
function seed(w, { applicants = 15000, groupSize = 100, results = 5000, audit = 40000, sims = 15000, form = null, layout = 'stage-first' } = {}) {
  const { mk, K } = w;
  const SH = K('SHEETS');
  const U = mk(SH.USERS, ['User Email', 'Full Name', 'Role', 'Active']); U.add({ 'User Email': 'admin@test.org', 'Full Name': 'A', Role: 'ADMIN', Active: 'YES' }); U.add({ 'User Email': 'rev@test.org', 'Full Name': 'R', Role: 'REVIEWER', Active: 'YES' }); U.add({ 'User Email': 'other@test.org', 'Full Name': 'O', Role: 'REVIEWER', Active: 'YES' });
  mk(SH.SETTINGS, ['Setting', 'Value', 'Key']);
  const A = mk(SH.APPLICANTS, APP_HEADERS(layout)), R = mk(SH.EXAM_RESULTS, RESULT_H), S = mk(SH.EXAM_SIMULATIONS, SIM_H), G = mk(SH.EXAM_GROUPS, GROUP_H), L = mk(SH.AUDIT_LOG, AUDIT_H);
  mk(SH.ENTRY_EXAM_TEMPLATES, ['Template ID']);
  w.store[K('ENTRY_EXAM_SCHEMA_CACHE_KEY')] = '1';
  G.add({ 'Exam Group ID': 'EG-1', 'Group Name': 'G1', 'Exam Grade': 'Grade 7', Capacity: 500, 'Pass Mark': 60, 'Quiz Status': 'MANUAL_REVIEW', Active: 'YES', 'Quiz Form ID': form || '', 'Assigned Exam Reviewer': 'rev@test.org' });
  for (let i = 1; i <= 20; i++) G.add({ 'Exam Group ID': 'EG-X' + i, 'Group Name': 'O', Capacity: 10, 'Pass Mark': 60, 'Quiz Status': 'COMPLETED', Active: 'YES' });
  const when = new Date('2026-10-20T12:00:00.123Z');
  for (let i = 1; i <= applicants; i++) {
    const id = 'DD27-' + String(i).padStart(5, '0'), inG = i <= groupSize;
    A.add({ 'Applicant ID': id, Email: `a${i}@t.org`, 'Applied Grade': 'Grade 7', 'Entry Exam Grade': 'Grade 7', 'Current Stage': inG ? 'ENTRY_EXAM' : 'PRE_APPLICATION_REVIEW', 'Unique Code': 'C' + i, 'Exam Group': inG ? 'EG-1' : '', 'Exam Result': '', 'Exam Invitation Sent At': inG ? when : '', 'Exam Invitation Group': inG ? 'EG-1' : '' });
  }
  for (let i = 1; i <= results; i++) R.add({ 'Exam Result ID': 'EXR-' + String(i).padStart(5, '0'), 'Applicant ID': 'OLD' + i, 'Exam Group ID': 'EG-X1', 'Form Response ID': 'OLDRESP' + i });
  for (let i = 1; i <= audit; i++) L.add({ 'Audit ID': 'AUD-' + String(i).padStart(5, '0'), Action: 'X', Timestamp: when });
  for (let i = 1; i <= sims; i++) S.add({ 'Simulation Response ID': 'OLDSIM' + i, 'Applicant ID': 'OLD' + i, 'Exam Group ID': 'EG-X1', Active: 'YES', 'Submitted At': when });
  return { A, R, S, G, L, when };
}
const addSim = (S, i, score, extra = {}) => S.add(Object.assign({ 'Simulation Response ID': 'SIM-' + i + (extra._s || ''), 'Applicant ID': 'DD27-' + String(i).padStart(5, '0'), 'Exam Group ID': 'EG-1', 'Respondent Email': `a${i}@t.org`, 'Submitted Unique Code': 'C' + i, 'Score Percent': score, 'Simulation Outcome': score >= 60 ? 'VALID_PASS' : 'VALID_FAIL', 'Submitted At': new Date('2026-10-20T13:00:00.456Z'), Active: 'YES' }, extra));
function addForm(w, id, rs, items = 2) {
  const U = w.K('ENTRY_EXAM_FORM_TITLES').UNIQUE_CODE, c = k => w.svc('forms.' + k);
  const item = { getTitle: () => U, getType: () => 'MC', asMultipleChoiceItem: () => ({ getPoints: () => 100 / items }) };
  const list = Array.from({ length: items }, () => item);
  w.setForm(id, { getResponses() { c('getResponses'); return rs.filter(r => !r.deleted).map(r => ({
    getId() { c('getId'); return r.id; }, getTimestamp() { c('getTimestamp'); return r.at; }, getRespondentEmail() { c('getRespondentEmail'); return r.email; },
    getItemResponses() { c('getItemResponses'); return [{ getItem() { c('getItem'); return item; }, getResponse: () => r.code }]; },
    getGradableItemResponses() { c('getGradable'); const s = r.score === null ? null : r.score; return list.map(() => ({ getScore() { c('getScore'); return s === null ? null : s / items; }, getItem: () => item })); } })); },
    getItems() { c('getItems'); return list; }, removeEditor() { c('removeEditor'); } });
}
module.exports = { makeWorld, seed, addSim, addForm, LAYOUTS, projectFiles, projectSource };
