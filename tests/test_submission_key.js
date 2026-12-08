// Duplicate detection through the real function. usage: node test_submission_key.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
const crypto = require('crypto');
function build() { const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 1, results: 0, audit: 1, sims: 0 }), c = w.ctx, SH = w.K('SHEETS');
  ['Source Row', 'Submitted At', 'Applied Grade', 'Intake ID', 'Response Key', 'Admissions Cycle', 'Source ID', 'Form Response ID'].forEach(n => { if (s.A.h(n) < 0) s.A.rows[0].push(n); });
  const set = (k, v) => { s.A.rows[1][s.A.h(k)] = v; };
  set('Source Row', 18); set('Submitted At', new Date('2026-01-01T00:00:00Z')); set('Applied Grade', 'Grade 7');
  const R = w.mk(SH.RESPONSES, ['Timestamp', 'Name', 'Grade']);
  R.rows.push([new Date('2026-10-01T00:00:00Z'), 'Real', 'Grade 7']);
  c.Utilities.computeDigest = (a, t) => [...crypto.createHash('sha256').update(String(t)).digest()]; c.Utilities.base64EncodeWebSafe = b => Buffer.from(b).toString('base64url'); c.Utilities.DigestAlgorithm = { SHA_256: 'x' };
  c.getFormFieldMap_ = () => []; c.validateFormFieldMap_ = () => []; c.getMappedFormValue_ = (h, row) => row[0]; c.toTimestamp_ = v => +new Date(v); c.generateApplicantId_ = () => 'DD27-90001';
  c.getAdmissionsConfiguration_ = () => ({ cycleId: 'ADM' }); c.findOpenIntakeIdForGrade_ = () => 'INT-00001'; c.ensureHeadersOnSheet_ = () => {};
  c.buildApplicantRowFromResponse_ = (h, rh, rv, row, id) => { const out = new Array(h.headers.length).fill(''); out[h.map['Applicant ID']] = id; out[h.map['Source Row']] = row; out[h.map['Applied Grade']] = 'Grade 7'; out[h.map['Submitted At']] = rv[0]; return out; };
  const ss = c.SpreadsheetApp.getActiveSpreadsheet();
  const go = row => c.createApplicantFromResponseRow_(ss, ss.getSheetByName(SH.RESPONSES), row);
  return { s, R, go, set, actions: () => s.L.all().map(r => r.Action), rows: () => s.A.rows.length - 1 }; }
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 140)); } };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: got ${a}, expected ${b}`); };
T('a new response on a used row number becomes a new applicant', () => { const t = build(); eq(t.go(2) && t.rows(), 2, 'rows'); });
T('a reused row number is audited', () => { const t = build(); t.set('Source Row', 2); eq(t.go(2), 'DD27-90001', 'id'); eq(t.rows(), 2, 'rows'); if (!t.actions().includes('SUBMISSION_ROW_REUSED')) throw new Error('audit'); });
T('the same response twice makes one applicant, and the skip is audited', () => { const t = build(); t.go(2); eq(t.go(2), '', 'skip'); eq(t.rows(), 2, 'rows'); if (!t.actions().includes('SUBMISSION_SKIPPED_DUPLICATE')) throw new Error('audit'); });
T('an older applicant with no key is still recognised by row and time', () => { const t = build(); t.set('Source Row', 2); t.set('Submitted At', new Date('2026-10-01T00:00:00Z')); eq(t.go(2), '', 'skip'); eq(t.rows(), 1, 'rows'); });
T('the stamp and key are saved', () => { const t = build(); t.go(2); const row = t.s.A.rows[2]; eq(row[t.s.A.h('Intake ID')], 'INT-00001', 'intake'); if (!row[t.s.A.h('Response Key')]) throw new Error('key'); });
