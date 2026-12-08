// Google Drive folders: Super Admin chooses a folder per kind of file; new files go there; "Organize files now"
// moves the system's existing files there. The system never shares files. usage: node test_drive_folders.js <project>
const fs = require('fs'), path = require('path');
const { makeWorld } = require('./harness');
const SRC = process.argv[2];
const T = (n, f) => { try { console.log('PASS', n, f() ?? ''); } catch (e) { console.log('FAIL', n, '->', String(e && e.message || e).slice(0, 220)); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a).slice(0, 300)}, expected ${JSON.stringify(b).slice(0, 300)}`); };
const ok = (v, m) => { if (!v) throw new Error(m); };
const ID = n => 'id' + String(n).padStart(28, '0');

// A small Google Drive: folders and files with one parent each.
function fakeDrive() {
  const folders = {}, files = {}, shared = [];
  const folder = (id, name, opts = {}) => (folders[id] = { id, name, open: opts.open !== false, trashed: false });
  const folderApi = f => ({ getId: () => f.id, getName: () => f.name, getUrl: () => 'https://drive.google.com/drive/folders/' + f.id, isTrashed: () => f.trashed,
    getFiles: () => { const l = Object.values(files).filter(x => x.parent === f.id && !x.trashed); let i = 0; return { hasNext: () => i < l.length, next: () => fileApi(l[i++]) }; },
    addEditor: e => shared.push(e), addViewer: e => shared.push(e) });
  const fileApi = x => ({ getId: () => x.id, getName: () => x.name, getUrl: () => 'https://drive.google.com/file/d/' + x.id, isTrashed: () => x.trashed, getMimeType: () => x.mime || 'application/vnd.google-apps.form',
    getDateCreated: () => new Date(x.created || 0), setTrashed: v => { x.trashed = v; },
    getParents: () => { const l = x.parent && folders[x.parent] ? [folders[x.parent]] : []; let i = 0; return { hasNext: () => i < l.length, next: () => folderApi(l[i++]) }; },
    moveTo: f => { if (!x.canMove) throw new Error('Access denied'); x.parent = f.getId(); return fileApi(x); },
    makeCopy: (name, f) => { const id = ID(Object.keys(files).length + 500); files[id] = { id, name, parent: f ? f.getId() : 'ROOT', canMove: true, mime: x.mime }; return fileApi(files[id]); },
    addEditor: e => shared.push(e), addViewer: e => shared.push(e) });
  const DriveApp = {
    getFolderById: id => { const f = folders[id]; if (!f || !f.open) throw new Error('No item with the given ID could be found'); return folderApi(f); },
    getFileById: id => { const x = files[id]; if (!x || x.noAccess) throw new Error('No item with the given ID could be found'); return fileApi(x); },
    createFolder: name => folderApi(folder(ID(900 + Object.keys(folders).length), name)),
    searchFiles: q => { const m = q.match(/title contains '([^']+)'/), t = q.match(/title = '([^']+)'/);
      const l = Object.values(files).filter(x => !x.trashed && (m ? x.name.includes(m[1].replace(/\\'/g, "'")) : t ? x.name === t[1].replace(/\\'/g, "'") : false)); let i = 0;
      return { hasNext: () => i < l.length, next: () => fileApi(l[i++]) }; }
  };
  return { DriveApp, folders, files, shared, folder, file: (id, name, o = {}) => (files[id] = Object.assign({ id, name, parent: 'ROOT', canMove: true }, o)) };
}
function world() {
  const w = makeWorld(SRC), c = w.ctx, d = fakeDrive(), settings = {}, props = c.PropertiesService.getScriptProperties();
  c.DriveApp = d.DriveApp; c.requireRole_ = () => ({ email: 'super@test.org', role: 'SUPER_ADMIN' });
  c.getSetting_ = k => settings[k] || ''; c.setSettingValue_ = (k, v) => { settings[k] = v; };
  w.mk(w.K('SHEETS').AUDIT_LOG, ['Audit ID', 'Applicant ID', 'User Email', 'Action', 'Previous Value', 'New Value', 'Details', 'Timestamp']);
  const audit = []; c.appendAuditLog_ =(s, id, who, action, before, after, details) => audit.push({ action, after, details });
  const ss = c.SpreadsheetApp.getActiveSpreadsheet(); ss.getName = () => 'DDC Admissions'; ss.getId = () => 'SHEET';
  d.file('SHEET', 'DDC Admissions', { mime: 'application/vnd.google-apps.spreadsheet' });
  ['QUIZ', 'TPL', 'BAK', 'FRM'].forEach(k => d.folder(ID(k.length * 7 + k.charCodeAt(0)), k));
  const link = k => 'https://drive.google.com/drive/folders/' + ID(k.length * 7 + k.charCodeAt(0)) + '?usp=sharing';
  return { w, c, d, settings, props, audit, ss, link, idOf: k => ID(k.length * 7 + k.charCodeAt(0)) };
}
const saveAll = t => t.c.saveDriveFolderSettings({ QUIZZES: t.link('QUIZ'), TEMPLATES: t.link('TPL'), BACKUPS: t.link('BAK'), FORMS: t.link('FRM') });

T('a Super Admin saves the four folders from their Drive links; the names are shown back', () => {
  const t = world(), r = saveAll(t);
  eq(r.folders.map(f => [f.key, f.name, f.error]), [['QUIZZES', 'QUIZ', ''], ['TEMPLATES', 'TPL', ''], ['BACKUPS', 'BAK', ''], ['FORMS', 'FRM', '']], 'folders');
  ok(t.audit.some(a => a.action === 'DRIVE_FOLDERS_SAVED'), 'History');
});
T('a link the system cannot open is refused and nothing is saved', () => {
  const t = world(); t.d.folders[t.idOf('TPL')].open = false;
  let msg = ''; try { saveAll(t); } catch (e) { msg = e.message; }
  ok(/cannot open/i.test(msg), msg); eq(Object.keys(t.settings).length, 0, 'saved');
});
T('a link that is not a Drive folder link is refused', () => {
  const t = world(); let msg = ''; try { t.c.saveDriveFolderSettings({ QUIZZES: 'hello' }); } catch (e) { msg = e.message; } ok(/folder link/i.test(msg), msg);
});
T('only a Super Admin can see or change the folders', () => {
  const t = world(); t.c.requireRole_ = role => { if (role === 'SUPER_ADMIN') throw new Error('You are not authorized.'); return { email: 'a@t.org', role: 'ADMIN' }; };
  [() => t.c.getDriveFolderSettings(), () => saveAll(t), () => t.c.organizeSystemDriveFiles()].forEach(f => { let m = ''; try { f(); } catch (e) { m = e.message; } ok(/not authorized/i.test(m), m); });
});
T('a file copied by the system (quiz, backup) is created inside the chosen folder', () => {
  const t = world(); saveAll(t); t.d.file(ID(110), 'Quiz template');
  const copy = t.c.copyIntoSystemFolder_(ID(110), 'Quiz G1', 'QUIZZES');
  eq(t.d.files[copy.getId()].parent, t.idOf('QUIZ'), 'quiz folder');
  const backup = t.c.copyIntoSystemFolder_('SHEET', 'DDC Admissions - Manual Backup 1', 'BACKUPS'); eq(t.d.files[backup.getId()].parent, t.idOf('BAK'), 'backup folder');
});
T('with no folder chosen, copies are made as before (My Drive)', () => {
  const t = world(); t.d.file(ID(110), 'Quiz template'); eq(t.d.files[t.c.copyIntoSystemFolder_(ID(110), 'Q', 'QUIZZES').getId()].parent, 'ROOT', 'parent');
});
T('a file the system creates (a new quiz or the Code of Conduct Form) is moved into its folder; a failure never stops the work', () => {
  const t = world(); saveAll(t); t.d.file(ID(111), 'Code of Conduct'); t.c.placeInSystemFolder_(ID(111), 'FORMS'); eq(t.d.files[ID(111)].parent, t.idOf('FRM'), 'forms folder');
  t.d.file(ID(108), 'x', { canMove: false }); t.c.placeInSystemFolder_(ID(108), 'FORMS'); eq(t.d.files[ID(108)].parent, 'ROOT', 'left in place');
});
T('scheduled backups use the chosen Backups folder', () => {
  const t = world(); saveAll(t); eq(t.c.getScheduledBackupFolder_(t.ss).getId(), t.idOf('BAK'), 'folder');
});
T('quiz creation, the Code of Conduct Form and all three backups use the folders', () => {
  const src = f => fs.readFileSync(path.join(SRC, f), 'utf8');
  ok(/copyIntoSystemFolder_\(templateId, title, "QUIZZES"\)/.test(src('20_EntryExam.gs')) && /placeInSystemFolder_\(form\.getId\(\), "QUIZZES"\)/.test(src('20_EntryExam.gs')), 'quiz');
  ok(/placeInSystemFolder_\(form\.getId\(\), "FORMS"\)/.test(src('41_CodeOfConduct.gs')), 'Code of Conduct Form');
  ok((src('09_Settings_FieldMap.gs').match(/copyIntoSystemFolder_\(ss\.getId\(\), `[^`]*`, "BACKUPS"\)/g) || []).length === 2, 'manual and pre-reset backups');
});
T('Organize moves quizzes, templates, the Code of Conduct Form, backups and their copied Forms into their folders, and reports the rest', () => {
  const t = world(); saveAll(t); const SH = t.w.K('SHEETS');
  const G = t.w.mk(SH.EXAM_GROUPS, ['Exam Group ID', 'Group Name', 'Quiz Form ID', 'Quiz Template ID']); G.rows.push(['EG-1', 'G1', ID(101), ID(102)], ['EG-2', 'G2', ID(109), '']);
  const X = t.w.mk(SH.ENTRY_EXAM_TEMPLATES, ['Template ID', 'Form ID']); X.rows.push(['ET-1', 'https://docs.google.com/forms/d/' + ID(77) + '/edit'], ['ET-2', ID(102)]);
  t.d.file(ID(101), 'DD Classroom Entry Exam 2027 - G1'); t.d.file(ID(102), 'Template 1'); t.d.file(ID(77), 'Template 2', { parent: t.idOf('TPL') });
  t.d.file(ID(103), 'DD Classroom Code of Conduct Acceptance'); t.props.setProperty(t.w.K('COC_FORM_PROPERTY'), ID(103));
  t.d.file(ID(104), 'DDC Admissions - Manual Backup 20261101'); t.d.file(ID(105), 'DDC Admissions - Pre Cleanup Backup 20261102'); t.d.file(ID(106), 'DDC Admissions - Scheduled Backup 20261103', { parent: ID(999) });
  t.d.file(ID(107), 'DDC Admissions - Manual Backup old', { trashed: true }); t.d.file(ID(108), 'DDC Admissions - Manual Backup 2', { canMove: false });
  const r = t.c.organizeSystemDriveFiles(); if (process.env.DBG) console.log(JSON.stringify(r).slice(0, 900));
  eq([ID(101), ID(102), ID(103), ID(104), ID(105), ID(106)].map(id => t.d.files[id].parent), [t.idOf('QUIZ'), t.idOf('TPL'), t.idOf('FRM'), t.idOf('BAK'), t.idOf('BAK'), t.idOf('BAK')], 'moved');
  eq(r.summary, { moved: 6, already: 1, noAccess: 2, skipped: 0 }, 'summary');
  ok(r.items.some(i => i.result === 'no access' && i.name === 'DDC Admissions - Manual Backup 2'), 'locked file reported');
  eq(t.d.files[ID(107)].parent, 'ROOT', 'trashed file untouched'); eq(t.d.shared.length, 0, 'nothing shared');
  ok(t.audit.some(a => a.action === 'DRIVE_FILES_ORGANIZED'), 'History');
});
T('Organize with no folder chosen explains what to do', () => {
  const t = world(); let m = ''; try { t.c.organizeSystemDriveFiles(); } catch (e) { m = e.message; } ok(/choose/i.test(m), m);
});
T('the Settings page has the Drive folders card on the System tab', () => {
  const html = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
  ok(/data-settings-tab="system"[^>]*>\s*<div class="section-heading-row"><div><h3>Google Drive Folders<\/h3>/.test(html), 'card');
  ['QUIZZES', 'TEMPLATES', 'BACKUPS', 'FORMS'].forEach(k => ok(html.includes('id="driveFolder' + k + '"'), k));
  ok(/function renderSettingsPage\(\)[\s\S]{0,400}loadDriveFolders\(\);/.test(html), 'loaded with Settings');
});
