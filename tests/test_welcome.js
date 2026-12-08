// Reviewer welcome email: queued once when a new active Reviewer is created, sent by the existing queue worker through
// the Email Log, paused with Email Delivery / Maintenance, never duplicated. usage: node test_welcome.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 400)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
const LOG_H = ['Email ID', 'Applicant ID', 'Email Type', 'Template ID', 'Recipient Email', 'Subject', 'Status', 'Sent At', 'Sent By', 'Error Message', 'Delivery Key', 'Delivery Hash'];
const NEW = 'new.reviewer@test.org';

function world(settings = {}) {
  const w = makeWorld(SRC), c = w.ctx, s = seed(w, { groupSize: 0, applicants: 2, results: 0, audit: 2, sims: 0 });
  const S = Object.assign({}, settings); c.getSettingsMap_ = () => S; c.setSettingValues_ = o => Object.assign(S, o);
  const U = w.ss.getSheetByName('Users'); U.add({ 'User Email': 'super@test.org', 'Full Name': 'Super', Role: 'SUPER_ADMIN', Active: 'YES' });
  ['Created At', 'Updated At'].forEach(h => { if (U.h(h) < 0) U.rows[0].push(h); });
  const sent = []; c.GmailApp = { sendEmail: (...a) => { if (c.__gmailFail) throw new Error(c.__gmailFail); sent.push(a); } };
  c.ensureUsersRoleValidation_ = () => {};
  w.mk('Email Log', LOG_H); w.mk('Email Templates', ['Template ID', 'Template Name', 'Email Type', 'Subject', 'Body', 'Subject Dari', 'Body Dari', 'Active', 'Created At', 'Updated At']);
  const q = () => { const sh = w.ss.getSheetByName('Email Queue'); return sh ? sh.all().filter(r => r['Email Type'] === 'REVIEWER_WELCOME') : []; };
  const run = () => { c.__user = 'super@test.org'; return c.processEmailQueueWorker_(); };
  return { w, c, s, S, U, sent, q, run };
}
const as = (t, u, f) => { t.c.__user = u; t.w.reset(); try { f(); return ''; } catch (e) { return e.message; } };
const createSys = (t, extra = {}) => as(t, 'super@test.org', () => t.c.saveSystemUser(Object.assign({ email: NEW, fullName: 'Nadia Karimi', role: 'REVIEWER', active: 'YES' }, extra)));
const createRev = (t, extra = {}) => as(t, 'admin@test.org', () => t.c.saveReviewerUser(Object.assign({ email: NEW, fullName: 'Nadia Karimi', active: 'YES' }, extra)));

T('Super Admin creates a Reviewer: one welcome is queued, nothing is sent yet', () => {
  const t = world(); const m = createSys(t); if (m) throw new Error(m);
  const q = t.q(); eq(q.length, 1, 'queued'); eq(q[0]['Applicant ID'], NEW, 'recipient'); eq(q[0].Status, 'QUEUED', 'status'); eq(t.sent.length, 0, 'sent');
});
T('Admin adds a Reviewer from the Overview: one welcome is queued', () => {
  const t = world(); const m = createRev(t); if (m) throw new Error(m); eq(t.q().length, 1, 'queued');
});
T('the queue worker sends it once: name, role, darakhtdanesh.org/enrollment link and sign-in steps, no password and no applicant data', () => {
  const t = world(); createSys(t); t.run();
  eq(t.sent.length, 1, 'sent'); const [to, subject, plain, opts] = t.sent[0];
  eq(to, NEW, 'to'); const all = subject + '\n' + plain + '\n' + opts.htmlBody;
  ['Nadia Karimi', 'Reviewer', 'https://darakhtdanesh.org/enrollment', 'sign in', NEW].forEach(x => { if (!all.toLowerCase().includes(x.toLowerCase())) throw new Error('missing ' + x); });
  if (/\/dev\b/.test(all)) throw new Error('uses /dev'); if (/password\s*[:=]|temporary password|DD27-|applicant id|unique code/i.test(all)) throw new Error('sensitive text');
  eq(t.q()[0].Status, 'SENT', 'queue'); const log = t.w.ss.getSheetByName('Email Log').all(); eq(log.length, 1, 'email log rows'); eq(log[0].Status, 'SUCCESS', 'log status');
  if (!t.s.L.all().some(r => r.Action === 'REVIEWER_WELCOME_SENT')) throw new Error('no history row');
});
T('retrying the create, editing the reviewer, or saving again never queues a second welcome', () => {
  const t = world(); createSys(t); createSys(t); createSys(t, { fullName: 'Nadia K.' }); createRev(t); createRev(t, { active: 'NO' }); createRev(t, { active: 'YES' });
  eq(t.q().length, 1, 'queued');
});
T('a second queue item for the same reviewer is not sent again (delivery receipt)', () => {
  const t = world(); createSys(t); t.run(); const sh = t.w.ss.getSheetByName('Email Queue');
  t.c.appendEmailQueueRecords_(sh, [{ 'Queue ID': 'EQ-dup', 'Applicant ID': NEW, 'Email Type': 'REVIEWER_WELCOME', Status: 'QUEUED', Attempts: 0 }]); t.run();
  eq(t.sent.length, 1, 'sent');
});
T('no welcome for Super Admins or inactive users', () => {
  const t = world(); createSys(t, { email: 'x@test.org', role: 'SUPER_ADMIN' }); createSys(t, { email: 'y@test.org', active: 'NO' }); createSys(t, { email: 'w@test.org', role: 'ADMIN', active: 'NO' }); createRev(t, { email: 'z@test.org', active: 'NO' });
  eq(t.q().length, 0, 'queued');
});
T('Super Admin creates an Admin: one welcome, sent once, says Admin, darakhtdanesh.org/enrollment link, no sensitive text', () => {
  const t = world(); createSys(t, { role: 'ADMIN' }); createSys(t, { role: 'ADMIN' }); eq(t.q().length, 1, 'queued'); t.run(); t.run();
  eq(t.sent.length, 1, 'sent'); const [to, subject, plain, opts] = t.sent[0]; eq(to, NEW, 'to'); const all = subject + '\n' + plain + '\n' + opts.htmlBody;
  if (!/\bAdmin\b/.test(all) || /\bReviewer\b/.test(plain)) throw new Error('role text wrong'); if (!all.includes('https://darakhtdanesh.org/enrollment') || /\/dev\b/.test(all)) throw new Error('link');
  if (/password\s*[:=]|temporary password|DD27-|applicant id|unique code/i.test(all)) throw new Error('sensitive text');
});
T('an Admin welcome waits while email is paused, and is skipped if the account is deactivated first', () => {
  const t = world({ EMAIL_DELIVERY: 'PAUSED' }); createSys(t, { role: 'ADMIN' }); t.run(); eq(t.sent.length, 0, 'sent while paused'); eq(t.q()[0].Status, 'QUEUED', 'status');
  createSys(t, { role: 'ADMIN', active: 'NO' }); t.S.EMAIL_DELIVERY = 'ON'; t.run(); eq(t.sent.length, 0, 'sent'); eq(t.q()[0].Status, 'SKIPPED', 'skipped');
});
T('an Admin cannot create an Admin, so no welcome is queued that way', () => {
  const t = world(); as(t, 'admin@test.org', () => t.c.saveSystemUser({ email: NEW, fullName: 'N', role: 'ADMIN', active: 'YES' })); eq(t.q().length, 0, 'queued');
});
T('Email Delivery paused: the welcome stays queued, then sends once when delivery is back on', () => {
  const t = world({ EMAIL_DELIVERY: 'PAUSED' }); createSys(t); t.run(); eq(t.sent.length, 0, 'sent while paused'); eq(t.q()[0].Status, 'QUEUED', 'status');
  t.S.EMAIL_DELIVERY = 'ON'; t.run(); eq(t.sent.length, 1, 'sent after resume');
});
T('Maintenance on: Admins cannot create reviewers; a Super Admin can, and the welcome waits', () => {
  const t = world({ MAINTENANCE_MODE: 'ON' }); if (!/maintenance/i.test(createRev(t))) throw new Error('admin not blocked'); eq(t.q().length, 0, 'queued by admin');
  createSys(t); eq(t.q().length, 1, 'queued'); t.run(); eq(t.sent.length, 0, 'sent');
});
T('a stranger and a Reviewer cannot create reviewers or queue a welcome', () => {
  ['stranger@test.org', 'rev@test.org'].forEach(u => { const t = world(); as(t, u, () => t.c.saveSystemUser({ email: NEW, fullName: 'N', role: 'REVIEWER', active: 'YES' })); as(t, u, () => t.c.saveReviewerUser({ email: NEW, fullName: 'N', active: 'YES' })); eq(t.q().length, 0, u); });
});
T('reviewer deactivated before sending: the welcome is skipped, not sent', () => {
  const t = world(); createSys(t); createSys(t, { active: 'NO' }); t.run(); eq(t.sent.length, 0, 'sent'); eq(t.q()[0].Status, 'SKIPPED', 'status');
});
T('the user row could not be saved after queuing: the welcome is skipped, and the retried create queues and sends one', () => {
  const t = world(); const real = t.c.appendRecordByHeaders_; let fail = true;
  t.c.appendRecordByHeaders_ = (sh, rec) => { if (fail && rec['User Email'] === NEW) { fail = false; throw new Error('SIMULATED'); } return real(sh, rec); };
  if (!createSys(t)) throw new Error('first create did not fail'); t.run(); eq(t.sent.length, 0, 'sent for missing user');
  createSys(t); t.run(); eq(t.sent.length, 1, 'sent after retry'); eq(t.q().filter(r => r.Status === 'SENT').length, 1, 'sent rows');
});
T('a send error is not retried automatically, so it cannot duplicate', () => {
  const t = world(); createSys(t); t.c.__gmailFail = 'Service invoked too many times'; t.run(); t.c.__gmailFail = ''; t.run(); t.run();
  eq(t.sent.length, 0, 'sent'); eq(t.q()[0].Status, 'FAILED', 'status');
});

// Bilingual welcome (2026-11-08): Dari defaults, backfill of blank Dari fields, Super Admin edits in both languages.
const EN_SUBJECT = 'Welcome to DD Classroom Admissions', EN_BODY_HASH = 'd70b5fac6863be75';
const enHash = s => require('crypto').createHash('sha256').update(s).digest('hex').slice(0, 16);
const DARI = /[؀-ۿ]/;
const welcomeRow = t => t.w.ss.getSheetByName('Email Templates').all().find(r => r['Template ID'] === 'TPL-REVIEWER-WELCOME');
const addWelcomeRow = (t, extra = {}) => { const d = t.c.getSystemEmailTemplateDefinitions_()['TPL-REVIEWER-WELCOME'];
  t.w.ss.getSheetByName('Email Templates').add(Object.assign({ 'Template ID': d.templateId, 'Template Name': d.templateName, 'Email Type': d.emailType, Subject: d.subject, Body: d.body, 'Subject Dari': '', 'Body Dari': '', Active: 'YES', 'Created At': new Date(0), 'Updated At': new Date(0) }, extra)); };
const openTemplates = t => { t.c.__user = 'super@test.org'; t.w.reset(); return t.c.getAdminEmailTemplatesData(); };
const checkDariRender = (role, other) => {
  const t = world(); createSys(t, { role: role.toUpperCase() }); t.run(); eq(t.sent.length, 1, 'sent'); const [, subject, plain, opts] = t.sent[0];
  if (!subject.startsWith(EN_SUBJECT + ' | ') || !DARI.test(subject.split(' | ')[1] || '')) throw new Error('subject not English | Dari: ' + subject);
  const dari = (opts.htmlBody.split('dir="rtl"')[1] || ''); if (!dari) throw new Error('no right-to-left Dari section');
  ['Nadia Karimi', role, NEW, 'https://darakhtdanesh.org/enrollment'].forEach(x => { if (!dari.includes(x)) throw new Error('Dari section missing ' + x); });
  if (dari.includes('{{')) throw new Error('unrendered placeholder'); if (new RegExp('\b' + other + '\b').test(plain)) throw new Error('mentions ' + other);
  if (/\/dev\b/.test(plain + opts.htmlBody)) throw new Error('uses /dev');
};
T('welcome template has Dari defaults with all four placeholders; English text unchanged', () => {
  const t = world(), d = t.c.getSystemEmailTemplateDefinitions_()['TPL-REVIEWER-WELCOME'];
  eq(d.subject, EN_SUBJECT, 'English subject'); eq(enHash(d.body), EN_BODY_HASH, 'English body hash');
  if (!DARI.test(d.subjectDari) || !DARI.test(d.bodyDari)) throw new Error('Dari subject/body empty');
  ['{{name}}', '{{role}}', '{{dashboardLink}}', '{{email}}'].forEach(p => { if (!d.bodyDari.includes(p)) throw new Error('Dari body missing ' + p); });
  eq(t.c.extractTemplateVariables_(d.subjectDari + d.bodyDari).filter(v => !d.variables.includes(v)).length, 0, 'unknown variables');
});
T('Reviewer welcome renders English | Dari with name, role, email and /exec link in both', () => checkDariRender('Reviewer', 'Admin'));
T('Admin welcome renders English | Dari with name, role, email and /exec link in both', () => checkDariRender('Admin', 'Reviewer'));
T('an existing welcome row with blank Dari gets the defaults when Super Admin opens Email Templates', () => {
  const t = world(); addWelcomeRow(t); openTemplates(t); const r = welcomeRow(t), d = t.c.getSystemEmailTemplateDefinitions_()['TPL-REVIEWER-WELCOME'];
  eq(r['Subject Dari'], d.subjectDari, 'Dari subject'); eq(r['Body Dari'], d.bodyDari, 'Dari body'); eq(r.Subject, d.subject, 'English subject kept');
  createSys(t); t.run(); if (!t.sent[0][1].includes(' | ')) throw new Error('send still English-only');
});
T('backfill never overwrites customised content (custom English kept; custom Dari kept)', () => {
  const t = world(); addWelcomeRow(t, { Subject: 'Custom welcome', 'Subject Dari': 'خوش آمدید سفارشی', 'Body Dari': '<p>متن سفارشی {{name}}</p>' }); openTemplates(t);
  const r = welcomeRow(t); eq(r.Subject, 'Custom welcome', 'English'); eq(r['Subject Dari'], 'خوش آمدید سفارشی', 'Dari subject'); eq(r['Body Dari'], '<p>متن سفارشی {{name}}</p>', 'Dari body');
  const t2 = world(); addWelcomeRow(t2, { Subject: 'Custom welcome' }); openTemplates(t2); const r2 = welcomeRow(t2);
  eq(r2.Subject, 'Custom welcome', 'custom English kept'); if (!DARI.test(r2['Subject Dari']) || !DARI.test(r2['Body Dari'])) throw new Error('blank Dari not filled');
});
T('Super Admin opens, edits both languages and saves the welcome template; the next welcome uses the edits', () => {
  const t = world(); addWelcomeRow(t); const tpl = openTemplates(t).templates.find(x => x.templateId === 'TPL-REVIEWER-WELCOME');
  t.c.__user = 'super@test.org'; t.w.reset(); t.c.saveManagedEmailTemplate(tpl); // unchanged save from the editor works
  const edited = Object.assign({}, tpl, { subject: 'Welcome aboard', subjectDari: 'خوش آمدید', bodyDari: tpl.bodyDari.replace('{{name}}', '{{name}} عزیز') });
  t.w.reset(); t.c.saveManagedEmailTemplate(edited); const r = welcomeRow(t); eq(r.Subject, 'Welcome aboard', 'English'); eq(r['Subject Dari'], 'خوش آمدید', 'Dari');
  createSys(t); t.run(); eq(t.sent[0][1], 'Welcome aboard | خوش آمدید', 'subject'); if (!t.sent[0][3].htmlBody.includes('Nadia Karimi عزیز')) throw new Error('Dari body edit not used');
  if (!/Unsupported variable/.test(as(t, 'super@test.org', () => t.c.saveManagedEmailTemplate(Object.assign({}, edited, { bodyDari: edited.bodyDari + '{{password}}' }))))) throw new Error('unknown placeholder accepted');
  if (!as(t, 'admin@test.org', () => t.c.saveManagedEmailTemplate(edited))) throw new Error('Admin could save');
});
