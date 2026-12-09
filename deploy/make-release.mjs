#!/usr/bin/env node
// 本机构建 → 产出一个可直接在 Linux 上跑的运行时包（前端 dist + 后端运行时，不含源码构建链）
// 用法：node deploy/make-release.mjs
// 产物：release/plan-todo-list-<version>/ 与同名 .tar.gz

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const NAME = `plan-todo-list-${pkg.version}`;
const REL_DIR = path.join(ROOT, 'release');
const OUT = path.join(REL_DIR, NAME);

const SKIP_DIRS = new Set(['.bin', '.cache', 'test', 'tests', 'docs', 'example', 'examples']);
const PREBUILD_RE = /better-sqlite3[\\/]prebuilds[\\/].*\.node$/;

function shouldCopy(from) {
  const rel = path.relative(ROOT, from).replace(/\\/g, '/');
  if (!rel) return true;
  const base = path.basename(from);
  if (SKIP_DIRS.has(base)) return false;
  if (base.endsWith('.pdb') || base.endsWith('.lib') || base.endsWith('.map')) return false;
  // 只保留 Linux 预编译，win32/darwin 的 .node 不必带上
  if (PREBUILD_RE.test(rel) && !/prebuilds[\\/]linux/.test(from)) return false;
  return true;
}

function copy(from, to) {
  fs.cpSync(from, to, { recursive: true, filter: (src) => shouldCopy(src) });
}

if (!fs.existsSync(path.join(ROOT, 'client', 'dist', 'index.html'))) {
  console.error('client/dist 不存在，先跑 npm run build');
  process.exit(1);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

console.log(`==> 打包 ${NAME}`);
copy(path.join(ROOT, 'client', 'dist'), path.join(OUT, 'client', 'dist'));
copy(path.join(ROOT, 'server', 'src'), path.join(OUT, 'server', 'src'));
fs.copyFileSync(path.join(ROOT, 'server', 'package.json'), path.join(OUT, 'server', 'package.json'));
console.log('    复制后端依赖（剔除非 Linux 预编译）');
copy(path.join(ROOT, 'server', 'node_modules'), path.join(OUT, 'server', 'node_modules'));
fs.mkdirSync(path.join(OUT, 'server', 'data'), { recursive: true });

fs.writeFileSync(
  path.join(OUT, 'run.sh'),
  `#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
export TZ="\${TZ:-Asia/Shanghai}"
export PORT="\${PORT:-3101}"
export NODE_ENV=production
exec node server/src/index.js
`,
  { mode: 0o755 }
);

fs.writeFileSync(
  path.join(OUT, 'README-RELEASE.txt'),
  `${NAME}
====================

这是构建后的运行时包，不需要 npm install，也不需要构建。

启动
----
  bash run.sh                 # 默认 PORT=3101 TZ=Asia/Shanghai
  PORT=3102 bash run.sh       # 换端口

  注意：Windows 上打的包会丢掉 run.sh 的执行位，所以用 bash run.sh；
  想要 ./run.sh 就先 chmod +x run.sh。

目录
----
  client/dist   前端构建产物（只改前端时，覆盖这个目录即可，不必重启）
  server/src    后端代码（纯 JS，无需编译）
  server/data   SQLite 数据库，首次启动自动建表；升级时不要覆盖

更新
----
  只改前端：把新的 client/dist/ 覆盖过来，浏览器刷新即可
  后端也改：整包替换 server/src 与 server/node_modules，然后重启进程
`
);

console.log('==> 压缩');
const tarPath = path.join(REL_DIR, `${NAME}.tar.gz`);
fs.rmSync(tarPath, { force: true });
execFileSync('tar', ['-czf', tarPath, '-C', REL_DIR, NAME], { stdio: 'inherit' });

const size = (p) => {
  let total = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const full = path.join(p, e.name);
    if (e.isDirectory()) total += size(full);
    else total += fs.statSync(full).size;
  }
  return total;
};
console.log(`\n✔ ${NAME}`);
console.log(`   目录   ${OUT}  (${(size(OUT) / 1024 / 1024).toFixed(1)} MB)`);
console.log(`   压缩包 ${tarPath}  (${(fs.statSync(tarPath).size / 1024 / 1024).toFixed(1)} MB)`);
