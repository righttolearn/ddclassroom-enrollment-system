// Reviewer page: the list updates at once after a decision or invitation (a quiet reload follows), and
// "Next Application" opens the next undecided application from the list the reviewer came from.
// usage: node test_reviewer_next.js <project>
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = process.argv[2];
const html = fs.readFileSync(path.join(SRC, 'Reviewer.html'), 'utf8');
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 220)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
function fn(name) {
  const at = html.search(new RegExp('(async )?function ' + name + '\\(')); if (at < 0) throw new Error(name + ' not found');
  let i = html.indexOf('{', at), d = 0; for (; i < html.length; i++) { if (html[i] === '{') d++; else if (html[i] === '}' && --d === 0) break; }
  return html.slice(at, i + 1);
}
function page() {
  const els = {}; const el = id => (els[id] = els[id] || { id, value: '', disabled: false, textContent: '', style: {}, title: '' });
  const ctx = { console, document: { getElementById: el }, dashboardData: null, currentApplicantId: null, currentReviewData: null, reviewQueue: [], currentStageOrder: [] };
  vm.createContext(ctx);
  vm.runInContext(['patchDashboardApplicant', 'snapshotReviewQueue', 'nextQueuedApplicantId', 'reviewHasUnsavedChanges', 'updateNextApplicationButtons'].map(fn).join('\n'), ctx);
  const apps = [['A1', 'PRE_APPLICATION_REVIEW', 'PENDING'], ['A2', 'PRE_APPLICATION_REVIEW', 'PENDING'], ['A3', 'PRE_APPLICATION_REVIEW', 'PENDING'], ['A4', 'PRE_APPLICATION_REVIEW', 'PENDING']]
    .map(([applicantId, currentStage, preApplicationDecision]) => ({ applicantId, currentStage, preApplicationDecision }));
  ctx.dashboardData = { applicants: apps, stageCounts: { PRE_APPLICATION_REVIEW: 4, INVITED: 0 }, pendingReview: 4 };
  return { ctx, el, apps };
}
T('an invitation moves the applicant to Invited at once and fixes the stage counts', () => {
  const p = page(); p.ctx.patchDashboardApplicant('A1', { currentStage: 'INVITED' });
  eq(p.apps[0].currentStage, 'INVITED', 'stage'); eq(p.ctx.dashboardData.stageCounts, { PRE_APPLICATION_REVIEW: 3, INVITED: 1 }, 'counts'); eq(p.ctx.dashboardData.pendingReview, 3, 'pending');
});
T('Ineligible and Needs Review change the decision at once (shown under those filters)', () => {
  const p = page(); p.ctx.patchDashboardApplicant('A2', { preApplicationDecision: 'INELIGIBLE' }); p.ctx.patchDashboardApplicant('A3', { preApplicationDecision: 'NEEDS_REVIEW' });
  eq([p.apps[1].preApplicationDecision, p.apps[2].preApplicationDecision], ['INELIGIBLE', 'NEEDS_REVIEW'], 'decisions'); eq(p.ctx.dashboardData.pendingReview, 2, 'pending');
});
T('Next opens the next application in the list order and skips ones already decided', () => {
  const p = page(); p.ctx.currentStageOrder = ['A1', 'A2', 'A3', 'A4']; p.ctx.snapshotReviewQueue('A1');
  eq(p.ctx.nextQueuedApplicantId('A1'), 'A2', 'next'); p.ctx.patchDashboardApplicant('A2', { preApplicationDecision: 'INELIGIBLE' });
  eq(p.ctx.nextQueuedApplicantId('A1'), 'A3', 'skips decided'); eq(p.ctx.nextQueuedApplicantId('A4'), '', 'end of list');
});
T('an application opened from outside the list (for example search) has no Next', () => {
  const p = page(); p.ctx.currentStageOrder = ['A1', 'A2']; p.ctx.snapshotReviewQueue('ZZ'); eq(p.ctx.nextQueuedApplicantId('ZZ'), '', 'next');
});
T('both Next buttons are disabled at the end of the list and enabled otherwise', () => {
  const p = page(); p.ctx.currentStageOrder = ['A1', 'A2']; p.ctx.snapshotReviewQueue('A1');
  p.ctx.currentApplicantId = 'A1'; p.ctx.updateNextApplicationButtons(); eq([p.el('nextApplicationTop').disabled, p.el('nextApplicationBottom').disabled], [false, false], 'enabled');
  p.ctx.currentApplicantId = 'A2'; p.ctx.updateNextApplicationButtons(); eq([p.el('nextApplicationTop').disabled, p.el('nextApplicationBottom').disabled], [true, true], 'disabled');
});
T('an unsaved decision or note is noticed before moving on', () => {
  const p = page(); p.ctx.currentReviewData = { applicantId: 'A1', currentDecision: 'PENDING', currentNotes: '', reviewLocked: false };
  p.el('reviewDecision').value = ''; p.el('reviewNotes').value = ''; eq(p.ctx.reviewHasUnsavedChanges(), false, 'clean');
  p.el('reviewNotes').value = 'typed'; eq(p.ctx.reviewHasUnsavedChanges(), true, 'notes'); p.ctx.currentReviewData.reviewLocked = true; eq(p.ctx.reviewHasUnsavedChanges(), false, 'locked');
});
T('the page is wired: buttons, instant list on Back, quiet reload, list order kept, updates after save and invite', () => {
  ok(/onclick="backToDashboard\(\)">← Back to Applications<\/button>\s*<button[^>]*id="nextApplicationTop"[^>]*onclick="goToNextApplication\(\)"/.test(html), 'top button');
  ok(/id="saveReviewButton"[^>]*>Save Review<\/button>\s*<button[^>]*id="nextApplicationBottom"[^>]*onclick="goToNextApplication\(\)"/.test(html), 'bottom button');
  const back = fn('backToDashboard'); ok(/renderStage\(\)[\s\S]*loadDashboard\(\{ ?quiet:true ?\}\)/.test(back), 'Back renders at once, then reloads quietly');
  ok((fn('renderStage').match(/currentStageOrder = applicants\.map\(applicant => applicant\.applicantId\);/g) || []).length === 2, 'list order kept for both list kinds');
  ok(/patchDashboardApplicant\(applicantId, \{ preApplicationDecision:result\.decision \}\)/.test(html), 'after Save Review');
  ok(/patchDashboardApplicant\(applicantId, \{ currentStage:'INVITED' \}\)/.test(html), 'after invitation');
  ok(/function openReview\(applicantId, options = \{\}\) \{\s*const token = \+\+reviewRequestToken;\s*if \(!options\.keepQueue\) snapshotReviewQueue\(applicantId\);/.test(html), 'openReview keeps the queue');
});
T('the version label names this release', () => {
  ok(/const SYSTEM_VERSION = "2026\.11-golive-v1";/.test(fs.readFileSync(path.join(SRC, '00_Config.gs'), 'utf8')), 'SYSTEM_VERSION');
});
