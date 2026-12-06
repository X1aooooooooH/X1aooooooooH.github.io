// 检查页面资源与模块图：index.html 的 link/script 与 src/**/*.js 的相对 import
// 是否都指向真实文件。删除模块后忘了清理引用时，这里会失败。
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const problems = [];

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const refs = [
  ...[...html.matchAll(/<link[^>]+href="([^"]+)"/g)].map((m) => m[1]),
  ...[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]),
];
for (const ref of refs) {
  if (/^https?:|^mailto:|^#/.test(ref)) continue;
  if (!fs.existsSync(path.join(root, ref.split('?')[0]))) problems.push('index.html -> ' + ref);
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return full.endsWith('.js') ? [full] : [];
  });
}

const modules = walk(path.join(root, 'src'));
for (const file of modules) {
  const source = fs.readFileSync(file, 'utf8');
  for (const match of source.matchAll(/(?:from\s*|import\s*\(\s*)['"]([^'"]+)['"]/g)) {
    const spec = match[1];
    if (!spec.startsWith('.')) continue;
    const target = path.resolve(path.dirname(file), spec.split('?')[0]);
    if (!fs.existsSync(target)) problems.push(path.relative(root, file) + ' -> ' + spec);
  }
}

if (problems.length) {
  console.error('资源缺失：\n' + problems.join('\n'));
  process.exit(1);
}
console.log('page assets ok:', refs.length, 'refs,', modules.length, 'modules');
