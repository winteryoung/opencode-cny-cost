# opencode-cny-cost

在 OpenCode TUI 输入框状态栏按人民币显示当前会话的累计费用。

## 功能

- 只读会话累计成本（OpenCode 库内以 USD 记录），按汇率换算成人民币，在 `prompt.footer.status` 位置追加 `¥0.07` 这样的金额。
- 成本为 0 或非法时不渲染整块；`0 < 金额 < 0.01` 显示 `¥<0.01`；其余保留两位小数。
- 窄终端下即使内置 `$` 金额被隐藏，`¥` 仍会显示。
- 内置的 `$` 展示（输入框 footer、侧栏、`/stats`、模型价目）保持原样，本项目不接管。

## 安装

要求：已安装 OpenCode，并把仓库克隆到本地。

```bash
npm install
npm run install:plugin
```

`npm run install:plugin` 会把 `global/` 整目录同步到 `~/.config/opencode/plugins/opencode-cny-cost/`，OpenCode 启动时自动发现，不需要改 `cli.json` 或 `opencode.json`。插件没有 server 逻辑，`index.ts` 只是空入口，界面代码在 `tui.tsx`。

## 汇率与缓存

- 启动时以 2 秒超时请求一次 [Frankfurter](https://www.frankfurter.app/)（`base=USD&symbols=CNY`），整个进程复用，不随会话切换或消息刷新重新取价。
- 缓存路径：`~/.local/share/opencode/opencode-cny-cost.json`，内容形如：

  ```json
  { "cnyPerUsd": 6.6544, "fetchedAt": "2026-11-28T19:09:34.966Z" }
  ```

- 首屏优先用缓存即时渲染；联网成功后写缓存并更新金额。
- 拉取失败时读缓存，按 `fetchedAt` 判定是否新鲜（可解析且距今 0–10 天，晚于当前时间不可用）：
  - 缓存有效且新鲜：正常显示金额，不提示。
  - 缓存有效但超过 10 天：仍显示缓存金额，同时弹 error toast 提示汇率已过期。
  - 缓存缺失、损坏、汇率非法或 `fetchedAt` 缺失/非法：隐藏金额，并弹 error toast。
- 没有常量兜底汇率；没有可信汇率就不显示金额。

## 开发

```bash
npm test               # vitest 单次
npm run check          # tsc --noEmit，覆盖 .ts 与 .tsx
npm run install:plugin # 同步 global/ 到全局插件目录
```

- 纯逻辑（汇率拉取、缓存读写、新鲜度判定、金额格式化）在 `global/rate.ts`，测试在 `global/rate.test.ts`。
- `.tsx` 文件头必须写 `/** @jsxImportSource @opentui/solid */`。
- 类型检查通过不等于界面正确，改动 TUI 后需要安装并在 TUI 里实测。
