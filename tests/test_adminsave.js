// F1 + F4: an admin Interview save updates the page at once and reconciles quietly; reloads keep the module visible. usage: node test_adminsave.js <project>
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(process.argv[2], 'Index.html'), 'utf8');
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };

const grab = name => {
  const i = html.indexOf('function ' + name + '('); if (i < 0) return '';
  let d = 0, j = i + html.slice(i).search(/\)\s*\{/); j = html.indexOf('{', j);
  for (; j < html.length; j++) { if (html[j] === '{') d++; else if (html[j] === '}' && --d === 0) break; }
  return html.slice(i, j + 1);
};
const applicant = (id, gid, extra) => Object.assign({ applicantId: id, interviewGroupId: gid, interviewResult: 'PENDING', invitationCurrent: true, latestInterview: null }, extra || {});
function page(opts = {}) {
  const els = {};
  const el = (id, v) => els[id] || (els[id] = Object.assign({ id, textContent: '', className: '', disabled: false, style: { display: '' } }, v || {}));
  el('interviewResultApplicantId', { value: 'A-1' }); el('interviewAttendance', { value: 'PRESENT' }); el('interviewResultValue', { value: 'PASSED' });
  el('interviewScore', { value: '80' }); el('interviewFollowUp', { value: 'NO' }); el('interviewNotes', { value: 'ok' });
  el('interviewResultSaveButton'); el('interviewMessage'); el('interviewLoading', { textContent: 'Loading Interview module...', style: { display: 'none' } }); el('interviewContent', { style: { display: 'block' } });
  const calls = [], counter = { ui: 0, archive: 0 };
  const run = new Proxy({}, { get: (t, k) => k.startsWith('with') ? () => run : (...a) => calls[calls.length - 1].method = k });
  const ctx = {
    document: { getElementById: id => els[id] || null }, console, google: { script: { run } },
    runServerCall: (factory, ok, fail, options) => { const c = { ok, fail, options }; calls.push(c); factory(() => {}, () => {}); },
    getErrorMessage: e => e.message, emailRequestKey: () => 'req-12345678', syncInterviewResultSaveButton: () => {}, closeInterviewResultModal: () => {},
    renderInterviewModule: () => counter.ui++, renderFinalEnrollmentModule: () => {}, activeTab: 'interview', setInterviewWorkspaceView: () => {}, loadInterviewArchiveData: () => counter.archive++,
    pendingInterviewRecordSaves: new Set(), selectedInterviewApplicantIds: new Set(), interviewResultGroupId: 'IG-1', interviewResultContextToken: 1,
    interviewWorkspaceView: 'applicants', interviewDataLoading: false, interviewArchiveData: { groups: [] }, interviewArchiveLoading: false, interviewArchiveLoadToken: 0,
    archivedInterviewGroupsExpanded: false, interviewLocalPatchSeq: 0,
    interviewData: opts.empty ? null : {
      currentUser: 'admin@test.org',
      groups: [{ groupId: 'IG-1', active: 'YES', capacity: 5, assignedCount: 2, activeAssignedCount: 2, historicalAssignedCount: 2, pastMemberCount: 0, assignmentOpen: false, sessionStatus: 'STARTED', remainingCapacity: 0 }],
      applicants: [applicant('A-1', 'IG-1'), applicant('A-2', 'IG-1'), applicant('A-3', '', { invitationCurrent: false })],
      stats: { interviewTotal: 3, interviewUnassigned: 1, interviewInvitationPending: 1, interviewAwaitingResult: 3 }
    }
  };
  vm.createContext(ctx);
  const names = ['showInterviewMessage', 'mergeInterviewWorkspaceData', 'loadInterviewWorkspaceData', 'reloadInterviewWorkspaceData', 'refreshInterviewOperationalUI',
    'applyInterviewSaveLocally', 'refreshInterviewWorkspaceQuietly', 'recountInterviewStats', 'saveInterviewResultFromUI', 'loadInterviewData'];
  vm.runInContext(names.map(grab).join('\n'), ctx);
  return { ctx, els, calls, counter };
}
const reply = (o) => Object.assign({ success: true, applicantId: 'A-1', recordId: 'IR-9', groupId: 'IG-1', attendance: 'PRESENT', result: 'PASSED', currentStage: 'FINAL_DECISION', score: 80, notes: 'ok', followUpRequired: 'NO', enteredAt: '2026-11-06 10:00', enrollmentSeatStatus: 'OCCUPIED', occupiedSeats: 3, enrollmentTarget: 30 }, o || {});
const workspaceCalls = p => p.calls.filter(c => c.method === 'getInterviewWorkspaceData');

T('a Passed save shows its message at once, before any reload returns', () => {
  const p = page(); p.ctx.saveInterviewResultFromUI(); eq(p.calls[0].method, 'saveInterviewApplicantRecord', 'save call');
  p.calls[0].ok(reply());
  eq(/passed and now occupies/.test(p.els.interviewMessage.textContent), true, 'message ' + p.els.interviewMessage.textContent);
});
T('the passed applicant leaves the list and the counts follow', () => {
  const p = page(); p.ctx.saveInterviewResultFromUI(); p.calls[0].ok(reply());
  const d = p.ctx.interviewData; eq(d.applicants.some(a => a.applicantId === 'A-1'), false, 'still listed');
  eq(d.groups[0].assignedCount, 1, 'assigned'); eq(d.groups[0].activeAssignedCount, 1, 'active assigned'); eq(d.groups[0].pastMemberCount, 1, 'past');
  eq(d.stats.interviewTotal, 2, 'total'); eq(d.stats.interviewAwaitingResult, 2, 'awaiting'); eq(p.counter.ui > 0, true, 'rendered');
});
T('an Absent save keeps the applicant and shows Absent', () => {
  const p = page(); p.els.interviewAttendance.value = 'ABSENT'; p.els.interviewResultValue.value = 'PENDING'; p.els.interviewScore.value = '';
  p.ctx.saveInterviewResultFromUI(); p.calls[0].ok(reply({ attendance: 'ABSENT', result: 'PENDING', currentStage: 'INTERVIEW', score: '', enrollmentSeatStatus: '' }));
  const a = p.ctx.interviewData.applicants.find(x => x.applicantId === 'A-1');
  eq(Boolean(a), true, 'kept'); eq(a.latestInterview.attendance, 'ABSENT', 'attendance'); eq(a.interviewResult, 'PENDING', 'result');
  eq(p.ctx.interviewData.stats.interviewAwaitingResult, 3, 'awaiting'); eq(/Absent/.test(p.els.interviewMessage.textContent), true, 'message');
});
T('the reconcile reload is quiet: no wait window, module stays visible', () => {
  const p = page(); p.ctx.saveInterviewResultFromUI(); p.calls[0].ok(reply());
  const w = workspaceCalls(p); eq(w.length, 1, 'reconcile calls'); eq(Boolean(w[0].options.waitWindow), false, 'wait window');
  eq(p.els.interviewLoading.style.display, 'none', 'loading banner'); eq(p.els.interviewContent.style.display, 'block', 'content');
});
T('the reconcile result replaces the local patch', () => {
  const p = page(); p.ctx.saveInterviewResultFromUI(); p.calls[0].ok(reply());
  workspaceCalls(p)[0].ok({ applicants: [applicant('A-2', 'IG-1')], groups: [], stats: { interviewTotal: 1 } });
  eq(p.ctx.interviewData.stats.interviewTotal, 1, 'server data applied'); eq(p.ctx.interviewDataLoading, false, 'loading flag');
});
T('a reconcile that started before another save is discarded and re-run', () => {
  const p = page(); p.ctx.saveInterviewResultFromUI(); p.calls[0].ok(reply());
  const first = workspaceCalls(p)[0];
  p.ctx.applyInterviewSaveLocally(reply({ applicantId: 'A-2' }));  // a second save lands meanwhile
  first.ok({ applicants: [applicant('A-2', 'IG-1')], groups: [], stats: { interviewTotal: 99 } });
  eq(p.ctx.interviewData.stats.interviewTotal === 99, false, 'stale snapshot applied');
  eq(workspaceCalls(p).length, 2, 'fresh reconcile requested');
});
T('a reconcile failure leaves the patched page and no error banner', () => {
  const p = page(); p.ctx.saveInterviewResultFromUI(); p.calls[0].ok(reply());
  workspaceCalls(p)[0].fail(new Error('Server busy'));
  eq(p.ctx.interviewDataLoading, false, 'loading flag'); eq(p.els.interviewLoading.style.display, 'none', 'banner');
  eq(/passed/.test(p.els.interviewMessage.textContent), true, 'message kept');
});
T('a save failure shows the error and makes no reload', () => {
  const p = page(); p.ctx.saveInterviewResultFromUI(); p.calls[0].fail(new Error('Interview records are currently being updated.'));
  eq(/currently being updated/.test(p.els.interviewMessage.textContent), true, 'message'); eq(workspaceCalls(p).length, 0, 'reloads');
});
T('history view: the archive is marked stale and reloaded', () => {
  const p = page(); p.ctx.interviewWorkspaceView = 'history'; p.ctx.saveInterviewResultFromUI(); p.calls[0].ok(reply());
  eq(p.counter.archive > 0, true, 'archive reload');
});
T('F4: a reload with data on screen does not show the loading banner', () => {
  const p = page(); p.ctx.loadInterviewWorkspaceData();
  eq(p.els.interviewLoading.style.display, 'none', 'banner'); eq(p.els.interviewContent.style.display, 'block', 'content');
});
T('F4: first load still shows the loading text, even after an earlier failure', () => {
  const p = page({ empty: true }); p.ctx.loadInterviewWorkspaceData(); p.calls[0].fail(new Error('boom'));
  eq(/Unable to load/.test(p.els.interviewLoading.textContent), true, 'error shown');
  p.ctx.loadInterviewWorkspaceData(); eq(p.els.interviewLoading.textContent, 'Loading Interview module...', 'text reset'); eq(p.els.interviewLoading.style.display, 'block', 'shown');
});
T('a Final Enrollment read that began before a save is asked again, not applied', () => {
  const p = page(); p.ctx.loadInterviewData({ background: true }); const first = p.calls[0];
  p.ctx.applyInterviewSaveLocally(reply());
  first.ok({ applicants: [applicant('A-1', 'IG-1')], groups: [], stats: { interviewTotal: 77 }, enrollmentApplicants: [] });
  eq(p.ctx.interviewData.stats.interviewTotal === 77, false, 'stale snapshot applied');
  eq(p.calls.filter(c => c.method === 'getInterviewAdminData').length, 2, 'asked again');
});
