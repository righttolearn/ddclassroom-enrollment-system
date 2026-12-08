// Read-only inventory of an Apps Script project for modularization.
// usage: node --expose-internals modular_inventory.js <project> [out.json]
// Loads the .gs files in FILE_ORDER.txt order (or Code.gs, SelectionRecovery.gs) and reports:
// top-level functions, constants, other top-level statements, load-time dependencies, triggers, public API.
const fs = require('fs'), path = require('path');
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const walk = require('internal/deps/acorn/acorn-walk/dist/walk');
const SRC = process.argv[2], OUT = process.argv[3];

function projectFiles(dir) {
  const order = path.join(dir, 'FILE_ORDER.txt');
  return fs.existsSync(order) ? fs.readFileSync(order, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#')) : ['Code.gs', 'SelectionRecovery.gs'];
}

function inventory(dir) {
  const files = projectFiles(dir), decl = {}, statements = [], problems = [];
  const parsed = files.map((file, fileIndex) => {
    const src = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n');
    const ast = acorn.parse(src, { ecmaVersion: 'latest', locations: true });
    return { file, fileIndex, src, ast };
  });
  // Pass 1: declarations.
  for (const p of parsed) for (const n of p.ast.body) {
    const add = (name, kind) => {
      if (decl[name]) problems.push(`DUPLICATE ${name}: ${decl[name].file}:${decl[name].line} and ${p.file}:${n.loc.start.line}`);
      decl[name] = { name, kind, file: p.file, fileIndex: p.fileIndex, line: n.loc.start.line, endLine: n.loc.end.line };
    };
    if (n.type === 'FunctionDeclaration') add(n.id.name, 'function');
    else if (n.type === 'VariableDeclaration') n.declarations.forEach(d => d.id.type === 'Identifier' ? add(d.id.name, n.kind) : problems.push(`PATTERN declaration at ${p.file}:${n.loc.start.line}`));
    else if (n.type === 'ClassDeclaration') add(n.id.name, 'class');
    else statements.push({ file: p.file, line: n.loc.start.line, type: n.type });
  }
  // Pass 2: load-time references (code that runs when the file is evaluated, not inside function bodies).
  const loadDeps = [];
  for (const p of parsed) for (const n of p.ast.body) {
    if (n.type === 'FunctionDeclaration') continue;
    const used = new Set();
    walk.recursive(n, null, {
      Function() {}, // function bodies run later
      Identifier(id) { if (decl[id.name]) used.add(id.name); }
    }, walk.base);
    const own = n.type === 'VariableDeclaration' ? n.declarations.map(d => d.id.name) : [];
    for (const name of used) {
      if (own.includes(name)) continue;
      const d = decl[name], line = n.loc.start.line;
      const later = d.fileIndex > p.fileIndex || (d.fileIndex === p.fileIndex && d.kind !== 'function' && d.line > line);
      const crossFileFunction = d.kind === 'function' && d.fileIndex !== p.fileIndex; // hoisting is per file
      loadDeps.push({ at: `${p.file}:${line}`, uses: name, declaredIn: `${d.file}:${d.line}`, kind: d.kind });
      if (later || crossFileFunction) problems.push(`LOAD ORDER ${p.file}:${line} uses ${name} (${d.kind}) from ${d.file}:${d.line} at load time`);
    }
  }
  // Calls between top-level functions.
  const calls = {};
  for (const p of parsed) for (const n of p.ast.body) if (n.type === 'FunctionDeclaration') {
    const set = new Set();
    walk.simple(n.body, { Identifier(id) { if (decl[id.name] && id.name !== n.id.name) set.add(id.name); } });
    calls[n.id.name] = [...set];
  }
  // Triggers and entry points.
  const all = parsed.map(p => p.src).join('\n');
  const constValue = name => { const m = all.match(new RegExp(`const ${name}\\s*=\\s*"([^"]+)"`)); return m ? m[1] : null; };
  const handlers = new Set();
  for (const m of all.matchAll(/newTrigger\(\s*("([^"]+)"|([A-Z_][A-Z0-9_]*))/g)) handlers.add(m[2] || constValue(m[3]) || m[3]);
  const html = ['Index.html', 'Reviewer.html'].filter(f => fs.existsSync(path.join(dir, f))).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const functions = Object.values(decl).filter(d => d.kind === 'function');
  const publicApi = functions.filter(d => !d.name.endsWith('_')).map(d => d.name);
  const fromUi = publicApi.filter(n => new RegExp(`\\b${n}\\s*\\(`).test(html) || new RegExp(`\\.${n}\\b`).test(html));
  return {
    files: parsed.map(p => ({ file: p.file, lines: p.src.split('\n').length, topLevel: p.ast.body.length })),
    counts: { functions: functions.length, public: publicApi.length, calledFromUi: fromUi.length, constants: Object.values(decl).filter(d => d.kind !== 'function').length, otherTopLevel: statements.length },
    entryPoints: ['doGet', 'doPost', 'onOpen', 'onEdit', 'onInstall'].filter(n => decl[n]),
    triggerHandlers: [...handlers].map(h => ({ handler: h, defined: Boolean(decl[h]) })),
    manualTriggers: ['onPreApplicationSubmit'].filter(n => decl[n]),
    publicNotFromUi: publicApi.filter(n => !fromUi.includes(n)),
    constants: Object.values(decl).filter(d => d.kind !== 'function').map(d => `${d.kind} ${d.name} ${d.file}:${d.line}`),
    otherTopLevel: statements,
    loadDeps, problems, decl, calls
  };
}

module.exports = { inventory, projectFiles };
if (require.main === module) {
  const r = inventory(SRC);
  console.log('files', JSON.stringify(r.files));
  console.log('counts', JSON.stringify(r.counts));
  console.log('entry points', r.entryPoints.join(', '), '| trigger handlers', JSON.stringify(r.triggerHandlers), '| manual', r.manualTriggers.join(', '));
  console.log('load-time dependencies', r.loadDeps.length, '| other top-level statements', JSON.stringify(r.otherTopLevel));
  console.log('problems', r.problems.length ? '\n  ' + r.problems.join('\n  ') : 0);
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(r, null, 1));
}
