# Command Code for Copilot Chat

Access Command Code models directly inside Copilot Chat — no new UI, no workflow changes.

**Already enjoying Command Code's pricing but missing Copilot's agent capabilities, tool integrations, and familiar interface?** This extension brings the entire Command Code model lineup into the Copilot Chat model selector, complete with **image understanding**, **adjustable reasoning depth**, and secure API key management.

## Why use this?

- **Extend Copilot, don't replace it.** There's no extra sidebar or interface to figure out — just additional models appearing in the dropdown you already know.
- **Full Copilot feature support.** Agent workflows, tool execution, custom instructions, MCP servers, and skills all continue to work seamlessly on Command Code models.
- **Direct image understanding.** Models from Claude, GPT, Gemini, Kimi, Qwen, and Grok handle image inputs natively through Command Code — no intermediate proxy or re-encoding step.
- **Bring your own key.** You control the billing, rate limits, and account. Credentials are persisted in the OS keychain, never written to config files or version control.

## Capabilities

### Complete model catalog in the picker

Every model available through Command Code's provider API appears right next to built-in options in the Copilot Chat selector — including Claude Opus 5/5.5, Claude Sonnet 5/5.5, GPT-5.5/5.6/6 (incl. 6.2 Astra/Sol, 6.3 Astra), Gemini 3.7 Flash/4 Neon, DeepSeek V4 Pro/Flash (incl. V4.1 Flash, Flash Fast and Flash Ultrafast), Kimi K3, Qwen 3.8 Max/Max Prime/Flash/Omni Flash, Qwen 4 Max, Tencent Hy4/Hy4 Flash, MiMo V2.6 Pro/Flash, GLM-5.3 Flash/FlashX, GLM-5.4, Amazon Ergo 1.0, Step 5, Grok 4.7, and many others. You can swap models in the middle of a conversation without resetting context.

### Live model discovery

The extension fetches the current model catalog from Command Code **once**, persists it locally, and only contacts the API again when you run **Command Code: Refresh Models** — there's no periodic background traffic.

- **Context stays accurate** — every model's reported context window mirrors the live `context_length` from the provider API.
- **New models appear automatically** — when Command Code ships a model that isn't in the bundled registry yet, it shows up in the picker on its own. Auto-discovered entries are suffixed with **"(fetched)"** so you can tell them apart; limited-time free variants (model id ending in `-free` or `:free`) are marked **"(fetched, free)"**, and the tooltip card shows the full upstream model id so they can't be confused with the paid model of the same name.
- **Conservative defaults** — until a model is verified and added to the registry in [`src/models.ts`](src/models.ts), auto-discovered entries assume vision support, reasoning/thinking enabled, tool calling on, and an estimated output budget of ⅛ of the context window (capped at 128K tokens).

### Plan-aware model list

Only need the models your Command Code plan includes? The **Show Models** setting (`commandcode-copilot.showModels`) trims the picker accordingly:

- **All** (default) — every model
- **GOAT** — only models included in the GOAT plan
- **PRO** — models included in the GOAT and Pro plans
- **MAX** — every model (Max plans include the full catalog)
- **Provider API** — every model (the pay-as-you-go Provider API serves the full catalog)

Only maintained registry models are filtered — auto-discovered `(fetched)` entries always stay visible.

### Per-model reasoning control

Models that support extended reasoning display a **Thinking effort** selector right inside the Copilot interface:

- `Off` — skip reasoning entirely for maximum speed
- `Light` — minimal reasoning suited to quick adjustments
- `Standard` — balanced reasoning for general-purpose use
- `Deep` — thorough reasoning aimed at challenging problems
- `Extra High` — deeper reasoning for the hardest problems
- `Max` — maximum reasoning depth, slowest responses

The exact list is per-model: each model offers only the tiers the Command Code catalog declares for it (`reasoningEfforts` in `GET /provider/v1/models`), so a model that tops out at `Deep` won't show `Max`, and `Off` is only offered when the catalog declares `off`. `Standard` is the default wherever a model supports it; otherwise the middle declared tier is used.

This preference is forwarded to the upstream provider as `reasoning_effort` and scoped to the currently selected model — no separate global configuration needed. Choosing `Off` sends `reasoning_effort: "off"`; omitting the field is not enough because thinking-capable models default to reasoning upstream.

<p align="center">
  <img src="resources/screenshots/picker.png" alt="Command Code models in the Copilot Chat model picker with per-model Thinking effort dropdowns" width="800">
</p>

### Image input support

Models with vision capabilities (Claude Opus/Sonnet 5, GPT-5.4+, Gemini, Kimi K3, Qwen 3.7+, Grok 4.5, and others) accept image attachments directly in the conversation — no encoding workaround, no added round-trip delay.

### Full Copilot integration

Since this extension registers through Copilot's built-in provider interface, every native capability remains available:

- **Agent mode** — handle complex, multi-step workflows autonomously
- **Tool calling** — edit files, run terminal commands, search the workspace, interact with Git, execute tests
- **Instructions & skills** — your `.instructions.md`, `AGENTS.md`, and custom skills continue to function normally
- **Zero-data-retention** — enable with a single toggle; traffic is directed exclusively through ZDR-compliant endpoints
- **Cache-friendly sessions** — each conversation reuses one stable `CommandCode-Session-Id` value, so Command Code can cache repeated context and Provider API requests meet the conversation session requirement automatically

### Per-turn tokens, prompt-cache usage, cost, and trace IDs

After every completed request the extension updates a **Command Code Usage** item in the status bar from the current conversation session's cumulative totals — for example `In 5k · Out 16 · Cached 5k · Hit 95.6% · Session ~$0.0009`. The compact label shows **session only**: there is no per-turn figure in the status bar. Per-turn values (and exact, comma-grouped token counts) remain in the hover card described below.

**Session totals shown in the status bar**

- **Input** — all prompt tokens sent upstream (`prompt_tokens`), cached, cache-write, and uncached combined.
- **Output** — completion tokens (`completion_tokens`), including any reasoning tokens.
- **Cached** — prompt tokens served from Command Code's prompt cache. Both the DeepSeek-style `prompt_cache_hit_tokens` field and the OpenAI-style `prompt_tokens_details.cached_tokens` field are supported.
- **Cache-write** — prompt tokens written to the cache when reported (`cache_creation_input_tokens` / `cache_write_tokens`), shown only when non-zero.
- **Hit ratio** — `cached ÷ input` across the whole session, one decimal; `0.0%` on a cold request, `100.0%` when the whole prompt was cached.

**Status-bar token labels** — each token figure takes at most **3 characters** (`In`, `Out` and `Cached`):

- `0`–`999` — exact, e.g. `0`, `42`, `999`.
- `1k`–`99k` — nearest whole thousand for 1,000–99,499, e.g. `5,353` → `5k`, `22,899` → `23k`.
- `1M`–`99M` — nearest whole million for 950,000–99,499,999, e.g. `950,000` → `1M`, `64,200,000` → `64M`.
- `1B`–`99B` and `1T`–`99T` follow the same pattern for larger counts.
- The band between whole `k` and `M` labels uses leading-dot tenths of the next unit rather than a fourth character: 99,500–949,999 → `.1M`–`.9M`; 99,500,000–949,999,999 → `.1B`–`.9B`; 99,500,000,000–949,999,999,999 → `.1T`–`.9T`. At or above 99.5 trillion the display saturates at `99T`.

These compact labels apply only to the status bar; the hover tiles keep exact counts with thousands separators.

**Cost (estimated, USD)**

- **Session** — the only cost figure in the status bar: a running total of every completed request in the same conversation (matched by the stable `CommandCode-Session-Id` sent upstream). If any request in the session was unpriced, the session total is `n/a` rather than an understated figure. The totals cover requests served through this extension and persisted across reloads (see below); they are not read back from the provider's billing ledger, and the provider's actual invoice may differ.
- **Turn** — the latest request, shown only in the hover card's **THIS TURN** section. Both cost figures are priced from Command Code's published catalog rates (`pricing` in `GET /provider/v1/models?view=client`, normalized to USD per million tokens): `uncached × input + cached × cache-read + output × output + cache-writes × cache-write`, with context-window tiers selected by the request's prompt tokens. Shown with a `~` prefix; figures under `$0.0001` show `<$0.0001`, a zero-rated model shows `$0.0000`, and a model with no published price (or a request whose cache-write tokens are unpriced) shows `n/a` rather than a guessed value.

**Trace IDs**

- **Response ID** — the completion id carried by every stream chunk (`chatcmpl-…`).
- **Trace ID** — the response's `x-trace-id` header (or a `trace_id` carried in the body when present).

**Hover card**

Hovering the status-bar item opens a formatted HTML card rendered through VS Code's `MarkdownString` (`supportHtml`). The status-bar item itself is deliberately **not clickable** (no command, no QuickPick, no notification); it can be hidden in VS Code's status-bar context menu.

The card is one raw HTML block, sanitised by VS Code before display:

- **Header** — a gray chip icon, the model id, and an outlined pill with the session's request count.
- **THIS TURN** — a green cost pill (`estimated`; the same USD formatting used everywhere else in the card) and a two-column grid of equal **280×48** rounded tiles: near-white fill, 1px border, Input, Output (includes reasoning), Cached tokens, Uncached input, Total, and Cache Hit Ratio with a 256×8 bar below the percentage (teal fill over a neutral rounded track). A Cache-write tokens tile is added when the API reported writes. `Response ID` and `Trace ID` sit in an **IDENTIFIERS** section as plain monospace `<samp>` text, each with a gray copy-to-clipboard icon aligned to the right edge.
- **SESSION CUMULATIVE** — the same heading + cost pill + six-tile grid as THIS TURN (Input, Output, Cached tokens, Uncached input, Total, Cache Hit Ratio), so the two blocks are directly comparable; only the identifiers stay turn-specific.
- **Footer note** — `≈ Estimated from Command Code published rates, not the invoice; n/a means the model or request is unpriced.`

Because hovers only accept a narrow inline-style grammar (styles on `<span>` with theme `color` / `background-color`, `display:inline-block`, `border-radius` — no padding, width, height or border), the tiles and the outlined session pill are inline data-URI SVG images (allowed by the hover sanitizer). Each tile carries its own fill, 1px border, rounded corners, text and bar, so all tiles are the same size and the mock's bordered look is preserved. SVG cannot read CSS theme variables, so `usage-status.ts` picks a light, dark or high-contrast palette from `vscode.window.activeColorTheme.kind`. Cost pills and identifiers remain HTML using VS Code theme variables. The copy icons are the only interactive elements: they open the internal `commandcode-copilot.copyUsageId` command, allow-listed through `MarkdownString.isTrusted.enabledCommands` alongside the `command:` link. A copied id is confirmed with a short status-bar message. Labels and the estimate note are localised (English / Simplified Chinese).

Cached tokens remain included in the standard Copilot `usage` data part reported to VS Code; VS Code's own per-turn hover does not have a field for the ratio or cost, so those live in this card.

**Session persistence and chat switching**

The conversation→session-ID map and the per-session usage totals are persisted in VS Code's `globalState` (`commandcode-copilot.conversationSessions.v1` and `commandcode-copilot.usageSessions.v1`). Resuming a chat after a window reload or extension restart reuses the same `CommandCode-Session-Id` and restores its cumulative totals, so the next turn is added to the whole session rather than starting from zero. Each chat keeps its own totals. VS Code's provider API has no chat-switch event, so the status bar refreshes when the next request arrives in the switched chat; at that point the compact status bar shows that chat's cumulative session totals, and its hover card shows that chat's last turn plus the full session totals. Totals are recorded from the first turn after this persistence support was installed — earlier turns from before it cannot be reconstructed because the API does not expose their token counts.

**Per-turn line on the assistant's reply**

VS Code's built-in **Response details** hover is rendered by the workbench from its internal usage bookkeeping (model, input, cached input, output tokens) and cannot be extended by a provider extension. So that the cache hit ratio, trace id and estimated turn cost are attached to the exact message they belong to, a finished prose reply ends with a three-line italic footer:

```text
Cache Hit: 68.2%
Trace ID: 851a5870dd1c73d187fa130a3eb0e098
Turn Cost: ~$0.0011
```

`Trace ID` is the response's `x-trace-id` header (the per-request id the gateway assigns for tracing/debugging with Command Code support); it shows `—` when the server sent none. `Turn Cost` is the estimated USD cost of that one request from Command Code's published catalog rates — the same arithmetic and formatting as the hover card's **THIS TURN** cost pill: `~$0.0011` normally, `<$0.0001` under one ten-thousandth of a dollar, `$0.0000` for zero-rated models, and `n/a` when the model (or its cache-write tokens) has no published price. It is an estimate, not the invoice.

The footer is display metadata only: it appears only after a completed text answer (not on tool-call rounds or empty/reasoning-only replies), and it is stripped from assistant history (and token estimates) before any text is replayed to the model, so the model never reads it back. Token counts, the response id (`chatcmpl-…`) and session totals stay in the status-bar hover and the debug log line. Requests that complete without visible prose still update the status bar.

With `debugMode` set to `metadata` or `verbose`, each completed request additionally writes a single line to the **Command Code** output channel, for example:

```text
Usage model=deepseek/deepseek-v4.1-flash input=5353 cached=5120 cacheHitRatio=95.6% uncached=233 output=16 total=5369 traceId=a16a3dd634d3cb3859608952dea9463f turnCost=<$0.0001 sessionCost=~$0.0009
```

### Credential security

API keys are stored using VS Code's `SecretStorage`, which leverages the operating system's native keychain (Windows Credential Manager, macOS Keychain, Linux Secret Service). Keys are never persisted in `settings.json` or exposed through version control.

### No added dependencies

Built entirely on VS Code's extension API and Node.js standard library. There's no reliance on Python runtimes, Docker containers, or locally hosted proxy servers.

## Getting Started

### What you need

- VS Code version 1.116 or newer (the extension uses the same provider API surface that powers Copilot Chat)
- An active GitHub Copilot subscription (Free, Pro, or Enterprise tiers all work — including the free plan)
- A Command Code subscription with API access enabled (GOAT, Pro, Max, Team, or Provider tiers) — details on the [pricing page](https://commandcode.ai/docs/resources/pricing-limits)

### Install

1. **VS Code** — grab it from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=Tyrannmisu.commandcode-copilot-provider).
2. **Other editors on Open VSX** — available on [Open VSX](https://open-vsx.org/extension/Tyrannmisu/commandcode-copilot-provider).

### First steps

1. Open the Command Palette (`Ctrl+Shift+P`) and run **Command Code: Set API Key**.
2. Enter your Command Code API key (generate one at [Studio](https://commandcode.ai/studio/)).
3. Launch Copilot Chat, open the model dropdown, and select a **Command Code** model.
4. Optionally adjust the **Thinking effort** level via the control beside the model name.
5. Start chatting.

## Available models

The extension surfaces the full Command Code provider lineup, organized by vendor. Here are some highlights:

| Model                              | Reasoning levels                                 | Vision | Ideal use case                                             |
| ---------------------------------- | ------------------------------------------------ | ------ | ---------------------------------------------------------- |
| **Claude Sonnet 5**                | Off / Light / Standard / Deep / Extra High / Max | ✅      | Strong balance of speed and capability                     |
| **Claude Sonnet 5.5**              | Off / Light / Standard / Deep / Extra High / Max | ✅      | Latest Sonnet — strong speed & capability                  |
| **Claude Opus 5**                  | Off / Light / Standard / Deep / Extra High / Max | ✅      | Highest-capability Anthropic model                         |
| **Claude Opus 5.5**                | Off / Light / Standard / Deep / Extra High / Max | ✅      | Latest Opus — highest-capability Anthropic model           |
| **Claude Fable 5.2**               | Off / Light / Standard / Deep / Extra High / Max | ✅      | Most capable Fable for demanding reasoning & agents (Max)  |
| **Claude Haiku 5.5**               | Off / Light / Standard / Deep / Extra High / Max | ✅      | Fastest & most compact, great for quick tasks              |
| **GPT-5.6-Luna**                   | Off / Light / Standard / Deep / Extra High / Max | ✅      | Optimized for cost-sensitive workloads                     |
| **GPT-6 Astra**                    | Off / Light / Standard / Deep / Extra High / Max | ✅      | Most capable OpenAI model for demanding reasoning & agents |
| **GPT-6 Luna**                     | Off / Light / Standard / Deep / Extra High / Max | ✅      | Most efficient OpenAI model for focused, high-volume tasks |
| **GPT-6 Sol**                      | Off / Light / Standard / Deep / Extra High / Max | ✅      | Built for complex coding & agentic workflows               |
| **GPT-6.1 Sol**                    | Off / Light / Standard / Deep / Extra High / Max | ✅      | Near-Astra performance for complex work at lower cost      |
| **GPT-6.1 Terra**                  | Off / Light / Standard / Deep / Extra High / Max | ✅      | Fast, efficient visual reasoning & computer use (Pro+)     |
| **GPT-6.2 Astra**                  | Off / Light / Standard / Deep / Extra High / Max | ✅      | Flagship OpenAI model for hardest engineering & research   |
| **GPT-6.2 Sol**                    | Off / Light / Standard / Deep / Extra High / Max | ✅      | Efficient versatile model for everyday coding              |
| **GPT-6.3 Astra**                  | Off / Light / Standard / Deep / Extra High / Max | ✅      | OpenAI flagship for coding, visual design & research       |
| **Gemini 3.7 Flash**               | Off / Light / Standard / Deep                    | ✅      | Fast coding and agent-oriented tasks                       |
| **Gemini 4 Argon**                 | Off / Light / Standard / Deep                    | ✅      | Multimodal reasoning for docs & agent workflows (Pro+)     |
| **Gemini 4 Carbon**                | Off / Light / Standard / Deep                    | ✅      | Complex software engineering & sustained agent work (Pro+) |
| **Gemini 4 Neon**                  | Off / Light / Standard / Deep / Extra High       | ✅      | Fast multimodal reasoning for coding & agents (Pro+)       |
| **DeepSeek V4 Pro**                | Off / Deep / Max                                 | —      | Long-context reasoning via hybrid attention                |
| **DeepSeek V4.1 Flash**            | Off / Light / Deep / Max                         | ✅      | V4.1 hybrid-attention reasoning with vision                |
| **DeepSeek V4.1 Flash Fast**       | Off / Light / Deep / Max                         | ✅      | High-throughput V4.1 Flash                                 |
| **DeepSeek V4.1 Flash Ultrafast**  | Off / Light / Deep / Max                         | ✅      | Accelerated V4.1 Flash for low latency (GOAT)              |
| **DeepSeek V4 Flash Vision (exp)** | Off / Deep / Max                                 | ✅      | Fast reasoning with vision input                           |
| **Ergo 1.0**                       | Off / Light / Standard / Deep / Extra High / Max | —      | Amazon's 1M-context reasoning with tool calling (GOAT)     |
| **Qwen 3.7 Plus**                  | Off / Light / Standard / Deep                    | ✅      | Cost-effective agentic development                         |
| **Qwen 3.8 Flash**                 | Off / Light / Standard / Extra High              | ✅      | Fast low-cost agentic coding & reasoning                   |
| **Qwen 3.8 Max Prime**             | Off / Light / Standard / Extra High              | ✅      | High-speed Qwen 3.8 Max with 1.5–2× faster output          |
| **Qwen 3.8 Omni Flash**            | Off / Light / Standard / Extra High              | ✅      | Omni-modal understanding & multimedia agentic work         |
| **Qwen 4 Max**                     | Off / Light / Deep / Extra High                  | ✅      | Flagship coding, agentic & knowledge work (1M context)     |
| **MiMo V2.6 Pro**                  | Off / Light / Standard / Deep                    | ✅      | Flagship multimodal agentic coding (1.05M context)         |
| **MiMo V2.6 Flash**                | Off / Light / Standard / Deep                    | ✅      | Efficient multimodal agentic coding (1.05M context)        |
| **Muse Ember**                     | Off / Light / Standard / Deep / Extra High / Max | ✅      | Low-cost multimodal reasoning & agentic work (GOAT)        |
| **Muse Wonder**                    | Off / Light / Standard / Deep / Extra High       | ✅      | Frontier coding & long-running agents (Max plans)          |
| **Muse Spark Open**                | Off / Light / Standard / Deep                    | ✅      | Open-weight Muse Spark for coding & agentic workflows      |
| **MiniMax M3.1 Flash**             | Off / Light / Standard / Deep / Extra High / Max | ✅      | Multimodal coding with tunable thinking depth              |
| **LongCat 2.0**                    | Off / Light / Standard / Deep                    | —      | Trillion-parameter agentic coding with 1M context          |
| **Step 5**                         | Off / Light / Standard / Deep / Extra High / Max | ✅      | Flagship agentic coding with 1M context                    |
| **Nemotron 3.5 Super VL**          | Off / Light / Standard / Deep                    | ✅      | Open vision-language model for coding & documents (262K)   |
| **Inkling 2 Mini**                 | Off / Light / Standard / Deep / Max              | ✅      | Compact multimodal reasoning with 1M context               |
| **Ling 3.1 Flash**                 | Off / Light / Standard / Deep                    | —      | Hybrid-reasoning MoE for coding & tool-using agents (262K) |
| **Ling 3.1 Flash 1019**            | Off / Light / Standard / Deep                    | —      | Hybrid-reasoning MoE for coding & tool-using agents (1M)   |
| **Kimi K3**                        | Off / Light / Deep / Max                         | ✅      | 1M-token context for knowledge-heavy work                  |
| **Kimi K3.1 Pro**                  | Off / Light / Deep / Max                         | ✅      | Frontier reasoning & agentic coding (1.05M context)        |
| **Ornith 1.5 122B**                | Off / Light / Standard / Deep                    | ✅      | Open-weight MoE for fast agentic coding (262K context)     |
| **Mistral Large 4**                | Off / Light / Standard / Deep                    | ✅      | Frontier open-weight multimodal coding & analysis          |
| **Mistral 5 Flash**                | Light / Deep / Max                               | ✅      | Open-weight reasoning model for coding & agents            |
| **Mistral 5 Nano**                 | Light / Deep / Max                               | ✅      | Fastest, lowest-cost Mistral 5 reasoning model             |
| **Grok 4.5**                       | Off / Light / Standard / Deep                    | ✅      | xAI's top model for development tasks                      |
| **Grok 4.7**                       | Off / Light / Standard / Deep / Extra High       | ✅      | Coding and knowledge work, built for multi-hour tasks      |
| **Tencent Hy4**                    | Off / Light / Standard / Deep                    | ✅      | Long-horizon agentic coding with vision (GOAT)             |
| **Tencent Hy4 Flash**              | Off / Deep                                       | ✅      | Ultra-cheap Hy4 for coding & agentic work (GOAT)           |
| **GLM-5.3**                        | Off / Light / Deep / Max                         | —      | Frontier reasoning with 1M context                         |
| **GLM-5.3 Flash**                  | Off / Light / Deep / Max                         | —      | Fast, affordable GLM coding with 1M context                |
| **GLM-5.3 FlashX**                 | Off / Light / Deep / Max                         | ✅      | High-speed GLM-5.3 Flash with 1M context                   |
| **GLM-5.4**                        | Off / Light / Deep / Max                         | ✅      | Flagship GLM for coding and agents with 1M context         |

107 models from 21 different providers are included — see the complete catalog in [`src/models.ts`](src/models.ts). Models Command Code adds after a release appear automatically in the picker, marked **(fetched)**. Use the **Show Models** setting to hide models your plan doesn't include.

## Extension settings

| Setting                                | Default                                  | Purpose                                                                                                                                       |
| -------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `commandcode-copilot.baseUrl`          | `https://api.commandcode.ai/provider/v1` | Base URL for API calls — override for self-hosted setups or reverse proxies                                                                   |
| `commandcode-copilot.maxTokens`        | `0`                                      | Cap on output tokens per response (`0` = unlimited). Handy for managing costs                                                                 |
| `commandcode-copilot.zdr`              | `false`                                  | Attach `x-cmd-zdr: 1` header to enforce zero-data-retention endpoint routing                                                                  |
| `commandcode-copilot.modelIdOverrides` | `{}`                                     | Remap VS Code model identifiers to alternate API identifiers (useful for mirrored deployments)                                                |
| `commandcode-copilot.modelBlacklist`   | `[]`                                     | Exclude specific model identifiers from appearing in the selector                                                                             |
| `commandcode-copilot.maxContextTokens` | `0`                                      | Override the context window size reported to Copilot (`0` = keep the model's native default)                                                  |
| `commandcode-copilot.modelDetailStyle` | `auto`                                   | Text shown beside model names: `auto` (compact on Linux, full elsewhere), `full`, `compact` (`Vision · Thinking`), or `hidden` (name only)    |
| `commandcode-copilot.showModels`       | `all`                                    | Show only the models included in your Command Code plan: `all`, `goat`, `pro`, `max`, or `provider` (auto-discovered models are always shown) |
| `commandcode-copilot.apiKey`           | _(unset)_                                | Fallback API key location (settings-based; SecretStorage takes precedence when both are set)                                                  |
| `commandcode-copilot.debugMode`        | `minimal`                                | Logging detail: `minimal` (quiet), `metadata` (per-call summary), `verbose` (full request/response)                                           |

Reasoning depth is adjusted per model through the Copilot Chat model selector.

Sample `settings.json` for a mirrored endpoint that uses alternate model names:

```json
{
  "commandcode-copilot.baseUrl": "https://my-mirror.example.com/v1",
  "commandcode-copilot.modelIdOverrides": {
    "claude-sonnet-5": "claude-sonnet-5-mirror",
    "gpt-5.5": "gpt-5-5-mirror"
  }
}
```

Sample `settings.json` with zero-data-retention enabled:

```json
{
  "commandcode-copilot.zdr": true
}
```

## License

[MIT](LICENSE)
