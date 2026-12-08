// Code of Conduct acceptance form through the real functions. usage: node test_coc.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 2, results: 0, audit: 1, sims: 0 }), c = w.ctx;
  ['Code of Conduct Sent At', 'Code of Conduct Accepted At', 'Updated At'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (k, v, i = 1) => { s.A.rows[i][s.A.h(k)] = v; }, get = (k, i = 1) => s.A.rows[i][s.A.h(k)];
  set('Unique Code', 'R03ABC123'); set('Code of Conduct Sent At', new Date()); set('Unique Code', 'R03XYZ789', 2);
  c.requireRole_ = () => ({ email: 'a@test.org', role: 'ADMIN' });
  const when = new Date('2026-11-01T10:00:00Z'), T = c.COC = w.K('COC_FORM_TITLES');
  const resp = (code, name = 'A Parent', rel = 'Mother') => ({ getTimestamp: () => when, getItemResponses: () => [[T.CODE, code], [T.PARENT_NAME, name], [T.RELATIONSHIP, rel], [T.AGREE, ['yes']]].map(([t, r]) => ({ getItem: () => ({ getTitle: () => t }), getResponse: () => r })) });
  const stored = []; const form = { getId: () => 'F1', getResponses: () => stored, openCount: 0 };
  c.FormApp.openById = () => form; c.PropertiesService.getScriptProperties().setProperty('COC_ACCEPTANCE_FORM_ID', 'F1');
  return { c, s, set, get, resp, stored, when, audits: () => s.L.all().map(r => r.Action) }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const submit = (t, r) => t.c.onCodeOfConductFormSubmit_({ response: r });
T('a submitted form records acceptance and the parent name', () => { const t = build(); submit(t, t.resp('r03-abc 123')); eq(t.get('Code of Conduct Accepted At'), t.when, 'accepted'); eq(t.get('Code of Conduct Parent Name'), 'A Parent', 'name'); eq(t.get('Code of Conduct Parent Relationship'), 'Mother', 'relationship'); if (!t.audits().includes('CODE_OF_CONDUCT_ACCEPTED')) throw new Error('audit'); });
T('a wrong code records nothing and leaves an audit row', () => { const t = build(); submit(t, t.resp('WRONG')); eq(t.get('Code of Conduct Accepted At') || '', '', 'accepted'); if (!t.audits().includes('CODE_OF_CONDUCT_FORM_UNMATCHED')) throw new Error('audit'); });
T('a code for someone not sent the document is not recorded', () => { const t = build(); submit(t, t.resp('R03XYZ789')); eq(t.get('Code of Conduct Accepted At', 2) || '', '', 'accepted'); });
T('a second submission keeps the first', () => { const t = build(); submit(t, t.resp('R03ABC123', 'First')); submit(t, t.resp('R03ABC123', 'Second')); eq(t.get('Code of Conduct Parent Name'), 'First', 'name'); });
T('a name that looks like a formula is stored as text', () => { const t = build(); submit(t, t.resp('R03ABC123', '=IMPORTXML("x")')); eq(t.get('Code of Conduct Parent Name')[0], "'", 'guard'); });
T('sync records a response the trigger missed and counts results', () => { const t = build(); t.stored.push(t.resp('R03ABC123'), t.resp('WRONG')); const r = t.c.syncCodeOfConductAcceptances(); eq(r.recorded, 1, 'recorded'); eq(r.unmatched, 1, 'unmatched'); eq(t.get('Code of Conduct Parent Name'), 'A Parent', 'name'); });
T('sync twice does not record twice', () => { const t = build(); t.stored.push(t.resp('R03ABC123')); t.c.syncCodeOfConductAcceptances(); eq(t.c.syncCodeOfConductAcceptances().recorded, 0, 'second'); });
T('a non-Admin cannot sync', () => { const t = build(); t.c.requireRole_ = () => { throw new Error('not authorized'); }; let m = ''; try { t.c.syncCodeOfConductAcceptances(); } catch (e) { m = e.message; } eq(m, 'not authorized', 'refused'); });
