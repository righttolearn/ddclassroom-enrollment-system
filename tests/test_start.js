// N-03: a Reviewer cannot start an Interview group while an active member has no invitation for it. usage: node test_start.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };

function world() {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 6, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Full Name', 'Current Stage', 'Interview Group', 'Interview Participation', 'Interview Invitation Sent At', 'Interview Invitation Group']
    .forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (row, k, v) => { s.A.rows[row][s.A.h(k)] = v; };
  const member = (row, invitedGroup, participation) => {
    set(row, 'Full Name', 'Student ' + row); set(row, 'Current Stage', 'INTERVIEW'); set(row, 'Interview Group', 'IG-1');
    set(row, 'Interview Participation', participation || 'ACTIVE');
    if (invitedGroup) { set(row, 'Interview Invitation Sent At', new Date('2026-11-01T10:00:00Z')); set(row, 'Interview Invitation Group', invitedGroup); }
  };
  const IG = w.mk(SH.INTERVIEW_GROUPS, ['Interview Group ID', 'Interview Started At', 'Interview Started By', 'Updated At']);
  IG.rows.push(['IG-1', '', '', '']);
  const group = { groupId: 'IG-1', groupName: 'Group 1', grade: 'Grade 7', active: 'YES', interviewStartedAtMillis: 0 };
  c.requireRole_ = () => ({ email: 'rev@test.org', role: 'REVIEWER' });
  c.getInterviewSchemaFast_ = () => ({ applicantsSheet: s.A, interviewGroupsSheet: IG });
  c.getInterviewGroupRecordById_ = () => group;
  c.isAssignedInterviewerForGroup_ = () => true;
  c.selectionFenceGroup_ = () => {}; c.notifyAdmins_ = () => {};
  const start = () => c.startReviewerInterviewGroup('IG-1');
  const started = () => Boolean(IG.rows[1][1]);
  const tryStart = () => { try { start(); return ''; } catch (e) { return e.message; } };
  return { w, s, c, member, group, start, started, tryStart, id: row => s.A.rows[row][0] };
}

T('every active member invited: the group starts', () => {
  const t = world(); t.member(1, 'IG-1'); t.member(2, 'IG-1');
  eq(t.tryStart(), '', 'error'); eq(t.started(), true, 'started');
});
T('an uninvited member blocks the start and is named', () => {
  const t = world(); t.member(1, 'IG-1'); t.member(2, '');
  const msg = t.tryStart();
  eq(t.started(), false, 'started'); eq(msg.includes(t.id(2)), true, 'names ' + t.id(2) + ' in: ' + msg);
  eq(msg.includes(t.id(1)), false, 'does not name the invited member');
});
T('an invitation for an older group does not count', () => {
  const t = world(); t.member(1, 'IG-1'); t.member(2, 'IG-0');
  eq(t.tryStart() !== '', true, 'refused'); eq(t.started(), false, 'started');
});
T('a closed member without an invitation does not block', () => {
  const t = world(); t.member(1, 'IG-1'); t.member(2, '', 'CLOSED');
  eq(t.tryStart(), '', 'error'); eq(t.started(), true, 'started');
});
T('an already started group still reports started', () => {
  const t = world(); t.member(1, ''); t.group.interviewStartedAtMillis = 1; t.group.interviewStartedAt = 'x';
  eq(t.start().alreadyStarted, true, 'alreadyStarted');
});
T('a group with no members is still refused', () => {
  const t = world(); eq(/no active applicants/.test(t.tryStart()), true, 'empty');
});
