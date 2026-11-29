# opencode-cny-cost

让 OpenCode TUI 的输入框状态栏用人民币显示当前会话的累计费用。

```text
> 修一下登录页的按钮样式              ¥0.07
```

## 安装

```bash
git clone https://github.com/winteryoung/opencode-cny-cost.git
cd opencode-cny-cost
npm install
npm run install:plugin
```

重启 OpenCode 生效，不用改任何配置。

## 使用说明

- 金额显示在输入框 footer 整行最右（内置 `$`/上下文占用那一组的右边）；内置的 `$` 展示（footer、侧栏、`/stats`、模型价目）保持原样。
- 会话成本为 0 时不显示；不足 1 分钱显示 `¥<0.01`，其余保留两位小数。
- 终端太窄、内置 `$` 被隐藏时，`¥` 仍然显示。
- 汇率自动获取，失败时用本地缓存兜底。
- 既拿不到汇率、也没有可用缓存时，隐藏金额并提示错误，不会用写死的汇率凑数。
