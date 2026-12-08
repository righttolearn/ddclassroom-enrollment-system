// Authorization sweep: every public server function is refused for a stranger, admin-only ones for a Reviewer, and
// Super Admin ones for an Admin, before anything is written. usage: node test_authz.js <project>
const fs = require('fs'), path = require('path');
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 1500)); } };
const src = require('./harness').projectSource(SRC);
const starts = [...src.matchAll(/^function ([A-Za-z0-9_]+)\s*\(/gm)].map(m => [m[1], m.index]);
const bodies = Object.fromEntries(starts.map(([n, at], k) => [n, src.slice(at, (starts[k + 1] || [0, src.length])[1])]));
// The role a function asks for: its own check, or that of the Build_/Internal_ helper it hands off to.
function role(name, depth = 0) {
  const b = (bodies[name] || '').slice(0, 4000);
  const m = b.match(/requireRole_\("(\w+)"\)/); if (m) return m[1];
  if (/requireSuperAdmin\w*\(/.test(b)) return 'SUPER_ADMIN';
  if (/getCurrentUserRecord_\(|getApplicantViewer_\(|requireEntryExamGroupController_\(/.test(b)) return 'ANY_USER';
  if (depth > 1) return '';
  const plain = b.match(/^\s*return ([A-Za-z0-9]+)\(\);?\s*$/m); // a public function that only hands off to another
  if (plain && bodies[plain[1]]) return role(plain[1], depth + 1);
  const next = [...b.matchAll(/\b([A-Za-z0-9]+(?:Build|Internal|Unlocked)_|build[A-Za-z0-9]+_)\(/g)].map(x => x[1]).find(n => bodies[n] && n !== name);
  return next ? role(next, depth + 1) : '';
}
const SKIP = new Set(['doGet', 'authorizeAdmissionsSystem', 'onEdit', 'onPreApplicationSubmit']);
const publics = starts.map(x => x[0]).filter(n => !n.endsWith('_') && !SKIP.has(n));
const REFUSAL = /authori[sz]|permission|not allowed|access|only (an? )?(admin|super|reviewer)|sign in|not an active|role|not registered|not a(n)? (active )?(user|reviewer|admin)/i;
function attempt(user, name) {
  const w = makeWorld(SRC); seed(w, { groupSize: 0, applicants: 3, results: 0, audit: 2, sims: 0 });
  w.ctx.__user = user; w.reset();
  // Entry Exam controls look up the group first, so they need a real group to reach the permission check.
  if (/^(open|close)EntryExamQuiz$|^syncEntryExamScores$|^finalizeEntryExamResults$/.test(name)) { try { w.ctx[name]('EG-1'); return { refused: false, writes: w.C.writes, msg: '(returned)' }; } catch (e) { return { refused: REFUSAL.test(e.message), writes: w.C.writes, msg: e.message.slice(0, 90) }; } }
  const args = ['DD27-00001',{ applicantId: 'DD27-00001', groupId: 'X', grade: 'Grade 7' }, 'Grade 7', true];
  try { w.ctx[name](...args); return { refused: false, writes: w.C.writes, msg: '(returned)' }; }
  catch (e) { return { refused: REFUSAL.test(e.message), writes: w.C.writes, msg: e.message.slice(0, 90) }; }
}
const report = [];
const sweep = (label, user, wanted) => {
  const names = publics.filter(n => wanted(role(n)));
  const bad = [];
  names.forEach(n => { const r = attempt(user, n); if (!r.refused || r.writes) bad.push(`${n} [${role(n) || '?'}] writes=${r.writes} msg=${r.msg}`); });
  report.push(`${label}: ${names.length} functions, ${bad.length} not cleanly refused`);
  T(`${label} (${names.length} functions)`, () => { if (bad.length) throw new Error('\n    ' + bad.join('\n    ')); });
};
sweep('a stranger is refused everywhere', 'stranger@test.org', () => true);
sweep('a Reviewer is refused by admin functions', 'rev@test.org', r => r === 'ADMIN' || r === 'SUPER_ADMIN');
sweep('an Admin is refused by Super Admin functions', 'admin@test.org', r => r === 'SUPER_ADMIN');
T('every public function has a known permission check', () => {
  const unknown = publics.filter(n => !role(n)); if (unknown.length) throw new Error('no check found: ' + unknown.join(', '));
});
console.log(report.join('\n'));
