/**
 * 美术风格守卫：把 docs/ART_STYLE.md 的硬规则变成可执行检查。
 *
 *  1. 颜色只能来自 src/styles/tokens.css（Canvas 调色板等确属例外的文件走白名单）。
 *  2. 组件里不允许内联 <svg>，必须复用 src/kit/icons.tsx。
 *  3. CSS 的 font-family 只能引用 --font-sans / --font-mono。
 *
 * 用法：npm run lint:style
 */
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');

/** 允许出现裸色值的文件（令牌本体 / Canvas 调色板）。 */
const HEX_ALLOWLIST = new Set(['src/styles/tokens.css', 'src/games/duckweed/render.ts']);
/** 允许出现内联 <svg> 的文件（图标库本体）。 */
const SVG_ALLOWLIST = new Set(['src/kit/icons.tsx']);

const EXT = new Set(['.ts', '.tsx', '.css']);

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else if (EXT.has(entry.name.slice(entry.name.lastIndexOf('.')))) files.push(full);
  }
  return files;
}

const violations = [];
const files = await walk(SRC);

for (const file of files) {
  const rel = relative(ROOT, file).split(sep).join('/');
  const lines = (await readFile(file, 'utf8')).split(/\r?\n/);

  lines.forEach((line, index) => {
    const at = `${rel}:${index + 1}`;

    if (/#[0-9a-fA-F]{3,8}\b/.test(line) && !HEX_ALLOWLIST.has(rel)) {
      violations.push(`${at}  裸色值（请改用 var(--token)）: ${line.trim()}`);
    }

    if (file.endsWith('.tsx') && /<svg\b/.test(line) && !SVG_ALLOWLIST.has(rel)) {
      violations.push(`${at}  组件内联 <svg>（请复用 src/kit/icons.tsx）: ${line.trim()}`);
    }

    if (file.endsWith('.css') && /font-family\s*:/.test(line) && !/var\(--font-/.test(line)) {
      violations.push(`${at}  字体请使用 var(--font-sans) / var(--font-mono): ${line.trim()}`);
    }
  });
}

if (violations.length > 0) {
  console.error(`美术风格检查未通过，共 ${violations.length} 处：\n`);
  for (const item of violations) console.error('  ' + item);
  console.error('\n规则说明见 docs/ART_STYLE.md');
  process.exit(1);
}

console.log(`美术风格检查通过（${files.length} 个文件，0 处违规）`);
