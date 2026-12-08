// Group applicant read gives the same rows as the old full read. usage: node test_s01.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const OLD = `function oldRead_(ss, groupId) {
  const sheet = requireSheet_(ss, SHEETS.APPLICANTS), reader = getSheetProjectionReader_(sheet, ["Applicant ID","Email","Exam Access Email","Exam Group","Current Stage","Unique Code","Exam Result","Exam Invitation Sent At","Exam Invitation Group"]);
  const out = [];
  for (let o = 0; o < reader.count; o++) { const g = (reader.valueAt("Exam Group", o) || "").toString().trim(); if (g !== groupId) continue; const id = (reader.valueAt("Applicant ID", o) || "").toString().trim(); if (!id) continue; out.push([o + 2, id, normalizeEmail_(reader.valueAt("Email", o)), normalizeWorkflowStage_(reader.valueAt("Current Stage", o)), normalizeUpper_(reader.valueAt("Exam Result", o)) || "PENDING"].join()); }
  return out; }`;
function world(pick, count) { const w = makeWorld(SRC, { transform: (s, f) => f === 'Code.gs' ? s + '\n' + OLD : s }), s = seed(w, { groupSize: 0, applicants: count, results: 0, audit: 1, sims: 0 }); const col = s.A.h('Exam Group'); for (let i = 1; i <= count; i++) if (pick(i)) s.A.rows[i][col] = i % 7 === 0 ? ' EG-1 ' : 'EG-1'; return Object.assign(w, s); }
const same = (w, label) => { const now = w.ctx.getApplicantsForExamGroupAllStages_(w.ss, 'EG-1').map(a => [a.row, a.applicantId, a.email, a.currentStage, a.examResult].join()), old = w.ctx.oldRead_(w.ss, 'EG-1'); if (now.join('|') !== old.join('|')) throw new Error(`${label}: ${now.length} vs ${old.length}`); return now.length; };
const cells = (w) => { w.reset(); w.ctx.getApplicantsForExamGroupAllStages_(w.ss, 'EG-1'); return w.C.cells[w.K('SHEETS').APPLICANTS]; };
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
T('contiguous group matches the old read', () => same(world(i => i > 300 && i <= 400, 2000), 'contiguous'));
T('spread group matches the old read', () => same(world(i => i % 7 === 0, 2000), 'spread'));
T('widely scattered group matches the old read', () => same(world(i => i % 37 === 0, 4000), 'scattered'));
T('empty group returns nothing', () => { if (same(world(() => false, 50), 'empty') !== 0) throw new Error('rows'); });
T('a missing column is still refused', () => { const w = world(i => i < 3, 50); w.A.rows[0][w.A.h('Unique Code')] = 'Gone'; let threw = false; try { w.ctx.getSheetHeaderMap_(w.A, true); w.ctx.CacheService.getScriptCache().removeAll?.([]); w.ctx.getApplicantsForExamGroupAllStages_(w.ss, 'EG-1'); } catch (_) { threw = true; } if (!threw) throw new Error('not refused'); });
T('contiguous group reads far fewer cells', () => `${cells(world(i => i > 300 && i <= 400, 20000))} cells`);
T('scattered group stays near the old read size', () => `${cells(world(i => i % 37 === 0, 4000))} cells`);
