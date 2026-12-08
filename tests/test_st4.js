// ST-4 scheduled backups through a mock Drive. usage: node test_st4.js <project>
const { makeWorld, seed } = require('./harness');
const SRC = process.argv[2];
function build(copyRows) {
  const w = makeWorld(SRC), s = seed(w, { groupSize: 0, applicants: 5, results: 0, audit: 3, sims: 0 }), c = w.ctx;
  w.ss.getName = () => 'DDC'; Object.getPrototypeOf(s.L).getParent = function () { return w.ss; };
  let clock = 1000; const trashed = [];
  const mkFile = name => ({ id: 'f' + (++clock), name, trashed: false, created: new Date(clock * 1000), getId() { return this.id; }, getName() { return this.name; }, getDateCreated() { return this.created; }, getMimeType() { return this.mime || 'sheet'; }, isTrashed() { return this.trashed; }, setTrashed(v) { this.trashed = v; trashed.push(this.name); } });
  const folder = { id: 'FOLDER', items: [], gone: false, getId: () => 'FOLDER', isTrashed() { return this.gone; }, getFiles() { const live = this.items.filter(f => !f.trashed); let i = 0; return { hasNext: () => i < live.length, next: () => live[i++] }; } };
  const drive = { created: 0, failCopy: false, query: '', copiedForms: [Object.assign(mkFile('Copy of Form'), { created: new Date(Date.now() + 1000) })], formFail: false };
  w.ss.getFormUrl = () => 'url'; c.FormApp.openByUrl = () => ({ getId: () => 'FORM' }); c.MimeType = { GOOGLE_SHEETS: 'sheet', GOOGLE_FORMS: 'form' };
  c.DriveApp = {
    getFolderById: id => { if (id !== 'FOLDER') throw new Error('gone'); return folder; },
    createFolder: () => { drive.created++; folder.gone = false; return folder; },
    searchFiles: q => { drive.query = q; if (drive.formFail) throw new Error('search down'); const live = drive.copiedForms.filter(f => !f.trashed && q.includes("title = '" + f.name + "'")); let i = 0; return { hasNext: () => i < live.length, next: () => live[i++] }; },
    getFileById: id => id === 'FORM' ? { getName: () => drive.formName || 'Form' } : ({ makeCopy(name, f) { if (drive.failCopy) throw new Error('Drive down'); const file = mkFile(name); if (drive.badType) file.mime = 'other'; f.items.push(file); return file; } })
  };
  c.requireRole_ = () => ({ email: 'super@test.org' });
  return Object.assign(w, s, { c, folder, drive, trashed, actions: () => s.L.all().map(r => r.Action) });
}
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', e.message.slice(0, 170)); process.exitCode = 1; } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || 'differs'}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`); };
const refused = f => { let threw = false; try { f(); } catch (_) { threw = true; } if (!threw) throw new Error('not refused'); };
T('a backup is made in one folder and recorded', () => { const t = build(); const r = t.c.runScheduledBackup_(); eq(r.success, true); eq(t.folder.items.length, 1); eq(t.drive.created, 1); if (!t.actions().includes('SCHEDULED_BACKUP_CREATED')) throw new Error('no audit'); });
T('the folder is reused', () => { const t = build(); t.c.runScheduledBackup_(); t.c.runScheduledBackup_(); eq(t.drive.created, 1); });
T('a trashed folder is replaced', () => { const t = build(); t.c.runScheduledBackup_(); t.folder.gone = true; t.c.runScheduledBackup_(); eq(t.drive.created, 2); });
T('keeps the newest 14 and trashes only the oldest', () => { const t = build(); for (let i = 0; i < 16; i++) t.c.runScheduledBackup_(); const live = t.folder.items.filter(f => !f.trashed); eq(live.length, 14); eq(t.trashed.filter(n => n.includes('Scheduled')).length, 2); eq(t.folder.items[0].trashed && t.folder.items[1].trashed, true); eq(t.folder.items[15].trashed, false); });
T('other files in the folder are never touched', () => { const t = build(); t.folder.items.push({ getName: () => 'Copy of a form', getDateCreated: () => new Date(0), trashed: false, setTrashed() { throw new Error('touched'); } }); for (let i = 0; i < 16; i++) t.c.runScheduledBackup_(); });
T('a wrong file type fails, is recorded, and old backups stay', () => { const t = build(); for (let i = 0; i < 14; i++) t.c.runScheduledBackup_(); t.drive.badType = true; refused(() => t.c.runScheduledBackup_()); eq(t.trashed.filter(n => n.includes('Scheduled')).length, 0); if (!t.actions().includes('SCHEDULED_BACKUP_FAILED')) throw new Error('no failure audit'); });
T('the copied Form goes to Trash, nothing else', () => { const t = build(); t.drive.copiedForms.push(Object.assign({}, t.drive.copiedForms[0], { name: 'Copy of Other', trashed: false })); t.c.runScheduledBackup_(); eq(t.drive.copiedForms.map(f => f.trashed), [true, false]); if (!/mimeType = 'form'/.test(t.drive.query) || !/modifiedDate > /.test(t.drive.query)) throw new Error(t.drive.query); });
T('an older Form with the same name is left alone', () => { const t = build(); t.drive.copiedForms[0].created = new Date(0); t.c.runScheduledBackup_(); eq(t.drive.copiedForms[0].trashed, false); });
T('a Form name with a quote is escaped', () => { const t = build(); t.drive.formName = "Rob's Form"; t.c.runScheduledBackup_(); if (!/Copy of Rob.'s Form/.test(t.drive.query)) throw new Error(t.drive.query); });
T('a Form cleanup failure does not fail the backup and is noted', () => { const t = build(); t.drive.formFail = true; eq(t.c.runScheduledBackup_().success, true); if (!t.L.all().some(r => /could not be moved/.test(r.Details))) throw new Error('no note'); });
T('a Drive failure is recorded and still surfaces', () => { const t = build(); t.drive.failCopy = true; refused(() => t.c.runScheduledBackup_()); if (!t.actions().includes('SCHEDULED_BACKUP_FAILED')) throw new Error('no failure audit'); });
T('enable keeps exactly one trigger and is role protected', () => {
  const t = build(), made = []; const trig = { getHandlerFunction: () => 'runScheduledBackup_' }; const st = t.c.ScriptApp; st.__triggers.length = 0;
  st.newTrigger = h => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ inTimezone: () => ({ create() { made.push(h); st.__triggers.push({ getHandlerFunction: () => h }); } }) }) }) }) });
  t.c.enableScheduledBackups(); t.c.enableScheduledBackups(); eq(st.__triggers.filter(x => x.getHandlerFunction() === 'runScheduledBackup_').length, 1); t.c.disableScheduledBackups(); eq(st.__triggers.length, 0);
  t.c.requireRole_ = () => { throw new Error('You are not authorized.'); }; refused(() => t.c.enableScheduledBackups()); refused(() => t.c.disableScheduledBackups());
});
