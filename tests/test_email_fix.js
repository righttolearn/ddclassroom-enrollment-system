// The Reviewer/Admin welcome template is listed in Settings > Email Templates (editable like the other system templates).
// usage: node test_email_fix.js <project>
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 220)); } };
T('Settings > Email Templates lists the Reviewer/Admin welcome template as a system template', () => {
  const w = makeWorld(SRC), c = w.ctx; if (!w.sheets[w.K('SHEETS').EMAIL_TEMPLATES]) w.mk(w.K('SHEETS').EMAIL_TEMPLATES, ['Template ID', 'Template Name', 'Email Type', 'Subject', 'Body', 'Active', 'Created At', 'Updated At']); c.requireRole_ = () => ({ email: 'super@test.org', role: 'SUPER_ADMIN' });
  const t = c.getAdminEmailTemplatesData().templates.find(x => x.templateId === 'TPL-REVIEWER-WELCOME');
  if (!t) throw new Error('not listed'); if (!t.systemTemplate || t.active !== 'YES' || !t.subject || !t.body || !t.subjectDari || !t.bodyDari) throw new Error(JSON.stringify(t).slice(0, 200));
  return t.templateName;
});
