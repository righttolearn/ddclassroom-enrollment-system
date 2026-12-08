// IN-1 through the real sendApplicantInvitationUnlocked_. usage: node test_in1.js <project>
const crypto = require('crypto');
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2], WHEN = new Date('2026-10-20T12:00:00Z');
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 2, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  c.Utilities.computeDigest = (a, t) => [...crypto.createHash('sha256').update(String(t)).digest()].map(b => b > 127 ? b - 256 : b);
  const L = w.mk(SH.EMAIL_LOG, ['Email ID', 'Applicant ID', 'Email Type', 'Template ID', 'Recipient Email', 'Subject', 'Sent By', 'Sent At', 'Status', 'Error Message', 'Delivery Key', 'Delivery Hash']);
  const sent = []; c.GmailApp = { sendEmail: (to, sub, body) => sent.push({ to, body }) };
  c.selectionFenceApplicants_ = () => {}; c.getActiveReviewBatchFromApplicant_ = () => 'RV1'; c.getEmailTemplate_ = () => ({ templateId: 'TPL-INVITATION' }); c.getSetting_ = () => '';
  c.renderBilingualEmailTemplate_ = () => ({ subject: 'Invite', htmlBody: '<p>x</p>', plainBody: 'x' }); c.generateUniqueInvitationCode_ = () => 'CODE1';
  const set = (k, v) => { s.A.rows[1][s.A.h(k)] = v; }, get = k => s.A.rows[1][s.A.h(k)];
  ['Assigned Reviewer','Pre-Application Decision','Current Stage','Unique Code','Invitation Sent At','Updated At'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  for (const [k, v] of [['Assigned Reviewer', 'rev@t.org'], ['Pre-Application Decision', 'APPROVED'], ['Current Stage', 'PRE_APPLICATION_REVIEW'], ['Unique Code', 'CODE1']]) set(k, v);
  const id = s.A.rows[1][s.A.h('Applicant ID')];
  const receipt = () => { const row = new Array(L.rows[0].length).fill(''); const put = (k, v) => row[L.h(k)] = v; put('Email ID', 'EML-00001'); put('Applicant ID', id); put('Email Type', 'INVITATION'); put('Sent At', WHEN); put('Status', 'SUCCESS'); L.rows.push(row); };
  return Object.assign(w, s, { LOG: L, sent, set, get, receipt, audits: a => s.L.rows.filter(r => r.includes(a)).length, go: () => c.sendApplicantInvitationUnlocked_(w.ss, id, false, 'rev@t.org') }); }
const T = (n, f) => { try { console.log('PASS', n, f() || ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 105)); } };
const refuses = (f, re) => { try { f(); } catch (e) { if (re.test(e.message)) return; throw e; } throw new Error('was not refused'); };
T('sent but stage missed: finishes with no new email', () => { const w = build(); w.receipt(); const r = w.go(); if (w.sent.length) throw new Error('emailed'); if (w.get('Current Stage') !== 'INVITED' || !r.recovered) throw new Error('stage ' + w.get('Current Stage')); });
T('the original send time is kept', () => { const w = build(); w.receipt(); w.go(); if (+new Date(w.get('Invitation Sent At')) !== +WHEN) throw new Error(String(w.get('Invitation Sent At'))); });
T('recovery is audited once', () => { const w = build(); w.receipt(); w.go(); if (w.audits('INVITATION_STAGE_RECOVERED') !== 1) throw new Error('audit'); });
T('a second click does not recover or email again', () => { const w = build(); w.receipt(); w.go(); refuses(w.go, /already been invited/); if (w.sent.length || w.audits('INVITATION_STAGE_RECOVERED') !== 1) throw new Error('repeated'); });
T('stage write failing after a real send: retry recovers with one email', () => { const w = build(); const real = w.ctx.updateRowFieldsFromData_; let n = 0; w.ctx.updateRowFieldsFromData_ = function (...a) { if (a[3] && a[3]['Current Stage'] && !n++) throw new Error('write failed'); return real.apply(this, a); }; refuses(w.go, /write failed/); w.ctx.updateRowFieldsFromData_ = real; w.go(); if (w.sent.length !== 1 || w.get('Current Stage') !== 'INVITED') throw new Error('sent ' + w.sent.length); });
T('no earlier email: normal send still works', () => { const w = build(); const r = w.go(); if (w.sent.length !== 1 || r.recovered) throw new Error('sent ' + w.sent.length); });
T('not approved stays refused', () => { const w = build(); w.receipt(); w.set('Pre-Application Decision', 'PENDING'); refuses(w.go, /must be approved/); if (w.get('Current Stage') === 'INVITED') throw new Error('moved'); });
T('another reviewer stays refused', () => { const w = build(); w.receipt(); w.set('Assigned Reviewer', 'other@t.org'); refuses(w.go, /no longer assigned/); });
T('missing code stops recovery', () => { const w = build(); w.receipt(); w.set('Unique Code', ''); refuses(w.go, /record is incomplete/); if (w.get('Current Stage') === 'INVITED') throw new Error('moved'); });
