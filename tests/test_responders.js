// EX-2, EX-3 through the real sync and openEntryExamQuiz. usage: node test_responders.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build(bad = ['bad@t.org']) { const w = makeWorld(SRC), s = seed(w, { groupSize: 2, applicants: 4, results: 1, audit: 1, sims: 1 }), c = w.ctx;
  const f = { readers: ['gone@t.org'], accepting: false, supportsAdvancedResponderPermissions: () => true, getPublishedReaders() { return this.readers.map(e => ({ getEmail: () => e })); },
    removePublishedReader(u) { this.readers = this.readers.filter(e => e !== u.getEmail()); }, addPublishedReader(e) { if (bad.includes(e)) throw new Error('Invalid email: ' + e); this.readers.push(e); },
    setPublished() {}, setAcceptingResponses(v) { this.accepting = v; }, getPublishedUrl: () => 'url' };
  c.FormApp.openById = () => f; c.prepareEntryExamIdentityFields_ = () => {}; c.selectionFenceApplicants_ = () => {}; c.selectionFenceGroup_ = () => {};
  c.requireEntryExamGroupController_ = () => ({ email: 'admin@test.org' });
  c.getApplicantsForExamGroup_ = () => [{ applicantId: 'DD-1', examAccessEmail: 'good@t.org' }, { applicantId: 'DD-2', examAccessEmail: 'bad@t.org' }];
  s.G.rows[1][s.G.h('Quiz Form ID')] = 'F1'; s.G.rows[1][s.G.h('Quiz Status')] = 'CLOSED';
  const group = { groupId: 'EG-1', quizStatus: 'CLOSED', quizFormId: 'F1', groupName: 'G' };
  return Object.assign(w, s, { f, group }); }
const T = (n, f) => { try { console.log('PASS', n, f() || ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 100)); } };
const sync = w => w.ctx.syncEntryExamRespondersUnlocked_(w.ss, w.group, w.f);
T('one refused address does not stop the sync', () => { const r = sync(build()); if (r.allowed !== 1) throw new Error('allowed ' + r.allowed); });
T('the good applicant still gets access', () => { const w = build(); sync(w); if (!w.f.readers.includes('good@t.org')) throw new Error('no access'); });
T('the refused applicant gets no access', () => { const w = build(); sync(w); if (w.f.readers.includes('bad@t.org')) throw new Error('has access'); });
T('removed members still lose access', () => { const w = build(); sync(w); if (w.f.readers.includes('gone@t.org')) throw new Error('kept access'); });
T('warning names the applicant ID, not the address', () => { const r = sync(build()); if (!/DD-2/.test(r.warning) || /bad@t/.test(r.warning)) throw new Error(String(r.warning)); });
T('no refused address: no warning', () => { const r = sync(build([])); if (r.warning || r.allowed !== 2) throw new Error('warning ' + r.warning); });
T('quiz opens despite a refused address, and it is audited', () => { const w = build(); const before = w.L.rows.length; const r = w.ctx.openEntryExamQuiz(w.G.rows[1][w.G.h('Exam Group ID')]); if (!w.f.accepting) throw new Error('not open'); if (!/DD-2/.test(r.responderWarning)) throw new Error('no warning'); if (!w.L.rows.slice(before).some(x => x.includes('ENTRY_EXAM_RESPONDER_REJECTED'))) throw new Error('no audit row'); });
