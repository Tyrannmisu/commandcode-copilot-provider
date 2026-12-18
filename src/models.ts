import { FAMILY, TOOLS_LIMIT } from './consts';
import type {
	ModelDefinition,
	ModelPlan,
	ReasoningEffort,
	ShowModelsFilter,
	ThinkingCapability,
} from './types';

/**
 * Thinking tiers assumed for a reasoning model when the live catalog does not
 * declare any. The catalog's `reasoningEfforts` list supersedes this wherever
 * it is available, so `xhigh` and `max` surface only on models that really
 * offer them.
 */
const DEFAULT_EFFORTS: readonly ReasoningEffort[] = ['low', 'medium', 'high'];

/**
 * Canonical picker order. The upstream catalog lists tiers in its own order
 * and may skip values, so declared lists are re-sorted through this.
 */
const EFFORT_ORDER: readonly ReasoningEffort[] = ['low', 'medium', 'high', 'xhigh', 'max'];

/**
 * Standard capability set for OpenAI-compatible reasoning models served by
 * Command Code: tool calling enabled, no native vision unless the underlying
 * model supports it (annotated per-entry below), and a 4-level thinking
 * effort selector.
 */
const THINKING: ThinkingCapability = {
	supportedEfforts: DEFAULT_EFFORTS,
	defaultEffort: 'medium' as ReasoningEffort,
	canDisable: true,
};

const NO_THINKING = false;

/**
 * Keep the tiers from an upstream `reasoningEfforts` list that this extension
 * can render, in picker order. `off` is not an effort value — it is expressed
 * through `ThinkingCapability.canDisable` — and unrecognized tiers are dropped
 * so a provider-side rename can never produce an unlabelled dropdown entry.
 */
export function normalizeReasoningEfforts(
	declared: readonly string[] | undefined,
): ReasoningEffort[] {
	if (!declared || declared.length === 0) {
		return [];
	}
	const seen = new Set(declared);
	return EFFORT_ORDER.filter((effort) => seen.has(effort));
}

/**
 * True when an upstream `reasoningEfforts` list includes `off`, i.e. the model
 * declares that thinking can be disabled. The picker only offers `Off` for
 * such models, and requests send the upstream's `reasoning_effort: "off"`
 * value rather than omitting the field.
 */
export function declaresThinkingOff(declared: readonly string[] | undefined): boolean {
	return declared?.includes('off') ?? false;
}

/**
 * Build a thinking capability from the tiers a model declares. Returns
 * `undefined` when nothing usable is declared, so callers keep the static
 * registry capability instead.
 *
 * `canDisable` follows the catalog: it is true only when the declared list
 * includes `off`, because disabling thinking sends `reasoning_effort: "off"`
 * and a model that never advertises `off` may reject it.
 *
 * The default prefers `medium` (the long-standing default) and otherwise takes
 * the middle declared tier. Picking a declared tier matters: upstream only
 * promises the values it lists, so defaulting to an undeclared `medium` would
 * send a tier the model never advertised.
 */
export function thinkingCapabilityFor(
	efforts: readonly ReasoningEffort[],
	canDisable = true,
): ThinkingCapability | undefined {
	if (efforts.length === 0) {
		return undefined;
	}
	const defaultEffort = efforts.includes('medium')
		? 'medium'
		: efforts[Math.floor((efforts.length - 1) / 2)];
	return { supportedEfforts: efforts, defaultEffort, canDisable };
}

/**
 * Compile-time model registry. Mirrors the catalog exposed by Command Code.
 *
 * Each entry uses the upstream `vendor/name` slug from `cmdc --list-models`
 * as the model id. Copilot Chat receives the same id; users who route
 * through a custom base URL can remap them via `modelIdOverrides`.
 *
 * Vision-capable models are flagged with `imageInput: true`. Tool calling
 * is assumed to be supported for every model — adjust per-entry if a
 * specific upstream omits it.
 *
 * Token windows: `maxInputTokens` is the upstream `context_length` (the
 * total window, input + output) minus `maxOutputTokens`, which is reserved
 * for generation. This keeps the picker's input+output readout equal to the
 * real context window. The live catalog sync (`provider/catalog.ts`)
 * overrides these values from `GET /provider/v1/models` once an API key is
 * set, so the registry is the seed/fallback.
 */

export const MODELS: ModelDefinition[] = [
	// ---- Alibaba ----
	{
		id: 'Qwen/Qwen3.6-Max-Preview',
		name: 'Qwen 3.6 Max Preview',
		family: FAMILY,
		version: '3.6',
		detail: 'vibe coding & efficient agent execution',
		maxInputTokens: 168000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'Alibaba',
	},
	{
		id: 'Qwen/Qwen3.6-Plus',
		name: 'Qwen 3.6 Plus',
		family: FAMILY,
		version: '3.6',
		detail: 'agentic coding & reasoning',
		maxInputTokens: 168000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Alibaba',
	},
	{
		id: 'Qwen/Qwen3.7-Flash',
		name: 'Qwen 3.7 Flash',
		family: FAMILY,
		version: '3.7',
		detail: 'fast low-cost agentic coding & reasoning',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Alibaba',
	},
	{
		id: 'Qwen/Qwen3.7-Max',
		name: 'Qwen 3.7 Max',
		family: FAMILY,
		version: '3.7',
		detail: 'frontier coding & long-horizon agent execution',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'Alibaba',
	},
	{
		id: 'Qwen/Qwen3.7-Plus',
		name: 'Qwen 3.7 Plus',
		family: FAMILY,
		version: '3.7',
		detail: 'agentic coding & reasoning at lower cost',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Alibaba',
	},
	{
		id: 'Qwen/Qwen3.8-Max',
		name: 'Qwen 3.8 Max',
		family: FAMILY,
		version: '3.8',
		detail: 'autonomous long-horizon coding & professional work',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Alibaba',
	},
	{
		id: 'Qwen/Qwen3.8-Max-0902',
		name: 'Qwen 3.8 Max 0902',
		family: FAMILY,
		version: '3.8',
		detail: 'refreshed Qwen 3.8 Max for autonomous long-horizon coding',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Alibaba',
	},
	{
		id: 'Qwen/Qwen3.8-Max-Prime',
		name: 'Qwen 3.8 Max Prime',
		family: FAMILY,
		version: '3.8',
		detail: 'high-speed Qwen 3.8 Max: 1.5–2× faster output',
		// 1M total context window (1000000) minus 32K reserved for output.
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Alibaba',
	},
	{
		id: 'Qwen/Qwen3.8-27B',
		name: 'Qwen 3.8 27B',
		family: FAMILY,
		version: '3.8',
		detail: 'cost-efficient 27B vision & reasoning',
		maxInputTokens: 230144,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Alibaba',
	},
	{
		id: 'Qwen/Qwen3.8-Flash',
		name: 'Qwen 3.8 Flash',
		family: FAMILY,
		version: '3.8',
		detail: 'fast low-cost agentic coding & reasoning',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Alibaba',
	},
	{
		id: 'Qwen/Qwen3.8-Omni-Flash',
		name: 'Qwen 3.8 Omni Flash',
		family: FAMILY,
		version: '3.8',
		detail: 'omni-modal understanding & multimedia agentic work',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Alibaba',
	},
	{
		id: 'Qwen/Qwen4-Max',
		name: 'Qwen 4 Max',
		family: FAMILY,
		version: '4',
		detail: 'flagship coding, agentic & knowledge work',
		// 1M total context window (1000000) minus 32K reserved for output.
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Alibaba',
	},

	// ---- Amazon ----
	{
		id: 'amazon/ergo-1.0',
		name: 'Ergo 1.0',
		family: FAMILY,
		version: '1.0',
		detail: '1M context, adjustable reasoning, tool calling',
		// 1M total context window (1048576) minus 128K reserved for output.
		maxInputTokens: 917504,
		maxOutputTokens: 131072,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'Amazon',
	},

	// ---- Anthropic ----
	{
		id: 'claude-fable-5',
		name: 'Claude Fable 5',
		family: FAMILY,
		version: 'fable-5',
		detail: 'most capable for demanding reasoning & long-horizon agents',
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Anthropic',
	},
	{
		id: 'claude-fable-5-1',
		name: 'Claude Fable 5.1',
		family: FAMILY,
		version: 'fable-5-1',
		detail: 'latest Fable for demanding reasoning & long-horizon agents',
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Anthropic',
	},
	{
		id: 'claude-fable-5-2',
		name: 'Claude Fable 5.2',
		family: FAMILY,
		version: 'fable-5-2',
		detail: 'most capable Fable for demanding reasoning & long-horizon agents',
		// 1M total context window (1000000) minus 64K reserved for output.
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Anthropic',
	},
	{
		id: 'claude-haiku-4-5-20251001',
		name: 'Claude Haiku 4.5',
		family: FAMILY,
		version: 'haiku-4-5',
		detail: 'fastest & most compact, great for quick tasks',
		maxInputTokens: 136000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: NO_THINKING },
		category: 'Anthropic',
	},
	{
		id: 'claude-haiku-5-5',
		name: 'Claude Haiku 5.5',
		family: FAMILY,
		version: 'haiku-5-5',
		detail: 'fastest & most compact, great for quick tasks',
		// 1M total context window (1000000) minus 64K reserved for output.
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Anthropic',
	},
	{
		id: 'claude-opus-4-7',
		name: 'Claude Opus 4.7',
		family: FAMILY,
		version: 'opus-4-7',
		detail: 'older Opus, still strong for agents and coding',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Anthropic',
	},
	{
		id: 'claude-opus-4-8',
		name: 'Claude Opus 4.8',
		family: FAMILY,
		version: 'opus-4-8',
		detail: 'prev flagship, still strong for agents and coding',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Anthropic',
	},
	{
		id: 'claude-opus-5',
		name: 'Claude Opus 5',
		family: FAMILY,
		version: 'opus-5',
		detail: 'most intelligent Opus for agents and coding',
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Anthropic',
	},
	{
		id: 'claude-opus-5-5',
		name: 'Claude Opus 5.5',
		family: FAMILY,
		version: 'opus-5-5',
		detail: 'latest Opus for agents and coding',
		// 1M total context window (1000000) minus 64K reserved for output.
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Anthropic',
	},
	{
		id: 'claude-sonnet-4-6',
		name: 'Claude Sonnet 4.6',
		family: FAMILY,
		version: 'sonnet-4-6',
		detail: 'prev Sonnet, still fast & capable',
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: NO_THINKING },
		category: 'Anthropic',
	},
	{
		id: 'claude-sonnet-5',
		name: 'Claude Sonnet 5',
		family: FAMILY,
		version: 'sonnet-5',
		detail: 'combo of speed & intelligence',
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Anthropic',
	},
	{
		id: 'claude-sonnet-5-5',
		name: 'Claude Sonnet 5.5',
		family: FAMILY,
		version: 'sonnet-5-5',
		detail: 'latest Sonnet, best combo of speed & intelligence',
		// 1M total context window (1000000) minus 64K reserved for output.
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Anthropic',
	},

	// ---- DeepSeek ----
	{
		id: 'deepseek/deepseek-v4-flash',
		name: 'DeepSeek V4 Flash',
		family: FAMILY,
		version: 'v4',
		detail: 'fast hybrid-attention reasoning',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'DeepSeek',
	},
	{
		id: 'deepseek/deepseek-v4-flash-fast',
		name: 'DeepSeek V4 Flash Fast',
		family: FAMILY,
		version: 'v4',
		detail: 'ultra-fast low-cost hybrid-attention reasoning',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'DeepSeek',
	},
	{
		id: 'deepseek/deepseek-v4-flash-vision-exp',
		name: 'DeepSeek V4 Flash Vision (exp)',
		family: FAMILY,
		version: 'v4',
		detail: 'fast hybrid-attention reasoning with vision input',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'DeepSeek',
	},
	{
		id: 'deepseek/deepseek-v4-pro',
		name: 'DeepSeek V4 Pro',
		family: FAMILY,
		version: 'v4',
		detail: 'hybrid-attention long-context reasoning',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'DeepSeek',
	},
	{
		id: 'deepseek/deepseek-v4.1-flash',
		name: 'DeepSeek V4.1 Flash',
		family: FAMILY,
		version: 'v4.1',
		detail: 'hybrid-attention reasoning with vision',
		// 1M total context window (1000000) minus 32K reserved for output.
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'DeepSeek',
	},
	{
		id: 'deepseek/deepseek-v4.1-flash-fast',
		name: 'DeepSeek V4.1 Flash Fast',
		family: FAMILY,
		version: 'v4.1',
		detail: 'high-throughput V4.1 Flash',
		// 1M total context window (1000000) minus 32K reserved for output.
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'DeepSeek',
	},
	{
		id: 'deepseek/deepseek-v4.1-flash-ultrafast',
		name: 'DeepSeek V4.1 Flash Ultrafast',
		family: FAMILY,
		version: 'v4.1',
		detail: 'accelerated V4.1 Flash for low-latency agent loops',
		// 1M total context window (1048576) minus 32K reserved for output.
		maxInputTokens: 1016576,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'DeepSeek',
	},

	// ---- Google ----
	{
		id: 'google/gemini-3.1-flash-lite',
		name: 'Gemini 3.1 Flash Lite',
		family: FAMILY,
		version: '3.1',
		detail: 'high-volume workhorse model with implicit caching',
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Google',
	},
	{
		id: 'google/gemini-3.5-flash',
		name: 'Gemini 3.5 Flash',
		family: FAMILY,
		version: '3.5',
		detail: 'Pro-level coding proficiency, parallel agentic execution',
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Google',
	},
	{
		id: 'google/gemini-3.5-flash-lite',
		name: 'Gemini 3.5 Flash Lite',
		family: FAMILY,
		version: '3.5',
		detail: 'upgraded agentic capabilities, ideal for subagents',
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Google',
	},
	{
		id: 'google/gemini-3.6-flash',
		name: 'Gemini 3.6 Flash',
		family: FAMILY,
		version: '3.6',
		detail: 'previous Gemini Flash, still fast & capable',
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Google',
	},
	{
		id: 'google/gemini-3.7-flash',
		name: 'Gemini 3.7 Flash',
		family: FAMILY,
		version: '3.7',
		detail: 'higher-quality coding & agentic workflows, fewer tokens',
		maxInputTokens: 984576,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Google',
	},
	{
		id: 'google/gemini-3.8-flash',
		name: 'Gemini 3.8 Flash',
		family: FAMILY,
		version: '3.8',
		detail: 'latest Gemini Flash for fast coding & agentic workflows',
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Google',
	},
	{
		id: 'google/gemini-4-argon',
		name: 'Gemini 4 Argon',
		family: FAMILY,
		version: '4',
		detail: 'multimodal reasoning for documents & agent workflows',
		// 1M total context window (1000000) minus 64K reserved for output.
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Google',
	},
	{
		id: 'google/gemini-4-carbon',
		name: 'Gemini 4 Carbon',
		family: FAMILY,
		version: '4',
		detail: 'complex software engineering & sustained agent workflows',
		// 1M total context window (1000000) minus 64K reserved for output.
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Google',
	},
	{
		id: 'google/gemini-4-neon',
		name: 'Gemini 4 Neon',
		family: FAMILY,
		version: '4',
		detail: 'fast multimodal reasoning for coding & agents',
		// 1M total context window (1000000) minus 64K reserved for output.
		maxInputTokens: 936000,
		maxOutputTokens: 64000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Google',
	},

	// ---- InclusionAI ----
	{
		id: 'inclusionai/ling-3.1-flash',
		name: 'Ling 3.1 Flash',
		family: FAMILY,
		version: '3.1',
		detail: 'hybrid-reasoning MoE for coding & tool-using agents',
		// 262144 total context window minus 32K reserved for output.
		maxInputTokens: 230144,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'InclusionAI',
	},
	{
		id: 'inclusionai/ling-3.1-flash-1019',
		name: 'Ling 3.1 Flash 1019',
		family: FAMILY,
		version: '3.1',
		detail: 'hybrid-reasoning MoE with 1M context',
		// 1M total context window (1000000) minus 32K reserved for output.
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'InclusionAI',
	},

	// ---- Meituan ----
	{
		id: 'meituan/LongCat-2.0',
		name: 'LongCat 2.0',
		family: FAMILY,
		version: '2.0',
		detail: 'trillion-parameter agentic coding with 1M context',
		// 1M total context window (1048576) minus 32K reserved for output.
		maxInputTokens: 1016576,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'Meituan',
	},

	// ---- Meta ----
	{
		id: 'meta/muse-spark-1.1',
		name: 'Muse Spark 1.1',
		family: FAMILY,
		version: '1.1',
		detail: 'agentic performance, tool use, and computer use',
		// 1M total context window (1048576) minus 128K reserved for output.
		maxInputTokens: 917504,
		maxOutputTokens: 131072,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Meta',
	},
	{
		id: 'meta/muse-spark-1.2',
		name: 'Muse Spark 1.2',
		family: FAMILY,
		version: '1.2',
		detail: 'coding-optimized for agentic workflows and large codebases',
		// 1M total context window (1048576) minus 128K reserved for output.
		maxInputTokens: 917504,
		maxOutputTokens: 131072,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Meta',
	},
	{
		id: 'meta/muse-spark-1.2-contributor',
		name: 'Muse Spark 1.2 Contributor',
		family: FAMILY,
		version: '1.2',
		detail: 'Muse Spark 1.2 at ~95% off',
		// 1M total context window (1048576) minus 128K reserved for output.
		maxInputTokens: 917504,
		maxOutputTokens: 131072,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Meta',
	},
	{
		id: 'meta/muse-spark-1.3',
		name: 'Muse Spark 1.3',
		family: FAMILY,
		version: '1.3',
		detail: 'latest open agentic model for coding & long-horizon workflows',
		// 1M total context window (1048576) minus 128K reserved for output.
		maxInputTokens: 917504,
		maxOutputTokens: 131072,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Meta',
	},
	{
		id: 'meta/muse-spark-1.3-contributor',
		name: 'Muse Spark 1.3 Contributor',
		family: FAMILY,
		version: '1.3',
		detail: 'Muse Spark 1.3 at ~95% off',
		// 1M total context window (1048576) minus 128K reserved for output.
		maxInputTokens: 917504,
		maxOutputTokens: 131072,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Meta',
	},
	{
		id: 'meta/muse-spark-open',
		name: 'Muse Spark Open',
		family: FAMILY,
		version: 'open',
		detail: 'open-weight Muse Spark for coding & agentic workflows',
		// 1M total context window (1048576) minus 128K reserved for output.
		maxInputTokens: 917504,
		maxOutputTokens: 131072,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Meta',
	},
	{
		id: 'meta/muse-wonder-1.0',
		name: 'Muse Wonder',
		family: FAMILY,
		version: '1.0',
		detail: 'frontier coding, long-running agents & advanced computer use',
		// 1M total context window (1048576) minus 128K reserved for output.
		maxInputTokens: 917504,
		maxOutputTokens: 131072,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Meta',
	},
	{
		id: 'meta/muse-ember',
		name: 'Muse Ember',
		family: FAMILY,
		version: 'ember',
		detail: 'multimodal reasoning for conversational & agentic work',
		// 1M total context window (1048576) minus 128K reserved for output.
		maxInputTokens: 917504,
		maxOutputTokens: 131072,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Meta',
	},

	// ---- MiniMax ----
	{
		id: 'MiniMaxAI/MiniMax-M2.5',
		name: 'MiniMax M2.5',
		family: FAMILY,
		version: 'm2.5',
		detail: 'cross-platform full-stack agentic dev',
		maxInputTokens: 168000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: NO_THINKING },
		category: 'MiniMax',
	},
	{
		id: 'MiniMaxAI/MiniMax-M2.7',
		name: 'MiniMax M2.7',
		family: FAMILY,
		version: 'm2.7',
		detail: 'end-to-end software engineering agent',
		maxInputTokens: 168000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: NO_THINKING },
		category: 'MiniMax',
	},
	{
		id: 'MiniMaxAI/MiniMax-M3',
		name: 'MiniMax M3',
		family: FAMILY,
		version: 'm3',
		detail: 'frontier coding, agents & native multimodality',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'MiniMax',
	},
	{
		id: 'minimax/minimax-m3.1-flash',
		name: 'MiniMax M3.1 Flash',
		family: FAMILY,
		version: 'm3.1',
		detail: 'multimodal coding with tunable thinking depth',
		// 1M total context window (1000000) minus 32K reserved for output.
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'MiniMax',
	},

	// ---- Mistral ----
	{
		id: 'mistral/mistral-large-4',
		name: 'Mistral Large 4',
		family: FAMILY,
		version: '4',
		detail: 'frontier open-weight multimodal model for coding & analysis',
		// 524288 total context window minus 32K reserved for output.
		maxInputTokens: 492288,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Mistral',
	},
	{
		id: 'mistral/mistral-5-flash',
		name: 'Mistral 5 Flash',
		family: FAMILY,
		version: '5',
		detail: 'open-weight reasoning model for coding & agents',
		// 1M total context window (1048576) minus 32K reserved for output.
		maxInputTokens: 1016576,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Mistral',
	},
	{
		id: 'mistral/mistral-5-nano',
		name: 'Mistral 5 Nano',
		family: FAMILY,
		version: '5',
		detail: 'fastest, lowest-cost Mistral 5 reasoning model',
		// 1M total context window (1048576) minus 32K reserved for output.
		maxInputTokens: 1016576,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Mistral',
	},

	// ---- Moonshot AI ----
	{
		id: 'moonshotai/Kimi-K2.5',
		name: 'Kimi K2.5',
		family: FAMILY,
		version: 'k2.5',
		detail: 'multimodal frontend coding',
		maxInputTokens: 224000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: NO_THINKING },
		category: 'Moonshot AI',
	},
	{
		id: 'moonshotai/Kimi-K2.6',
		name: 'Kimi K2.6',
		family: FAMILY,
		version: 'k2.6',
		detail: 'long-horizon coding with vision',
		maxInputTokens: 224000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: NO_THINKING },
		category: 'Moonshot AI',
	},
	{
		id: 'moonshotai/Kimi-K2.7-Code',
		name: 'Kimi K2.7 Code',
		family: FAMILY,
		version: 'k2.7',
		detail: 'improved long-horizon coding with vision',
		maxInputTokens: 224000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Moonshot AI',
	},
	{
		id: 'moonshotai/Kimi-K2.7-Code-Highspeed',
		name: 'Kimi K2.7 Code HighSpeed',
		family: FAMILY,
		version: 'k2.7',
		detail: 'high-speed long-horizon coding with vision',
		maxInputTokens: 230000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Moonshot AI',
	},
	{
		id: 'moonshotai/Kimi-K3',
		name: 'Kimi K3',
		family: FAMILY,
		version: 'k3',
		detail: 'long-horizon coding & knowledge work with 1M context',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Moonshot AI',
	},
	{
		id: 'moonshotai/Kimi-K3.1-Pro',
		name: 'Kimi K3.1 Pro',
		family: FAMILY,
		version: 'k3.1',
		detail: 'frontier reasoning & agentic coding with 1M context',
		// 1M total context window (1048576) minus 32K reserved for output.
		maxInputTokens: 1016576,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Moonshot AI',
	},

	// ---- NVIDIA ----
	{
		id: 'nvidia/nemotron-3-ultra-550b-a55b',
		name: 'Nemotron 3 Ultra',
		family: FAMILY,
		version: '3',
		detail: 'open reasoning model for long-horizon autonomous agents',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'NVIDIA',
	},
	{
		id: 'nvidia/nemotron-3.5-super-vl',
		name: 'Nemotron 3.5 Super VL',
		family: FAMILY,
		version: '3.5',
		detail: 'open vision-language model for coding and documents',
		// 262K total context window (262144) minus 32K reserved for output.
		maxInputTokens: 230144,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'NVIDIA',
	},

	// ---- OpenAI ----
	{
		id: 'gpt-5.3-codex',
		name: 'GPT-5.3 Codex',
		family: FAMILY,
		version: '5.3',
		detail: 'frontier coding model',
		maxInputTokens: 368000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-5.4',
		name: 'GPT-5.4',
		family: FAMILY,
		version: '5.4',
		detail: 'frontier model for general complex work',
		maxInputTokens: 368000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-5.4-mini',
		name: 'GPT-5.4 Mini',
		family: FAMILY,
		version: '5.4',
		detail: 'fast, cost-effective model for everyday tasks',
		maxInputTokens: 368000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-5.5',
		name: 'GPT-5.5',
		family: FAMILY,
		version: '5.5',
		detail: 'latest frontier model for general complex work',
		// 400K total context window (400000) minus 32K reserved for output.
		maxInputTokens: 368000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-5.6-luna',
		name: 'GPT-5.6 Luna',
		family: FAMILY,
		version: '5.6',
		detail: 'optimized for cost-sensitive workloads',
		maxInputTokens: 1018000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-5.6-sol',
		name: 'GPT-5.6 Sol',
		family: FAMILY,
		version: '5.6',
		detail: 'frontier model for complex professional work',
		maxInputTokens: 1018000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-5.6-terra',
		name: 'GPT-5.6 Terra',
		family: FAMILY,
		version: '5.6',
		detail: 'balances intelligence and cost',
		maxInputTokens: 1018000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-6-astra',
		name: 'GPT-6 Astra',
		family: FAMILY,
		version: '6',
		detail: 'most capable OpenAI model for demanding reasoning & agents',
		// 1.05M total context window (1050000) minus 32K reserved for output.
		maxInputTokens: 1018000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-6-luna',
		name: 'GPT-6 Luna',
		family: FAMILY,
		version: '6',
		detail: 'most efficient OpenAI model for focused, high-volume tasks',
		// 1.05M total context window (1050000) minus 32K reserved for output.
		maxInputTokens: 1018000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-6-sol',
		name: 'GPT-6 Sol',
		family: FAMILY,
		version: '6',
		detail: 'built for complex coding & agentic workflows',
		// 1.05M total context window (1050000) minus 32K reserved for output.
		maxInputTokens: 1018000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-6.1-sol',
		name: 'GPT-6.1 Sol',
		family: FAMILY,
		version: '6.1',
		detail: 'near-Astra performance for complex work at a lower cost',
		// 1.05M total context window (1050000) minus 32K reserved for output.
		maxInputTokens: 1018000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-6.1-terra',
		name: 'GPT-6.1 Terra',
		family: FAMILY,
		version: '6.1',
		detail: 'fast, efficient model for visual reasoning, computer use & writing',
		// 1.05M total context window (1050000) minus 32K reserved for output.
		maxInputTokens: 1018000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-6.2-astra',
		name: 'GPT-6.2 Astra',
		family: FAMILY,
		version: '6.2',
		detail: 'OpenAI flagship for the hardest engineering & research',
		// 1.05M total context window (1050000) minus 32K reserved for output.
		maxInputTokens: 1018000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-6.2-sol',
		name: 'GPT-6.2 Sol',
		family: FAMILY,
		version: '6.2',
		detail: 'efficient, versatile OpenAI model for everyday coding',
		// 1.05M total context window (1050000) minus 32K reserved for output.
		maxInputTokens: 1018000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},
	{
		id: 'gpt-6.3-astra',
		name: 'GPT-6.3 Astra',
		family: FAMILY,
		version: '6.3',
		detail: 'OpenAI flagship for complex coding, visual design & research',
		// 1.05M total context window (1050000) minus 32K reserved for output.
		maxInputTokens: 1018000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'OpenAI',
	},

	// ---- Ornith ----
	{
		id: 'ornith/ornith-1.5-122b',
		name: 'Ornith 1.5 122B',
		family: FAMILY,
		version: '1.5',
		detail: 'open-weight MoE for fast agentic coding',
		// 262K total context window (262144) minus 32K reserved for output.
		maxInputTokens: 230144,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Ornith',
	},

	// ---- Sakana AI ----
	{
		id: 'sakana/fugu-ultra',
		name: 'Fugu Ultra',
		family: FAMILY,
		version: 'ultra',
		detail: 'multi-agent orchestration across frontier models',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Sakana AI',
	},

	// ---- StepFun ----
	{
		id: 'stepfun/Step-3.5-Flash',
		name: 'Step 3.5 Flash',
		family: FAMILY,
		version: '3.5',
		detail: 'fast sparse-MoE agentic reasoning',
		// 262K total context window (262144) minus 32K reserved for output.
		maxInputTokens: 230144,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'StepFun',
	},
	{
		id: 'stepfun/Step-3.7-Flash',
		name: 'Step 3.7 Flash',
		family: FAMILY,
		version: '3.7',
		detail: 'multimodal sparse-MoE reasoning',
		maxInputTokens: 224000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'StepFun',
	},
	{
		id: 'stepfun/Step-5',
		name: 'Step 5',
		family: FAMILY,
		version: '5',
		detail: 'flagship agentic coding with 1M context',
		// 1M total context window (1000000) minus 32K reserved for output.
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'StepFun',
	},

	// ---- Tencent ----
	{
		id: 'tencent/hy3-paid',
		name: 'Tencent Hy3',
		family: FAMILY,
		version: 'hy3',
		detail: 'sparse-MoE reasoning & agentic tool use',
		maxInputTokens: 230144,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'Tencent',
	},
	{
		id: 'tencent/hy4',
		name: 'Tencent Hy4',
		family: FAMILY,
		version: 'hy4',
		detail: 'long-horizon agentic coding with image understanding',
		// 1.02M total context window (1024000) minus 32K reserved for output.
		maxInputTokens: 992000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Tencent',
	},
	{
		id: 'tencent/hy4-flash',
		name: 'Tencent Hy4 Flash',
		family: FAMILY,
		version: 'hy4',
		detail: 'low-cost Hy4 for coding, reasoning & agentic work',
		// 1.02M total context window (1024000) minus 32K reserved for output.
		maxInputTokens: 992000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Tencent',
	},

	// ---- Thinking Machines ----
	{
		id: 'thinkingmachines/inkling',
		name: 'Inkling',
		family: FAMILY,
		version: 'inkling',
		detail: 'multimodal MoE reasoning',
		maxInputTokens: 224000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Thinking Machines',
	},
	{
		id: 'thinkingmachines/inkling-small',
		name: 'Inkling Small',
		family: FAMILY,
		version: 'inkling',
		detail: 'lightweight MoE reasoning at lower cost and latency',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Thinking Machines',
	},
	{
		id: 'thinkingmachines/inkling-2-mini',
		name: 'Inkling 2 Mini',
		family: FAMILY,
		version: '2',
		detail: 'compact multimodal reasoning with 1M context',
		// 1M total context window (1048576) minus 32K reserved for output.
		maxInputTokens: 1016576,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Thinking Machines',
	},

	// ---- xAI ----
	{
		id: 'xai/grok-4.5',
		name: 'Grok 4.5',
		family: FAMILY,
		version: '4.5',
		detail: 'smartest model for coding, agentic tasks, knowledge work',
		maxInputTokens: 468000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'xAI',
	},
	{
		id: 'xai/grok-4.6',
		name: 'Grok 4.6',
		family: FAMILY,
		version: '4.6',
		detail: 'frontier performance on coding, knowledge work, and STEM',
		maxInputTokens: 468000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'xAI',
	},
	{
		id: 'xai/grok-4.7',
		name: 'Grok 4.7',
		family: FAMILY,
		version: '4.7',
		detail: 'coding and knowledge work, built for multi-hour tasks',
		maxInputTokens: 468000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'xAI',
	},

	// ---- Xiaomi ----
	{
		id: 'xiaomi/mimo-v2.6-flash',
		name: 'MiMo V2.6 Flash',
		family: FAMILY,
		version: 'v2.6',
		detail: 'efficient multimodal agentic coding',
		// 1M total context window (1048576) minus 32K reserved for output.
		maxInputTokens: 1016576,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Xiaomi',
	},
	{
		id: 'xiaomi/mimo-v2.6-pro',
		name: 'MiMo V2.6 Pro',
		family: FAMILY,
		version: 'v2.6',
		detail: 'flagship multimodal agentic coding',
		// 1M total context window (1048576) minus 32K reserved for output.
		maxInputTokens: 1016576,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Xiaomi',
	},
	{
		id: 'xiaomi/mimo-v2.6-pro-ultraspeed',
		name: 'MiMo V2.6 Pro UltraSpeed',
		family: FAMILY,
		version: 'v2.6',
		detail: 'low-latency serving tier of MiMo V2.6 Pro',
		// 1M total context window (1048576) minus 32K reserved for output.
		maxInputTokens: 1016576,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Xiaomi',
	},

	// ---- Z AI ----
	{
		id: 'zai-org/GLM-5',
		name: 'GLM-5',
		family: FAMILY,
		version: '5',
		detail: 'multi-mode thinking & long-range planning',
		maxInputTokens: 168000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: NO_THINKING },
		category: 'Z AI',
	},
	{
		id: 'zai-org/GLM-5.1',
		name: 'GLM-5.1',
		family: FAMILY,
		version: '5.1',
		detail: 'long-horizon autonomous coding agent',
		maxInputTokens: 168000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: NO_THINKING },
		category: 'Z AI',
	},
	{
		id: 'zai-org/GLM-5.2',
		name: 'GLM-5.2',
		family: FAMILY,
		version: '5.2',
		detail: 'powerful coding with 1M context and long-horizon tasks',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'Z AI',
	},
	{
		id: 'zai-org/GLM-5.2-Fast',
		name: 'GLM-5.2 Fast',
		family: FAMILY,
		version: '5.2',
		detail: 'high-throughput GLM-5.2 with 1M context',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: NO_THINKING },
		category: 'Z AI',
	},
	{
		id: 'zai-org/GLM-5.3',
		name: 'GLM-5.3',
		family: FAMILY,
		version: '5.3',
		detail: 'frontier coding with 1M context',
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: false, thinking: THINKING },
		category: 'Z AI',
	},
	{
		id: 'z-ai/glm-5.3-flash',
		name: 'GLM-5.3 Flash',
		family: FAMILY,
		version: '5.3',
		detail: 'fast, affordable GLM coding with 1M context',
		// 1M total context window (1048576) minus 32K reserved for output.
		maxInputTokens: 1016576,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Z AI',
	},
	{
		id: 'z-ai/glm-5.3-flashx',
		name: 'GLM-5.3 FlashX',
		family: FAMILY,
		version: '5.3',
		detail: 'high-speed GLM-5.3 Flash with 1M context',
		// 1M total context window (1000000) minus 32K reserved for output.
		maxInputTokens: 968000,
		maxOutputTokens: 32000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Z AI',
	},
	{
		id: 'zai-org/GLM-5.4',
		name: 'GLM-5.4',
		family: FAMILY,
		version: '5.4',
		detail: 'flagship GLM for coding and agents with 1M context',
		// 1M total context window (1000000) minus 128K reserved for output.
		maxInputTokens: 872000,
		maxOutputTokens: 128000,
		capabilities: { toolCalling: TOOLS_LIMIT, imageInput: true, thinking: THINKING },
		category: 'Z AI',
	},
];

// ---- Plan availability ----

/**
 * Minimum Command Code plan whose catalog includes a model. Any id missing
 * from this table is part of the GOAT plan (the default `minPlan`).
 *
 * Plans are tiered — GOAT ⊂ Pro ⊂ Max — and the pay-as-you-go Provider API
 * serves every model, so each entry only records the lowest tier that
 * includes the model. Snapshot of commandcode.ai/docs/plans/{goat,pro,max}
 * and commandcode.ai/docs/provider as of 2026-11-18 — plan rosters change
 * with deals and new releases, so update this table when they do.
 */
const MIN_PLAN_BY_ID: Readonly<Record<string, ModelPlan>> = {
	// ---- Pro plan and up ----
	'claude-haiku-4-5-20251001': 'pro',
	'claude-sonnet-4-6': 'pro',
	'claude-sonnet-5': 'pro',
	'google/gemini-3.1-flash-lite': 'pro',
	'google/gemini-3.5-flash': 'pro',
	'google/gemini-3.5-flash-lite': 'pro',
	'google/gemini-3.6-flash': 'pro',
	'google/gemini-4-argon': 'pro',
	'google/gemini-4-carbon': 'pro',
	'google/gemini-4-neon': 'pro',
	'gpt-5.3-codex': 'pro',
	'gpt-5.4': 'pro',
	'gpt-5.4-mini': 'pro',
	'gpt-5.5': 'pro',
	'gpt-5.6-terra': 'pro',
	'gpt-6-sol': 'pro',
	'gpt-6.1-terra': 'pro',
	'gpt-6.2-sol': 'pro',
	'meta/muse-spark-1.1': 'pro',

	// ---- Max plans and up ----
	'claude-fable-5': 'max',
	'claude-fable-5-1': 'max',
	'claude-fable-5-2': 'max',
	'claude-opus-4-7': 'max',
	'claude-opus-4-8': 'max',
	'claude-opus-5': 'max',
	'claude-opus-5-5': 'max',
	'gpt-6-astra': 'max',
	'gpt-6.1-sol': 'max',
	'gpt-6.2-astra': 'max',
	'gpt-6.3-astra': 'max',
	'meta/muse-wonder-1.0': 'max',
	'sakana/fugu-ultra': 'max',
};

/** Minimum plan whose catalog includes the model (`goat` when unknown). */
export function getModelMinPlan(id: string): ModelPlan {
	return MIN_PLAN_BY_ID[id] ?? 'goat';
}

/**
 * Whether a maintained registry model should appear in the picker for the
 * `showModels` setting. `all`, `max`, and `provider` surface the full catalog
 * — Max plans and the Provider API include every model — while `goat` and
 * `pro` hide models above their tier. Auto-discovered `(fetched)` models are
 * never plan-filtered; callers skip them.
 */
export function isModelVisibleForPlan(id: string, filter: ShowModelsFilter): boolean {
	switch (filter) {
		case 'goat':
			return getModelMinPlan(id) === 'goat';
		case 'pro':
			return getModelMinPlan(id) !== 'max';
		default:
			return true;
	}
}
