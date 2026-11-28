# 工作记忆：opencode-cny

## 环境与位置

- OpenCode v2.4.2（Windows，`C:\nvm4w\nodejs\node_modules\@opencode\cli\bin\opencode.exe`，单文件 Bun 二进制）。
- 全局配置：`C:\Users\Administrator\.config\opencode\`；已存在 `plugins\waypoint\`（index.ts 走 `@opencode/plugin`，是本地插件可解析依赖的实例）。
- 插件发现：`<global-config>/plugins/<name>/index.ts` + `tui.ts`（`opencode.ai/docs/cli/plugins` 明文），自动加载，无需写 `cli.json`；`cli.json` 里显式 `plugins` 只用于 CLI-only 包和传 `options`。
- 本任务插件名（用户定）：安装目录 `C:\Users\Administrator\.config\opencode\plugins\opencode-cny-cost\`，`Plugin.define` 的 id 也用 `opencode-cny-cost`。
- 本任务工程（用户定）：`D:\code\opencode-cny-cost\`，仿 `D:\code\waypoint` 的布局：源码 `global/`（安装后即插件目录内容）、`scripts/install.mjs` 手动同步、`docs/plan` + `docs/memory`、`AGENTS.md`；`global/tsconfig.json` 负责运行时 JSX（`jsxImportSource: @opentui/solid`）。
- 原 plan/memory 曾写在 `D:\code\elec-water-bill\docs\`，已复制到本工程；两边是否会漂移待用户确认处置（建议删除仓库外那份）。
- 汇率缓存改到 `C:\Users\Administrator\.local\share\opencode\opencode-cny-cost.json`：安装脚本会清掉目标目录里源码没有的文件，缓存不能放插件目录内。
- 数据库：`C:\Users\Administrator\.local\share\opencode\opencode.db`；`session_v2.cost` real、`session_message.data` JSON 里的 `cost` 均按生成时定价算好落库，改定价不重算历史（已在库中核对：会话 cost 与逐条消息 cost 一致）。

## 内置金额显示位置（二进制字符串核对）

- 输入框 footer（`opencode.prompt.footer`）：`_l = Intl.NumberFormat("en-US",{style:"currency",currency:"USD"})`，`showDetails` 为真时把 `_l.format(session.cost)` 拼进 usage 行。
- 侧栏（`opencode.sidebar.context`）：`Xl` 同款 USD 格式化，渲染 `$x.xx spent`。
- `/stats`（insights 面板）：`COST & TOKENS` 与 MODELS 行用硬编码模板 `$${cost.toFixed(2)}`，不走 Intl；模型价目 `$${input}/$${output}` 同样硬编码。
- 结论：没有全局货币开关；Intl 层与硬编码层混用，monkey-patch `Intl.NumberFormat` 只能覆盖一部分，会造成一屏内 `$`/`¥` 混用，故被否。理由只写 memory。

## slot 事实

- `prompt.footer` 与 `prompt.footer.status` 的 slot input 都来自同一个 `jr()`：`{ sessionID, mode, showDetails }`，是响应式 getter。
- Solid 中直接解构 props 会丢响应式，需在 JSX 内读 `props.sessionID` / `props.mode`。
- `context.data.session.cost(sessionID)` 在 slot 渲染计算内读取即可随消息更新（内置 `opencode.sidebar.context` 就是这样配合 `createMemo` 用的）。

## 已定方向（本轮拍板）

- 汇率：用户要每次 TUI 启动联网拉取，成功即落盘缓存，拉不到用缓存值；无缓存才用初始化常量 6.65（按实测现价取整，非猜测）。已否的备选：写死常量、纯 env 覆盖、拉不到就不显示、多源依次尝试（留作后续待办）。
- 展示：只追加 `¥`，内置 `$` 全部保留；放弃 replace 接管 footer（要复刻上下文占用、子会话计数、快捷键提示，升级易失配）。
- `/cny` 面板留到后续待办，不占本次范围。

## 未验证风险

- 本地插件 `tui.tsx` 的 JSX 转译：Bun 按就近 `tsconfig.json` 决定 jsx runtime，缺省会落到默认转换。已把 `tsconfig.json`（`jsx: react-jsx` + `jsxImportSource: @opentui/solid`）列为落点，实现阶段需实测插件是否加载、`<text>` 是否渲染。
- 若 `tsconfig.json` 方案不生效，备选：`import { jsx } from "@opentui/solid/jsx-runtime"` 直接调用工厂，避免 JSX 语法。
- 自动发现是否要求同时有 `index.ts`：docs 列出的发现路径是 `index.ts` + `tui.ts`，故保留 no-op server 入口；若无 `index.ts` 也能发现，可再精简。
- TUI 插件进程内 `fetch`：CLI 是 Bun 运行时，理论上全局 `fetch` 可用；需实测 `AbortSignal.timeout(2000)` 与 2s 超时表现，以及拉取发生在 setup 阶段会不会阻塞首屏。
- 写缓存用 `node:fs` 同步写 `rate.json`，失败（只读目录、权限）要静默降级，不能影响 UI 挂载。
- frankfurter 返回体为 `{ base, date, rates: { CNY: 7.x } }`；字段异常要按「拉取失败」走缓存，不要写入 NaN。
- 实测（2026-11-29，本机 Node fetch，无代理）：`https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY` 直连 200、611ms，返回 `{"amount":1,"base":"USD","date":"2026-11-27","rates":{"CNY":6.6544}}`；无需翻墙，2s 超时留有余量。
- 因此缓存的正常汇率在 6.6–6.7 量级；用户拍板把兜底常量按现价初始化为 6.65（已写进 plan，不再是 7.2）。
- 内置 footer 成本只在 `showDetails` 为真时出现（终端宽度 ≥80 或非中断态），我们的 `¥` 不跟这个开关绑定，窄终端下会只剩 `¥`。
