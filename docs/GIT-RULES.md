# Git 规则

从项目已有的提交历史（v1.4 → v1.23.8）和 `deploy/release.mjs` 的实际行为归纳，不是另起一套。

## 分支

- 只有 `main`，直接提交，不建 feature / release 分支。
- 远端 `origin` = `https://github.com/appkr-cn/plan-todo-list.git`。
- 发版不切分支，发完仍在 main 上继续。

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
| `chore` | 依赖、行尾、忽略规则、快照交付的提交（`npm run push`） | 1 |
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

- **自动判定**：`release` 不传版本位参数时，按信号自动归位，优先级 提交前缀 > CHANGELOG 分类 > 改动路径：`feat:` / 未发布段「新增」「移除」→ MINOR；`fix:` / `refactor:` / `style:` / `chore:` / `docs:` / `test:` /「修复」「调整」→ PATCH。
- **MAJOR 不自动授予**：命中 `BREAKING CHANGE` 或前缀 `!` 等破坏性信号时脚本中止，需人工确认后显式 `--major`。
- 显式覆盖：`--bump patch|minor|major` 最高优先，其次 `--major` / `--minor`；`--no-auto` 关闭自动判定、默认 PATCH。

## 标签

- 格式 `vX.Y.Z`，与 `package.json` 版本严格一致。
- 注解式（`git tag -a`），消息写这一版的要点，不写「release」。
- 推送用 `git push origin main --follow-tags`，保证 tag 与提交同时到远端。
- 标签只增不改：发错了用更高版本覆盖，不删旧 tag、不移动 tag。

## CHANGELOG

```markdown
## v1.23.7 — 2026-12-09

### 调整

- 日程页页头留白收紧同步到手机端：`.page-head` 的 4px 下边距从桌面媒体查询提到组件级，所有宽度统一生效。手机端（430px）晨白 37→17、旧纸 42→22，与桌面一致。
```

- 标题固定 `## vX.Y.Z — YYYY-MM-DD`（全角破折号前后各一个空格）。
- 段落用 `### 新增` / `### 调整` / `### 修复` / `### 移除`，按需出现，不要空段。
- 条目写「改前 → 改后」的实测值，便于回溯；纯内部重构写清动机。
- 新版本插在文件顶部、`# 变更记录` 下方，不追加到末尾。
- **未发布段**：`## 未发布` 是日常条目的暂存区。`deploy/push.mjs` 把 `--notes` 按 `--category`（默认「调整」）追加到该段对应分类小节，重复条目跳过；不开版本节、不升版本。
- **冻结**：`deploy/release.mjs` 发版时把未发布段累积条目按分类搬进新版本节，并入本次 `--notes`（归「调整」），随后清空暂存段。

## 不入库

```
node_modules/
dist/
release/
server/data/*.db  (*.db-journal / -wal / -shm)
docs/screenshots/
deploy/host.json              # 含服务器地址
.DS_Store
*.log
```

`CHANGELOG.md`、`docs/`、`deploy/*.mjs` 都入库。

## 发布

三类操作不混用：

| 命令 | 做什么 | 动 Git | 升版本 | 打 tag |
|---|---|---|---|---|
| `npm run release` | 归档确定版本 | 提交 + tag + 推库 | 是（自动判位） | 新版本 tag |
| `npm run push` | 快照交付 | 提交 + tag + 推库 | 否 | 复用当前版本号（已存在跳过） |
| `npm run ship` | 只同步产物 | 否 | 否 | 否 |

### release（发版）

```powershell
npm run release
```

顺序固定：

1. 采集信号，自动判定版本位（`--bump` / `--major` / `--minor` 可显式覆盖；`--no-auto` 关闭）
2. 过门禁：tag 是否已存在、今天是否已发过版（当天再发加 `--force`）
3. `npm run build`
4. 三处 `package.json` 升版本号
5. 把 CHANGELOG「未发布」段冻结为新版本节（并入 `--notes`）
6. `git add -A` → `git commit -m "release: vX.Y.Z" -m "<自动要点>"`（标题固定，不动；要点自动汇总，`--message` / `--notes` 可覆盖）
7. `git tag -a vX.Y.Z -m "<要点>"` → `git push origin main --follow-tags`
8. 打包 `client/dist` → scp 到服务器 → 原子替换 → 写 `VERSION` → 健康检查

自动要点同时写进提交正文和 CHANGELOG「调整」小节：领先远端的提交按 `feat→新增 / fix→修复 / 其它类型→样式·重构·文档…` 压成条目，未发布段已有的条目不重复。

### push（快照交付）

```powershell
npm run push
```

不升版本、不开版本节：构建 → 要点记入「未发布」段 → `chore: <要点>` 提交 → 复用当前版本号 tag（已存在则跳过）→ 推库 → 调 `ship` 同步服务器。

### 脚本选项

- `release`：`--bump patch|minor|major`、`--major` / `--minor`、`--no-auto`、`--server`、`--no-ship`、`--no-bump`、`--force`、`--dry-run`、`--message` / `--notes`
- `push`：`--category 新增|调整|修复|移除`、`--server`、`--no-ship`、`--dry-run`、`--message` / `--notes`
- `ship`：`--server`、`--restart`、`--dry-run`

## 两条不许

- **不许**把 `dist/`、`node_modules/`、`release/`、数据库文件提交上去。
- **不许**为了凑版本号而压低改动级别；版本位只由改动性质决定。

---

来源：`git log`（截至 `a194da0`）与 `deploy/release.mjs`、`deploy/push.mjs`。规则变更请直接改本文件，不要只在提交信息里口头约定。
