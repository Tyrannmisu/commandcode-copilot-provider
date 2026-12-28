import type { CancellationToken, Memento } from 'vscode';
import { AuthManager } from '../auth';
import { CommandCodeClient, ZDR_HEADER } from '../client';
import { getBaseUrl, getZdrEnabled } from '../config';
import { FAMILY, TOOLS_LIMIT } from '../consts';
import { logger } from '../logger';
import { declaresThinkingOff, normalizeReasoningEfforts, thinkingCapabilityFor } from '../models';
import type { ApiModelInfo, ModelDefinition, ReasoningEffort, ThinkingCapability } from '../types';
import { normalizeModelPricing, type ModelPricing } from './pricing';

/**
 * Live model-catalog sync (fetch-once, refresh-on-demand).
 *
 * The full model list (id, name, `context_length`) is pulled from
 * `GET /provider/v1/models` and persisted to `globalState` (VS Code's
 * JSON-backed store that survives restarts). The API is only contacted when:
 *   - no persisted snapshot exists yet (first run / first use), or
 *   - the user explicitly runs "Command Code: Refresh Models".
 *
 * The snapshot drives two things:
 *   1. context-window overrides for models already in `src/models.ts`, and
 *   2. auto-discovery of new models — anything the API serves but the static
 *      registry doesn't is surfaced in the picker with a "(fetched)" marker
 *      and conservative capability defaults (see `liveModelToDefinition`).
 *
 * Every other picker refresh reads the persisted snapshot — there is no
 * periodic or per-start network traffic. If the sync fails it falls back to
 * the persisted snapshot (if any) and finally to the static `src/models.ts`
 * registry (empty map), so this module never throws or blocks the picker.
 */

/**
 * Bump this when the persisted snapshot shape changes — or when an earlier
 * snapshot was built from a request that omitted fields the picker needs
 * (v3 was captured from `/models` without `view=client`, so it carries no
 * `reasoningEfforts`; v4 stored tiers but not whether the model declares
 * `off`). A bump discards the stale snapshot and forces exactly one re-fetch
 * on the next picker load.
 */
const CATALOG_STATE_VERSION = 'v6';

/** Prefix for the globalState key; the base URL is appended so each endpoint keeps its own snapshot. */
const CATALOG_STATE_KEY_PREFIX = 'commandcode-copilot.liveCatalog';

/** Min/max output-token estimate for auto-discovered models. */
const MIN_DEFAULT_OUTPUT_TOKENS = 4096;
const MAX_DEFAULT_OUTPUT_TOKENS = 131072;

/** Default capabilities assumed for auto-discovered models (vision + reasoning). */
const LIVE_DEFAULT_THINKING: ThinkingCapability = {
	supportedEfforts: ['low', 'medium', 'high'] as const,
	defaultEffort: 'medium',
	canDisable: true,
};

/** A model as reported by the live provider API, persisted across sessions. */
export interface LiveModelInfo {
	readonly name: string;
	readonly contextLength: number;
	/** Thinking tiers the upstream declares, normalized to picker order. */
	readonly efforts?: readonly ReasoningEffort[];
	/** True when the upstream declares `off`, i.e. thinking can be disabled. */
	readonly canDisable?: boolean;
	/** Normalised published rates (USD per 1M tokens) when the catalog carries them. */
	readonly pricing?: ModelPricing;
}

/** Session-scoped copy so repeated picker reads don't touch globalState every time. */
let sessionCache:
	| { readonly key: string; readonly models: ReadonlyMap<string, LiveModelInfo> }
	| undefined;

function stateKey(): string {
	return `${CATALOG_STATE_KEY_PREFIX}:${CATALOG_STATE_VERSION}:${getBaseUrl()}`;
}

/**
 * Turn one `GET /models` entry into a snapshot record, or `undefined` when the
 * entry is unusable (no id / no positive `context_length`). Declared thinking
 * tiers are normalized here so every consumer — the picker and the request
 * layer — sees the same ordered list the extension can actually render.
 */
export function apiModelToLiveInfo(model: ApiModelInfo | undefined): LiveModelInfo | undefined {
	if (model?.id && typeof model.context_length === 'number' && model.context_length > 0) {
		const efforts = normalizeReasoningEfforts(model.reasoningEfforts);
		const canDisable = declaresThinkingOff(model.reasoningEfforts);
		const pricing = normalizeModelPricing(model.pricing);
		return {
			name: typeof model.name === 'string' && model.name ? model.name : model.id,
			contextLength: model.context_length,
			...(efforts.length > 0 ? { efforts, ...(canDisable ? { canDisable: true } : {}) } : {}),
			...(pricing ? { pricing } : {}),
		};
	}
	return undefined;
}

function readPersisted(globalState: Memento): ReadonlyMap<string, LiveModelInfo> | undefined {
	const raw = globalState.get<Record<string, LiveModelInfo>>(stateKey());
	if (!raw) {
		return undefined;
	}
	const map = new Map<string, LiveModelInfo>();
	for (const [id, info] of Object.entries(raw)) {
		if (id && info && typeof info.contextLength === 'number' && info.contextLength > 0) {
			const efforts = normalizeReasoningEfforts(info.efforts);
			const pricing = normalizeModelPricing(info.pricing);
			map.set(id, {
				name: typeof info.name === 'string' && info.name ? info.name : id,
				contextLength: info.contextLength,
				...(efforts.length > 0
					? { efforts, ...(info.canDisable === true ? { canDisable: true } : {}) }
					: {}),
				...(pricing ? { pricing } : {}),
			});
		}
	}
	return map.size > 0 ? map : undefined;
}

async function persist(
	globalState: Memento,
	models: ReadonlyMap<string, LiveModelInfo>,
): Promise<void> {
	const raw: Record<string, LiveModelInfo> = {};
	for (const [id, info] of models) {
		raw[id] = info;
	}
	try {
		await globalState.update(stateKey(), raw);
	} catch (error) {
		logger.warn('Failed to persist live model catalog', error);
	}
}

/**
 * Sensible max-output-token estimate for a model discovered at runtime:
 * one eighth of the total context window, clamped to [4K, 128K].
 */
export function defaultOutputTokensForContext(contextLength: number): number {
	return Math.max(
		MIN_DEFAULT_OUTPUT_TOKENS,
		Math.min(MAX_DEFAULT_OUTPUT_TOKENS, Math.round(contextLength / 8)),
	);
}

/**
 * True when the model id ends with one of the free-variant markers Command
 * Code appends to limited-time free models: `-free` or `:free`
 * (e.g. `minimax/minimax-m3-free`, `recursive/flint-v1.0:free`).
 */
export function isFreeModelId(id: string): boolean {
	return /[-:]free$/i.test(id);
}

/**
 * Build a synthetic `ModelDefinition` for a model that only exists in the
 * live catalog. Capabilities are conservative defaults (vision + reasoning
 * enabled, tool calling on), and the name is marked "(fetched)" so users can
 * tell auto-discovered entries from the verified static registry. Free
 * variants (id ending in `-free` or `:free`) are marked "(fetched, free)"
 * instead, and the definition is flagged `fetched` so the picker's tooltip
 * card can show the upstream model id.
 */
export function liveModelToDefinition(id: string, info: LiveModelInfo): ModelDefinition {
	const maxOutputTokens = defaultOutputTokensForContext(info.contextLength);
	const shortVersion = id.slice(id.lastIndexOf('/') + 1) || 'live';
	const isFree = isFreeModelId(id);
	// Prefer the tiers the catalog declares so auto-discovered models expose
	// the same levels as maintained ones; fall back to the conservative
	// default when the catalog is silent.
	const thinking = thinkingCapabilityFor(
		normalizeReasoningEfforts(info.efforts),
		info.canDisable === true,
	);
	return {
		id,
		name: isFree ? `${info.name} (fetched, free)` : `${info.name} (fetched)`,
		family: FAMILY,
		version: shortVersion,
		detail: 'Auto-discovered from the live Command Code catalog',
		maxInputTokens: Math.max(1, info.contextLength - maxOutputTokens),
		maxOutputTokens,
		capabilities: {
			toolCalling: TOOLS_LIMIT,
			imageInput: true,
			thinking: thinking ?? LIVE_DEFAULT_THINKING,
		},
		category: 'Live',
		fetched: true,
	};
}

/**
 * Apply the tiers the live catalog declares to a registry model.
 *
 * The static registry shares one capability object across most entries, so
 * without this every model would advertise the same tiers. Models flagged as
 * non-thinking (`thinking: false`) are left alone — the catalog reports no
 * tiers for them anyway. When the catalog declares nothing usable the original
 * definition is returned, keeping today's `low`/`medium`/`high` fallback.
 *
 * Returns a new definition because the result is cached in the provider's
 * `modelById`, which also validates the effort the user picked at request
 * time — so the picker and the request layer must agree on the tier list.
 */
export function applyDeclaredThinking(
	model: ModelDefinition,
	info: LiveModelInfo | undefined,
): ModelDefinition {
	if (!model.capabilities.thinking) {
		return model;
	}
	const thinking = thinkingCapabilityFor(
		normalizeReasoningEfforts(info?.efforts),
		info?.canDisable === true,
	);
	if (!thinking) {
		return model;
	}
	return {
		...model,
		capabilities: { ...model.capabilities, thinking },
	};
}

/**
 * Hit `GET /provider/v1/models` and build a fresh snapshot. Returns
 * `undefined` when the fetch can't run (no key), fails, or yields nothing.
 */
async function fetchLiveCatalog(
	authManager: AuthManager,
	token?: CancellationToken,
): Promise<ReadonlyMap<string, LiveModelInfo> | undefined> {
	const apiKey = await authManager.getApiKey();
	if (!apiKey) {
		return undefined;
	}

	try {
		const baseUrl = getBaseUrl();
		const extraHeaders = getZdrEnabled() ? ZDR_HEADER : undefined;
		const client = new CommandCodeClient(baseUrl, apiKey, { extraHeaders });
		const response = await client.listModels(token);

		const models = new Map<string, LiveModelInfo>();
		for (const model of response.data ?? []) {
			const info = apiModelToLiveInfo(model);
			if (info && model?.id) {
				models.set(model.id, info);
			}
		}
		return models.size > 0 ? models : undefined;
	} catch (error) {
		logger.warn('Live model catalog sync failed; falling back to persisted/static registry', error);
		return undefined;
	}
}

/**
 * Resolve the live catalog (`id -> { name, contextLength }`).
 *
 * @param globalState Persisted snapshot store (extension `globalState`).
 * @param authManager Used to fetch the API key; without a key no sync runs.
 * @param token Optional cancellation token. A cancelled fetch is not cached.
 * @param forceRefresh When true (explicit user refresh), always hit the API.
 */
export async function getLiveCatalog(
	globalState: Memento,
	authManager: AuthManager,
	token?: CancellationToken,
	forceRefresh = false,
): Promise<ReadonlyMap<string, LiveModelInfo>> {
	const key = stateKey();

	// Fast path: this session already has a snapshot for this endpoint.
	if (!forceRefresh && sessionCache?.key === key) {
		return sessionCache.models;
	}

	// Persisted snapshot from a previous session (unless refreshing).
	if (!forceRefresh) {
		const persisted = readPersisted(globalState);
		if (persisted) {
			sessionCache = { key, models: persisted };
			return persisted;
		}
	}

	// First run or explicit refresh — hit the API once.
	const fetched = await fetchLiveCatalog(authManager, token);
	if (fetched) {
		// Don't cache a partial or aborted fetch.
		if (!token?.isCancellationRequested) {
			sessionCache = { key, models: fetched };
			await persist(globalState, fetched);
		}
		return fetched;
	}

	return readPersisted(globalState) ?? new Map();
}
