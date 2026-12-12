# AGENTS.md — 项目协作规范

## 0. 一句话定位

每日日程：把一天切成五个固定时段，每个时段一张「票根」，逐项打卡，完成后归档成记录。三套主题（晨白 / 夜墨 / 旧纸），PC 与手机共用一套代码。

典型场景：早上排一天、白天逐个打勾、晚上回看记录。

## 1. 核心规则（最高优先级）

**每次改完必须先自测、跑通受影响的功能，再回复。** 不允许在这些状态下说「完成」：

- `npm run build` 不通过
- 服务起不来，或接口报错
- 改的交互没有实际点过
- 三套主题里有任何一套排版错位（改样式时）
- 只改了代码没构建

## 2. 工作方式

- 先跑通功能，再调样式。功能没通时不要动像素。
- 细节不确定按最合理的方式做，回复里标注「这里按 X 处理」，不要停下来等确认。
- 不过度设计，不预留「以后可能」的扩展点。
- 一次改动控制在小范围，一个提交一件事。
- **动样式和布局前先给方案**：说明改哪个文件、影响哪几套主题、手机端会不会变，确认后再改。
- 涉及的区域用【】标注，例如【ScheduleView 页头】【base.css 768 断点】。

## 3. 自测流程

1. **构建**：`npm run build` 必须通过。
2. **接口冒烟**：`npm run dev:server`，curl `/api/health`、`/api/schedules?date=<今天>`，确认返回结构。
3. **主流程**：创建日程 → 逐项打卡 → 全部完成归档 → 记录页能看到 → 设置里改时段/事项生效。
4. **三主题走查**：晨白、夜墨、旧纸各看一遍；改样式的还必须看手机宽度（430px）与桌面（1440px）。
5. **端到端**：`node tools/e2e.mjs`（需 API 在 3101，使用本机 Chrome）。
6. 任一步失败，先修再重跑。

自测记录写进回复：跑了什么命令、截图、有没有跳过。

## 4. 回复要求

- 说清改了哪些文件、为什么、自测结果。
- 地址分两种，都给了才完整：**本地开发** `http://127.0.0.1:5101`（`npm run dev`），**线上构建** `http://192.168.0.3:3101`（服务器上的正式版本）。服务没跑就不给。
- 改视觉必须给截图，至少晨白一套；跨主题改动给三套。
- 不贴与本项目无关的地址。
- **回复末尾只附当前语义化版本号（`v1.x.x`，对应 `package.json`）**，不附提交短 hash。

## 5. 技术栈与目录

| 层 | 目录 | 说明 |
|---|---|---|
| 前端 | `client/` | Vue 3 + Vite，dev 在 5101，产物 `client/dist` |
| 后端 | `server/` | Express + better-sqlite3，dev 在 3101 |
| 数据 | `server/data/plan.db` | SQLite（WAL），首次启动自动建表 |
| 部署 | `deploy/` | 发布脚本 `release.mjs` / `push.mjs` / `ship.mjs`；systemd unit 实例归档母版 `_shipkit/server-setup/` |

```
client/src/
├── api/index.js          统一请求封装，组件里不直接 fetch
├── components/           15 个通用件（SheetModal / PeriodSection / FocusCard / FocusPicker…）
├── router/index.js       首页 / 日程 / 记录 / 设置
├── stores/app.js         全局状态（主题、当前日程、统计、专注计时）
├── styles/tokens.css     设计令牌 + 三套主题变量
├── styles/base.css       版式与组件样式，媒体查询在末尾
├── utils/{date,periods,format}.js
└── views/                HomeView / ScheduleView / RecordsView / SettingsView + settings/*
```

```bash
npm run dev        # 日常开发用这个：前端 5101，接口 3101
npm run build      # 构建 client/dist
npm start          # 只在验证生产构建时用，3101 托管 dist
npm run ship       # 构建 + 推前端到服务器
npm run push       # 快照交付：构建 → 记入 CHANGELOG 未发布段 → chore 提交 + 复用当前 tag → 推库 → 同步服务器
npm run release    # 发版：自动判版本位 → 构建 → 升版本 → 冻结 CHANGELOG → commit + tag → push --follow-tags → 同步服务器
```

## 6. 数据与接口

表：`meta` / `items` / `periods` / `period_items` / `schedules` / `schedule_periods` / `schedule_items` / `focus_sessions`。

- 时段状态机：`empty → todo → partial → done`，另有 `voided`（作废，可从记录恢复）。
- 专注：`focus_sessions` 只存已完成片段，**不足 60 秒不写库**；统计按 `item_id` 聚合总时长与次数，项目删除后靠 `item_label` 快照保留。
- 专注置顶写在 `items.pinned / pin_sort`，上限 5 个（宫格一排 5 列），顺序由 `pin_sort` 决定。满额替换是**一对一换位**：先点已置顶项、再点待选项，新项接过原项的 `pin_sort`，其余置顶不动；未满时直接追加到末位；满额直接加新项会被 409 拒绝，不再自动顶掉。
- 计时状态存在 `stores/app.js` 的 `focusTimer`，按时间戳续算，切页不丢；暂停只累计有效时长。
- 状态由前后端各算一次时必须一致，映射规则只写在一处（`server/src/services.js` + `client/src/utils/periods.js` 保持同构）。
- 库里的时段可能少于模板，前端用 `fillPeriods()` 补空票根，**只用于展示，不写库**。
- 接口返回驼峰，数据库列名下划线，转换集中在 `services.js`，不在组件里拼。
- 改动表结构必须写迁移，不允许让用户删库重建。

## 7. 样式与设计

- 颜色、圆角、间距只取 `styles/tokens.css` 的变量，组件里不写字面色值。
- 三套主题靠 `:root[data-theme='bento'|'yahai'|'paper']` 切换，**新增主题只加变量，不改结构**。
- 唯一强调色是 `--accent`；状态色只用 `--state-*`。
- 尺寸：**全端固定手机端布局**，内容区与底栏统一 `max-width: 560px` 居中，宽屏两侧只留背景，不做横版自适应。**不加** `min-width` 断点。
- **受保护区**：票根版式（`.pgroup` / `.ticket-*`，日程页与记录详情共用）、五时段状态配色、票根顶部凹口与虚线撕口。改之前必须说明影响哪几套主题。

## 8. 测试与回归

- `tools/e2e.mjs`：真实 Chrome 走创建 → 打卡 → 归档 → 记录 → 设置，截图落 `docs/screenshots/`（已 gitignore）。
- 改交互或版式必须重跑一次端到端，并手动看三主题截图。
- 断言不写死具体条目数量，用状态与结构判断。
- 脚本里不写死除 Chrome 之外的本机路径；浏览器路径用 `CHROME_PATH` 覆盖。

## 9. 版本与发布

- 版本号唯一来源：根 `package.json`，`client/` 与 `server/` 三处同步。
- 版本位由改动性质决定：

| 改动 | 升位 |
|---|---|
| 数据结构 / 接口不兼容 | MAJOR |
| 新功能、版式重构、默认行为变化 | MINOR |
| 修缺陷、样式文案、内部重构 | PATCH |

- **版本位默认自动判定**：`release` 不传版本位时按信号归位（提交前缀 > CHANGELOG 分类 > 改动路径），`feat:` / 「新增」「移除」→ MINOR，其余 → PATCH；破坏性变更（`BREAKING CHANGE` / 前缀 `!`）脚本中止，需显式 `--major`。
- **三类操作不混用**：
  - `npm run release`（归档确定版本）：回归 + 过门禁 → 定版本位（默认自动判定 patch/minor，破坏性变更需显式 `--major`）→ 构建通过 → 升版本 → 冻结 CHANGELOG → `release: vX.Y.Z` 提交（标题固定，要点自动汇总进正文与 CHANGELOG「调整」段）+ 注解标签 `vX.Y.Z` → `push --follow-tags` → 同步服务器；不再手工 `git commit` / `git push`。
  - `npm run push`（快照交付）：不升版本、不开版本节；构建通过 → 要点记入 CHANGELOG 未发布段 → `chore:` 提交 + 当前版本号 tag（已存在则跳过打标签）→ `push --follow-tags` → 调 `ship` 同步服务器；用于需要把改动落到 GitHub 但不归档版本的日常交付，替代手工 `git commit` / `git push`。
  - `npm run ship`（只推产物）：只把本机构建产物同步到服务器，不升版本、不打标签、不动 Git；连后端并重启用 `npm run ship:server`。
- **触发权限**：发版命令（`npm run release`）、快照命令（`npm run push`）与推产物命令（`npm run ship`）都必须由用户明确确认后执行，助手不自动跑；自测通过、改动先留在工作区，不擅自升版本、提交、打 tag、推送或部署。只有用户明确说「发版 / 发布 / 跑 release」才执行发版。
- **默认节奏**：发版不是默认收尾；改完代码、两端构建与接口自测通过后，默认 `ship` 推产物。需要把改动提交并推 GitHub 但不升版本用 `push`；发版仅在需要归档一个确定版本时手动执行。
- **版本号占用**：纯文档、测试、依赖升级不单独占版本号，随下一次发版一起发。
- **CHANGELOG**：日常要点由 `push` 记入「未发布」暂存段；`release` 发版时把暂存段条目冻结为新版本节并清空暂存段。分类与写法见 `docs/GIT-RULES.md`。
- 打版后用 `grep -rn "<旧版本>"` 确认没有残留。
- 提交信息格式、tag 规则、CHANGELOG 细则见 `docs/GIT-RULES.md`，本文件不重复。

## 10. 部署

- 端口规则：**本机前端 5101 起、本机 API 与线上同为 3101 起**，本机 API 端口号直接对齐服务器端口号。同机多项目按顺延排：前端 5101 / 5102 / 5103，API 与线上同为 3101 / 3102 / 3103。本项目三个号固定为 5101 / 3101 / 3101，不要临时改。
- 形态：单进程，后端托管 `client/dist`，服务器只开 3101。
- 服务器路径 `/opt/apps/plan-todo-list`，服务 `plan-todo-list.service`，数据在 `server/data`（覆盖部署时不动）。
- 服务器不构建、不装依赖；产物由本机 `npm run ship` / `npm run ship:server` 推送。
- 发布**只用本项目脚本**：`npm run ship`（只推产物）、`npm run push`（快照交付）、`npm run release`（发版）。`_shipkit` 的 `ship.mjs` / `release.mjs` 是给其他项目用的——配置字段不同、且不写 CHANGELOG，混用会出现两套配置打架。
- 应用没有登录体系，只在内网用，不要直接映射到公网。

## 11. 禁止事项

- 禁止提交 `dist/`、`node_modules/`、`release/`、`plan.db`、`deploy/host.json`。
- 禁止在前端组件里直接 `fetch`，统一走 `api/index.js`。
- 禁止把状态映射规则在前后端各写一份不一致的版本。
- 禁止在组件里写字面色值和硬编码 px 圆角。
- 禁止只改一套主题就交付。
- 禁止没构建、没自测就说完成。

## 12. 已知陷阱

通用环境 / 工具陷阱（旧 dist、探活重试、Windows 执行位、`scp -P` / `ssh -p`、`better-sqlite3` ABI 等）见 `AGENTS.template.md` 第 12 节，这里只记录本项目专属项。

| 现象 | 原因 | 正确做法 |
|---|---|---|
| 日程页标题与日期重叠、页头缩成 43px | 给 `.page-head` 加了 `max-width`，而 `.page` 是 flex column，子项被压 | 页头不限宽，宽度靠父级控制 |
| 宽屏下 tabbar 铺满整行 | 给 tabbar 写了 `left: 0; right: 0` | tabbar 用 `left: 50% + translateX(-50%)` 加 `width: min(560px, 100%)` |
| 旧纸票根删除打孔后顶部留个孤零零的凹口 | 只删了左右两排孔，没处理顶部弧 | 顶部凹口是票根语义，保留；左右孔不要再加回 |
| 新组件样式被莫名套上卡片背景和圆角 | 用了 `.group` / `.row` 这类与 `base.css` 同名的类，scoped 挡不住全局选择器 | 组件内类名加专属前缀（如 `fz-`），不要复用全局类名 |

## 13. 术语

| 词 | 含义 |
|---|---|
| 时段 | 一天里的五个固定时间片，可在设置里改起止时间 |
| 票根 | 一个时段对应的卡片，含编号、虚线撕口、DONE/VOID 戳 |
| 作废（VOID） | 该时段整体不算数，进度清零，可在记录页恢复 |
| 骨架 | 库里没有该时段时的占位票根，只展示不落库 |

---

规则变更直接改本文件；每条新规则补一句「为什么」，否则下次会被绕过。
