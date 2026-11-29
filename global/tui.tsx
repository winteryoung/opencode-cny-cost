/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui";
import { Show, createSignal } from "solid-js";
import { formatCny, isCacheUsable, loadCnyPerUsd, readCachedRate } from "./rate.ts";

/** 拉取失败且没有可用缓存时的提示。 */
const RATE_UNAVAILABLE_MESSAGE = "无法获取 USD 兑 CNY 汇率，已隐藏费用金额。";

/** 缓存超过 10 天时的提示。 */
const RATE_STALE_MESSAGE = "汇率缓存已超过 10 天，金额按旧汇率估算。";

/**
 * 在输入框 footer 追加会话累计人民币费用。
 *
 * 锚点是 `prompt.footer` 的 append：内置 footer 插件（`opencode.prompt.footer`）
 * 也 append 到同一路径，插件按启用顺序渲染，本插件排在内置之后，因此金额位于整行最右。
 *
 * 汇率在插件启动时取一次：先用缓存即时渲染，联网结果回来后更新一次；
 * 之后整个进程复用，不随会话切换或消息刷新重新取价。
 */
export default Plugin.define({
  id: "opencode-cny-cost",
  setup(context) {
    const cached = readCachedRate();
    const [cnyPerUsd, setCnyPerUsd] = createSignal(
      cached && isCacheUsable(cached.fetchedAt) ? cached.cnyPerUsd : undefined,
    );

    // 不阻塞首屏：loadCnyPerUsd 不会 reject，失败原因以 toast 呈现。
    void loadCnyPerUsd()
      .then((result) => {
        if (result.cnyPerUsd === undefined) {
          setCnyPerUsd(undefined);
          context.ui.toast.show({
            message: RATE_UNAVAILABLE_MESSAGE,
            variant: "error",
          });
          return;
        }

        setCnyPerUsd(result.cnyPerUsd);
        if (!result.fresh) {
          context.ui.toast.show({
            message: RATE_STALE_MESSAGE,
            variant: "error",
          });
        }
      })
      .catch(() => {});

    return context.ui.slot({
      append: "prompt.footer",
      render: (props) => {
        // 必须在 JSX 内读取 props.sessionID，解构会丢响应式。
        const amount = () => {
          const rate = cnyPerUsd();
          if (!props.sessionID || rate === undefined) return "";
          return formatCny(context.data.session.cost(props.sessionID), rate);
        };

        return (
          <Show when={amount()}>
            <text fg={context.theme.text.muted}>{amount()}</text>
          </Show>
        );
      },
    });
  },
});
