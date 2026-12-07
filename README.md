# 每日日程

按「早上 / 上午 / 中午 / 下午 / 晚上」五个时段安排每天要做的事，逐项打卡、写时段小结，完成后归档成历史记录。

## 技术栈

- 前端：Vue 3 + Vite + Pinia + Vue Router
- 后端：Express + better-sqlite3
- 数据：`server/data/plan.db`（首次启动自动建表并灌入示例数据）

## 启动

```bash
# 安装依赖
npm install
npm --prefix server install
npm --prefix client install

# 开发（后端 3001 + 前端 5173，前端已代理 /api）
npm run dev

# 生产
npm run build
npm start          # http://localhost:3001
```

## 页面

| 导航 | 内容 |
| --- | --- |
| 首页 | 创建日程入口 / 当日五时段状态条；当月打卡月视图 |
| 日程 | 当日打卡清单：总进度、分时段进度、逐项打卡、时段小结 |
| 记录 | 历史日程倒序列表，点日期查看当日只读详情 |
| 设置 | 时段管理、项目管理、恢复示例数据、清空数据 |

## 关键规则

- **时段分组快照**：每次保存时段配置会推进 `config_group`（如 `g2`）。创建日程时把当时的时段名称、时间、项目标签写入 `schedule_periods` / `schedule_items`，之后改配置不影响历史数据。
- **归档**：全部事项打卡完成即自动归档；也可点「完成当日」手动归档；每天 23:55 后服务端会把当天仍为 `active` 的日程自动归档（`archived_by = auto`）。
- **草稿**：创建弹窗的选择实时写入 `localStorage`（`plan-draft:<日期>`），关闭弹窗再打开会恢复。
- **误触保护**：已选内容时点遮罩关闭会先出现一次确认，避免一次误触丢数据。
- **项目编号**：新增项目由系统自动分配 `item_01`、`item_02`…，创建后不可修改（只读展示），删除也不回收序号，保证后期按项目统计的连续性；示例项目保留原有语义 key（如 `morning_exercise`）。

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/bootstrap` | 时段、项目、今日日程、当月统计 |
| GET/PUT | `/api/periods` | 读取 / 保存时段配置（保存后推进分组） |
| GET/POST | `/api/items` | 项目列表 / 新建 |
| PUT/DELETE | `/api/items/:id` | 修改 / 删除项目 |
| GET | `/api/schedules/:date` | 按日期取日程详情 |
| POST | `/api/schedules` | 创建当日日程（写入快照） |
| PATCH | `/api/schedules/:id` | 更新打卡项与时段小结 |
| POST | `/api/schedules/:id/archive` | 归档（manual / auto / complete） |
| GET | `/api/records` | 历史列表（按日期倒序） |
| GET | `/api/records/:id` | 历史详情 |
| GET | `/api/month?month=YYYY-MM` | 月视图每日状态 |
| POST | `/api/admin/seed` | 补齐示例数据 |
| POST | `/api/admin/clear` | 清空全部日程记录（项目库、时段配置与绑定保留） |

## 自测

```bash
npm run build           # 前端静态检查
node tools/e2e.mjs      # 真实 Chrome 端到端：创建 → 打卡 → 归档 → 记录 → 设置
```

截图输出在 `docs/screenshots/`。
