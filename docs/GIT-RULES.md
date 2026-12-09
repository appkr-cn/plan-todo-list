# Git 规则

从项目已有的提交历史（v1.4 → v1.23.8）和 `deploy/publish.mjs` 的实际行为归纳，不是另起一套。

## 分支

- 只有 `master`，直接提交，不建 feature / release 分支。
- 远端 `origin` = `https://github.com/appkr-cn/plan-todo-list.git`。
- 发版不切分支，发完仍在 master 上继续。

## 提交信息

格式：

```
<type>: <中文描述>
```

| type | 用于 | 历史次数 |
|---|---|---|
| `style` | 视觉、间距、字体、配色调整，不改行为 | 33 |
| `feat` | 新功能、新组件、新交互 | 16 |
| `fix` | 修缺陷 | 7 |
| `docs` | README、部署文档、注释 | 3 |
| `refactor` | 不改外部行为的重构 | 2 |
| `build` | 构建配置、打包脚本 | 1 |
| `chore` | 依赖、行尾、忽略规则 | 1 |
| `release` | 发版提交，后接版本号，如 `release: v1.23.8` | — |

写法要求：

- 一句说清「改了什么、对使用者意味着什么」，不写「优化若干」「修复问题」。
- 带具体数值，例如 `style: 桌面日程页页头留白减半 (v1.23.6)`。
- 一次提交只做一件事；重构和改行为不要混在一条里。

历史例外：v1.19–v1.23.2 期间有一批提交没有前缀（如 `v1.23.0 首页加连续打卡与28天热力带`），自 `41e0f4e` 起统一为前缀格式，新提交不再沿用旧写法。

## 版本号

语义化版本，**三处 `package.json` 同步**：根、`client/`、`server/`。

| 改动性质 | 升哪一位 | 例子 |
|---|---|---|
| 样式、文案、修 bug | PATCH | 1.23.5 → 1.23.6 |
| 新功能、新交互 | MINOR | 1.22.0 → 1.23.0 |
| 数据不兼容、接口契约变更 | MAJOR | — |

`client/vite.config.js` 只复制版本号，不独立维护。

## 标签

- 格式 `vX.Y.Z`，与 `package.json` 版本严格一致。
- 注解式（`git tag -a`），消息写这一版的要点，不写「release」。
- 推送用 `git push origin master --follow-tags`，保证 tag 与提交同时到远端。
- 标签只增不改：发错了用更高版本覆盖，不删旧 tag、不移动 tag。

## CHANGELOG

```markdown
## v1.23.7 — 2026-12-09

### 调整

- 日程页页头留白收紧同步到手机端：`.page-head` 的 4px 下边距从桌面媒体查询提到组件级，所有宽度统一生效。手机端（430px）晨白 37→17、旧纸 42→22，与桌面一致。
```

- 标题固定 `## vX.Y.Z — YYYY-MM-DD`（全角破折号前后各一个空格）。
- 段落用 `### 新增` / `### 调整` / `### 修复`，按需出现，不要空段。
- 条目写「改前 → 改后」的实测值，便于回溯；纯内部重构写清动机。
- 新版本插在文件顶部、`# 变更记录` 下方，不追加到末尾。

## 不入库

```
node_modules/
dist/
release/
server/data/*.db  (*.db-journal / -wal / -shm)
docs/screenshots/
deploy/sync.config.json      # 含服务器地址
.DS_Store
*.log
```

`CHANGELOG.md`、`docs/`、`deploy/*.sh`、`deploy/*.mjs`、`deploy/*.service`、`deploy/nginx-site.conf` 都入库。

## 发版流程

一条命令：

```powershell
npm run release
```

它等价于下面这串手工步骤，顺序固定：

1. 升 patch 版本号，同步三处 `package.json`
2. 在 `CHANGELOG.md` 顶部插入 `## vX.Y.Z — 日期`
3. `npm run build`
4. `git add -A` → `git commit -m "release: vX.Y.Z"`
5. `git tag -a vX.Y.Z -m "<要点>"`
6. `git push origin master --follow-tags`
7. 打包 `client/dist` → scp 到服务器 → 原子替换 → 写 `VERSION` → 健康检查

只想同步服务器、不升版本不发 tag：`npm run ship`（只前端）或 `npm run ship:server`（连后端并重启）。

## 两条不许

- **不许**把 `dist/`、`node_modules/`、`release/`、数据库文件提交上去。
- **不许**为了凑版本号而压低改动级别；版本位只由改动性质决定。

---

来源：`git log`（截至 `a194da0`）与 `deploy/publish.mjs`。规则变更请直接改本文件，不要只在提交信息里口头约定。
