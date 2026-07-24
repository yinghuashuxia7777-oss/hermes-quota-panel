# Hermes Quota Panel · 余量面板

**Aggregated AI API quota & balance monitor for [Hermes Agent](https://hermes-agent.nousresearch.com) Desktop — Kimi for Coding, Codex (ChatGPT Pro/Plus OAuth) and DeepSeek — pinned to the window's top-right title bar.**

一款聚合多家 AI 服务余量的 Hermes 桌面插件：Kimi for Coding、Codex（ChatGPT OAuth）、DeepSeek，入口钉在窗口右上角标题栏。

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey.svg)
![Hermes Agent](https://img.shields.io/badge/for-Hermes%20Agent-orange.svg)

---

## Features

- **One glance, three providers** — click the `余量 / Quota` chip in the top-right title bar; a popover shows every provider's live quota in one place.
- **Kimi for Coding** — 5-hour window usage + weekly limit + membership tier, with reset countdowns.
- **Codex (ChatGPT OAuth)** — weekly rate-limit window percentage, red "limit reached" badge, additional model windows (e.g. GPT-5.x-Codex-Spark), credit status. Read-only use of the local Codex CLI / Desktop OAuth session — no password, no API key needed.
- **DeepSeek** — account balance (¥) with low-balance warning.
- **Attention dot** — the title-bar chip shows a red dot whenever any provider is ≥90% used, limit-reached, low on balance, or failing to respond.
- **Auto-refresh** — polls every 60 s, backend caches 20 s; manual refresh button included.
- **Fail-isolated** — one provider's outage never blocks the others; each card shows its own error state.
- **Theme-native** — built entirely on Hermes theme variables, adapts to every Hermes theme, light or dark.

## Screenshot

> _(screenshot slot — contributions welcome)_

```
┌─ 余量面板 ──────────────────────────────┐
│ Kimi for Coding              [高级版]   │
│  5小时窗口   剩 75 / 100  ▓▓░░░░░░ 3h后重置 │
│  每周限额    剩 95 / 100  ▓░░░░░░░ 6d后重置 │
│ Codex · ChatGPT Pro        [已达上限]   │
│  每周窗口    已用 100%    ▓▓▓▓▓▓▓▓ 4d后重置 │
│ DeepSeek                       [余额充足] │
│  ¥ 74.49 CNY                            │
└──────────────────────────────────────────┘
```

## Install

```bash
git clone https://github.com/yinghuashuxia7777-oss/hermes-quota-panel.git
cd hermes-quota-panel
./install.sh
```

Then **fully restart the Hermes desktop app once** (⌘Q / right-click → Quit, then reopen).
Plugin backends are mounted at app startup — this is a one-time step. The `余量` chip
appears in the top-right corner; click it and you're done.

<details>
<summary><b>Manual install</b> (what install.sh does)</summary>

```bash
# 1. Frontend (desktop plugin, hot-loaded by the app)
mkdir -p ~/.hermes/desktop-plugins/quota-panel
cp desktop-plugins/quota-panel/plugin.js ~/.hermes/desktop-plugins/quota-panel/

# 2. Backend (gateway-mounted API)
mkdir -p ~/.hermes/plugins/quota-panel/dashboard
cp plugins/quota-panel/dashboard/{manifest.json,plugin_api.py} \
   ~/.hermes/plugins/quota-panel/dashboard/

# 3. Enable the backend in ~/.hermes/config.yaml
#    plugins:
#      enabled:
#        - quota-panel
```

</details>

## Requirements & data sources

| Provider | What the plugin reads | Endpoint |
|----------|----------------------|----------|
| Kimi for Coding | `KIMI_API_KEY` (+ optional `KIMI_BASE_URL`) from `~/.hermes/.env` | `api.kimi.com/coding/v1/usages` |
| DeepSeek | `DEEPSEEK_API_KEY` from `~/.hermes/.env` | `api.deepseek.com/user/balance` |
| Codex | `~/.codex/auth.json` (your existing Codex CLI / Desktop sign-in, **read-only**) | `chatgpt.com/backend-api/wham/usage` |

Any provider that isn't configured simply shows a per-card notice — the rest keep working.

## Privacy

All credentials stay on your machine. The backend calls the three providers directly
from localhost and returns only parsed quota fields (limits / usage / balance) to the
UI. No telemetry, no third-party servers, no key material ever leaves the process.

## Uninstall

```bash
rm -rf ~/.hermes/desktop-plugins/quota-panel ~/.hermes/plugins/quota-panel
# remove `- quota-panel` from plugins.enabled in ~/.hermes/config.yaml
# restart the Hermes app
```

---

## 中文说明

**余量面板**把三家 AI 服务的额度/余额聚合到 Hermes 桌面版窗口右上角：

- **Kimi for Coding**：5 小时窗口 + 每周限额 + 会员等级，附重置倒计时
- **Codex（ChatGPT OAuth）**：每周限流窗口用量百分比、撞线红色警告、附加模型窗口、积分状态（直接读取本机 Codex 登录态，只读，无需密码）
- **DeepSeek**：账户余额（¥），余额过低时变红提醒

任一家余量告急（用量 ≥90%、撞线、余额不足、查询失败）时，右上角入口会出现**小红点**。面板每 60 秒自动刷新，某一家查询失败不影响其他家。

### 安装

```bash
git clone https://github.com/yinghuashuxia7777-oss/hermes-quota-panel.git
cd hermes-quota-panel
./install.sh
```

然后**完整重启一次 Hermes 桌面应用**（⌘Q 退出再打开，仅这一次）——插件后端在应用启动时挂载。
之后点击右上角「余量」即可查看。

### 数据源与隐私

密钥全部留在本机：Kimi / DeepSeek 读 `~/.hermes/.env`，Codex 只读复用 `~/.codex/auth.json`。
后端在本机直连三家接口，只把解析后的额度字段返回给界面，无任何外传。

## Keywords

`hermes` `hermes-agent` `hermes-plugin` `quota` `api-usage` `usage-monitor` `rate-limit`
`codex` `chatgpt` `chatgpt-pro` `openai-codex` `kimi` `kimi-for-coding` `moonshot`
`deepseek` `balance` `api-balance` `desktop-app` `余量面板` `额度查询` `用量监控`

## License

MIT — see [LICENSE](LICENSE).
