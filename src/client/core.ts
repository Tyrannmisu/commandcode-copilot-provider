import { randomUUID } from 'node:crypto';
import type { CancellationToken } from 'vscode';
import { logger } from '../logger';
import { normalizeBaseUrl } from '../endpoint';
import { safeStringify } from '../json';
import type {
	ApiModelsResponse,
	ChatRequest,
	ChatResponseMeta,
	ChatStreamChunk,
	ChatToolCall,
	ChatUsage,
	StreamCallbacks,
} from '../types';
import {
	CommandCodeRequestError,
	createHttpError,
	formatRequestError,
	normalizeRequestError,
} from './error';

export interface ClientOptions {
	/** Optional extra headers attached to every request (e.g. `x-cmd-zdr: 1`). */
	extraHeaders?: Record<string, string>;
	/**
	 * Stable session ID sent as `CommandCode-Session-Id`. One value is reused
	 * across every request in a conversation. When omitted, a fresh UUID is
	 * generated for this client instance.
	 */
	sessionId?: string;
	/** Surface non-fatal request metadata in logs. */
	debug?: boolean;
}

const ZDR_HEADER_NAME = 'x-cmd-zdr';
const ZDR_HEADER_VALUE = '1';
export const SESSION_ID_HEADER_NAME = 'CommandCode-Session-Id';

/**
 * Lightweight OpenAI-compatible streaming client for the Command Code
 * Provider API. Uses Node's built-in `fetch` — no external dependencies.
 */
export class CommandCodeClient {
	private readonly baseUrl: string;
	private readonly apiKey: string;
	private readonly options: ClientOptions;
	private readonly sessionId: string;

	constructor(baseUrl: string, apiKey: string, options: ClientOptions = {}) {
		this.baseUrl = normalizeBaseUrl(baseUrl);
		this.apiKey = apiKey;
		this.options = options;
		this.sessionId = options.sessionId || randomUUID();
	}

	/**
	 * Stream a chat completion from the Command Code API.
	 *
	 * Parses SSE chunks and dispatches callbacks for content, thinking, and
	 * tool calls. The Command Code API is OpenAI-compatible, so we re-use the
	 * OpenAI streaming shape (`choices[0].delta.content` /
	 * `choices[0].delta.reasoning_content`).
	 */
	async streamChatCompletion(
		request: ChatRequest,
		callbacks: StreamCallbacks,
		cancellationToken?: CancellationToken,
	): Promise<void> {
		const controller = new AbortController();
		const cancelListener = cancellationToken?.onCancellationRequested(() => {
			controller.abort();
		});
		if (cancellationToken?.isCancellationRequested) {
			controller.abort();
		}

		const url = `${this.baseUrl}/chat/completions`;
		const headers = this.buildHeaders();
		let body: ChatRequest = {
			...request,
			stream_options: { include_usage: true },
		};

		try {
			let response = await this.postChat(url, headers, body, controller.signal);

			if (!response.ok) {
				const error = await createHttpError(response, {
					baseUrl: this.baseUrl,
					request: body,
				});
				if (!isDisableThinkingRejection(body, error)) {
					throw error;
				}
				// Some deployments reject the upstream `"off"` value even though
				// the catalog advertises it. Retry once without the field so the
				// request still succeeds instead of failing outright.
				logger.debug('Upstream rejected reasoning_effort "off"; retrying without the field');
				body = withoutReasoningEffort(body);
				response = await this.postChat(url, headers, body, controller.signal);
				if (!response.ok) {
					throw await createHttpError(response, {
						baseUrl: this.baseUrl,
						request: body,
					});
				}
			}

			if (!response.body) {
				throw new Error('No response body received');
			}

			const meta: ChatResponseMeta = {};
			const traceId = response.headers?.get('x-trace-id')?.trim();
			if (traceId) {
				meta.traceId = traceId;
			}
			await this.consumeStream(response.body, callbacks, body, cancellationToken, controller, meta);
		} catch (error) {
			if (isAbortError(error) && cancellationToken?.isCancellationRequested) {
				return;
			}
			const normalized = normalizeRequestError(error, {
				baseUrl: this.baseUrl,
				request,
			});
			if (this.options.debug) {
				logger.error('Command Code request failed:', formatRequestError(normalized));
			}
			callbacks.onError(normalized);
		} finally {
			cancelListener?.dispose();
		}
	}

	/**
	 * Fetch the live model catalog. Used to confirm the upstream registry
	 * matches our local `MODELS` list.
	 *
	 * `view=client` is required: the bare `/models` response only carries
	 * `id` / `name` / `context_length`, while the client view additionally
	 * returns `reasoningEfforts`, which drives the per-model thinking tiers in
	 * the picker. Mirrors that point at an older API simply ignore the
	 * parameter.
	 */
	async listModels(cancellationToken?: CancellationToken): Promise<ApiModelsResponse> {
		const controller = new AbortController();
		const cancelListener = cancellationToken?.onCancellationRequested(() => {
			controller.abort();
		});

		try {
			const response = await fetch(`${this.baseUrl}/models?view=client`, {
				method: 'GET',
				headers: this.buildHeaders(),
				signal: controller.signal,
			});
			if (!response.ok) {
				throw await createHttpError(response, { baseUrl: this.baseUrl });
			}
			const json = (await response.json()) as ApiModelsResponse;
			return json ?? {};
		} catch (error) {
			if (isAbortError(error) && cancellationToken?.isCancellationRequested) {
				return {};
			}
			throw normalizeRequestError(error, { baseUrl: this.baseUrl });
		} finally {
			cancelListener?.dispose();
		}
	}

	private postChat(
		url: string,
		headers: Record<string, string>,
		request: ChatRequest,
		signal: AbortSignal,
	): Promise<Response> {
		return fetch(url, {
			method: 'POST',
			headers,
			body: safeStringify(request),
			signal,
		});
	}

	private buildHeaders(): Record<string, string> {
		const headers: Record<string, string> = {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${this.apiKey}`,
			[SESSION_ID_HEADER_NAME]: this.sessionId,
		};
		if (this.options.extraHeaders) {
			Object.assign(headers, this.options.extraHeaders);
		}
		return headers;
	}

	private async consumeStream(
		body: ReadableStream<Uint8Array>,
		callbacks: StreamCallbacks,
		request: ChatRequest,
		cancellationToken: CancellationToken | undefined,
		controller: AbortController,
		meta: ChatResponseMeta,
	): Promise<void> {
		const reader = body.getReader();
		const decoder = new TextDecoder();
		let buffer = '';
		let latestUsage: ChatUsage | undefined;

		const pendingToolCalls = new Map<number, ChatToolCall>();

		try {
			while (!cancellationToken?.isCancellationRequested) {
				const { done, value } = await reader.read();
				if (done) break;

				buffer += decoder.decode(value, { stream: true });

				const lines = buffer.split('\n');
				buffer = lines.pop() || '';

				for (const line of lines) {
					const result = this.processStreamLine(
						line,
						callbacks,
						pendingToolCalls,
						latestUsage,
						meta,
					);
					if (result?.usage) {
						latestUsage = result.usage;
					}
					if (result?.shouldStop) {
						return;
					}
				}
			}

			if (cancellationToken?.isCancellationRequested) {
				controller.abort();
				return;
			}

			reportFinalUsage(callbacks, latestUsage, meta);
			callbacks.onDone();
		} catch (error) {
			this.handleStreamError(error, callbacks, cancellationToken, request);
		}
	}

	private handleStreamError(
		error: unknown,
		callbacks: StreamCallbacks,
		cancellationToken: CancellationToken | undefined,
		request: ChatRequest,
	): void {
		if (isAbortError(error) && cancellationToken?.isCancellationRequested) {
			return;
		}
		const normalized = normalizeRequestError(error, {
			baseUrl: this.baseUrl,
			request,
		});
		if (this.options.debug) {
			logger.error('Command Code stream failed:', formatRequestError(normalized));
		}
		callbacks.onError(normalized);
	}

	private processStreamLine(
		line: string,
		callbacks: StreamCallbacks,
		pendingToolCalls: Map<number, ChatToolCall>,
		latestUsage: ChatUsage | undefined,
		meta: ChatResponseMeta,
	): { usage?: ChatUsage; shouldStop?: boolean } {
		const trimmed = line.trim();

		if (!trimmed || trimmed.startsWith(':')) {
			return {};
		}

		if (trimmed === 'data: [DONE]') {
			flushToolCalls(pendingToolCalls, callbacks);
			reportFinalUsage(callbacks, latestUsage, meta);
			callbacks.onDone();
			return { shouldStop: true };
		}

		if (!trimmed.startsWith('data: ')) {
			return {};
		}

		const jsonStr = trimmed.slice(6);
		try {
			const chunk: ChatStreamChunk = JSON.parse(jsonStr);
			if (typeof chunk.id === 'string' && chunk.id.trim()) {
				meta.responseId = chunk.id.trim();
			}
			if (typeof chunk.trace_id === 'string' && chunk.trace_id.trim()) {
				meta.traceId = chunk.trace_id.trim();
			}
			const choice = chunk.choices?.[0];

			if (chunk.usage) {
				return { usage: chunk.usage };
			}

			if (!choice) {
				return {};
			}

			this.dispatchChunk(choice, callbacks, pendingToolCalls);
		} catch (parseError) {
			if (this.options.debug) {
				logger.warn(`Failed to parse SSE chunk: ${jsonStr.slice(0, 200)}`, parseError);
			}
		}

		return {};
	}

	private dispatchChunk(
		choice: NonNullable<ChatStreamChunk['choices']>[0],
		callbacks: StreamCallbacks,
		pendingToolCalls: Map<number, ChatToolCall>,
	): void {
		const reasoning = choice.delta.reasoning_content;
		if (reasoning) {
			callbacks.onThinking(reasoning);
		}

		if (choice.delta.content) {
			callbacks.onContent(choice.delta.content);
		}

		if (choice.delta.tool_calls) {
			accumulateToolCalls(pendingToolCalls, choice.delta.tool_calls);
		}

		if (choice.finish_reason === 'tool_calls' || choice.finish_reason === 'stop') {
			flushToolCalls(pendingToolCalls, callbacks);
		}
	}
}

/** Header key/value pair attached to every Command Code request. */
export const ZDR_HEADER: Record<string, string> = {
	[ZDR_HEADER_NAME]: ZDR_HEADER_VALUE,
};

function reportFinalUsage(
	callbacks: StreamCallbacks,
	usage: ChatUsage | undefined,
	meta: ChatResponseMeta,
): void {
	if (!usage || !callbacks.onUsage) {
		return;
	}
	callbacks.onUsage(usage, { ...meta });
}

function accumulateToolCalls(
	pending: Map<number, ChatToolCall>,
	deltaCalls: NonNullable<NonNullable<ChatStreamChunk['choices']>[number]['delta']['tool_calls']>,
): void {
	for (const tc of deltaCalls) {
		let entry = pending.get(tc.index);
		if (!entry && tc.id) {
			entry = {
				id: tc.id,
				type: 'function',
				function: { name: '', arguments: '' },
			};
			pending.set(tc.index, entry);
		}
		if (entry) {
			if (tc.function?.name) {
				entry.function.name += tc.function.name;
			}
			if (tc.function?.arguments) {
				entry.function.arguments += tc.function.arguments;
			}
		}
	}
}

function flushToolCalls(pending: Map<number, ChatToolCall>, callbacks: StreamCallbacks): void {
	for (const tc of pending.values()) {
		callbacks.onToolCall(tc);
	}
	pending.clear();
}

function isDisableThinkingRejection(request: ChatRequest, error: unknown): boolean {
	return (
		request.reasoning_effort === 'off' &&
		error instanceof CommandCodeRequestError &&
		error.kind === 'http' &&
		error.status === 400 &&
		(error.param === 'reasoning_effort' || /reasoning_effort/i.test(error.userSummary))
	);
}

function withoutReasoningEffort(request: ChatRequest): ChatRequest {
	const { reasoning_effort: _reasoningEffort, ...rest } = request;
	return rest;
}

function isAbortError(error: unknown): boolean {
	return error instanceof Error && error.name === 'AbortError';
}
