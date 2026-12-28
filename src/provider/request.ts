import vscode from 'vscode';
import { AuthManager } from '../auth';
import { CommandCodeClient, ZDR_HEADER } from '../client';
import { getApiModelId, getBaseUrl, getMaxTokens, getZdrEnabled } from '../config';
import { TOOLS_LIMIT } from '../consts';
import { t } from '../i18n';
import { logger } from '../logger';
import type { ChatRequest, ReasoningEffort } from '../types';
import { convertMessages, convertTools, countMessageChars } from './convert';
import { getConfiguredThinkingEffort, type ModelConfigurationOptions } from './models';
import { ConversationSessionTracker } from './session';

const fallbackSessionTracker = new ConversationSessionTracker();

export interface PreparedChatRequest {
	client: CommandCodeClient;
	request: ChatRequest;
	/** Picker model id from VS Code (used for pricing lookup). */
	modelId: string;
	/** Conversation/session id shared by every request of one conversation. */
	sessionId: string;
	totalRequestChars: number;
	isThinkingModel: boolean;
	thinkingEffort: 'none' | ReasoningEffort;
}

export interface PrepareChatRequestOptions {
	authManager: AuthManager;
	modelInfo: vscode.LanguageModelChatInformation;
	modelDefinition: import('../types').ModelDefinition | undefined;
	messages: readonly vscode.LanguageModelChatRequestMessage[];
	options: vscode.ProvideLanguageModelChatResponseOptions;
	token: vscode.CancellationToken;
	sessionTracker?: ConversationSessionTracker;
}

export async function prepareChatRequest({
	authManager,
	modelInfo,
	modelDefinition,
	messages,
	options,
	token: _token,
	sessionTracker,
}: PrepareChatRequestOptions): Promise<PreparedChatRequest> {
	const apiKey = await authManager.getApiKey();
	if (!apiKey) {
		throw new Error(t('auth.notConfigured'));
	}

	const baseUrl = getBaseUrl();
	const sessionId = (sessionTracker ?? fallbackSessionTracker).getSessionId(messages);
	const extraHeaders = getZdrEnabled() ? ZDR_HEADER : undefined;
	const client = new CommandCodeClient(baseUrl, apiKey, { extraHeaders, sessionId });

	const thinkingCapability = modelDefinition?.capabilities.thinking;
	const isThinkingModel = Boolean(thinkingCapability);
	const imageInput = Boolean(modelDefinition?.capabilities.imageInput);
	const maxTokens = getMaxTokens();

	const chatMessages = convertMessages(messages, { imageInput });
	const tools = prepareTools(modelDefinition?.capabilities.toolCalling, options);

	const totalRequestChars = countMessageChars(chatMessages);
	const baseRequest: ChatRequest = {
		model: getApiModelId(modelInfo.id),
		messages: chatMessages,
		stream: true,
		tools,
		tool_choice: tools && tools.length > 0 ? ('auto' as const) : undefined,
		max_tokens: maxTokens,
	};

	const thinkingEffort: 'none' | ReasoningEffort = thinkingCapability
		? getConfiguredThinkingEffort(options as ModelConfigurationOptions, thinkingCapability)
		: 'none';

	const request: ChatRequest = {
		...baseRequest,
		// Thinking models default to reasoning upstream, so omitting the field
		// does not disable thinking. Send the explicit `off` value instead when
		// the picker selection is `none`.
		...(isThinkingModel
			? { reasoning_effort: thinkingEffort === 'none' ? 'off' : thinkingEffort }
			: {}),
	};

	logger.debug(
		`Prepared request: model=${request.model} messages=${chatMessages.length} tools=${tools?.length ?? 0} thinking=${thinkingEffort} session=${sessionId}`,
	);

	return {
		client,
		request,
		modelId: modelInfo.id,
		sessionId,
		totalRequestChars,
		isThinkingModel,
		thinkingEffort,
	};
}

function prepareTools(
	toolCallingCapability: boolean | number | undefined,
	options: vscode.ProvideLanguageModelChatResponseOptions,
): ChatRequest['tools'] {
	if (!toolCallingCapability) {
		return undefined;
	}
	const tools = convertTools(options.tools);
	const limit = typeof toolCallingCapability === 'number' ? toolCallingCapability : TOOLS_LIMIT;
	const count = tools?.length ?? 0;
	if (count > limit) {
		throw new Error(t('request.toolsLimitExceeded', limit, count));
	}
	return tools;
}
