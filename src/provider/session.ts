import { createHash, randomUUID, type Hash } from 'node:crypto';
import type { LanguageModelChatRequestMessage, Memento } from 'vscode';
import { LANGUAGE_MODEL_CHAT_ASSISTANT_ROLE, LANGUAGE_MODEL_CHAT_SYSTEM_ROLE } from '../consts';
import { safeStringify } from '../json';
import { stripTurnFooter } from './turn-footer';

/**
 * Maximum number of conversations tracked in memory. Evicted conversations
 * only lose prompt-cache continuity — the next request starts a new session ID.
 */
const MAX_TRACKED_CONVERSATIONS = 200;
const SESSION_STATE_KEY = 'commandcode-copilot.conversationSessions.v1';

interface ConversationSession {
	readonly id: string;
	/** Hash of the first non-system message, used to bucket related sessions. */
	readonly seed: string;
	/** Number of non-system messages in the most recent request. */
	messageCount: number;
	/** Hash of the message-hash prefix for the most recent request. */
	prefixHash: string;
	/** Monotonic access counter for matching and LRU eviction. */
	lastUsed: number;
}

interface PersistedConversationSession {
	readonly id: string;
	readonly seed: string;
	readonly messageCount: number;
	readonly prefixHash: string;
	readonly lastUsed: number;
}

/**
 * Derives a stable session ID per conversation from the message history.
 *
 * VS Code's language model provider API passes the conversation messages but
 * no conversation identifier, so requests are matched by their growing
 * message prefix. System messages are ignored because their rendered text can
 * change between turns without the conversation changing.
 *
 * The session table is persisted in `globalState`, so resuming a chat after a
 * window reload or extension restart reuses the same session ID (and therefore
 * the same upstream prompt-cache grouping and usage totals).
 */
export class ConversationSessionTracker {
	private readonly sessions = new Map<string, ConversationSession>();
	private readonly sessionsBySeed = new Map<string, Set<string>>();
	private accessCounter = 0;
	private persistChain: Promise<void> = Promise.resolve();

	constructor(private readonly memento?: Memento) {
		this.restore();
	}

	/**
	 * Return the session ID for the conversation represented by `messages`,
	 * creating a new one when this is the first request of a conversation.
	 */
	getSessionId(messages: readonly LanguageModelChatRequestMessage[]): string {
		const hashes = hashConversationMessages(messages);
		if (hashes.length === 0) {
			return randomUUID();
		}

		const seed = hashes[0]!;
		const existing = this.findMatchingSession(seed, hashes);
		if (existing) {
			existing.messageCount = hashes.length;
			existing.prefixHash = hashHashes(hashes);
			existing.lastUsed = ++this.accessCounter;
			this.persist();
			return existing.id;
		}

		const session: ConversationSession = {
			id: randomUUID(),
			seed,
			messageCount: hashes.length,
			prefixHash: hashHashes(hashes),
			lastUsed: ++this.accessCounter,
		};
		this.sessions.set(session.id, session);

		let bucket = this.sessionsBySeed.get(seed);
		if (!bucket) {
			bucket = new Set();
			this.sessionsBySeed.set(seed, bucket);
		}
		bucket.add(session.id);

		this.evictOldSessions();
		this.persist();
		return session.id;
	}

	private findMatchingSession(
		seed: string,
		hashes: readonly string[],
	): ConversationSession | undefined {
		const bucket = this.sessionsBySeed.get(seed);
		if (!bucket) {
			return undefined;
		}

		let best: ConversationSession | undefined;
		for (const id of bucket) {
			const session = this.sessions.get(id);
			if (!session || session.messageCount > hashes.length) {
				continue;
			}
			if (hashHashes(hashes.slice(0, session.messageCount)) !== session.prefixHash) {
				continue;
			}
			if (
				!best ||
				session.messageCount > best.messageCount ||
				(session.messageCount === best.messageCount && session.lastUsed > best.lastUsed)
			) {
				best = session;
			}
		}
		return best;
	}

	private evictOldSessions(): void {
		while (this.sessions.size > MAX_TRACKED_CONVERSATIONS) {
			let oldest: ConversationSession | undefined;
			for (const session of this.sessions.values()) {
				if (!oldest || session.lastUsed < oldest.lastUsed) {
					oldest = session;
				}
			}
			if (!oldest) {
				return;
			}
			this.sessions.delete(oldest.id);
			const bucket = this.sessionsBySeed.get(oldest.seed);
			bucket?.delete(oldest.id);
			if (bucket?.size === 0) {
				this.sessionsBySeed.delete(oldest.seed);
			}
		}
	}

	private restore(): void {
		if (!this.memento) {
			return;
		}
		const raw = this.memento.get<unknown>(SESSION_STATE_KEY);
		if (!Array.isArray(raw)) {
			return;
		}
		for (const item of raw) {
			if (!isPersistedConversationSession(item)) {
				continue;
			}
			const session: ConversationSession = {
				id: item.id,
				seed: item.seed,
				messageCount: item.messageCount,
				prefixHash: item.prefixHash,
				lastUsed: item.lastUsed,
			};
			this.sessions.set(session.id, session);
			let bucket = this.sessionsBySeed.get(session.seed);
			if (!bucket) {
				bucket = new Set();
				this.sessionsBySeed.set(session.seed, bucket);
			}
			bucket.add(session.id);
			if (session.lastUsed > this.accessCounter) {
				this.accessCounter = session.lastUsed;
			}
		}
		this.evictOldSessions();
	}

	private persist(): void {
		if (!this.memento) {
			return;
		}
		const data: PersistedConversationSession[] = Array.from(this.sessions.values(), (session) => ({
			id: session.id,
			seed: session.seed,
			messageCount: session.messageCount,
			prefixHash: session.prefixHash,
			lastUsed: session.lastUsed,
		}));
		const memento = this.memento;
		this.persistChain = this.persistChain
			.then(() => memento.update(SESSION_STATE_KEY, data))
			.then(
				() => undefined,
				() => undefined,
			);
	}

	/** Wait for pending persistence writes (used by tests and deactivation). */
	flush(): Promise<void> {
		return this.persistChain;
	}
}

function hashHashes(hashes: readonly string[]): string {
	return createHash('sha256').update(hashes.join('\n')).digest('hex');
}

function isPersistedConversationSession(value: unknown): value is PersistedConversationSession {
	if (value === null || typeof value !== 'object') {
		return false;
	}
	const record = value as Record<string, unknown>;
	return (
		typeof record.id === 'string' &&
		typeof record.seed === 'string' &&
		typeof record.messageCount === 'number' &&
		Number.isInteger(record.messageCount) &&
		record.messageCount > 0 &&
		typeof record.prefixHash === 'string' &&
		typeof record.lastUsed === 'number' &&
		Number.isFinite(record.lastUsed)
	);
}

function hashConversationMessages(messages: readonly LanguageModelChatRequestMessage[]): string[] {
	const hashes: string[] = [];
	for (const message of messages) {
		if (Number(message.role) === LANGUAGE_MODEL_CHAT_SYSTEM_ROLE) {
			continue;
		}
		hashes.push(hashMessage(message));
	}
	return hashes;
}

function hashMessage(message: LanguageModelChatRequestMessage): string {
	const hash = createHash('sha256');
	hash.update(`role:${Number(message.role)}\n`);
	if (message.name !== undefined) {
		hash.update(`name:${message.name.length}:${message.name}\n`);
	}
	// The usage footer is display-only metadata (trace id, cost, hard-break
	// whitespace) that VS Code may normalise between requests or after reload.
	// Exclude it from identity so a restored conversation keeps its session id.
	const stripFooter = Number(message.role) === LANGUAGE_MODEL_CHAT_ASSISTANT_ROLE;
	for (const part of message.content) {
		updateHashWithPart(hash, part, stripFooter);
	}
	return hash.digest('hex');
}

function updateHashWithPart(hash: Hash, part: unknown, stripFooter = false): void {
	if (part === null || part === undefined) {
		return;
	}
	if (typeof part === 'string') {
		const text = stripFooter ? stripTurnFooter(part) : part;
		if (text) {
			hash.update(`str:${text.length}:${text}`);
		}
		return;
	}
	if (typeof part !== 'object') {
		hash.update(`prim:${String(part)}`);
		return;
	}

	const bytes = asByteView(part);
	if (bytes) {
		hash.update(`bytes:${bytes.byteLength}:`);
		hash.update(bytes);
		return;
	}

	const record = part as Record<string, unknown>;
	const mimeType = record.mimeType;
	const data = asByteView(record.data);
	if (typeof mimeType === 'string' && data) {
		hash.update(`data:${mimeType}:${data.byteLength}:`);
		hash.update(data);
		return;
	}

	const callId = record.callId;
	if (typeof callId === 'string') {
		if ('input' in record) {
			hash.update(`tool_call:${callId}:${typeof record.name === 'string' ? record.name : ''}:`);
			updateValueHash(hash, record.input);
			return;
		}
		if (Array.isArray(record.content)) {
			hash.update(`tool_result:${callId}:`);
			for (const item of record.content) {
				updateHashWithPart(hash, item);
			}
			return;
		}
	}

	if (typeof record.value === 'string') {
		const text = stripFooter ? stripTurnFooter(record.value) : record.value;
		if (text) {
			hash.update(`text:${text.length}:${text}`);
		}
		return;
	}
	if (Array.isArray(record.value) && record.value.every((item) => typeof item === 'string')) {
		let text = record.value.join('');
		if (stripFooter) {
			text = stripTurnFooter(text);
		}
		if (text) {
			hash.update(`text:${text.length}:${text}`);
		}
		return;
	}

	updateValueHash(hash, part);
}

function asByteView(value: unknown): Uint8Array | undefined {
	if (value instanceof Uint8Array) {
		return value;
	}
	if (value instanceof ArrayBuffer) {
		return new Uint8Array(value);
	}
	if (ArrayBuffer.isView(value)) {
		return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
	}
	return undefined;
}

function updateValueHash(hash: Hash, value: unknown): void {
	let serialized: string;
	try {
		serialized = safeStringify(value);
	} catch {
		serialized = String(value);
	}
	hash.update(`${serialized.length}:${serialized}`);
}
