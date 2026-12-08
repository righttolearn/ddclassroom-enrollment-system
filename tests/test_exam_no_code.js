// Entry Exam quiz: the applicant is identified by the signed-in Google account only; no Unique Code question.
// usage: node test_exam_no_code.js <project>
const fs = require('fs'), path = require('path');
const { makeWorld, seed, addForm, addSim } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 240)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const at = n => new Date(Date.parse('2026-10-20T13:00:00Z') + n * 60000);

function finalizeWith(extra) {
  const w = makeWorld(SRC), s = seed(w, { form: 'F1', groupSize: 3, applicants: 8, results: 3, audit: 3, sims: 2 });
  addForm(w, 'F1', [{ id: 'R2', at: at(1), email: 'a2@t.org', code: 'C2', score: 75 }, { id: 'R3', at: at(2), email: 'a3@t.org', code: 'C3', score: 75 }].concat(extra));
  let error = '';
  try { w.ctx.finalizeEntryExamResults('EG-1'); } catch (e) { error = e.message; }
  return { error, result: s.A.obj(2)['Exam Result'], group: s.G.obj(2)['Quiz Status'] };
}

T('right account with a mistyped code: scored normally, no manual step', () => eq(finalizeWith([{ id: 'R1', at: at(3), email: 'a1@t.org', code: 'NOPE', score: 75 }]), { error: '', result: 'PASSED', group: 'COMPLETED' }, 'outcome'));
T('right account with the code left blank: scored normally', () => eq(finalizeWith([{ id: 'R1', at: at(3), email: 'a1@t.org', code: '', score: 40 }]), { error: '', result: 'DID_NOT_PASS', group: 'COMPLETED' }, 'outcome'));
T('right account with another applicant\'s code: scored for the signed-in applicant', () => eq(finalizeWith([{ id: 'R1', at: at(3), email: 'a1@t.org', code: 'C2', score: 75 }]), { error: '', result: 'PASSED', group: 'COMPLETED' }, 'outcome'));
T('an account outside the group is still never scored', () => {
  const r = finalizeWith([{ id: 'R1', at: at(3), email: 'other@t.org', code: 'NOPE', score: 75 }]);
  eq([r.error, r.result], ['', 'ABSENT'], 'outcome');
});
T('a simulated identity mismatch (account outside the group) still needs an Admin before finalizing', () => {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 2, applicants: 4, results: 1, audit: 1, sims: 0 });
  addSim(s.S, 1, 80, { 'Respondent Email': 'stranger@example.invalid', 'Simulation Outcome': 'IDENTITY_MISMATCH' }); addSim(s.S, 2, 80);
  let error = ''; try { w.ctx.finalizeEntryExamResults('EG-1'); } catch (e) { error = e.message; }
  ok(/identity review/i.test(error), 'not blocked: ' + error);
});

// Quiz Form set-up: no Unique Code question on new quizzes; an old one is removed, or made optional once answers exist.
function fakeForm(hasCode, responses) {
  const items = [{ t: 'Question 1' }].concat(hasCode ? [{ t: 'Unique Code', required: true }] : []), log = [];
  const wrap = it => ({ getTitle: () => it.t, asTextItem: () => ({ getTitle: () => it.t, setRequired: v => { it.required = v; log.push('required ' + v); return this; }, setHelpText: v => { it.help = v; return this; } }) });
  return { items, log, form: {
    getItems: () => items.map(wrap), deleteItem: x => { const i = items.findIndex(it => it.t === x.getTitle()); items.splice(i, 1); log.push('deleted ' + x.getTitle()); },
    addTextItem: () => { const it = { t: '' }; items.push(it); log.push('added'); const o = { setTitle: v => { it.t = v; return o; }, setHelpText: () => o, setRequired: () => o }; return o; },
    getResponses: () => Array(responses).fill({}) } };
}
T('a new quiz gets no Unique Code question', () => {
  const w = makeWorld(SRC), f = fakeForm(false, 0); w.ctx.FormApp = { ItemType: { TEXT: 'TEXT' } };
  w.ctx.prepareEntryExamIdentityFields_(f.form); eq(f.items.map(i => i.t), ['Question 1'], 'items');
});
T('an existing quiz with no answers yet has its Unique Code question removed', () => {
  const w = makeWorld(SRC), f = fakeForm(true, 0); w.ctx.FormApp = { ItemType: { TEXT: 'TEXT' } };
  w.ctx.prepareEntryExamIdentityFields_(f.form); eq(f.items.map(i => i.t), ['Question 1'], 'items');
});
T('a quiz that already has answers keeps the old question but it is no longer required', () => {
  const w = makeWorld(SRC), f = fakeForm(true, 2); w.ctx.FormApp = { ItemType: { TEXT: 'TEXT' } };
  w.ctx.prepareEntryExamIdentityFields_(f.form); eq(f.items.map(i => [i.t, i.required]), [['Question 1', undefined], ['Unique Code', false]], 'items');
});
T('the default exam invitation no longer asks for the unique code (English and Dari)', () => {
  const src = fs.readFileSync(path.join(SRC, '07_Email.gs'), 'utf8'), from = src.indexOf('"TPL-ENTRY-EXAM": {'), tpl = src.slice(from, src.indexOf('"TPL-INTERVIEW": {', from)); ok(from > 0 && tpl.length > 200, 'template not found');
  ok(!/unique application code|unique code/i.test(tpl), 'English still mentions the code'); ok(!/کُد یکتا/.test(tpl), 'Dari still mentions the code');
});
