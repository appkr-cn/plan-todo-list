# Linux 部署（dist 上线）

这套应用只有两个东西要跑：**一个 Node 进程**（Express，端口 3001，同时提供 `/api/*` 和可选地托管前端）和**一个 SQLite 文件**（`server/data/plan.db`）。所谓“dist 上线”，本质是把 `client/dist` 交给 Nginx 或 Express 其中一个去发。

Ubuntu / Debian / CentOS / Rocky 都可以，x64 与 arm64 都行：`better-sqlite3@13` 自带全平台预编译（`linux-x64.node`、`linux-arm64.node`、`linuxmusl-*`），**不需要装 python、gcc、node-gyp**。

## 先记住四条硬约束

1. **时区**：应用用服务器本地日期判断“今天”。Linux 默认 UTC，早上 8 点前会把日程记到前一天。所有启动方式都必须带 `TZ=Asia/Shanghai`。
2. **数据目录可写**：数据库固定写在 `server/data/`，进程用户要有写权限，否则启动即报 `SQLITE_CANTOPEN`。
3. **备份要连 WAL 一起**：库是 WAL 模式，`plan.db`、`plan.db-wal`、`plan.db-shm` 三个文件是一套；只拷 `plan.db` 会丢最近的数据。
4. **Node ≥ 20**：`better-sqlite3@13` 要求 Node 20 及以上，推荐 22 LTS 或 24。

---

## 一台机器放多个项目：四条线隔离

干净 Ubuntu 上最怕的是端口撞车、systemd 重名、依赖互相污染。这里按「一个项目 = 一个端口 + 一个目录 + 一个系统用户 + 一个 unit」固定下来，新增项目只是复制这套约定，不需要动已有项目。

| 资源 | plan-todo-list | 第二个项目 | 说明 |
| --- | --- | --- | --- |
| 端口 | 3101 | 3102 | 每个项目独占一个，`3101-3199` 已在防火墙放行 |
| 目录 | `/opt/apps/plan-todo-list` | `/opt/apps/blog` | 各自独立的 `node_modules`，依赖版本互不影响 |
| 系统用户 | `app-plan-todo-list` | `app-blog` | 不能登录，只能读写自己目录 |
| systemd | `plan-todo-list.service` | `blog.service` | unit 名即项目名，不会覆盖 |
| 数据 | `/opt/apps/<name>/server/data` | 同规则 | 各项目自己的 SQLite，互不可见 |

`deploy/` 下两个脚本把上面这套全自动做完：

```bash
# ① 系统准备，只跑一次（Node 22、git、ufw、时区、端口段）
sudo bash deploy/init-ubuntu.sh

# ② 上线第一个项目
sudo bash deploy/new-app.sh plan-todo-list 3101 https://github.com/appkr-cn/plan-todo-list.git

# ③ 上线第二个、第三个……换名字、换端口、换仓库即可
sudo bash deploy/new-app.sh blog 3102 https://github.com/you/blog.git main
```

`new-app.sh` 依次做六件事，任何一步失败都会停下并打印原因：

1. 检查端口是否已被占用、是否已有同名 unit；
2. 建系统用户与 `/opt/apps/<name>`；
3. `git clone`（目录已有代码则 `fetch` + `pull`）；
4. 根 / `client` / `server` 分别安装依赖，有前端就 `npm run build`；
5. 写 `/etc/systemd/system/<name>.service`（`PORT`、`TZ=Asia/Shanghai`、`Restart=always`）；
6. 启动并轮询健康检查，打印本机与局域网地址。

升级就是重跑同一条命令（不带仓库地址也行，目录里已有代码）：先 `git pull` 再重建再 `systemctl restart`，失败时旧进程已被新配置替换，可用 `journalctl -u <name>` 看现场。

### 局域网怎么访问

- **零配置**：`http://192.168.0.x:3101`、`:3102`，端口即项目，最不容易出错，推荐先用这个。
- **想去掉端口**：装 Nginx，按 `server_name` 分发（`todo.lan` → 3101，`blog.lan` → 3102）。内网没有 DNS 时，在路由器加静态解析，或各客户端 `hosts` 加一行 `192.168.0.x todo.lan blog.lan`。
- **不建议用路径前缀**（`/todo/`、`/blog/`）区分：每个项目都要改构建 `base` 并同步改接口前缀，项目越多越容易漏。

### 冲突自查

```bash
ss -lntp | grep -E ':31[0-9]{2}'                 # 谁占了哪些端口
systemctl list-units --type=service | grep -E 'app-|plan|blog'
ls -1 /opt/apps                                   # 已部署的项目
sudo bash deploy/new-app.sh myapp 3105            # 端口被占会直接报出来并退出
```

### 数据与备份按项目分别做

```bash
# 以 plan-todo-list 为例，其它项目把路径换成自己的
mkdir -p /var/backups/plan-todo-list
cp /opt/apps/plan-todo-list/server/data/plan.db* /var/backups/plan-todo-list/$(date +%F)/
```

---

## 只部署构建产物：本机构建，服务器只跑运行时（推荐）

不想在服务器上拉源码、装依赖、跑构建，就走这条：本机打完包，服务器只负责跑。产物体积小，升级时多数情况只需要覆盖 `dist`。

**这里有个前提要说清楚**：这个项目的 `dist` 只是前端外壳，所有数据和接口都在 Node + SQLite 里。所以“只传 dist”能更新界面，但**后端进程必须存在**，否则页面打得开、数据全是空的。纯静态项目（没有接口）才可以只扔 dist 给 Nginx。

### 1. 本机打包

```bash
npm run build
node deploy/make-release.mjs
```

得到：

```
release/plan-todo-list-1.23.7/          23.8 MB   ← 可直接运行，无需 npm install
release/plan-todo-list-1.23.7.tar.gz    10.0 MB
```

包内结构：

```
client/dist            前端产物
server/src             后端代码（纯 JS，不用编译）
server/node_modules    依赖，已剔除非 Linux 的原生模块
run.sh                 启动脚本（TZ 与 PORT 已设好）
```

### 2. 传到服务器并跑起来

```bash
# 本机
scp release/plan-todo-list-1.23.7.tar.gz me@192.168.0.x:/tmp/

# 服务器
sudo mkdir -p /opt/apps
sudo tar -xzf /tmp/plan-todo-list-1.23.7.tar.gz -C /opt/apps
sudo mv /opt/apps/plan-todo-list-1.23.7 /opt/apps/plan-todo-list

# 跑系统用户（用户目录指到项目）
sudo useradd --system --no-create-home --home-dir /opt/apps/plan-todo-list --shell /usr/sbin/nologin app-plan-todo-list
sudo chown -R app-plan-todo-list:app-plan-todo-list /opt/apps/plan-todo-list

# 先手工验证
sudo -u app-plan-todo-list bash /opt/apps/plan-todo-list/run.sh
```

另开终端 `curl -s http://127.0.0.1:3101/api/health`，返回 `{"ok":true,...}` 即为通了。

常驻直接复用 `deploy/plan-todo-list.service`（把 `WorkingDirectory` 保持 `/opt/apps/plan-todo-list` 即可）。

### 3. 日常更新

| 改了什么 | 怎么做 | 要不要重启 |
| --- | --- | --- |
| 只改前端 | 覆盖 `client/dist/`（`scp -r client/dist/* .../client/dist/`） | 不用，刷新页面即可 |
| 后端代码 | 换 `server/src/`（+ `node_modules` 若有新依赖） | 要，`systemctl restart` |
| 依赖版本 | 重新 `make-release`，整包替换（保留 `server/data`） | 要 |

`server/data/` 里是数据库，**升级时永远不要覆盖**。

### 4. 一条命令同步（开发期最常用）

上面那套手动 scp 可以固化成 `npm run ship`，效果和 `git push` 一样：改完、跑一条命令、服务器就是新版。

**首次配置（只做一次）**

```bash
cp deploy/sync.config.example.json deploy/sync.config.json
```

```json
{
  "host": "192.168.0.10",
  "user": "me",
  "sshPort": 22,
  "appDir": "/opt/apps/plan-todo-list",
  "service": "plan-todo-list",
  "appPort": 3101
}
```

同时配好免密登录（脚本不处理密码输入）：

```bash
ssh-keygen -t ed25519        # 本机没有密钥时
ssh-copy-id me@192.168.0.10
```

**以后每次**

```bash
npm run ship              # build + 只传前端 dist，1~2 秒，不重启
npm run ship:server       # 改了后端：dist + server/src 一起传，并重启服务
node deploy/sync.mjs --dry-run    # 只看会执行哪些命令，不碰服务器
```

它做的事：本机 `tar` 打包 → `scp` 传一个临时包 → 远端先解到 `client/.dist-incoming`，再 `mv` 原子替换掉 `client/dist` → 删临时包 → 打印远端 dist 文件数并请求 `/api/health`。

原子替换是为了避免同步瞬间用户拿到半个文件；因为 Express 每次请求都读盘，**换完刷新即生效，不用重启**。

`ship:server` 里的重启需要该用户在 sudo 下免密：

```bash
# /etc/sudoers.d/plan-todo-ship
me ALL=(root) NOPASSWD: /usr/bin/systemctl restart plan-todo-list
```

**想连 `npm run build` 都自动推**：在根 `package.json` 加一条 `"postbuild": "node deploy/sync.mjs"` 即可，但本地调试、CI 构建也会触发推送，建议确认后再开。

多项目同理：每个项目放自己的 `deploy/sync.config.json`，`appDir`、`service`、`appPort` 指向自己那一套，互不干扰。


### 实测记录

这条路径已在 Linux x86_64 + Node 22 上跑过一遍：解压即可启动，`/api/health` 正常、首页 200、`/assets/*.js`、字体文件 200、`/records` 的 SPA 回落 200，首次启动自动建库（`plan.db` + WAL）。全程没有执行 `npm install`，也没有构建。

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
