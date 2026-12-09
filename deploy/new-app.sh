#!/usr/bin/env bash
# 上线任意 Node 项目：目录、系统用户、端口、systemd unit 全部按项目名隔离，互不冲突
# 用法：
#   sudo bash deploy/new-app.sh 项目名 端口 [git地址] [分支]
# 例：
#   sudo bash deploy/new-app.sh plan-todo-list 3101 https://github.com/appkr-cn/plan-todo-list.git
#   sudo bash deploy/new-app.sh blog 3102 https://github.com/you/blog.git main
#
# 约定：启动入口默认 server/src/index.js，可用环境变量覆盖
#   START_CMD=src/index.js sudo -E bash deploy/new-app.sh ...
set -euo pipefail

NAME="${1:-}"
PORT="${2:-}"
REPO="${3:-}"
BRANCH="${4:-master}"
START_CMD="${START_CMD:-server/src/index.js}"
ROOT="/opt/apps/${NAME}"
USER_NAME="app-${NAME}"

if [[ $EUID -ne 0 ]]; then
  echo "请用 sudo 运行" >&2
  exit 1
fi
if [[ -z "$NAME" || -z "$PORT" ]]; then
  echo "用法：sudo bash deploy/new-app.sh <项目名> <端口> [git地址] [分支]" >&2
  echo "示例：sudo bash deploy/new-app.sh plan-todo-list 3101 https://github.com/appkr-cn/plan-todo-list.git" >&2
  exit 1
fi
if ! [[ "$PORT" =~ ^[0-9]+$ ]] || (( PORT < 1024 || PORT > 65535 )); then
  echo "端口必须是 1024-65535 的数字" >&2
  exit 1
fi

echo "==> 1/6 检查冲突"
if ss -lntp 2>/dev/null | awk 'NR>1 {print $4}' | grep -qE "[:.]${PORT}$"; then
  echo "端口 ${PORT} 已被占用：" >&2
  ss -lntp | grep -E "[:.]${PORT}\b" >&2 || true
  exit 1
fi
if systemctl list-unit-files "${NAME}.service" 2>/dev/null | grep -q "^${NAME}.service"; then
  echo "    检测到 ${NAME}.service 已存在，本次按升级处理"
fi

echo "==> 2/6 系统用户 ${USER_NAME} 与目录 ${ROOT}"
if ! id "$USER_NAME" >/dev/null 2>&1; then
  useradd --system --no-create-home --home-dir "$ROOT" --shell /usr/sbin/nologin "$USER_NAME"
fi
mkdir -p "$ROOT"

echo "==> 3/6 取代码"
if [[ -n "$REPO" ]]; then
  if [[ -d "$ROOT/.git" ]]; then
    git -C "$ROOT" fetch --all --tags --prune
    git -C "$ROOT" checkout "$BRANCH"
    git -C "$ROOT" pull --ff-only
  else
    git clone -b "$BRANCH" "$REPO" "$ROOT"
  fi
else
  echo "    未给 git 地址，按“目录里已有代码”处理"
fi

[[ -f "$ROOT/package.json" ]] || { echo "$ROOT/package.json 不存在" >&2; exit 1; }

echo "==> 4/6 安装依赖与构建"
cd "$ROOT"
npm install --no-audit --no-fund
if [[ -f client/package.json ]]; then
  npm install --prefix client --no-audit --no-fund
  npm run build
fi
if [[ -f server/package.json ]]; then
  npm install --prefix server --no-audit --no-fund
fi

chown -R "$USER_NAME":"$USER_NAME" "$ROOT"

echo "==> 5/6 写入 ${NAME}.service"
cat > "/etc/systemd/system/${NAME}.service" <<UNIT
[Unit]
Description=${NAME}
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${USER_NAME}
Group=${USER_NAME}
WorkingDirectory=${ROOT}
Environment=NODE_ENV=production
Environment=PORT=${PORT}
Environment=TZ=Asia/Shanghai
ExecStart=/usr/bin/node ${START_CMD}
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable "${NAME}.service" >/dev/null
systemctl restart "${NAME}.service"

echo "==> 6/6 健康检查"
for i in $(seq 1 15); do
  sleep 1
  if curl -fsS "http://127.0.0.1:${PORT}/" >/dev/null 2>&1; then
    echo
    echo "✔ ${NAME} 已上线"
    echo "  本机      http://127.0.0.1:${PORT}"
    echo "  局域网    http://$(hostname -I | awk '{print $1}'):${PORT}"
    echo "  日志      journalctl -u ${NAME} -f"
    exit 0
  fi
done

echo
echo "✘ 15 秒内没起来，看日志：" >&2
journalctl -u "${NAME}" -n 40 --no-pager >&2
exit 1
