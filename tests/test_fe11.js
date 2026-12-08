// CSV formula guard through the real function. usage: node test_fe11.js <project>
const { makeWorld } = require('./harness');
const c = makeWorld(process.argv[2]).ctx;
const T = (n, got, want) => console.log(got === want ? 'PASS' : 'FAIL', n, got === want ? '' : `-> got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
for (const [n, v] of [['equals', '=HYPERLINK("x")'], ['plus', '+1+1'], ['minus', '-1+1'], ['at', '@SUM(1)']]) T(n + ' is guarded', c.csvEscape_(v).replace(/^"/, '').startsWith("'" + v[0]), true);
T('leading space does not hide a formula', c.csvEscape_(' =1+1'), "' =1+1");
T('a tab start is guarded', c.csvEscape_('\tx'), "'\tx");
T('a quoted formula is still valid CSV', c.csvEscape_('=A,"B"'), `"'=A,""B"""`);
T('a normal name is unchanged', c.csvEscape_('Ariana Ahmadi'), 'Ariana Ahmadi');
T('a plus-sign email alias is unchanged', c.csvEscape_('student.test+ddtest1@example.org'), 'student.test+ddtest1@example.org');
T('a comma value is still quoted', c.csvEscape_('a,b'), '"a,b"');
T('empty stays empty', c.csvEscape_(null), '');
