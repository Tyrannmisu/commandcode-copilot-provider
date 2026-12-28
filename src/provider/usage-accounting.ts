import type { Memento } from 'vscode';
import type { UsageSummary } from './usage-summary';

/** Everything known about one completed model request. */
export interface TurnUsage {
	readonly summary: UsageSummary;
	/** Picker model id (the id used for pricing lookup). */
	readonly modelId: string;
	/** Model id sent to the provider (may differ through an override). */
	readonly apiModelId: string;
	/** Stable conversation/session id shared by all requests in one conversation. */
	readonly sessionId: string;
	/** Estimated USD cost from published catalog rates, `undefined` when unpriced. */
	readonly costUsd?: number;
	/** Response `x-trace-id`, when the server supplied one. */
	readonly traceId?: string;
	/** Chat-completion id from the stream chunks. */
	readonly responseId?: string;
}

/** Cumulative usage for one conversation (one `CommandCode-Session-Id`). */
export interface SessionUsage {
	readonly id: string;
	readonly requests: number;
	readonly inputTokens: number;
	readonly outputTokens: number;
	readonly cachedTokens: number;
	readonly cacheWriteTokens: number;
	readonly uncachedInputTokens: number;
	readonly totalTokens: number;
	/** Cumulative `cachedTokens / inputTokens` in [0, 1]. */
	readonly cacheHitRatio: number;
	/** Estimated USD cost for the session; `undefined` if any request was unpriced. */
	readonly costUsd?: number;
}

/** Snapshot shown after a request: the finished turn plus its session so far. */
export interface UsageSnapshot {
	readonly turn: TurnUsage;
	readonly session: SessionUsage;
}

interface SessionAccumulator {
	id: string;
	requests: number;
	inputTokens: number;
	outputTokens: number;
	cachedTokens: number;
	cacheWriteTokens: number;
	uncachedInputTokens: number;
	totalTokens: number;
	costUsd: number;
	unpricedRequests: number;
}

const MAX_TRACKED_SESSIONS = 200;
const USAGE_STATE_KEY = 'commandcode-copilot.usageSessions.v1';

interface PersistedSessionUsage {
	readonly id: string;
	readonly requests: number;
	readonly inputTokens: number;
	readonly outputTokens: number;
	readonly cachedTokens: number;
	readonly cacheWriteTokens: number;
	readonly uncachedInputTokens: number;
	readonly totalTokens: number;
	readonly costUsd: number;
	readonly unpricedRequests: number;
}

/**
 * Per-conversation token and cost accounting, persisted in `globalState` so a
 * resumed conversation keeps its full session totals across window reloads
 * and extension restarts.
 *
 * Tokens come from the provider's reported usage; cost is passed in already
 * computed (or `undefined` when the model has no published price). A session
 * total is only shown once every request in it is priced — mixing known and
 * unknown costs would understate the total.
 */
export class UsageAccounting {
	private readonly sessions = new Map<string, SessionAccumulator>();
	private persistChain: Promise<void> = Promise.resolve();

	constructor(private readonly memento?: Memento) {
		this.restore();
	}

	record(sessionId: string, turn: TurnUsage): UsageSnapshot {
		let session = this.sessions.get(sessionId);
		if (!session) {
			session = {
				id: sessionId,
				requests: 0,
				inputTokens: 0,
				outputTokens: 0,
				cachedTokens: 0,
				cacheWriteTokens: 0,
				uncachedInputTokens: 0,
				totalTokens: 0,
				costUsd: 0,
				unpricedRequests: 0,
			};
		}
		session.requests += 1;
		session.inputTokens += turn.summary.inputTokens;
		session.outputTokens += turn.summary.outputTokens;
		session.cachedTokens += turn.summary.cachedTokens;
		session.cacheWriteTokens += turn.summary.cacheWriteTokens;
		session.uncachedInputTokens += turn.summary.uncachedInputTokens;
		session.totalTokens += turn.summary.totalTokens;
		if (turn.costUsd === undefined) {
			session.unpricedRequests += 1;
		} else {
			session.costUsd += turn.costUsd;
		}

		// Re-insert so insertion order tracks recency; evict the oldest session.
		this.sessions.delete(sessionId);
		this.sessions.set(sessionId, session);
		while (this.sessions.size > MAX_TRACKED_SESSIONS) {
			const oldest = this.sessions.keys().next().value;
			if (oldest === undefined) {
				break;
			}
			this.sessions.delete(oldest);
		}

		this.persist();
		return { turn, session: this.toSessionUsage(session) };
	}

	getSession(sessionId: string): SessionUsage | undefined {
		const session = this.sessions.get(sessionId);
		return session ? this.toSessionUsage(session) : undefined;
	}

	/** Wait for pending persistence writes (used by tests and deactivation). */
	flush(): Promise<void> {
		return this.persistChain;
	}

	private restore(): void {
		if (!this.memento) {
			return;
		}
		const raw = this.memento.get<unknown>(USAGE_STATE_KEY);
		if (!Array.isArray(raw)) {
			return;
		}
		for (const item of raw) {
			if (!isPersistedSessionUsage(item)) {
				continue;
			}
			this.sessions.set(item.id, {
				id: item.id,
				requests: item.requests,
				inputTokens: item.inputTokens,
				outputTokens: item.outputTokens,
				cachedTokens: item.cachedTokens,
				cacheWriteTokens: item.cacheWriteTokens,
				uncachedInputTokens: item.uncachedInputTokens,
				totalTokens: item.totalTokens,
				costUsd: item.costUsd,
				unpricedRequests: item.unpricedRequests,
			});
		}
		while (this.sessions.size > MAX_TRACKED_SESSIONS) {
			const oldest = this.sessions.keys().next().value;
			if (oldest === undefined) {
				break;
			}
			this.sessions.delete(oldest);
		}
	}

	private persist(): void {
		if (!this.memento) {
			return;
		}
		const data: PersistedSessionUsage[] = Array.from(this.sessions.values(), (session) => ({
			id: session.id,
			requests: session.requests,
			inputTokens: session.inputTokens,
			outputTokens: session.outputTokens,
			cachedTokens: session.cachedTokens,
			cacheWriteTokens: session.cacheWriteTokens,
			uncachedInputTokens: session.uncachedInputTokens,
			totalTokens: session.totalTokens,
			costUsd: session.costUsd,
			unpricedRequests: session.unpricedRequests,
		}));
		const memento = this.memento;
		this.persistChain = this.persistChain
			.then(() => memento.update(USAGE_STATE_KEY, data))
			.then(
				() => undefined,
				() => undefined,
			);
	}

	private toSessionUsage(session: SessionAccumulator): SessionUsage {
		return {
			id: session.id,
			requests: session.requests,
			inputTokens: session.inputTokens,
			outputTokens: session.outputTokens,
			cachedTokens: session.cachedTokens,
			cacheWriteTokens: session.cacheWriteTokens,
			uncachedInputTokens: session.uncachedInputTokens,
			totalTokens: session.totalTokens,
			cacheHitRatio: session.inputTokens > 0 ? session.cachedTokens / session.inputTokens : 0,
			costUsd: session.unpricedRequests > 0 ? undefined : session.costUsd,
		};
	}
}

function isPersistedSessionUsage(value: unknown): value is PersistedSessionUsage {
	if (value === null || typeof value !== 'object') {
		return false;
	}
	const record = value as Record<string, unknown>;
	const nonNegativeNumber = (field: unknown): field is number =>
		typeof field === 'number' && Number.isFinite(field) && field >= 0;
	return (
		typeof record.id === 'string' &&
		typeof record.requests === 'number' &&
		Number.isInteger(record.requests) &&
		record.requests >= 0 &&
		nonNegativeNumber(record.inputTokens) &&
		nonNegativeNumber(record.outputTokens) &&
		nonNegativeNumber(record.cachedTokens) &&
		nonNegativeNumber(record.cacheWriteTokens) &&
		nonNegativeNumber(record.uncachedInputTokens) &&
		nonNegativeNumber(record.totalTokens) &&
		nonNegativeNumber(record.costUsd) &&
		typeof record.unpricedRequests === 'number' &&
		Number.isInteger(record.unpricedRequests) &&
		record.unpricedRequests >= 0
	);
}
