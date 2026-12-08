# 每日日程

按「早上 / 上午 / 中午 / 下午 / 晚上」五个时段安排每天要做的事，逐项打卡、写时段小结，完成后归档成历史记录。

移动端优先的单人应用，本地跑、本地存：SQLite 一个文件就是全部数据，不依赖任何账号体系。

## 功能

- **五时段打卡**：一天拆成五段，每段最多选 3 个项目；逐项勾选，自动汇总成当日进度
- **归档**：全部勾完自动归档，也可手动点「完成当日」；每天 23:55 后服务端把当天仍为 `active` 的日程自动归档
- **作废与恢复**：整段作废后划掉并锁定，可一键恢复；当天全部完成后入口按钮从 `VOID` 变为 `DONE`，防止误改
- **月视图**：首页日历按天标出完成状态（未做 / 部分 / 全部），点日期进记录详情
- **首页统计**：连续打卡天数、最长记录、本周完成率，以及 28 天完成热力带
- **记录**：历史日程倒序列表，可回看每天的清单与小结
- **三套主题**：晨白、夜墨、旧纸，随时切换，存在浏览器本地

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | Vue 3 + Vite + Pinia + Vue Router |
| 后端 | Express 4 + better-sqlite3 |
| 数据 | `server/data/plan.db`（首次启动自动建表并灌入示例数据） |
| 测试 | puppeteer-core 驱动真实 Chrome 跑端到端 |

## 目录结构

```
client/                 前端（Vite，开发端口 5173）
  public/fonts/         自托管的更纱等宽字体，旧纸主题用
  src/components/       时段卡、勾选项、弹层、图标等
  src/views/            首页 / 日程 / 记录 / 设置 + 设置子页
  src/stores/app.js     Pinia 全局状态与接口调用
  src/styles/           tokens.css（主题变量）、base.css（基础样式）
server/                 后端（端口 3001）
  src/db.js             建表与结构迁移
  src/services.js       业务查询与写入
  src/seed.js           示例数据、恢复与清空
  src/index.js          REST 路由 + 生产环境静态托管 client/dist
  data/plan.db          运行期数据库（不入库）
docs/refs/              设计参考图
docs/screenshots/       界面截图存档（本地保留，不入库）
tools/e2e.mjs           端到端自测脚本
```

## 快速开始

环境：Node 20–22、npm 9+。Node 24 上 `better-sqlite3` 的预编译包 ABI 不匹配，需要先 `npm --prefix server rebuild better-sqlite3`，或在 Node 22 下运行。

```bash
# 安装依赖（根 / server / client 三处）
npm install
npm --prefix server install
npm --prefix client install

# 开发：后端 3001 + 前端 5173，前端已把 /api 代理到后端
npm run dev

# 生产：构建前端后由后端统一托管
npm run build
npm start          # http://localhost:3001
```

首次启动会在 `server/data/` 建库并写入一套示例时段与项目，可直接上手。

### 配置

| 变量 | 位置 | 默认 | 说明 |
| --- | --- | --- | --- |
| `PORT` | 后端环境变量 | `3001` | 后端监听端口，生产托管同端口 |
| `VITE_API_BASE` | 前端构建环境变量 | `/api` | 前后端分开部署时指定接口前缀 |

开发代理写在 `client/vite.config.js`，`/api` 指向 `http://localhost:3001`。

## 页面

| 导航 | 内容 |
| --- | --- |
| 首页 | 当日五时段状态条、创建日程入口、当月月视图、连续打卡与热力带 |
| 日程 | 当日清单：总进度、分段进度、逐项打卡、时段小结、作废 |
| 记录 | 历史日程倒序列表，点日期看当日只读详情 |
| 设置 | 时段管理、项目管理、恢复示例数据、清空数据、主题切换 |

## 关键规则

- **时段快照**：每次保存时段配置会推进 `config_group`（如 `g2`）。创建日程时把当时的时段名称、时间、项目标签写进 `schedule_periods` / `schedule_items`，之后改配置不影响历史数据。
- **项目编号**：新增项目自动分配 `item_01`、`item_02`…，创建后不可修改，删除也不回收序号，保证按项目统计的连续性；示例项目保留语义 key（如 `morning_exercise`）。
- **草稿**：创建弹窗里的选择实时写入 `localStorage`（`plan-draft:<日期>`），关掉再打开能接着选。
- **误触保护**：已选内容时点遮罩关闭会先弹一次确认。
- **归档**：`archived_by` 记录来源，`manual` / `auto` / `complete` 三种。

## 主题与字体

`<html data-theme>` 只有三个合法值，选择存在 `localStorage` 的 `ptl.theme`：

| 主题 | 取值 | 语言 |
| --- | --- | --- |
| 晨白 | `bento` | 浅灰底 + 白分格卡 + 强调蓝 `#2563eb` |
| 夜墨 | `yahai` | 近黑底 + 带细边的深卡 + 绿 `#3dd68c` |
| 旧纸 | `paper` | 暖纸底 + 墨字 + 酸柠 `#d8f24b` + 1px 发丝线，票根式排版 |

颜色、圆角、间距全部走 `tokens.css` 里的 CSS 变量，加规则时优先引用变量而不是写死色值。

字体：晨白与夜墨用 Geist（Google Fonts），旧纸正文走 JetBrains Mono + 自托管的更纱等宽（`client/public/fonts/SarasaMonoCL-Regular/`，97 片 woff2，约 2.3MB），更纱缺的字回落到系统黑体（苹方 / 微软雅黑）。

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查，返回当天日期 |
| GET | `/api/bootstrap` | 时段、项目、今日日程、当月统计 |
| GET/PUT | `/api/periods` | 读取 / 保存时段配置（保存后推进分组） |
| GET/POST | `/api/items` | 项目列表 / 新建 |
| PUT/DELETE | `/api/items/:id` | 修改 / 删除项目 |
| GET | `/api/schedules/:date` | 按日期取日程详情 |
| POST | `/api/schedules` | 创建当日日程（写入快照） |
| PATCH | `/api/schedules/:id` | 更新打卡项与时段小结 |
| POST | `/api/schedules/:id/archive` | 归档（`manual` / `auto` / `complete`） |
| PATCH | `/api/schedules/:id/periods/:periodId/void` | 作废 / 恢复单个时段 |
| PATCH | `/api/schedules/:id/void` | 整日作废 / 恢复 |
| PATCH | `/api/schedules/:id/periods/:periodId/items` | 替换某段已选项目 |
| PUT | `/api/schedules/:id/periods/:periodKey/fill` | 补上缺的时段 |
| DELETE | `/api/schedules/:id` | 删除当日日程 |
| GET | `/api/records?limit=` | 历史列表（按日期倒序） |
| GET | `/api/records/:id` | 历史详情 |
| GET | `/api/month?month=YYYY-MM` | 月视图每日状态 |
| POST | `/api/admin/seed` | 补齐示例数据 |
| POST | `/api/admin/clear` | 清空日程记录（项目库与时段配置保留） |

## 自测

```bash
npm run build        # 构建即静态检查
node tools/e2e.mjs   # 真实 Chrome：创建 → 打卡 → 归档 → 记录 → 设置
```

截图写在 `docs/screenshots/`，该目录不进版本库。

## 常见问题

- **`npm run dev` 报 `spawn cmd.exe ENOENT`**：个别 Windows 环境里 concurrently 拉不起子进程，开两个终端分别跑 `npm --prefix server run dev` 和 `npm --prefix client run dev` 即可。
- **后端启动报 `NODE_MODULE_VERSION` 不匹配**：`better-sqlite3` 是按某个 Node 大版本编译的，换过 Node 之后执行 `npm --prefix server rebuild better-sqlite3`，或切回原来的版本。
- **端口被占用**：`Get-NetTCPConnection -LocalPort 5173 -State Listen` 查到占用进程后结束它，或给后端换 `PORT`。

## 变更记录

逐版本的改动与实测数字见 [CHANGELOG.md](./CHANGELOG.md)，当前版本 `1.23.2`。
