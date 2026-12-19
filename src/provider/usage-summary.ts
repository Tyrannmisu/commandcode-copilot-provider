import type { ChatUsage } from '../types';

/** Normalised usage for one completed request, including prompt-cache accounting. */
export interface UsageSummary {
	/** `prompt_tokens`: the whole input sent upstream, cached and uncached combined. */
	readonly inputTokens: number;
	/** `completion_tokens`: visible answer plus any reasoning tokens. */
	readonly outputTokens: number;
	/** `total_tokens`, or input + output when the API omits it. */
	readonly totalTokens: number;
	/** Prompt tokens served from the provider's prompt cache. */
	readonly cachedTokens: number;
	/** Prompt tokens written into the provider's cache, when the API reports them. */
	readonly cacheWriteTokens: number;
	/** Input tokens billed at the uncached input rate. */
	readonly uncachedInputTokens: number;
	/** `cachedTokens / inputTokens` in [0, 1]; 0 when the API reported no input. */
	readonly cacheHitRatio: number;
}

/** Per-request context handed to the status-bar accounting layer. */
export interface UsageContext {
	/** Picker model id, used to look up catalog pricing. */
	readonly modelId: string;
	/** Model id actually sent upstream (may differ through an id override). */
	readonly apiModelId: string;
	/** Stable conversation/session id shared by all requests in one conversation. */
	readonly sessionId: string;
	/** Response `x-trace-id`, when the server supplied one. */
	readonly traceId?: string;
	/** Chat-completion id carried by the stream chunks. */
	readonly responseId?: string;
}

function tokenCount(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Turn a raw Command Code usage payload into the numbers shown to the user.
 *
 * Models report prompt cache reads in one of two shapes: DeepSeek-style
 * `prompt_cache_hit_tokens`, or OpenAI-style `prompt_tokens_details.cached_tokens`.
 * Both are accepted; a non-zero hit count wins when a provider sends both.
 * Cache-write tokens (`cache_creation_input_tokens` / `cache_write_tokens`)
 * are carved out of the prompt total when reported so they are priced at the
 * cache-write rate instead of the input rate.
 */
export function summarizeUsage(usage: ChatUsage): UsageSummary {
	const inputTokens = tokenCount(usage.prompt_tokens);
	const outputTokens = tokenCount(usage.completion_tokens);
	const totalTokens = tokenCount(usage.total_tokens) || inputTokens + outputTokens;
	const reportedCache =
		tokenCount(usage.prompt_cache_hit_tokens) ||
		tokenCount(usage.prompt_tokens_details?.cached_tokens);
	const cachedTokens = Math.min(reportedCache, inputTokens);
	const reportedCacheWrite =
		tokenCount(usage.prompt_tokens_details?.cache_creation_input_tokens) ||
		tokenCount(usage.prompt_tokens_details?.cache_write_tokens);
	const cacheWriteTokens = Math.min(reportedCacheWrite, inputTokens - cachedTokens);

	return {
		inputTokens,
		outputTokens,
		totalTokens,
		cachedTokens,
		cacheWriteTokens,
		uncachedInputTokens: inputTokens - cachedTokens - cacheWriteTokens,
		cacheHitRatio: inputTokens > 0 ? cachedTokens / inputTokens : 0,
	};
}

const NUMBER_FORMAT = new Intl.NumberFormat('en-US');

/** Group thousands the same way on every machine (5,353 rather than 5.353). */
export function formatTokenCount(value: number): string {
	return NUMBER_FORMAT.format(value);
}

/**
 * Format a token count for the narrow status-bar slot, in at most three
 * characters. Counts below 1,000 stay exact. Whole `k` covers 1k–99k; whole
 * `M` covers 1M–99M; whole `B` and `T` follow the same pattern. The
 * sub-unit decade between each pair is written as leading-dot tenths of the
 * next unit so the three-character limit holds through the whole range:
 * 99,500–949,999 → `.1M`–`.9M`; 99.5M–949,999,999 → `.1B`–`.9B`;
 * 99.5B–949,999,999,999 → `.1T`–`.9T`. Values past 99T saturate at `99T`;
 * NaN, negatives and infinities read as `0`.
 */
export function formatCompactTokenCount(value: number): string {
	if (!Number.isFinite(value) || value <= 0) {
		return '0';
	}
	const tokens = Math.floor(value);
	if (tokens < 1000) {
		return String(tokens);
	}
	const units = ['k', 'M', 'B', 'T'] as const;
	for (let index = 0; index < units.length; index++) {
		const unit = units[index];
		const scale = 1000 * 1000 ** index;
		const next = units[index + 1];
		// Tenths of the next unit fill the gap between the largest whole
		// two-digit label and the next unit: 99,500–949,999 → `.1M`–`.9M`.
		if (next && tokens >= 99.5 * scale && tokens < 950 * scale) {
			const tenth = Math.min(Math.round(tokens / (scale * 100)), 9);
			return `.${tenth}${next}`;
		}
		// Whole units up to two digits: 1k–99k, then 1M–99M, 1B–99B, 1T–99T.
		if (tokens < 99.5 * scale) {
			return `${Math.round(tokens / scale)}${unit}`;
		}
	}
	return '99T';
}

/** Cache hit ratio as a percentage with one decimal, e.g. 0.956 -> "95.6%". */
export function formatCacheHitRatio(ratio: number): string {
	const clamped = Number.isFinite(ratio) ? Math.min(Math.max(ratio, 0), 1) : 0;
	return `${(clamped * 100).toFixed(1)}%`;
}

/** Single-line per-turn record for the Command Code output channel. */
export function formatUsageLogLine(summary: UsageSummary, modelId?: string): string {
	const fields = [
		...(modelId ? [`model=${modelId}`] : []),
		`input=${summary.inputTokens}`,
		`cached=${summary.cachedTokens}`,
		`cacheHitRatio=${formatCacheHitRatio(summary.cacheHitRatio)}`,
		`uncached=${summary.uncachedInputTokens}`,
		`output=${summary.outputTokens}`,
		`total=${summary.totalTokens}`,
	];
	return `Usage ${fields.join(' ')}`;
}
