# 方案：opencode-cny

> 记忆：`docs/memory/opencode-cny.md`

> 工作流状态：知识已沉淀

## 目标

让 OpenCode TUI 在会话里按人民币显示费用，同时库内成本数据始终是 USD。

## 待决策

- 无

## 需求

- TUI 会话的输入框下方状态栏稳定显示会话累计费用的人民币金额，形如 `¥0.07`。
- 金额 = 会话累计 USD 成本 × 汇率，保留 2 位小数；成本为 0 时整块不显示；金额大于 0 且小于 0.01 时显示 `¥<0.01`。
- 汇率在每次 TUI 启动时联网拉取一次，整个进程生命周期内复用；不随会话刷新。
- 拉取成功时把汇率与获取时间写入缓存文件（`~/.local/share/opencode/opencode-cny-cost.json`）；拉取失败或返回异常时读该缓存。
- 缓存缺失或内容非法（非数字、≤0）时按初始化常量 6.65 显示。
- 金额随对话推进实时变化，不需要手动刷新或重开。
- 数据库里 `session_v2.cost` 与消息 `data.cost` 仍是 USD 原值，插件启用前后同一会话数值一致。
- 内置 `$` 展示（footer 成本、侧栏 `$… spent`、`/stats`、模型价目）保持原样，不消失也不改值。
- 除安装产物（全局插件目录）与缓存文件外，不给本机落下其他文件。

## 实现思路

在独立工程里写一个只读 TUI 插件，把会话累计 USD 成本按汇率换算后以 `¥` 追加到输入框状态栏。

- 工程：源码在 `D:\code\opencode-cny-cost\global\`，`npm run install:plugin` 把它同步到 `~/.config/opencode/plugins/opencode-cny-cost/`（`index.ts` + `tui.tsx` 自动发现，不改 `cli.json`）。
- 汇率：启动时请求 `https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY`（2s 超时），成功写缓存并采用，失败读缓存，仍无则用 6.65。
- 数据：只读 `context.data.session.cost(sessionID)`，不写库、不改模型定价。
- 渲染：`context.ui.slot({ append: "prompt.footer.status" })`，在 JSX 内读 slot props 的 `sessionID` 与成本以保持响应式。
- 边界：内置 `$` 展示、`/stats` 面板与侧栏一律不碰。

## 范围

**不做**

| # | 内容 |
|---|---|
| 1 | 修改数据库 `cost` 列或历史消息成本 |
| 2 | 在 `opencode.json` 覆盖模型定价 |
| 3 | 隐藏或替换内置 `$` 展示 |
| 4 | 定时刷新汇率或按会话重新取价 |
| 5 | 批量导出、重算历史会话的人民币成本 |
| 6 | 发布到 npm、或在 `cli.json` 里登记插件 |

**落点**

| 路径 | 做什么 |
|---|---|
| `global/index.ts` | 无 server 逻辑的入口，保证安装目录被识别为插件 |
| `global/tui.tsx` | slot 注册与 `¥` 渲染 |
| `global/rate.ts` | 汇率拉取、解析、缓存读写、回退与金额格式化的纯逻辑 |
| `global/rate.test.ts` | 覆盖解析异常、回退链与金额格式化的单测 |
| `global/tsconfig.json` | 运行时 JSX 指向 `@opentui/solid`，随安装复制 |
| `scripts/install.mjs` | 把 `global/` 同步到全局插件目录，保留目标目录里的其他文件 |
| `docs/plan/opencode-cny.md` | 本方案 |
| `docs/memory/opencode-cny.md` | 执行期调研缓存 |

## 对外契约

| 编号 | 面 | 变更前 | 变更后 | 消费者 | 兼容性 |
|---|---|---|---|---|---|
| C1 | 工具·CLI | TUI 会话状态栏只有 `$` 成本 | 状态栏追加 `¥` 会话累计金额 | 用户本人 | 兼容：只增显示 |
| C2 | 外部资源 | 启动时不访问汇率服务 | 每次启动请求一次汇率接口，失败时用上次缓存 | 无（仅本机插件） | 新增：离线时按缓存或初始化值 6.65 显示 |
| C3 | 数据 | 数据目录无本项目文件 | 新增 `opencode-cny-cost.json` 缓存 `{ cnyPerUsd, fetchedAt }` | 本机插件自身 | 新增：可随时删除，删除后回退 6.65 |

## 后续待办

- 无
