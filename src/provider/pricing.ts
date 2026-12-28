import type { UsageSummary } from './usage-summary';

/**
 * Published per-token rates, USD per 1,000,000 tokens.
 *
 * `inputCost` is the uncached-input rate, `cacheReadCost` the rate for prompt
 * tokens served from the provider's cache, and `outputCost` the completion
 * rate (reasoning tokens included). `cacheWriteCost` is optional because only
 * some models publish it.
 */
export interface ModelRates {
	readonly inputCost: number;
	readonly outputCost: number;
	readonly cacheReadCost: number;
	readonly cacheWriteCost?: number;
}

/** One context-window price band from the catalog. */
export interface ModelContextTier {
	/** Inclusive prompt-token bound; absent on the final, unbounded band. */
	readonly maxContext?: number;
	readonly rates: ModelRates;
}

/** Normalised pricing for one model, ready for cost arithmetic. */
export interface ModelPricing extends ModelRates {
	readonly contextTiers?: readonly ModelContextTier[];
	readonly free?: boolean;
}

/** Tokens per published rate unit — the catalog quotes USD per million. */
const TOKENS_PER_RATE_UNIT = 1_000_000;

function nonNegativeNumber(value: unknown): number | undefined {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function normalizeRates(raw: unknown): ModelRates | undefined {
	if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
		return undefined;
	}
	const source = raw as Record<string, unknown>;
	const inputCost = nonNegativeNumber(source.inputCost);
	const outputCost = nonNegativeNumber(source.outputCost);
	const cacheReadCost = nonNegativeNumber(source.cacheReadCost);
	if (inputCost === undefined || outputCost === undefined || cacheReadCost === undefined) {
		return undefined;
	}
	// Fall back to the long-TTL (1h) write rate when it is the only published price.
	const cacheWriteCost =
		nonNegativeNumber(source.cacheWriteCost) ?? nonNegativeNumber(source.cacheWrite1hCost);
	return {
		inputCost,
		outputCost,
		cacheReadCost,
		...(cacheWriteCost === undefined ? {} : { cacheWriteCost }),
	};
}

/**
 * Validate a catalog `pricing` block. Returns `undefined` when the publishing
 * catalog gave no usable rates — callers must render that as "unavailable",
 * never as a zero-cost request.
 */
export function normalizeModelPricing(raw: unknown): ModelPricing | undefined {
	const base = normalizeRates(raw);
	if (!base) {
		return undefined;
	}
	const source = raw as { contextTiers?: unknown; free?: unknown };
	const contextTiers: ModelContextTier[] = [];
	if (Array.isArray(source.contextTiers)) {
		for (const entry of source.contextTiers) {
			if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
				continue;
			}
			const tier = entry as { maxContext?: unknown; rates?: unknown };
			const rates = normalizeRates(tier.rates);
			if (!rates) {
				continue;
			}
			const maxContext = nonNegativeNumber(tier.maxContext);
			contextTiers.push({
				...(maxContext !== undefined && maxContext > 0 ? { maxContext } : {}),
				rates,
			});
		}
	}
	return {
		...base,
		...(contextTiers.length > 0 ? { contextTiers } : {}),
		...(source.free === true ? { free: true } : {}),
	};
}

/**
 * Estimate the USD cost of one completed request from published rates.
 *
 * Returns `undefined` when the model has no usable price (unknown model or a
 * catalog entry without pricing) or when cache-write tokens were reported for
 * a model that publishes no cache-write rate. Context-tiered models select the
 * band by the request's total prompt tokens. The result is an estimate from
 * list rates, not the provider's invoice.
 */
export function calculateRequestCost(
	summary: UsageSummary,
	pricing: ModelPricing | undefined,
): number | undefined {
	if (!pricing) {
		return undefined;
	}
	if (pricing.free === true) {
		return 0;
	}
	const tier = pricing.contextTiers?.find(
		(candidate) =>
			candidate.maxContext === undefined || summary.inputTokens <= candidate.maxContext,
	);
	const rates: ModelRates = tier?.rates ?? pricing;
	if (summary.cacheWriteTokens > 0 && rates.cacheWriteCost === undefined) {
		return undefined;
	}
	const cost =
		(summary.uncachedInputTokens * rates.inputCost +
			summary.cachedTokens * rates.cacheReadCost +
			summary.outputTokens * rates.outputCost +
			summary.cacheWriteTokens * (rates.cacheWriteCost ?? 0)) /
		TOKENS_PER_RATE_UNIT;
	return Number.isFinite(cost) && cost >= 0 ? cost : undefined;
}

/**
 * Format an estimated dollar amount. Small per-turn figures get four decimals
 * so a fraction of a cent does not collapse to `$0.0000`; unavailable cost is
 * shown as `n/a` rather than a made-up zero.
 */
export function formatUsdEstimate(amount: number | undefined): string {
	if (amount === undefined || !Number.isFinite(amount) || amount < 0) {
		return 'n/a';
	}
	if (amount === 0) {
		return '$0.0000';
	}
	if (amount < 0.0001) {
		return '<$0.0001';
	}
	return amount < 1 ? `~$${amount.toFixed(4)}` : `~$${amount.toFixed(2)}`;
}
