// 从 skills/be-cmd/data/commands/**/*.md 生成 data/commands.js
// 用法：node tools/command-autocomplete/build-data.mjs
import { readFileSync } from 'node:fs';
import { readdir, writeFile, mkdir } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sourceDir = join(here, '..', '..', 'skills', 'be-cmd', 'data', 'commands');
const outFile = join(here, 'data', 'commands.js');

const SYNTAX_SECTIONS = new Set(['基本语法', '语法']);
const PURPOSE_SECTIONS = new Set(['基本作用', '作用']);
const NOTES_SECTIONS = new Set(['使用说明', '说明']);

async function listMarkdown(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await listMarkdown(full));
    else if (entry.name.endsWith('.md')) out.push(full);
  }
  return out.sort();
}

/**
 * 解析一个指令页。同时兼容两种写法：
 *   - 新格式：## 基本语法 + ```mcfunction 代码块
 *   - 旧格式：**语法：** + 反引号列表项
 * 只有出现过 / 命令的页面才会被收录，纯 ID 表（方块、物品、音效…）自动跳过。
 */
function parseCommandFile(full) {
  const lines = readFileSync(full, 'utf8').split(/\r?\n/);
  const base = basename(full, '.md');
  // 子目录用 index.md 表示指令本身（camera/index.md → camera）
  const id = base === 'index' ? basename(dirname(full)) : base;

  let title = '';
  let section = '';
  let inFence = false;
  const syntax = [];
  const purpose = [];
  const notes = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('```')) { inFence = !inFence; continue; }
    if (inFence) {
      if (line.startsWith('/')) syntax.push(line);
      continue;
    }
    const bold = line.match(/^\*\*(语法|作用|说明)：\*\*/);
    if (bold) { section = bold[1]; continue; }
    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) { section = h2[1].trim(); continue; }
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1 && !title) { title = h1[1].trim(); continue; }
    if (line.startsWith('- ')) {
      const item = line.slice(2).trim().replace(/^`|`$/g, '');
      if (SYNTAX_SECTIONS.has(section) && item.startsWith('/')) syntax.push(item);
      else if (PURPOSE_SECTIONS.has(section)) purpose.push(item);
      else if (NOTES_SECTIONS.has(section)) notes.push(item);
    }
  }

  if (!syntax.length) return null;
  const name = title || id;
  const aliases = [...new Set(name.split(/[\s/]+/).filter(Boolean))];
  return { id, name, aliases, syntax, purpose, notes, file: relative(sourceDir, full).split('\\').join('/') };
}

const files = await listMarkdown(sourceDir);
const all = [];
const skipped = [];
for (const full of files) {
  const entry = parseCommandFile(full);
  if (entry) all.push(entry);
  else skipped.push(relative(sourceDir, full).split('\\').join('/'));
}

await mkdir(dirname(outFile), { recursive: true });
const payload = 'window.MCBE_COMMANDS = ' + JSON.stringify(all) + ';\n';
await writeFile(outFile, payload, 'utf8');

console.log('files:', files.length);
console.log('commands:', all.length);
console.log('skipped (no syntax):', skipped.length);
console.log('output bytes:', Buffer.byteLength(payload));
console.log('sample:', JSON.stringify(all[0]).slice(0, 200));
