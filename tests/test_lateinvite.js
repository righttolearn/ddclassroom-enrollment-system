// Scheduled start passed: invitations to current members stay open until a Reviewer presses Start. usage: node test_lateinvite.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const PAST = { interviewDate: '2026-01-05', startTime: '09:00' }, FUTURE = { interviewDate: '2099-01-05', startTime: '09:00' };

function world(schedule, extra = {}) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 3, results: 0, audit: 1, sims: 0 }), c = w.ctx;
  ['Current Stage', 'Interview Group', 'Interview Invitation Sent At', 'Interview Invitation Group', 'Entry Exam Grade']
    .forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (k, v) => { s.A.rows[2][s.A.h(k)] = v; };
  set('Current Stage', 'INTERVIEW'); set('Interview Group', 'IG-1');
  const group = Object.assign({ groupId: 'IG-1', groupName: 'Group 1', grade: 'Grade 7', active: 'YES', meetLink: '', interviewStartedAtMillis: 0 }, schedule, extra);
  let recordScans = 0;
  c.getInterviewGroupRecordById_ = () => group;
  c.interviewGroupHasRecords_ = () => { recordScans++; return true; }; // records exist from other members
  c.selectionFenceApplicants_ = () => {};
  c.validateInterviewApplicantMatchesGroupGrade_ = () => { throw new Error('PASSED_START_CHECK'); };
  const ctx = { ss: w.ss, applicantsSheet: s.A, groupsSheet: null, interviewRecordsSheet: null };
  const id = s.A.rows[2][0];
  // Without a Meet link the single send stops right after the start check, so the error shows which check stopped it.
  const single = () => { try { c.sendInterviewInvitationUnlocked_(ctx, id, false, 'admin@test.org'); return ''; } catch (e) { return e.message; } };
  c.getInterviewSchemaFast_ = () => ({ applicantsSheet: s.A, interviewGroupsSheet: null, interviewRecordsSheet: null });
  c.ensureEmailQueueSchema_ = () => null; c.getPendingEmailQueueKeyMap_ = () => ({});
  const queued = () => { group.meetLink = 'https://meet'; const r = c.queueInterviewInvitationsUnlocked_(w.ss, [id], 'admin@test.org', 'IG-1'); return (r.failed[0] || {}).message || ''; };
  return { single, queued, scans: () => recordScans };
}

T('time passed, not started by a Reviewer: a single invite is allowed', () => {
  const msg = world(PAST).single(); eq(/Meet link/.test(msg), true, 'stopped at: ' + msg);
});
T('time passed, not started by a Reviewer: a queued invite is allowed', () => {
  const msg = world(PAST).queued(); eq(msg, 'PASSED_START_CHECK', 'stopped at');
});
T('started by a Reviewer: invites are refused', () => {
  const t = world(PAST, { interviewStartedAtMillis: 1 });
  eq(/already started/.test(t.single()), true, 'single'); eq(/already started/.test(t.queued()), true, 'queued');
});
T('no schedule yet: invites are still refused', () => {
  const t = world({ interviewDate: '', startTime: '' });
  eq(/already started|schedule/i.test(t.single()), true, 'single');
});
T('upcoming group: invites are allowed as before', () => {
  const msg = world(FUTURE).single(); eq(/Meet link/.test(msg), true, 'stopped at: ' + msg);
});
T('the start check no longer reads the Interview Records column', () => {
  const t = world(PAST); t.single(); eq(t.scans(), 0, 'record scans');
});
