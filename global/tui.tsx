/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui";
import { Show, createSignal } from "solid-js";
import {
  FALLBACK_CNY_PER_USD,
  formatCny,
  loadCnyPerUsd,
  readCachedCnyPerUsd,
} from "./rate.ts";

/**
 * 在输入框状态栏追加会话累计人民币费用。
 *
 * 汇率在插件启动时取一次：先用缓存（或 6.65）即时渲染，联网结果回来后更新一次；
 * 之后整个进程复用，不随会话切换或消息刷新重新取价。
 */
export default Plugin.define({
  id: "opencode-cny-cost",
  setup(context) {
    const [cnyPerUsd, setCnyPerUsd] = createSignal(
      readCachedCnyPerUsd() ?? FALLBACK_CNY_PER_USD,
    );

    // 不阻塞首屏：拉取失败由 loadCnyPerUsd 自行回退，不会 reject。
    void loadCnyPerUsd().then(setCnyPerUsd).catch(() => {});

    return context.ui.slot({
      append: "prompt.footer.status",
      render: (props) => {
        // 必须在 JSX 内读取 props.sessionID，解构会丢响应式。
        const amount = () =>
          props.sessionID
            ? formatCny(context.data.session.cost(props.sessionID), cnyPerUsd())
            : "";

        return (
          <Show when={amount()}>
            <text fg={context.theme.text.muted}>{amount()}</text>
          </Show>
        );
      },
    });
  },
});
