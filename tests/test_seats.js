// Seat rule through the real functions: a pass waits, seats fill by mark. usage: node test_seats.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };

function build(marks, target) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: marks.length, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Entry Exam Grade', 'Applied Grade', 'Current Stage', 'Interview Result', 'Final Decision', 'Enrollment Seat Status', 'Enrollment Seat Occupied At', 'Enrollment Seat Released At', 'Enrollment Seat Release Reason', 'Enrollment Cohort', 'Enrollment Cohort ID', 'Code of Conduct Sent At', 'Code of Conduct Accepted At', 'Code of Conduct File ID Sent', 'Moodle Exported At', 'Moodle Exported Cohort ID', 'Enrollment Completed At', 'Waitlist Type', 'Waitlist Status', 'Waitlist Position', 'Waitlist Source ID', 'Waitlist Entered At', 'Waitlist Email Sent At', 'Waitlist Promoted At', 'Waitlist Exit At', 'Waitlist Exit Reason', 'Interview Score', 'Interview Selection Draw ID', 'Updated At'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const WL = w.mk(SH.WAITING_LIST, ['Waitlist Record ID', 'Applicant ID', 'Waitlist Type', 'Grade', 'Position', 'Source ID', 'Status', 'Entered At', 'Email Sent At', 'Promoted At', 'Exited At', 'Exit Reason', 'Updated At']);
  const D = w.mk(SH.INTERVIEW_SELECTION_DRAWS, ['Draw ID', 'Grade', 'Status']);
  const Q = w.mk(SH.EMAIL_QUEUE, ['Queue ID', 'Applicant ID', 'Email Type', 'Exam Group ID', 'Resend', 'Requested By', 'Requested At', 'Status', 'Attempts', 'Last Attempt At', 'Sent At', 'Error Message']);
  const ids = s.A.rows.slice(1).map(r => r[0]);
  const set = (i, k, v) => { s.A.rows[i][s.A.h(k)] = v; };
  ids.forEach((id, n) => { set(n + 1, 'Entry Exam Grade', 'Grade 7'); set(n + 1, 'Applied Grade', 'Grade 7'); set(n + 1, 'Current Stage', 'INTERVIEW'); });
  const schema = { applicantsSheet: s.A, waitingListSheet: WL, interviewSelectionDrawsSheet: D };
  c.requireRole_ = () => ({ email: 'admin@test.org', role: 'ADMIN' });
  c.getInterviewSchemaFast_ = () => schema;
  c.getActiveInterviewSelectionDrawForGrade_ = () => null;
  c.getEnrollmentSeatTargetForGrade_ = () => target;
  c.normalizeEntryExamGrade_ = g => (g || '').toString().trim(); c.isActiveAdmissionsGrade_ = () => true; c.getActiveGrades_ = () => ['Grade 7'];
  c.selectionFenceGuard_ = () => {}; c.selectionFenceApplicants_ = () => {}; c.ensureEmailQueueWorkerScheduled_ = () => {}; c.isAutoWaitlistEmailEnabled_ = () => true;
  c.ensureEmailQueueSchema_ = () => Q;
  const ss = c.SpreadsheetApp.getActiveSpreadsheet();
  const pass = n => { const row = n + 1; c.allocateEnrollmentSeatAfterInterviewPass_(ss, schema, row + 1, c.getRowObject_(s.A, row + 1), 'iv@test.org', new Date(), marks[n]); };
  const seat = n => s.A.rows[n + 1][s.A.h('Enrollment Seat Status')], pos = n => s.A.rows[n + 1][s.A.h('Waitlist Position')];
  return { c, s, WL, Q, ids, pass, seat, pos, set };
}

T('a pass waits even with free seats, and no email goes out', () => { const t = build([70], 5); t.pass(0); eq(t.seat(0), 'WAITLISTED', 'seat'); eq(t.Q.rows.length, 1, 'no email'); });
T('seats fill by mark, not by who passed first', () => { const t = build([60, 90, 75], 2); [0, 1, 2].forEach(t.pass); const r = t.c.fillOpenEnrollmentSeats('Grade 7'); eq(r.filled, 2, 'filled'); eq(t.seat(1), 'OCCUPIED', 'top'); eq(t.seat(2), 'OCCUPIED', 'second'); eq(t.seat(0), 'WAITLISTED', 'left'); eq(t.pos(0), 1, 'rank'); eq(r.emailsQueued, 1, 'one email'); });
T('equal marks: earlier pass first; no mark goes last', () => { const t = build(['', 80, 80], 2); [0, 1, 2].forEach(t.pass); t.c.fillOpenEnrollmentSeats('Grade 7'); eq(t.seat(1), 'OCCUPIED', 'earlier'); eq(t.seat(2), 'OCCUPIED', 'later'); eq(t.seat(0), 'WAITLISTED', 'no mark'); });
T('a full grade refuses and changes nothing', () => { const t = build([80, 70], 1); [0, 1].forEach(t.pass); t.c.fillOpenEnrollmentSeats('Grade 7'); try { t.c.fillOpenEnrollmentSeats('Grade 7'); } catch (e) { eq(t.seat(1), 'WAITLISTED', 'still waiting'); return; } throw new Error('not refused'); });
T('a high mark after the grade fills ranks above earlier waiters and gets the email', () => { const t = build([80, 50, 95], 1); [0, 1].forEach(t.pass); t.c.fillOpenEnrollmentSeats('Grade 7'); t.pass(2); eq(t.pos(2), 1, 'new rank'); eq(t.pos(1), 2, 'moved down'); eq(t.Q.rows.length, 3, 'both emailed'); });
T('promote next takes the highest mark', () => { const t = build([60, 90], 1); [0, 1].forEach(t.pass); const r = t.c.promoteNextEnrollmentWaitlist('Grade 7'); eq(r.applicantId, t.ids[1], 'who'); });
