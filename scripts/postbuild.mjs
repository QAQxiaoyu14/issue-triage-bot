import { chmod, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';

const cli = new URL('../dist/cli.js', import.meta.url);
const bundle = new URL('../dist/action/index.js', import.meta.url);
const actionPackage = new URL('../dist/action/package.json', import.meta.url);

for (const file of [cli, bundle]) {
  const info = await stat(file);
  if (info.size === 0) throw new Error(`构建产物为空：${file.pathname}`);
}

await chmod(cli, 0o755);
await writeFile(actionPackage, '{"type":"commonjs"}\n', 'utf8');

const cliSource = await readFile(cli, 'utf8');
if (!cliSource.startsWith('#!/usr/bin/env node')) {
  throw new Error('dist/cli.js 缺少 shebang，无法作为可执行文件运行');
}

// The Action bundle is self-contained: keep only index.js + its package.json.
// ncc also emits per-module .d.ts files, which are useless inside an action.
const actionDir = new URL('../dist/action/', import.meta.url);
const keep = new Set(['index.js', 'package.json']);
for (const entry of await readdir(actionDir, { withFileTypes: true })) {
  if (!keep.has(entry.name)) {
    await rm(new URL(entry.name, actionDir), { recursive: true, force: true });
  }
}

const bundleInfo = await stat(bundle);
console.log(`[postbuild] CLI 可执行权限已设置；Action bundle ${Math.round(bundleInfo.size / 1024)} KiB（自包含，无需 node_modules）`);
