#!/usr/bin/env node
// 本机构建后一键同步到服务器：前端 dist 原子替换，可选同步后端并重启
//   node deploy/sync.mjs                 只同步 client/dist（秒级，不重启）
//   node deploy/sync.mjs --server --restart   连后端一起同步并重启服务
//   node deploy/sync.mjs --dry-run       只打印将执行的命令，不连服务器
// 依赖：本机 tar（Windows 10+ 自带）、ssh / scp（Windows 自带 OpenSSH 客户端）

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const CFG_PATH = path.join(ROOT, 'deploy', 'sync.config.json');

const EXAMPLE = {
  host: '192.168.0.10',
  user: 'me',
  sshPort: 22,
  appDir: '/opt/apps/plan-todo-list',
  service: 'plan-todo-list',
  appPort: 3101,
};

const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2)));
const DRY = flags.has('dry-run');
const WITH_SERVER = flags.has('server');
const RESTART = flags.has('restart') || WITH_SERVER;

function die(msg) {
  console.error(`\n✘ ${msg}\n`);
  process.exit(1);
}

function run(bin, args, opts = {}) {
  const printable = [bin, ...args].map((s) => (/\s/.test(s) ? `"${s}"` : s)).join(' ');
  if (DRY) {
    console.log(`  $ ${printable}${opts.input ? '   # 附带脚本 stdin' : ''}`);
    return { status: 0, stdout: '', stderr: '' };
  }
  const r = spawnSync(bin, args, { encoding: 'utf8', ...opts });
  if (r.error) die(`${bin} 无法执行：${r.error.message}`);
  if (r.status !== 0) die(`${bin} 退出码 ${r.status}\n${r.stderr || r.stdout}`);
  return r;
}

if (!fs.existsSync(CFG_PATH)) {
  fs.writeFileSync(CFG_PATH, JSON.stringify(EXAMPLE, null, 2) + '\n');
  die(`还没有配置。已生成模板：${CFG_PATH}\n   填好 host / user / appDir 后再跑一次（首次连服务器建议先配好 SSH 免密：ssh-copy-id）`);
}

const cfg = JSON.parse(fs.readFileSync(CFG_PATH, 'utf8'));
for (const k of ['host', 'user', 'appDir']) {
  if (!cfg[k]) die(`deploy/sync.config.json 缺少 ${k}`);
}
const SSH_TARGET = `${cfg.user}@${cfg.host}`;
const SSH_BASE = ['-p', String(cfg.sshPort || 22)];
const SCP_BASE = ['-P', String(cfg.sshPort || 22)];
const APP_DIR = cfg.appDir.replace(/\/+$/, '');

const distDir = path.join(ROOT, 'client', 'dist');
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  die('client/dist 不存在，先跑 npm run build');
}

const stamp = `${Date.now()}`;
const distTgz = path.join(os.tmpdir(), `ptl-dist-${stamp}.tgz`);
const remoteDist = `/tmp/ptl-dist-${stamp}.tgz`;
const serverTgz = path.join(os.tmpdir(), `ptl-server-${stamp}.tgz`);
const remoteServer = `/tmp/ptl-server-${stamp}.tgz`;

const pkgVersion = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
let gitRev = '';
const g = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
if (g.status === 0) gitRev = (g.stdout || '').trim();
const versionLine = `v${pkgVersion} ${gitRev} ${new Date().toISOString()}`;

const t0 = Date.now();
console.log(`==> 打包前端 ${distDir}`);
run('tar', ['-czf', distTgz, '-C', distDir, '.']);
const distSize = DRY ? '--' : (fs.statSync(distTgz).size / 1024).toFixed(0);
console.log(`    ${distSize} KB`);

if (WITH_SERVER) {
  console.log('==> 打包后端 server/src + package.json');
  run('tar', ['-czf', serverTgz, '-C', path.join(ROOT, 'server'), 'src', 'package.json']);
  console.log(`    ${DRY ? '--' : (fs.statSync(serverTgz).size / 1024).toFixed(0)} KB`);
}

console.log('==> 上传');
run('scp', [...SCP_BASE, distTgz, `${SSH_TARGET}:${remoteDist}`]);
if (WITH_SERVER) run('scp', [...SCP_BASE, serverTgz, `${SSH_TARGET}:${remoteServer}`]);

const remote = `set -e
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
cd ${APP_DIR}

# 前端：先解到临时目录，再原子替换，避免请求打到半截文件
rm -rf client/.dist-incoming
mkdir -p client/.dist-incoming
tar -xzf ${remoteDist} -C client/.dist-incoming
rm -rf client/.dist-old
if [ -d client/dist ]; then mv client/dist client/.dist-old; fi
mv client/.dist-incoming client/dist
rm -rf client/.dist-old
rm -f ${remoteDist}
${
  WITH_SERVER
    ? `# 后端：覆盖 src 与 package.json
rm -rf server/.src-incoming
mkdir -p server/.src-incoming
tar -xzf ${remoteServer} -C server/.src-incoming
rm -rf server/src
mv server/.src-incoming/src server/src
mv -f server/.src-incoming/package.json server/package.json
rm -rf server/.src-incoming
rm -f ${remoteServer}
`
    : ''
}${
  RESTART
    ? `# 重启服务（需要 NOPASSWD sudo，或该用户能管理该 unit）
sudo systemctl restart ${cfg.service}
`
    : ''
}
printf '%s\n' '${versionLine}' > ${APP_DIR}/VERSION
echo "--- 线上版本：$(cat ${APP_DIR}/VERSION)"
echo "--- dist 文件数：$(find client/dist -type f | wc -l)"
`;

console.log(`==> 远端替换 ${APP_DIR}`);
run('ssh', [...SSH_BASE, SSH_TARGET, 'bash -s'], { input: remote });

if (!DRY && cfg.appPort) {
  console.log('==> 健康检查');
  // 重启后端口会有几秒不可用，远端循环探活，最多等 15 秒
  const probe = `for i in $(seq 1 15); do
  if out=$(curl -fsS --max-time 2 http://127.0.0.1:${cfg.appPort}/api/health 2>/dev/null); then echo "$out"; exit 0; fi
  sleep 1
done
echo "(15 秒内无响应，看 journalctl -u ${cfg.service})"`;
  const health = run('ssh', [...SSH_BASE, SSH_TARGET, probe]);
  const body = (health.stdout || '').trim();
  console.log(`    ${body}`);
}

console.log(`\n✔ 同步完成，用时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (!RESTART) console.log('   前端已生效，浏览器刷新即可；后端没动，不需要重启。');
