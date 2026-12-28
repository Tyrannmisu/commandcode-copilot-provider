/**
 * Shared types for the Command Code Copilot extension.
 */

// ---- API request/response types ----

/**
 * Reasoning tiers supported by the picker.
 *
 * Which of them a model actually offers is taken from the upstream catalog's
 * `reasoningEfforts` list, so tiers beyond `low`/`medium`/`high` (notably
 * `xhigh` and `max`) only appear where the provider declares them.
 */
export type ReasoningEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

/**
 * Value sent upstream in the `reasoning_effort` field. `off` is the upstream's
 * explicit "disable thinking" value; omitting the field does **not** disable
 * thinking, because reasoning models default to a thinking effort upstream.
 */
export type ApiReasoningEffort = ReasoningEffort | 'off';

/** Picker selection: `none` is the sentinel for disabled thinking. */
export type ThinkingEffort = 'none' | ReasoningEffort;

export type ChatRole = 'system' | 'user' | 'assistant' | 'tool';

export interface ChatMessage {
	role: ChatRole;
	/**
	 * Text content of the message. For user messages with image input this is
	 * a multimodal content array per the OpenAI chat-completions spec
	 * (`[{ type: 'text' }, { type: 'image_url' }, ...]`).
	 */
	content: string | ChatMessagePart[];
	tool_call_id?: string;
	tool_calls?: ChatToolCall[];
	reasoning_content?: string;
}

export interface ChatMessagePart {
	type: 'text' | 'image_url';
	text?: string;
	image_url?: { url: string; detail?: 'auto' | 'low' | 'high' };
}

export interface ChatToolCall {
	id: string;
	type: 'function';
	function: {
		name: string;
		arguments: string;
	};
}

export interface ChatTool {
	type: 'function';
	function: {
		name: string;
		description?: string;
		parameters?: Record<string, unknown>;
	};
}

export interface ChatUsage {
	prompt_tokens: number;
	completion_tokens: number;
	total_tokens: number;
	prompt_cache_hit_tokens?: number;
	prompt_cache_miss_tokens?: number;
	/** OpenAI-style prompt breakdown used by models that don't send `prompt_cache_hit_tokens`. */
	prompt_tokens_details?: {
		cached_tokens?: number;
		/** Prompt tokens written into the provider's cache (billed at the cache-write rate). */
		cache_creation_input_tokens?: number;
		cache_write_tokens?: number;
	};
}

export interface ChatRequest {
	model: string;
	messages: ChatMessage[];
	stream: boolean;
	temperature?: number;
	top_p?: number;
	max_tokens?: number;
	tools?: ChatTool[];
	tool_choice?: 'none' | 'auto' | 'required';
	/** Provider-specific reasoning knob (only attached for thinking models). */
	reasoning_effort?: ApiReasoningEffort;
	stream_options?: {
		include_usage: boolean;
	};
}

export interface ChatStreamChunk {
	id: string;
	object: string;
	created: number;
	model: string;
	/** Optional server-side trace correlation, when a deployment sends it in the body. */
	trace_id?: string;
	choices: Array<{
		index: number;
		delta: {
			role?: string;
			content?: string;
			reasoning_content?: string;
			tool_calls?: Array<{
				index: number;
				id?: string;
				type?: string;
				function?: {
					name?: string;
					arguments?: string;
				};
			}>;
		};
		finish_reason: string | null;
	}>;
	usage?: ChatUsage;
}

// ---- Stream callbacks ----

/** Correlation identifiers for one provider response. */
export interface ChatResponseMeta {
	/** Value of the response's `x-trace-id` header (or a body `trace_id`). */
	traceId?: string;
	/** Chat-completion id carried by the stream chunks, e.g. `chatcmpl-…`. */
	responseId?: string;
}

export interface StreamCallbacks {
	onContent: (content: string) => void;
	onThinking: (text: string) => void;
	onToolCall: (toolCall: ChatToolCall) => void;
	onError: (error: Error) => void;
	onDone: () => void;
	onUsage?: (usage: ChatUsage, meta?: ChatResponseMeta) => void;
}

// ---- Model registry ----

export interface ThinkingCapability {
	/** Effort values that appear in the model picker dropdown. */
	supportedEfforts: readonly ReasoningEffort[];
	defaultEffort: ReasoningEffort;
	/**
	 * When true, the picker offers `none` alongside the configured efforts and
	 * requests send `reasoning_effort: "off"`. Derived from whether the upstream
	 * catalog declares `off` for the model; the static registry fallback assumes
	 * it is supported.
	 */
	canDisable: boolean;
}

/**
 * Minimum Command Code plan whose catalog includes a model. Plans are tiered
 * (GOAT ⊂ Pro ⊂ Max), so a model at `pro` also runs on Max; the pay-as-you-go
 * Provider API serves every model regardless of tier.
 */
export type ModelPlan = 'goat' | 'pro' | 'max';

/**
 * Value of the `showModels` setting: which plan's models the picker surfaces.
 * `all` (default) and `provider` show the full catalog (Max and the Provider
 * API are unrestricted); `goat` / `pro` / `max` hide models above that tier.
 */
export type ShowModelsFilter = 'all' | ModelPlan | 'provider';

export interface ModelDefinition {
	id: string;
	name: string;
	family: string;
	version: string;
	detail: string;
	maxInputTokens: number;
	maxOutputTokens: number;
	capabilities: {
		toolCalling: boolean | number;
		imageInput: boolean;
		thinking: ThinkingCapability | false;
	};
	/** Optional category used to group models in logs/UI. */
	category?: string;
	/**
	 * True when the model was auto-discovered from the live catalog rather
	 * than maintained in the static registry. Used to surface the upstream
	 * model id in the picker's tooltip card.
	 */
	fetched?: boolean;
}

export interface ApiModelInfo {
	id: string;
	owned_by?: string;
	/** Human-readable model name reported by the upstream `/models` response. */
	name?: string;
	/**
	 * Total context window in tokens (input + output) as reported by
	 * `GET /provider/v1/models`. Consumed by the live catalog sync to keep
	 * the picker's reported context in step with the upstream registry.
	 */
	context_length?: number;
	/**
	 * Thinking tiers the upstream declares for this model, e.g.
	 * `['off', 'high', 'max']`. `off` means thinking can be disabled; every
	 * other entry is a selectable `reasoning_effort` value. Empty or absent
	 * means the model advertises no tiers, in which case the registry's
	 * static capability is used.
	 */
	reasoningEfforts?: string[];
	/**
	 * Published per-token pricing from the client catalog view, in USD per
	 * 1,000,000 tokens. Absent or null when the catalog publishes no price for
	 * the model — cost must stay unknown rather than be guessed.
	 */
	pricing?: ApiModelPricing | null;
	/**
	 * Capability hints derived from the model registry. The upstream `/models`
	 * response is not yet guaranteed to include this — we infer it when known.
	 */
	capabilities?: {
		toolCalling?: boolean | number;
		imageInput?: boolean;
		thinking?: ThinkingCapability | false;
	};
}

/** Raw per-token rates published by `GET /models?view=client`, USD per 1M tokens. */
export interface ApiModelRates {
	inputCost?: number;
	outputCost?: number;
	cacheReadCost?: number;
	cacheWriteCost?: number;
	cacheWrite1hCost?: number;
}

/** One context-window price band: `maxContext` is an inclusive prompt-token bound. */
export interface ApiModelContextTier {
	maxContext?: number;
	rates?: ApiModelRates;
}

/** Pricing block of one live catalog entry. */
export interface ApiModelPricing extends ApiModelRates {
	contextTiers?: ApiModelContextTier[];
}

/**
 * Raw shape returned by `GET /provider/v1/models`. We only consume `data`,
 * but keep the envelope so future fields (e.g. pagination) can be added
 * without changing the parser signature.
 */
export interface ApiModelsResponse {
	data?: ApiModelInfo[];
}
