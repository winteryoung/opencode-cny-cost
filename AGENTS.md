# AGENTS.md

OpenCode TUI 插件工程：在会话里按人民币显示费用。

## 0. 事实与定位

- 源代码在 `global/`；`npm run install:plugin` 把整个目录复制到 `~/.config/opencode/plugins/opencode-cny-cost/`（含 `index.ts`、`tui.tsx`、`rate.ts`、`rate.test.ts`、`tsconfig.json`）。OpenCode 自动发现插件，不需要写 `cli.json`。
- OpenCode 库内成本恒为 USD（`session_v2.cost`、`session_message.data.cost`），本插件只读，不改库、不改 `opencode.json` 定价。
- 内置 `$` 展示（输入框 footer、侧栏 `$… spent`、`/stats`、模型价目）保持原样，不由本项目接管。
- 没有可信汇率时隐藏金额并弹 error toast，不存在常量兜底。

## 1. 命令

```bash
npm test               # vitest 单次
npm run check          # tsc --noEmit，覆盖 .ts 与 .tsx
npm run install:plugin # 把 global/ 整目录同步到全局插件目录
```

## 2. 手动安装原则

改代码过程中不要自动往 opencode 全局配置写东西；需要用户同意后才执行 `npm run install:plugin`。

## 3. 工作流状态

只使用以下状态，写在 plan 的 `> 工作流状态` 行，逐字一致：

1. 方案讨论
2. 方案复核中
3. 方案复核通过
4. 执行中
5. 实现复核中
6. 实现复核通过
7. 知识已沉淀

## 4. 任务文件

plan 固定 `docs/plan/<task>.md`，memory 固定 `docs/memory/<task>.md`；小节职责与写法由 `/plan-start` 的约定给定，这里不复述。

## 5. 代码约定

- 汇率拉取、缓存读写、新鲜度判定、金额格式化的纯函数放 `global/` 下的 `.ts`，配同名 `.test.ts`；只测纯逻辑，不 mock TUI。
- `global/tsconfig.json` 是自包含的类型配置（不 `extends` 根配置，否则整目录复制后会缺父文件）；根 `tsconfig.json` 与 `npm run check` 同时覆盖 `.tsx`。
- `.tsx` 文件头必须写 `/** @jsxImportSource @opentui/solid */`；类型检查通过不等于界面正确，改完仍需安装后在 TUI 里实测。
- 界面文案与注释用中文；不引 moment/dayjs 之类的日期库。
- `solid-js` 锁在 1.x：`@opentui/solid@0.9.9` 的 peer 是 `solid-js ^1.9.12`，升级到 2.x 只告警不报错，别升。
