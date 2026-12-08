// NR-1 through the real override. usage: node test_nr1.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 2, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Current Stage', 'Pre-Application Decision', 'Updated At'].forEach((n, i) => { if (s.A.h(n) < 0) s.A.rows[0][s.A.rows[0].indexOf('X' + (20 + i))] = n; });
  const R = w.mk(SH.REVIEWS, ['Review ID', 'Applicant ID', 'Review Type', 'Reviewer Email', 'Decision', 'Notes', 'Reviewed At', 'Updated At']);
  const id = s.A.rows[1][0], set = (k, v) => { s.A.rows[1][s.A.h(k)] = v; }, get = k => s.A.rows[1][s.A.h(k)];
  set('Current Stage', 'PRE_APPLICATION_REVIEW'); set('Pre-Application Decision', 'APPROVED');
  R.rows.push(['REV-00001', id, 'PRE_APPLICATION', 'rev@t.org', 'APPROVED', 'ok', new Date('2026-10-01'), new Date('2026-10-01')]);
  c.requireRole_ = () => ({ email: 'admin@t.org' }); c.ensureAdminOverrideReviewTypeValidation_ = () => {}; c.selectionFenceApplicants_ = () => {}; c.getApplicationInvitationQueueStatusForApplicant_ = () => '';
  const rule = { list: null }; c.ensureReviewDecisionAllowsPending_ = c.ensureReviewDecisionAllowsPending_ || (() => {});
  return Object.assign(w, s, { R, id, get, rule, go: d => c.adminOverridePreApplicationDecision(id, d, 'Test reason for override') }); }
const T = (n, f) => { try { console.log('PASS', n, f() || ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 110)); } };
const fake = values => { const log = []; const rule = values === null ? null : { getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [values, true] }; return { log, getMaxRows: () => 100, getRange: (r, c, n) => ({ getDataValidation: () => rule, setDataValidation: x => log.push({ n, x }) }) }; };
const withRule = w => { w.ctx.SpreadsheetApp.DataValidationCriteria = { VALUE_IN_LIST: 'VALUE_IN_LIST' }; let list; const b = { requireValueInList: v => { list = v; return b; }, setAllowInvalid: () => b, build: () => list }; w.ctx.SpreadsheetApp.newDataValidation = () => b; return { map: { Decision: 4 }, headers: ['a', 'b', 'c', 'd', 'Decision'] }; };
T('override to Pending works and is fully recorded', () => { const w = build(); w.ctx.ensureReviewDecisionAllowsPending_ = () => {}; w.go('PENDING'); if (w.get('Pre-Application Decision') !== 'PENDING') throw new Error(w.get('Pre-Application Decision')); if (w.R.rows.length !== 3) throw new Error('review rows ' + w.R.rows.length); if (!w.L.rows.some(r => r.includes('ADMIN_PRE_APPLICATION_OVERRIDE'))) throw new Error('no audit'); });
T('review failure leaves the decision unchanged', () => { const w = build(); w.ctx.ensureReviewDecisionAllowsPending_ = () => {}; w.ctx.appendRecordWithHeaderInfo_ = () => { throw new Error('rejected by validation'); }; try { w.go('PENDING'); } catch (_) {} if (w.get('Pre-Application Decision') !== 'APPROVED') throw new Error('decision changed with no record'); });
T('audit failure leaves the decision unchanged', () => { const w = build(); w.ctx.ensureReviewDecisionAllowsPending_ = () => {}; w.ctx.appendAuditLog_ = () => { throw new Error('audit failed'); }; try { w.go('PENDING'); } catch (_) {} if (w.get('Pre-Application Decision') !== 'APPROVED') throw new Error('decision changed with no audit'); });
T('Pending is added and other choices stay', () => { const w = build(), h = withRule(w), s = fake(['APPROVED', 'INELIGIBLE']); w.ctx.ensureReviewDecisionAllowsPending_(s, h); if (s.log[0].x.join() !== 'APPROVED,INELIGIBLE,PENDING') throw new Error(JSON.stringify(s.log)); });
T('a rule that already has Pending is left alone', () => { const w = build(), h = withRule(w), s = fake(['PENDING', 'APPROVED']); w.ctx.ensureReviewDecisionAllowsPending_(s, h); if (s.log.length) throw new Error('rewritten'); });
T('a column with no rule is left alone', () => { const w = build(), h = withRule(w), s = fake(null); w.ctx.ensureReviewDecisionAllowsPending_(s, h); if (s.log.length) throw new Error('rule invented'); });
T('Approved override does not touch the dropdown', () => { const w = build(); w.go('INELIGIBLE'); let called = 0; const x = build(); x.ctx.ensureReviewDecisionAllowsPending_ = () => called++; x.go('INELIGIBLE'); if (called) throw new Error('touched'); });
