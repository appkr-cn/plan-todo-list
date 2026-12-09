# Linux 部署（dist 上线）

这套应用只有两个东西要跑：**一个 Node 进程**（Express，端口 3001，同时提供 `/api/*` 和可选地托管前端）和**一个 SQLite 文件**（`server/data/plan.db`）。所谓“dist 上线”，本质是把 `client/dist` 交给 Nginx 或 Express 其中一个去发。

Ubuntu / Debian / CentOS / Rocky 都可以，x64 与 arm64 都行：`better-sqlite3@13` 自带全平台预编译（`linux-x64.node`、`linux-arm64.node`、`linuxmusl-*`），**不需要装 python、gcc、node-gyp**。

## 先记住四条硬约束

1. **时区**：应用用服务器本地日期判断“今天”。Linux 默认 UTC，早上 8 点前会把日程记到前一天。所有启动方式都必须带 `TZ=Asia/Shanghai`。
2. **数据目录可写**：数据库固定写在 `server/data/`，进程用户要有写权限，否则启动即报 `SQLITE_CANTOPEN`。
3. **备份要连 WAL 一起**：库是 WAL 模式，`plan.db`、`plan.db-wal`、`plan.db-shm` 三个文件是一套；只拷 `plan.db` 会丢最近的数据。
4. **Node ≥ 20**：`better-sqlite3@13` 要求 Node 20 及以上，推荐 22 LTS 或 24。

---

## 方式 A：Node 单进程（推荐，最省事）

Express 会自己托管 `client/dist`，3001 一个端口全包，前后端不用分开维护。

### 1. 装 Node 与 git

```bash
# Ubuntu / Debian
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git rsync
node -v          # 应 >= v20

# CentOS / Rocky
curl -fsSL https://rpm.nodesource.com/setup_22.x | sudo -E bash -
sudo dnf install -y nodejs git rsync
```

### 2. 拉代码、装依赖、构建

```bash
sudo mkdir -p /opt/plan-todo-list
sudo chown "$USER":"$USER" /opt/plan-todo-list

git clone https://github.com/appkr-cn/plan-todo-list.git /opt/plan-todo-list
cd /opt/plan-todo-list

npm install --prefix server
npm install --prefix client
npm run build            # 产物落在 client/dist

ls -lh client/dist       # 有 index.html 和 assets/ 就对了
```

> 仓库目前没提交 `package-lock.json`，所以用 `npm install`。想用 `npm ci` 做可复现部署的话，把根目录、`client/`、`server/` 三处的 lock 文件提交进仓库即可。

### 3. 先手动验证一次

```bash
cd /opt/plan-todo-list
PORT=3001 TZ=Asia/Shanghai node server/src/index.js
```

另开一个终端：

```bash
curl -s http://127.0.0.1:3001/api/health      # {"ok":true,"today":"2026-12-09"}
curl -sI http://127.0.0.1:3001/ | head -1     # HTTP/1.1 200 OK
```

都通了再 Ctrl+C，交给 systemd。

### 4. 交给 systemd 常驻

```bash
# 建一个不能登录的系统用户，专门跑这个服务
sudo useradd --system --no-create-home --home-dir /opt/plan-todo-list --shell /usr/sbin/nologin plan
sudo chown -R plan:plan /opt/plan-todo-list

sudo cp deploy/plan-todo-list.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now plan-todo-list
sudo systemctl status plan-todo-list --no-pager
```

`deploy/plan-todo-list.service` 里已经写好 `TZ=Asia/Shanghai`、`PORT=3001`、`Restart=always`。日志：

```bash
journalctl -u plan-todo-list -f
```

### 5. 放开端口 / 套 Nginx

只想内网用：`sudo ufw allow 3001/tcp`（或 firewalld 对应命令），浏览器访问 `http://服务器IP:3001`。

要域名和 HTTPS：用下面的方式 B 的 Nginx 配置反代到 3001，3001 不要对外暴露。

---

## 方式 B：Nginx 托管 dist，Node 只做 API

适合机器上已经有 Nginx、要挂域名或证书的场景。前端静态文件由 Nginx 直接发，`/api/` 反代到 Node——静态资源不再经过 Node，响应更快。

### 1. 前端与服务端分别就位

```bash
cd /opt/plan-todo-list
npm install --prefix server
npm install --prefix client
npm run build

# Nginx 用 www-data 读文件，确保可读
sudo chmod -R a+rX /opt/plan-todo-list/client/dist
```

### 2. Nginx 站点

```bash
sudo cp deploy/nginx-site.conf /etc/nginx/conf.d/plan-todo.conf
sudo nano /etc/nginx/conf.d/plan-todo.conf     # 改 server_name 和 root
sudo nginx -t && sudo systemctl reload nginx
```

配置里已经处理了三件容易踩的事：`try_files ... /index.html` 的 SPA 回落、`/api/` 反代、带 hash 的静态资源长缓存。

### 3. Node 只跑 API

systemd unit 不用换，3001 上照跑即可；Nginx 负责 80/443。

```bash
sudo systemctl status plan-todo-list
curl -s http://127.0.0.1:3001/api/health
```

### 4. 证书

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d todo.example.com
```

### 子路径部署（挂在 /todo/ 这类路径下）

构建产物里引用的是绝对路径 `/assets/...`，只能放在域名根路径。要挂在子路径，先改 `client/vite.config.js` 的 `base: '/todo/'` 重新构建，Nginx 对应写成：

```nginx
location /todo/ {
    alias /opt/plan-todo-list/client/dist/;
    try_files $uri $uri/ /todo/index.html;
}
```

---

## 只把 dist 传上去（服务器上不拉整个仓库）

前端产物就是一堆静态文件，直接同步即可；但 **API 仍然需要 Node 进程**，两者缺一不可。

```bash
# 本机 → 服务器
rsync -avz --delete client/dist/ user@server:/opt/plan-todo-list/client/dist/

# API 与数据库在服务器上保留
ssh user@server 'cd /opt/plan-todo-list && npm install --prefix server'
```

`dist` 单独传的好处是回滚快：留两份目录，Nginx 的 `root` 指过去再 `reload` 就完成切换。

---

## 升级流程

```bash
cd /opt/plan-todo-list
sudo systemctl stop plan-todo-list

# 先备份库（三个文件一起）
mkdir -p ~/backup && cp server/data/plan.db* ~/backup/

git fetch --tags && git checkout v1.23.7    # 换成目标版本
npm install --prefix server
npm install --prefix client
npm run build

sudo systemctl start plan-todo-list
curl -s http://127.0.0.1:3001/api/health
```

回滚同理：`git checkout` 到上一个 tag，重新 `npm run build` 再起。

---

## 备份与排障

**每日备份（cron，凌晨 3 点）**

```bash
crontab -e
# 加一行：三个文件一起拷，保留 14 天
0 3 * * * mkdir -p /var/backups/plan-todo && cp /opt/plan-todo-list/server/data/plan.db* /var/backups/plan-todo/$(date +\%F)/ && find /var/backups/plan-todo -type d -mtime +14 -exec rm -rf {} +
```

**常见报错**

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `SQLITE_CANTOPEN` | `server/data` 无写权限 | `sudo chown -R plan:plan /opt/plan-todo-list/server/data` |
| 页面 404 / 白屏但 `/api/health` 正常 | `client/dist` 不存在或 Nginx root 指错 | 确认 `npm run build` 跑过、`root` 指到 `client/dist` |
| 刷新子路由 404 | 缺少 SPA 回落 | Nginx 加 `try_files $uri $uri/ /index.html;` |
| 早上 8 点前打卡记到昨天 | 没设时区 | unit 里补 `Environment=TZ=Asia/Shanghai`，重启服务 |
| `NODE_MODULE_VERSION` 报错 | Node 版本与依赖不匹配 | 用 Node 20/22/24，重跑 `npm install --prefix server` |
| 端口被占 | 3001 已有进程 | `ss -lntp | grep 3001`，或改 `PORT=` |

**接口自检清单**

```bash
curl -s http://127.0.0.1:3001/api/health
curl -s http://127.0.0.1:3001/api/bootstrap | head -c 200
curl -s http://127.0.0.1:3001/api/records?limit=3 | head -c 200
```
