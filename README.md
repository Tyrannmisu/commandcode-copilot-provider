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
