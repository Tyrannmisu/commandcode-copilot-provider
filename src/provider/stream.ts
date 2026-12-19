import vscode from 'vscode';
import { createUserFacingError } from '../client';
import { logger } from '../logger';
import type { ChatResponseMeta, ChatToolCall, ChatUsage } from '../types';
import type { PreparedChatRequest } from './request';
import { summarizeUsage, type UsageContext, type UsageSummary } from './usage-summary';

const COPILOT_USAGE_DATA_PART_MIME = 'usage';

export interface StreamChatCompletionOptions {
	prepared: PreparedChatRequest;
	progress: vscode.Progress<vscode.LanguageModelResponsePart>;
	token: vscode.CancellationToken;
	getCharsPerToken: () => number;
	setCharsPerToken: (charsPerToken: number) => void;
	/**
	 * Called once per completed request with the normalised usage and request
	 * context. Return a short markdown footer to append to the visible response
	 * (per-message turn stats), or `undefined` to append nothing.
	 */
	onUsageSummary?: (summary: UsageSummary, context: UsageContext) => string | undefined;
}

export function streamChatCompletion({
	prepared,
	progress,
	token,
	getCharsPerToken,
	setCharsPerToken,
	onUsageSummary,
}: StreamChatCompletionOptions): Promise<void> {
	const cancelListener = token.onCancellationRequested(() => {
		// Cancellation is forwarded via the AbortController inside the client;
		// we just keep a handle here so the subscription is disposed.
	});
	// The per-turn usage footer belongs to a finished prose answer only: tool
	// call rounds and empty/reasoning-only replies stay untouched.
	let emittedVisibleText = false;
	let emittedToolCall = false;

	return prepared.client
		.streamChatCompletion(
			prepared.request,
			{
				onContent: (content: string) => {
					emittedVisibleText = true;
					progress.report(new vscode.LanguageModelTextPart(content));
				},

				onThinking: (text: string) => {
					progress.report(
						new vscode.LanguageModelThinkingPart(
							text,
						) as unknown as vscode.LanguageModelResponsePart,
					);
				},

				onToolCall: (toolCall: ChatToolCall) => {
					emittedToolCall = true;
					try {
						const args = JSON.parse(toolCall.function.arguments);
						progress.report(
							new vscode.LanguageModelToolCallPart(toolCall.id, toolCall.function.name, args),
						);
					} catch {
						progress.report(
							new vscode.LanguageModelToolCallPart(toolCall.id, toolCall.function.name, {}),
						);
					}
				},

				onError: (error: Error) => {
					throw createUserFacingError(error);
				},

				onDone: () => {
					// Hook reserved for diagnostics. The client already finalised
					// the stream before calling `onDone`, so nothing to do here.
				},

				onUsage: (usage: ChatUsage, meta?: ChatResponseMeta) => {
					const charsPerToken = updateCharsPerToken(
						prepared.totalRequestChars,
						usage,
						getCharsPerToken(),
					);
					setCharsPerToken(charsPerToken);
					reportCopilotUsage(progress, usage);
					try {
						const footer = onUsageSummary?.(summarizeUsage(usage), {
							modelId: prepared.modelId,
							apiModelId: prepared.request.model,
							sessionId: prepared.sessionId,
							...(meta?.traceId ? { traceId: meta.traceId } : {}),
							...(meta?.responseId ? { responseId: meta.responseId } : {}),
						});
						if (footer && emittedVisibleText && !emittedToolCall) {
							progress.report(new vscode.LanguageModelTextPart(footer));
						}
					} catch (error) {
						logger.warn('Failed to record Command Code usage summary', error);
					}
				},
			},
			token,
		)
		.finally(() => {
			cancelListener.dispose();
		});
}

function updateCharsPerToken(
	totalRequestChars: number,
	usage: ChatUsage,
	charsPerToken: number,
): number {
	if (totalRequestChars > 0 && usage.prompt_tokens > 0) {
		const observedRatio = totalRequestChars / usage.prompt_tokens;
		return charsPerToken * 0.7 + observedRatio * 0.3;
	}
	return charsPerToken;
}

function reportCopilotUsage(
	progress: vscode.Progress<vscode.LanguageModelResponsePart>,
	usage: ChatUsage,
): void {
	const data = {
		prompt_tokens: usage.prompt_tokens,
		completion_tokens: usage.completion_tokens,
		total_tokens: usage.total_tokens,
		prompt_tokens_details: {
			cached_tokens:
				usage.prompt_cache_hit_tokens ?? usage.prompt_tokens_details?.cached_tokens ?? 0,
		},
	};

	try {
		progress.report(
			new vscode.LanguageModelDataPart(
				new TextEncoder().encode(JSON.stringify(data)),
				COPILOT_USAGE_DATA_PART_MIME,
			),
		);
	} catch (error) {
		logger.warn('Failed to report Command Code usage', error);
	}
}
