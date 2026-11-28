# 方案：trivia

> 记忆：`docs/memory/trivia.md`

> 工作流状态：知识已沉淀

## 目标

把 backlog 三项一次收口：汇率缺失或过期时 TUI 报错、`tui.tsx` 在 VS Code 与 `check` 中无类型报错、AGENTS.md 精简且与现状一致，并补中文 README、推送到 GitHub 公开仓库。

## 待决策

- 无

## 需求

- 拉取失败且缓存不可用时（无缓存、缓存损坏、`fetchedAt` 缺失/非法/晚于当前时间）报错并隐藏金额；缓存可用但距今超过 10 天时仍展示缓存汇率并报错；拉取成功或缓存合法且未超 10 天时不提示。
- 不控制提示频次：每次启动失败即弹，不做持久去重。
- 删除 `FALLBACK_CNY_PER_USD`，不再有 6.65 常量兜底。
- 有可用缓存时金额展示规则与位置不变（0 值隐藏、`¥<0.01`、两位小数）。
- `npm run check` 覆盖 `.tsx` 且通过；VS Code 打开 `global/tui.tsx` 无报错。
- `npm test` 通过，覆盖新鲜度判定与加载结果的新分支。
- AGENTS.md 精简重写后，命令、安装产物、类型检查范围与实际一致，工作流状态列表与任务文件约定原样可用。
- 任务收口时删除 `docs/backlog.md` 中这三行。
- 新增中文 `README.md`，覆盖功能、安装、缓存与汇率规则、开发命令。
- 代码与文档提交后推送到 GitHub，并把仓库设为 public。

## 实现思路

- 汇率加载从返回裸数字改为结构化结果（汇率可缺省、来源、是否新鲜），新鲜 = `fetchedAt` 合法且距今在 0–10 天内（未来时间视为不可用）；用纯函数与 TTL 常量实现。可用汇率只来自联网或缓存，不再有常量兜底。
- `tui.tsx` 在拉取失败且缓存不可用时隐藏金额并调 `context.ui.toast.show`（error），缓存过期时保留金额并提示；不阻塞首屏，`loadCnyPerUsd` 仍不 reject。
- 类型：加 `@opentui/solid`、`@opentui/core`、`solid-js`、`@opencode/theme` 为 devDependencies；`global/tsconfig.json` 补全为自包含 project，根 tsconfig 与 `check` 纳入 `.tsx`。
- AGENTS.md 精简重写；backlog 三行随任务收口删除。

## 范围

**不做**

| # | 内容 |
|---|---|
| 1 | 接管内置 `$` 展示或改 `opencode.json` 定价 |
| 2 | 改缓存路径、文件名或字段结构 |
| 3 | 后台定时刷新汇率或失败重试 |
| 4 | 引入日期库或状态管理库 |

**落点**

| 路径 | 做什么 |
|---|---|
| `global/rate.ts` | 删除兜底常量、结构化加载结果与新鲜度判定 |
| `global/rate.test.ts` | 更新兜底相关用例，新增新鲜度与缺省汇率用例 |
| `global/tui.tsx` | 错误 toast 与无汇率时隐藏金额 |
| `global/tsconfig.json` | 自包含的类型配置 |
| `tsconfig.json` | 覆盖 `.tsx` |
| `package.json` | devDependencies 与 `check` 脚本 |
| `package-lock.json` | 依赖锁定 |
| `AGENTS.md` | 整体精简重写 |
| `docs/design.md` | 记录新的报错行为 |
| `docs/backlog.md` | 删除已收口的三行 |
| `README.md` | 新增中文说明 |

## 对外契约

| 编号 | 面 | 变更前 | 变更后 | 消费者 | 兼容性 |
|---|---|---|---|---|---|
| C1 | 页面 | 状态栏只显示金额 | 无可用汇率时隐藏金额并弹错误 toast；缓存过期时仍显示缓存金额并弹 toast | TUI 用户 | 新增 |
| C2 | 数据 | 缓存 `{ cnyPerUsd, fetchedAt }` | 不变 | 插件自身 | 兼容 |
| C3 | 工具·CLI | `npm run check` 只查 `.ts` | 同时查 `.tsx` | 开发者 | 兼容 |
| C4 | 外部资源 | 仅本地 git 仓库 | GitHub public 仓库 + 中文 README | 使用者/贡献者 | 新增 |

## 后续待办

- 无
