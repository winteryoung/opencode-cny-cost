# 设计说明：opencode-cny-cost

插件在 TUI 输入框状态栏追加会话累计费用的人民币金额；库内成本与内置 `$` 展示都不动。

## 插件落点与渲染

- 会话累计成本从 `context.data.session.cost(sessionID)` 读取，只读，不写库、不改 `opencode.json` 定价。
- 显示位置是 `context.ui.slot({ append: "prompt.footer.status" })`；slot 的 props（`sessionID` / `mode` / `showDetails`）是响应式 getter，必须在 JSX 内读取，解构会丢响应式、金额不再随消息更新。
- `¥` 不跟 `showDetails` 绑定，所以窄终端（内置 `$` 隐藏）下仍会显示。
- 金额规则：成本为 0 或非法时不渲染整块；`0 < 金额 < 0.01` 显示 `¥<0.01`；其余保留两位小数。舍入用十进制移位，避免 `0.075` 这类二进制边界少进一位。

## 汇率回退链

- 启动时请求一次 Frankfurter（`base=USD&symbols=CNY`，2s 超时），整个进程生命周期复用，不随会话刷新。
- 先拿缓存值（或初始化常量 6.65）即时渲染，联网结果回来后更新一次，不阻塞首屏。
- 拉取成功即写缓存并采用；非 2xx、响应缺 `rates.CNY`、超时、抛错都算失败，读缓存；缓存缺失或非法（非数字、`≤0`）用 6.65。
- 拉取函数不会 reject，TUI 永远拿得到一个可用汇率。

## 缓存契约

- 路径 `~/.local/share/opencode/opencode-cny-cost.json`，内容 `{ cnyPerUsd, fetchedAt }`。
- 不放在插件安装目录：插件目录是 `global/` 的镜像，重装同步会覆盖或丢失，缓存必须落在数据目录。
- 目录不可建或文件不可写时静默降级，不影响 UI 挂载；删除缓存即回退 6.65。

## 内置 `$` 展示

- 输入框 footer（`opencode.prompt.footer`）与侧栏（`opencode.sidebar.context`）走 `Intl.NumberFormat(currency: USD)`；`/stats` 面板的 `COST & TOKENS`、MODELS 行与模型价目是硬编码 `$${cost.toFixed(2)}` 模板。
- 没有全局货币开关；Intl 层与硬编码层混用，monkey-patch `Intl.NumberFormat` 只能覆盖一部分，会造成同一屏内 `$`/`¥` 混用，故放弃接管，只做追加。

## 安装与发现

- 安装产物是 `~/.config/opencode/plugins/opencode-cny-cost/`（`index.ts` + `tui.tsx`），OpenCode 自动发现，不需要写 `cli.json`；`index.ts` 是无逻辑的 server 入口，只为满足「目录需同时有 server 入口」。
- `scripts/install.mjs` 只新增/覆盖同名文件，不删除目标目录里源码没有的文件。
- 运行时 JSX 依赖 `@opentui/solid`：`.tsx` 文件头写 `/** @jsxImportSource @opentui/solid */`，`global/tsconfig.json` 随之复制。
