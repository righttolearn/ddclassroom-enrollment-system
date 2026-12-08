// Reviewer Interview Refresh: the button shows it is working, never ignores a click silently, and recovers on failure. usage: node test_revrefresh.js <project>
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(process.argv[2], 'Reviewer.html'), 'utf8');
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };

// Pull one top-level function out of the page by brace matching.
const grab = name => {
  const i = html.indexOf('function ' + name + '('); if (i < 0) return '';
  let d = 0, j = html.indexOf('{', i);
  for (; j < html.length; j++) { if (html[j] === '{') d++; else if (html[j] === '}' && --d === 0) break; }
  return html.slice(i, j + 1);
};
function page() {
  const els = {};
  const el = id => els[id] || (els[id] = { id, textContent: id === 'refreshInterviewGroupsButton' ? '↻ Refresh' : '', disabled: false, innerHTML: '', className: '' });
  ['reviewerInterviewGroups', 'refreshInterviewGroupsButton', 'reviewerInterviewMessage'].forEach(el);
  const calls = [];
  const ctx = {
    document: { getElementById: id => els[id] || null }, console,
    runServerCall: (factory, ok, fail) => calls.push({ ok, fail }),
    renderReviewerInterviewView: () => {}, escapeHtml: s => s, getErrorMessage: e => e.message,
    reviewerInterviewGroupsData: { groups: [] }, reviewerInterviewGroupsLoading: false, reviewerInterviewRefreshAsked: false, currentReviewerInterviewGroupId: 'IG-1'
  };
  vm.createContext(ctx);
  const names = ['showReviewerInterviewMessage', 'loadReviewerInterviewGroups', 'refreshReviewerInterviewGroups', 'setReviewerInterviewRefreshBusy'];
  vm.runInContext(names.map(grab).join('\n'), ctx);
  return { ctx, els, calls, btn: els.refreshInterviewGroupsButton };
}

T('a click shows Refreshing and disables the button', () => {
  const p = page(); p.ctx.refreshReviewerInterviewGroups();
  eq(p.btn.disabled, true, 'disabled'); eq(/Refreshing/.test(p.btn.textContent), true, 'label ' + p.btn.textContent); eq(p.calls.length, 1, 'server calls');
});
T('success restores the button and says it refreshed', () => {
  const p = page(); p.ctx.refreshReviewerInterviewGroups(); p.calls[0].ok({ groups: [] });
  eq(p.btn.disabled, false, 'disabled'); eq(p.btn.textContent, '↻ Refresh', 'label');
  eq(/refreshed/i.test(p.els.reviewerInterviewMessage.textContent), true, 'message ' + p.els.reviewerInterviewMessage.textContent);
});
T('a click during a running load is not silent and ends with that load', () => {
  const p = page(); p.ctx.loadReviewerInterviewGroups(true); p.ctx.refreshReviewerInterviewGroups();
  eq(p.btn.disabled, true, 'busy while running'); eq(p.calls.length, 1, 'no second call');
  p.calls[0].ok({ groups: [] }); eq(p.btn.disabled, false, 'restored');
});
T('failure restores the button and shows the error', () => {
  const p = page(); p.ctx.refreshReviewerInterviewGroups(); p.calls[0].fail(new Error('Server busy'));
  eq(p.btn.disabled, false, 'disabled'); eq(/Server busy/.test(p.els.reviewerInterviewMessage.textContent), true, 'message');
});
T('a refresh after a save does not show the refreshed message', () => {
  const p = page(); p.ctx.loadReviewerInterviewGroups(true); p.calls[0].ok({ groups: [] });
  eq(p.els.reviewerInterviewMessage.textContent, '', 'message');
});
