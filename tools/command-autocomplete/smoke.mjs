// 冒烟测试：node tools/command-autocomplete/smoke.mjs
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const sandbox = { window: {} };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(await readFile(join(here, 'data', 'commands.js'), 'utf8'), sandbox);
vm.runInContext(await readFile(join(here, 'engine.js'), 'utf8'), sandbox);
const cmds = sandbox.window.MCBE_COMMANDS;
const ac = sandbox.window.MCBE_AC;

let pass = 0;
const fail = [];
function ok(name, cond, detail) {
  if (cond) pass++;
  else fail.push(name + (detail ? ' :: ' + detail : ''));
}

ok('data has commands', cmds.length >= 30, String(cmds.length));
ok('every command has syntax', cmds.every((c) => c.syntax.length > 0));
ok('every command has an id', cmds.every((c) => typeof c.id === 'string' && c.id.length > 0));

const a1 = ac.analyze('/tp', 3);
ok('analyze command word', a1.active && a1.query === 'tp', JSON.stringify(a1));
const a2 = ac.analyze('/tp ', 4);
ok('analyze after space is inactive', !a2.active, JSON.stringify(a2));
const a3 = ac.analyze('  /gamemode s', 13);
ok('analyze mid-args inactive', !a3.active, JSON.stringify(a3));

const m = ac.matchCommands(cmds, 'tp');
ok('match tp returns teleport first', m[0] && m[0].id === 'teleport', m[0] && m[0].name);
ok('longer query allows substring', ac.matchCommands(cmds, 'permission').some((c) => c.id === 'inputpermission'));
const m2 = ac.matchCommands(cmds, 'cam');
// camera 本身只有子命令页，没有独立的「基本语法」，所以匹配到的是 camera* 子命令
ok('match cam returns camera-prefixed commands',
  m2.length > 0 && m2[0].id.startsWith('camera'), m2.slice(0, 3).map((c) => c.id).join(','));
ok('match is case-insensitive', ac.matchCommands(cmds, 'GAMEMODE')[0].id === 'gamemode');
ok('empty query returns all', ac.matchCommands(cmds, '').length === cmds.length);

const tp = cmds.find((c) => c.id === 'teleport');
ok('teleport has tp alias', tp && tp.aliases.includes('tp'), tp && JSON.stringify(tp.aliases));
const ins = ac.insertName('/tp', 3, tp, 'tp');
ok('insertName keeps typed alias', ins.text === '/tp ' && ins.caret === 4, JSON.stringify(ins));
const ins2 = ac.insertName('/tele', 5, tp, 'tele');
ok('insertName expands prefix to alias', ins2.text === '/teleport ' && ins2.caret === 10, JSON.stringify(ins2));

const tpl = ac.applyLineSyntax('/tp', 3, '/tp <坐标> [检查方块]');
ok('applyLineSyntax replaces line', tpl.text === '/tp <坐标> [检查方块]', JSON.stringify(tpl));
ok('applyLineSyntax caret inside first placeholder', tpl.caret === 5, String(tpl.caret));

const lc = ac.commandOfLine('  /say hi', cmds);
ok('commandOfLine finds say', lc && lc.id === 'say', lc && lc.id);

console.log(pass + ' passed, ' + fail.length + ' failed');
if (fail.length) { console.log(fail.join('\n')); process.exitCode = 1; }
