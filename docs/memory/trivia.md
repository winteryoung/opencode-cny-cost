# 工作记忆：trivia

## backlog 原文

`docs/backlog.md` 三行：
1. 清理 agents.md
2. 过期 10 天以上还获取汇率失败要报错
3. tsx vscode 里显示报错

## 代码现状（行号为当前 HEAD）

- `global/rate.ts:156-173` `loadCnyPerUsd` 吞掉所有失败，只返回 `number`；拉取失败 → 读缓存 → 缺/坏 → `FALLBACK_CNY_PER_USD`（6.65），调用方拿不到「失败」信号。
- `global/rate.ts:63-81` `parseCache` 已保留 `fetchedAt`（缺失时为空串），但没有地方消费它；`readCachedCnyPerUsd` 只返回汇率。
- `global/tui.tsx:20-25` 启动时用 `readCachedCnyPerUsd() ?? 6.65` 初始化信号，再 `void loadCnyPerUsd().then(setCnyPerUsd)`；没有 toast。
- 报错可用 API：`context.ui.toast.show({ title?, message, variant: "error" })`；`context.storage.store` 可持久化，但本轮不用（见 D6 结论）。
- `FALLBACK_CNY_PER_USD`（`rate.ts:18`）在 `loadCnyPerUsd` 末尾（171 行）与 `tui.tsx:4,21` 使用；测试 `rate.test.ts:3` 导入，220-251 三条用例断言「缓存缺失/非法/读盘抛错 → 6.65」。删除常量会牵动这三处与 tui 初值。
- 测试：`global/rate.test.ts` 293 行，其中 `loadCnyPerUsd 回退链` 8 条用例断言返回裸数字，改结构化结果时需同步调整。

## VS Code 报错根因（实测）

`npx tsc -p global/tsconfig.json --noEmit` 报 10+ 条，VS Code 用同一配置：

- TS5097：缺 `allowImportingTsExtensions`，而源码用 `./rate.ts` 带扩展名导入。
- TS2307：缺 `solid-js`、`@opencode/theme/tui`、`@opentui/core`、`@opentui/solid` 类型包。
- TS2875 / TS7026：`@opentui/solid/jsx-runtime` 不存在，JSX 无 `IntrinsicElements`。
- TS7016 / TS2300：`skipLibCheck` 未开启，第三方 `.d.ts` 噪音（`json-schema`、`@types/chai` 与 vitest 冲突）。

根 `tsconfig.json` 通过：`skipLibCheck: true`、`allowImportingTsExtensions: true`，但 `include` 只有 `global/**/*.ts` 与 `scripts/**/*.mjs`。

版本约束：`@opentui/solid@0.9.9` 的 peer 是 `solid-js ^1.9.12`，不能装最新的 2.0.4；`@opentui/core@0.9.9`；`@opencode/theme@2.4.2` 存在但不在 `node_modules`。`@opencode/plugin@2.4.2` peer 要求 `@opentui/* >=0.8`。

`global/tsconfig.json` 会被 `install.mjs` 整目录复制到插件安装目录，不能 `extends` 仓库根配置，否则安装副本缺父文件。

## AGENTS.md 与实际不符处

- 第 7 行称安装产物是「index.ts + tui.tsx」；实际整目录复制，还包括 `rate.ts`、`rate.test.ts`、`tsconfig.json`。
- 第 15 行称 `npm run check` 只覆盖 `.ts`，本轮会改。
- 第 42 行称「运行时配置在 `global/tsconfig.json`」，尚未验证 OpenCode 是否读它做 JSX 变换；重写时不要写成可验证性不明的断言。
- 重写硬约束：第 3 节 7 个工作流状态、第 4 节任务文件约定被 plan 协议引用，必须原样保留语义。

## 决策理由（D1–D5）

- D1 只弹 toast：不占 footer、不动金额契约，改动面最小。
- D2 无可信汇率即报错：6.65 是无依据猜测值，无缓存也照旧静默会误导；统一按「可信/不可信」判定，避免只处理过期这一种。
- 追加（用户直接要求）：删除 6.65 兜底常量。于是「无缓存 + 拉取失败」不再有可展示汇率，状态栏隐藏金额并报错；缓存过期的旧值仍展示并报错，因为它是真实历史数据而非猜测。
- D6 不控频次：拉取每进程只发生一次，天然一条；持久化去重为低频场景引入额外状态不值。
- D3 整体精简重写：借本轮把安装产物、check 范围等失真陈述一起纠正。
- D4 装依赖 + check 覆盖 `.tsx`：本地垫片只有 any，CI 也拦不住 `.tsx`，与「tsx 在 IDE 不报错」的目标不一致。
- D5 收口删三行：backlog 只保留未完成项。

## 已否决

- 保留 6.65 常量兜底：用户明确要求删除，无缓存即无金额可展示（D2 追加结论）。
- 修 VS Code 报错用本地 `declare module` 垫片：只消错误、没有真实类型，`.tsx` 仍进不了 `check`（D4 备选被否）。
- 接管内置 `$` 展示（monkey-patch `Intl.NumberFormat`）：`docs/design.md:28` 已记录否决理由，本轮不重提。
- 按天持久化去重提示：`storage.store` 会新增一份跨重启状态，收益不抵复杂度（D6 备选被否）。

## 环境事实

- 本机缓存 `~/.local/share/opencode/opencode-cny-cost.json`：`{"cnyPerUsd":6.6544,"fetchedAt":"2026-11-28T19:09:34.966Z"}`（新鲜）。
- 无 `.vscode/` 目录；无 `@opentui`、`solid-js`、`@opencode/theme` 安装。
- GitHub：无 `gh` CLI、无 `GITHUB_TOKEN`/`GH_TOKEN`；git credential manager 存有 `winteryoung` 的 token（scopes: gist、repo、workflow），已验证可调 `api.github.com`。仓库尚未创建，remote 为空，分支 `master`。
- 2026-11-29：曾误将「自己搞定凭据」理解为开始执行，装了 4 个 devDependencies；已 `git restore` package.json/package-lock.json 并 `npm prune`，工作区回到干净状态。plan 状态回退为 `方案讨论`，未经明确「开始执行」不写代码、不装依赖、不提交。
