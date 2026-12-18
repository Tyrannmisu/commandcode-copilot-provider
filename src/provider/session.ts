import { createHash, randomUUID, type Hash } from 'node:crypto';
import type { LanguageModelChatRequestMessage } from 'vscode';
import { LANGUAGE_MODEL_CHAT_SYSTEM_ROLE } from '../consts';
import { safeStringify } from '../json';

/**
 * Maximum number of conversations tracked in memory. Evicted conversations
 * only lose prompt-cache continuity — the next request starts a new session ID.
 */
const MAX_TRACKED_CONVERSATIONS = 200;

interface ConversationSession {
	readonly id: string;
	/** Hash of the first non-system message, used to bucket related sessions. */
	readonly seed: string;
	/** Per-message hashes for the most recent request in this conversation. */
	hashes: string[];
	/** Monotonic access counter for matching and LRU eviction. */
	lastUsed: number;
}

/**
 * Derives a stable session ID per conversation from the message history.
 *
 * VS Code's language model provider API passes the conversation messages but
 * no conversation identifier, so requests are matched by their growing
 * message prefix. System messages are ignored because their rendered text can
 * change between turns without the conversation changing.
 */
export class ConversationSessionTracker {
	private readonly sessions = new Map<string, ConversationSession>();
	private readonly sessionsBySeed = new Map<string, Set<string>>();
	private accessCounter = 0;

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
			existing.hashes = hashes;
			existing.lastUsed = ++this.accessCounter;
			return existing.id;
		}

		const session: ConversationSession = {
			id: randomUUID(),
			seed,
			hashes,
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
			if (!session || !isPrefix(session.hashes, hashes)) {
				continue;
			}
			if (
				!best ||
				session.hashes.length > best.hashes.length ||
				(session.hashes.length === best.hashes.length && session.lastUsed > best.lastUsed)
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
}

function isPrefix(prefix: readonly string[], value: readonly string[]): boolean {
	if (prefix.length > value.length) {
		return false;
	}
	for (let i = 0; i < prefix.length; i += 1) {
		if (prefix[i] !== value[i]) {
			return false;
		}
	}
	return true;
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
	for (const part of message.content) {
		updateHashWithPart(hash, part);
	}
	return hash.digest('hex');
}

function updateHashWithPart(hash: Hash, part: unknown): void {
	if (part === null || part === undefined) {
		return;
	}
	if (typeof part === 'string') {
		hash.update(`str:${part.length}:${part}`);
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
		hash.update(`text:${record.value.length}:${record.value}`);
		return;
	}
	if (Array.isArray(record.value) && record.value.every((item) => typeof item === 'string')) {
		const text = record.value.join('');
		hash.update(`text:${text.length}:${text}`);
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
