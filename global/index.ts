import { Plugin } from "@opencode/plugin";

/**
 * 无 server 逻辑的入口：OpenCode 要求插件目录同时提供 server 入口才会加载，
 * 费用展示全部在 `tui.tsx`，这里只登记一个空的 server 插件。
 */
export default Plugin.define({
  id: "opencode-cny-cost",
  async setup() {},
});
