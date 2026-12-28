# Changelog

## 0.6.0 (2026-12-28)

### Features

- **Session-aware usage accounting** — requests are grouped by conversation under a stable `CommandCode-Session-Id`, with per-session token and cost totals persisted in VS Code `globalState` so they survive window reloads and extension restarts. Totals stay isolated per chat, and stale sessions are evicted automatically.
- **Compact usage status bar** — a new item shows session-only totals: `In … · Out … · Cached … · Hit … · Session …`. Counts stay within three characters (exact below 1,000; `1k`–`99k`; leading-dot tenths such as `.3M` for the 100k–999k band; then `1M`–`99M`, `B` and `T`), with exact figures available in the hover card.
- **Usage hover card** — hovering the item opens a themed card (light, dark and high-contrast palettes) with **This Turn** and **Session Cumulative** sections, exact comma-grouped token counts, cache-hit-ratio bars, estimated cost pills, and copyable response and trace IDs.
- **Per-turn reply footer** — assistant answers end with a small italic summary of `Cache Hit`, `Trace ID` and `Turn Cost`. It is display-only metadata and is stripped from assistant history before replay, token estimation and conversation-session hashing, so it never reaches the model or perturbs session matching.
- **Published-rate cost estimates** — turns and sessions are priced from Command Code catalog rates, including cache reads and writes, context-window tiers, free/zero-rated models, and `n/a` for unpriced requests. A session total is shown only once every request in the session is priced.

Thanks to [veermetri05](https://github.com/veermetri05)

## 0.5.2 (2026-12-18)

### Features

- **Mistral 5 Flash** added to the maintained model registry — Mistral's open-weight reasoning model for coding & agents on a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **Mistral 5 Nano** added to the maintained model registry — the fastest, lowest-cost Mistral 5 reasoning model on a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).

### Fixes

- **Cache-read accounting for models using OpenAI-style usage fields** — some models on the Provider API omit `usage.prompt_cache_hit_tokens` and report prompt cache hits via `usage.prompt_tokens_details.cached_tokens` instead. Copilot usage reporting previously read only the missing field and therefore always reported 0 cached tokens; it now falls back to the OpenAI-style field.

## 0.5.1 (2026-12-18)

### Fixes

- **Conversation session IDs** — every Provider API request now sends a `CommandCode-Session-Id` header with one stable value per conversation, as required for GOAT, Pro and Max plans from December 23, 2026. The value is derived from the conversation's message history, so no configuration is needed.

## 0.5.0 (2026-12-15)

### Features

- **GPT-6.3 Astra** added to the maintained model registry — OpenAI's flagship for complex coding, visual design and research, with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Requires a **Max** plan (or pay-as-you-go Provider API access).

### Fixes

- **Disabling thinking now actually disables it** — choosing `Off` in the Thinking effort picker omitted `reasoning_effort` from the request, assuming that meant "non-thinking". Thinking-capable models default to reasoning upstream, so they kept thinking (e.g. `deepseek/deepseek-v4.1-flash` still produced reasoning tokens). The plugin now sends the upstream's explicit `reasoning_effort: "off"` value when `Off` is selected.
- **`Off` is only offered when the model supports it** — the picker previously hardcoded `canDisable: true`. It now follows the model's `reasoningEfforts` from the live catalog: `Off` appears only when the catalog declares `off`, and models that cannot disable thinking fall back to their declared default tier. The persisted catalog snapshot version was bumped so stale snapshots re-sync once.
- **Retry safeguard for endpoints rejecting `"off"`** — if an upstream responds with a 400 naming `reasoning_effort` specifically for the `"off"` value, the request is retried once without the field instead of failing.

## 0.4.9 (2026-12-02)

### Features

- **Ergo 1.0** added to the maintained model registry — Amazon's 1M-context reasoning model with adjustable thinking depth and tool calling, surfaced with verified tool-calling and thinking-effort capabilities in the picker (reasoning only, no vision). Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **GLM-5.4** added to the maintained model registry — the flagship GLM for coding and agents, with a 1M context window and native vision, surfaced with verified tool-calling, vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).

## 0.4.8 (2026-12-01)

### Fixes

- **Thinking tiers now follow the live catalog** — the level selector was hardcoded to `Light` / `Standard` / `Deep`, so a model that declares a higher tier upstream could never reach the picker. Tiers are now read from each model's `reasoningEfforts` in `GET /provider/v1/models`, so `Max` (e.g. **DeepSeek V4 Flash**, `V4 Pro`, the `V4.1 Flash` family) and `Extra High` (e.g. **Claude Sonnet 5**, **GPT-5.5**, **Gemini 4 Neon**) are selectable wherever the catalog declares them, and remain absent where it does not. The selected tier is forwarded verbatim as `reasoning_effort`.
- **The catalog is requested with `view=client`** — the bare `/models` response only returns `id` / `name` / `context_length`; `reasoningEfforts` is only present in the client view. Without the parameter every model fell back to the static tier list, which is why `Max` never appeared.
- **Defaults always land on a declared tier** — `Standard` remains the default where the catalog lists it; otherwise the middle declared tier is used. This matters for models that skip `medium` (e.g. `deepseek/deepseek-v4-flash` declares `off` / `high` / `max`), which previously defaulted to a tier the upstream never advertised.
- **Live catalog snapshots re-sync once** — the persisted snapshot now also stores each model's declared tiers, so the version key was bumped and the catalog is fetched a single time on first use. Snapshots written by the pre-release 0.4.8 build (which carried no tier data) are discarded the same way. Use **Command Code: Refresh Models** to re-sync immediately. The static `Light` / `Standard` / `Deep` fallback is unchanged and still applies when no API key is set or the refresh fails.

## 0.4.7 (2026-12-01)

### Features

- **Qwen 3.8 Max Prime** added to the maintained model registry — a high-speed Qwen 3.8 Max variant with 1.5–2× faster output on a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **DeepSeek V4.1 Flash Fast** added to the maintained model registry — a high-throughput V4.1 Flash deployment on a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **GLM-5.3 FlashX** added to the maintained model registry — a high-speed GLM-5.3 Flash on a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **MiniMax M3.1 Flash** added to the maintained model registry — multimodal coding with tunable thinking depth on a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **LongCat 2.0** added to the maintained model registry — Meituan's trillion-parameter agentic coding model on a 1M context window, surfaced with verified tool-calling and thinking-effort capabilities in the picker (reasoning only, no vision). Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **Step 5** added to the maintained model registry — StepFun's flagship agentic coding model on a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **Gemini 4 Neon** added to the maintained model registry — fast multimodal reasoning for coding and agents on a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Requires a **Pro** plan or higher (or pay-as-you-go Provider API access).
- **Nemotron 3.5 Super VL** added to the maintained model registry — NVIDIA's open vision-language model for coding and documents on a 262K context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **Inkling 2 Mini** added to the maintained model registry — compact multimodal reasoning on a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **Ling 3.1 Flash** and **Ling 3.1 Flash 1019** added to the maintained model registry — InclusionAI's hybrid-reasoning MoE for coding and tool-using agents, on 262K and 1M context windows respectively, surfaced with verified tool-calling and thinking-effort capabilities in the picker (reasoning only, no vision). Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **Muse Spark Open** added to the maintained model registry — Meta's open-weight model for coding and agentic workflows on a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).

### Fixes

- **Removed models no longer served by the provider API** — `inclusionai/ling-3.1-flash:free`, `meituan/LongCat-2.0:free`, `poolside/laguna-s-2.1-free`, `reflection/beam:free`, `xiaomi/mimo-v2.5` and `xiaomi/mimo-v2.5-pro` were dropped from the maintained registry. `Ling 3.1 Flash` and `LongCat 2.0` continue as their current paid ids (see above); the other entries had been retired upstream.
- **Corrected context windows** to match the provider API's `context_length`: `gpt-5.5` (200K → 400K), `stepfun/Step-3.5-Flash` (1M → 262K, which previously over-declared the window ~4×), `moonshotai/Kimi-K3.1-Pro` and the `xiaomi/mimo-v2.6-*` models (1,050,000 → 1,048,576). These values are the fallback used when no live catalog is available.

## 0.4.6 (2026-11-18)

### Features

- **GPT-6.2 Astra** added to the maintained model registry — OpenAI's flagship for the hardest engineering and research work, with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Requires a **Max** plan (or pay-as-you-go Provider API access).
- **GPT-6.2 Sol** added to the maintained model registry — an efficient, versatile OpenAI model for everyday coding, with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Requires a **Pro** plan or higher (or pay-as-you-go Provider API access).
- **Tencent Hy4** and **Tencent Hy4 Flash** added to the maintained model registry — long-horizon agentic coding with image understanding and its low-cost sibling, both with a 1.02M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **DeepSeek V4.1 Flash Ultrafast** added to the maintained model registry — an accelerated V4.1 Flash for low-latency agent loops, with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).

## 0.4.5 (2026-11-16)

### Features

- **Qwen 4 Max** added to the maintained model registry — Alibaba's flagship model for coding, agentic and knowledge work, with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).

## 0.4.4 (2026-11-11)

### Features

- **Gemini 4 Carbon** added to the maintained model registry — Google's frontier model for complex software engineering and sustained agent workflows, with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Requires a **Pro** plan or higher (or pay-as-you-go Provider API access).
- **Claude Fable 5.2** added to the maintained model registry — the most capable Fable for demanding reasoning and long-horizon agents, with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Requires a **Max** plan (or pay-as-you-go Provider API access).

## 0.4.3 (2026-11-10)

### Features

- **Muse Ember** added to the maintained model registry — Meta's low-cost multimodal reasoning model for conversational and agentic work, with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).

## 0.4.2 (2026-10-27)

### Features

- **GPT-6.1 Terra** added to the maintained model registry — a fast, efficient model for visual reasoning, computer use and writing, with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Requires a **Pro** plan or higher (or pay-as-you-go Provider API access).

## 0.4.1 (2026-10-23)

### Features

- **Kimi K3.1 Pro** added to the maintained model registry — frontier reasoning and agentic coding with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **Ornith 1.5 122B** added to the maintained model registry — an open-weight MoE built for fast agentic coding with a 262K context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).
- **Beam 1.0 (free)** added to the maintained model registry — a free reasoning model for coding and agentic workflows with a 1.05M context window, surfaced with verified tool-calling and thinking-effort capabilities in the picker (reasoning only, no vision). Included on the **GOAT** plan and above (or pay-as-you-go Provider API access).

## 0.4.0 (2026-10-14)

### Features

- **Muse Wonder** added to the maintained model registry — Meta's frontier model for coding, long-running agents and advanced computer use, with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Requires a **Max** plan (or pay-as-you-go Provider API access).
- **Gemini 4 Argon** added to the maintained model registry — multimodal reasoning for documents and agent workflows, with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker. Requires a **Pro** plan or higher (or pay-as-you-go Provider API access).
- **Show Models (plan filter)** — a new `commandcode-copilot.showModels` setting (default `All`) trims the picker to the models your Command Code plan includes. Pick `GOAT`, `PRO`, `MAX`, or `Provider API` and models above that plan's tier are hidden from the Copilot Chat model picker (maintained registry only — auto-discovered `(fetched)` models are always shown). `MAX` and `Provider API` surface the full catalog, since both include every model.

## 0.3.5 (2026-10-08)

### Features

- **Claude Haiku 5.5** added to the maintained model registry — the fastest and most compact Anthropic model, great for quick tasks, with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.

## 0.3.4 (2026-10-07)

### Features

- **Mistral Large 4** added to the maintained model registry — frontier open-weight multimodal model for coding & analysis, with a 524K context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.

## 0.3.3 (2026-09-30)

### Features

- **GPT-6.1 Sol** added to the maintained model registry — near-Astra performance for complex work at a lower cost, with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.
- **Ling 3.1 (free)** added to the maintained model registry — a free hybrid-reasoning MoE for coding and tool-using agents with a 262K context window, surfaced with verified tool-calling and thinking-effort capabilities in the picker.

## 0.3.2 (2026-09-29)

### Features

- **Claude Sonnet 5.5** added to the maintained model registry — the latest Sonnet with the best combo of speed and intelligence, with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.
- **Claude Opus 5.5** added to the maintained model registry — the latest and most intelligent Opus for agents and coding, with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.

## 0.3.1 (2026-09-23)

### Features

- **GPT-6 Luna** added to the maintained model registry — the most efficient OpenAI model for focused, high-volume tasks, with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.
- **GPT-6 Sol** added to the maintained model registry — built for complex coding and agentic workflows, with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.

## 0.3.0 (2026-09-22)

### Features

- **Grok 4.7** added to the maintained model registry — coding and knowledge work built for multi-hour tasks with a 500K context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.
- **MiMo V2.6 Flash** added to the maintained model registry — efficient multimodal agentic coding with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.
- **MiMo V2.6 Pro** added to the maintained model registry — flagship multimodal agentic coding with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.
- **MiMo V2.6 Pro UltraSpeed** added to the maintained model registry — the low-latency serving tier of MiMo V2.6 Pro with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.
- **Qwen 3.8 Omni Flash** added to the maintained model registry — omni-modal understanding and multimedia agentic work with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.

### Fixes

- **`:free` variants are now classified as free.** Command Code marks limited-time free models with either a `-free` or a `:free` id suffix, but only the `-free` form was recognized — auto-discovered models ending in `:free` (e.g. `meituan/LongCat-2.0:free`) were shown as ordinary fetched entries. Both suffixes now yield the **"(fetched, free)"** marker in the picker.

## 0.2.9 (2026-09-10)

### Features

- **DeepSeek V4.1 Flash** added to the maintained model registry — V4.1 hybrid-attention reasoning with native vision and a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.

## 0.2.8 (2026-09-07)

### Features

- **GPT-6 Astra** added to the maintained model registry — the most capable OpenAI model for demanding reasoning and agents, with a 1.05M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.

## 0.2.7 (2026-09-03)

### Features

- **DeepSeek V4 Flash Fast** added to the maintained model registry — ultra-fast low-cost hybrid-attention reasoning with a 1M context window, surfaced with verified tool-calling and thinking-effort capabilities in the picker.
- **Gemini 3.8 Flash** added to the maintained model registry — the latest Gemini Flash with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.
- **LongCat 2.0 (free)** added to the maintained model registry — the first Meituan model, a free long-context reasoning option with a 1M context window, surfaced with verified tool-calling and thinking-effort capabilities in the picker.
- **Muse Spark 1.3 & 1.3 Contributor** added to the maintained model registry — the latest open agentic models with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.
- **Qwen 3.8 Max 0902** added to the maintained model registry — the refreshed Qwen 3.8 Max build with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.

## 0.2.6 (2026-09-02)

### Features

- **Claude Fable 5.1** added to the maintained model registry — the newest frontier Anthropic model with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.

## 0.2.5 (2026-08-27)

### Features

- **GLM-5.3 Flash** added to the maintained model registry — fast, affordable GLM coding with a 1M context window, surfaced with verified tool-calling, native vision and thinking-effort capabilities in the picker.
- **Qwen 3.8 Flash** added to the maintained model registry — fast low-cost agentic coding with native vision and reasoning, surfaced with verified capabilities in the picker.

## 0.2.4 (2026-08-26)

### Features

- **DeepSeek V4 Flash Vision (exp)** added to the maintained model registry — fast hybrid-attention reasoning with native image input, surfaced with verified capabilities in the picker.
- **Capabilities in the model card** — the hover tooltip card now lists every model's capabilities (Vision · Reasoning) instead of only the marketing description, so you can tell at a glance what a model supports.
- **Fetched model ids in the model card** — auto-discovered models now show their full upstream model id (e.g. `minimax/minimax-m3-free`) in the tooltip card, and free variants (id ending in `-free`) are named **"(fetched, free)"** in the picker so they can't be confused with the paid model of the same name.

## 0.2.3 (2026-08-22)

### Fixes

- **ZRD Header** ZDR (Zero data retention) did not work properly because the header that was sent, was not correct.

## 0.2.2 (2026-08-21)

### Fixes

- **Clipboard-pasted images are now visible to vision-capable models.** Multimodal user messages were serialized with image parts in a non-standard `parts` field alongside `content`, which OpenAI-compatible servers ignore — so images pasted directly into the chat prompt were silently dropped (only file-based images worked, since those reach the model via tool calls). Image parts are now embedded in the `content` array per the chat-completions spec: `content: [{ type: 'text' }, { type: 'image_url' }, ...]`.
- Added diagnostics for image handling: a warning is logged when an image part is dropped because the selected model does not advertise image input, and a debug message is logged when image parts are attached to a request.

## 0.2.1 (2026-08-20)

### Features

- Added the `commandcode-copilot.modelDetailStyle` setting (default `auto`) to control the text shown beside model names in the model picker: `full` (long description), `compact` (short capability text such as "Vision · Thinking"), or `hidden` (name only). The full description stays available in the hover tooltip.

### Fixes

- On Linux, long detail text no longer collapses model names in the picker — `auto` shows compact capability text on Linux and the full description elsewhere.

## 0.2.0 (2026-08-20)

### Features

- Live model-catalog sync: Auto-discovers new models from the live catalog and surfaces them in the picker (marked `(fetched)`), assuming conservative defaults (vision + reasoning enabled, output estimated from the context window) until verified. Also fetches context windows for known/configured models and updates them if changes occur. Fetched once from `GET /provider/v1/models`, persisted in extension storage, and refreshed only on demand via **Command Code: Refresh Models**.
- Persisted catalog snapshot falls back to the bundled model registry when no API key is set or the sync fails.-

### Fixes

- Corrected the context window reported for every model in the catalog to match the live `context_length` served by `/provider/v1/models` (e.g. DeepSeek V4 Flash/Pro now report 1M, the GPT-5.4 family 400K, Grok 4.5/4.6 500K).
- Muse Spark 1.1 / 1.2 / 1.2 Contributor now report their real 1M context window and 128K max output tokens (previously shown as 288K context / 32K output).

## 0.1.1 (2026-08-19)

### Features

- Added `Qwen/Qwen3.8-27B` to the model catalog (262K context, vision, reasoning).

## 0.1.0 (2026-08-17)

### Features

- Initial release — Command Code for Copilot Chat provider.
- Pulls live model list from `GET /provider/v1/models` and exposes them in the Copilot Chat model picker.
- Streaming Chat Completions over the OpenAI-compatible `/provider/v1/chat/completions` endpoint.
- BYOK API key stored in VS Code SecretStorage.
- Per-model thinking effort selector (`none`, `low`, `medium`, `high`).
- Vision-capable models receive image parts natively (no proxy required).
- Optional zero-data-retention header (`x-cmdc-zdr: 1`).
