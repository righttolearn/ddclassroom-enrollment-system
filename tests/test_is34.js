// IS-3 and IS-4 through the real draw and reset, reusing the selection scenario world. usage: node test_is34.js <project>
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'test_is1.js'), 'utf8').replace(/\r\n/g, '\n');
const head = src.slice(0, src.indexOf('const clean ='));
const body = `
const K = n => n;
const T2 = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 150)); } };
const refused = (f, part) => { try { f(); } catch (e) { if (e.message.includes(part)) return; throw new Error('wrong message: ' + e.message); } throw new Error('not refused'); };
const superAdmin = w => { w.ctx.requireRole_ = role => ({ email: 'admin@test.org', role: 'SUPER_ADMIN' }); };
const adminOnly = w => { w.ctx.requireRole_ = role => { if (role === 'SUPER_ADMIN') throw new Error('Super Admin access is required.'); return { email: 'admin@test.org', role: 'ADMIN' }; }; };
const groups = w => w.sheets[w.K('SHEETS').EXAM_GROUPS];
const addGroup = (w, o) => { const s = groups(w); s.add(Object.assign({ 'Exam Group ID': 'EG-T', 'Group Name': 'Test Group', 'Exam Grade': G, Capacity: 10, 'Pass Mark': 60, 'Exam Date': '2026-11-01', Notes: '', Active: 'YES', 'Quiz Status': 'CLOSED' }, o)); };
const member = (w, id) => { const a = w.sheets[w.K('SHEETS').APPLICANTS], r = a.rows[a.rows.length - 1]; if (a.h('Exam Group') < 0) a.rows[0].push('Exam Group'); r[a.h('Current Stage')] = 'ENTRY_EXAM'; r[a.h('Exam Group')] = id; };
const nGroups = w => { const s = groups(w); s.rows.length = 1; };
const prep = () => { const w = build(); nGroups(w); superAdmin(w); return w; };
T2('draw runs with no unfinished groups', () => { prep().ctx.runInterviewSelection(G); });
for (const status of ['CLOSED', 'OPEN', 'MANUAL_REVIEW']) T2('draw refused: group ' + status + ' holds an applicant', () => { const w = prep(); addGroup(w, { 'Quiz Status': status }); member(w, 'EG-T'); refused(() => w.ctx.runInterviewSelection(G), 'unfinished Entry Exam group'); });
T2('a refused draw changes nothing', () => { const w = prep(); addGroup(w, {}); member(w, 'EG-T'); const before = JSON.stringify(w.sheets[w.K('SHEETS').APPLICANTS].rows); try { w.ctx.runInterviewSelection(G); } catch (_) {} if (JSON.stringify(w.sheets[w.K('SHEETS').APPLICANTS].rows) !== before) throw new Error('changed'); });
T2('empty group does not block', () => { const w = prep(); addGroup(w, {}); w.ctx.runInterviewSelection(G); });
T2('completed group does not block', () => { const w = prep(); addGroup(w, { 'Quiz Status': 'COMPLETED' }); member(w, 'EG-T'); w.ctx.runInterviewSelection(G); });
T2('inactive group does not block', () => { const w = prep(); addGroup(w, { Active: 'NO' }); member(w, 'EG-T'); w.ctx.runInterviewSelection(G); });
T2('another grade does not block', () => { const w = prep(); addGroup(w, { 'Exam Grade': 'Grade 12' }); member(w, 'EG-T'); w.ctx.runInterviewSelection(G); });
T2('Admin cannot reset', () => { const w = prep(); w.ctx.runInterviewSelection(G); adminOnly(w); refused(() => w.ctx.resetInterviewSelection(G, 'reason'), 'Super Admin'); });
T2('Super Admin cannot reset without a reason', () => { const w = prep(); w.ctx.runInterviewSelection(G); refused(() => w.ctx.resetInterviewSelection(G, '   '), 'reason'); });
T2('Super Admin reset records the reason in audit and draw', () => { const w = prep(); w.ctx.runInterviewSelection(G); const r = w.ctx.resetInterviewSelection(G, 'Wrong seat target'); const L = w.sheets[w.K('SHEETS').AUDIT_LOG].all().filter(x => x.Action === 'INTERVIEW_SELECTION_DRAW_RESET'); if (!L.length || !L[0].Details.includes('Wrong seat target')) throw new Error('audit'); const D = w.sheets[w.K('SHEETS').INTERVIEW_SELECTION_DRAWS].all(); if (!D.some(x => String(x.Notes).includes('Reset reason: Wrong seat target'))) throw new Error('draw'); return r.drawId; });
`;
const tmp = path.join(__dirname, '_tmp_is34.js'); fs.writeFileSync(tmp, head + body); try { require(tmp); } finally { fs.unlinkSync(tmp); }
