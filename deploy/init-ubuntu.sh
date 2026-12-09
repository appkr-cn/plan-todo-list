#!/usr/bin/env bash
# 一次性系统准备：干净的 Ubuntu 上装好 Node 22、git、防火墙与端口规划
# 用法：sudo bash deploy/init-ubuntu.sh
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "请用 sudo 运行：sudo bash deploy/init-ubuntu.sh" >&2
  exit 1
fi

echo "==> 安装基础组件"
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y curl ca-certificates git rsync ufw

if ! command -v node >/dev/null 2>&1 || [[ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]]; then
  echo "==> 安装 Node.js 22（NodeSource）"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs
else
  echo "==> 已装 Node $(node -v)，跳过"
fi

echo "==> 时区固定为 Asia/Shanghai（应用按本地日期判断今天）"
timedatectl set-timezone Asia/Shanghai

echo "==> 目录约定：所有项目放在 /opt/apps/<name>"
mkdir -p /opt/apps

echo "==> 防火墙：只放行 SSH 与项目端口段 3101-3199"
ufw allow 22/tcp            >/dev/null
ufw allow 3101:3199/tcp     >/dev/null
ufw --force enable          >/dev/null

echo
echo "==> 完成，当前环境："
echo "    node    $(node -v)"
echo "    npm     $(npm -v)"
echo "    时区    $(timedatectl show -p Timezone --value)"
echo "    项目根  /opt/apps"
echo "    端口段  3101-3199（每个项目一个，互相不冲突）"
echo
echo "下一步：sudo bash deploy/new-app.sh <项目名> <端口> <git地址>"
