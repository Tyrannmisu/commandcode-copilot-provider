import vscode from 'vscode';
import { AuthManager } from '../auth';
import { t } from '../i18n';
import { logger } from '../logger';
import { isModelVisibleForPlan, MODELS } from '../models';
import {
	applyDeclaredThinking,
	getLiveCatalog,
	liveModelToDefinition,
	type LiveModelInfo,
} from './catalog';
import { toChatInfo } from './models';
import type { ModelDefinition } from '../types';
import { prepareChatRequest } from './request';
import { ConversationSessionTracker } from './session';
import { streamChatCompletion } from './stream';
import { estimateTokenCount } from './tokens';
import { calculateRequestCost, type ModelPricing } from './pricing';
import { UsageAccounting, type TurnUsage } from './usage-accounting';
import { formatTurnFooter, UsageStatusBar } from './usage-status';
import type { UsageContext, UsageSummary } from './usage-summary';

const PROVIDER_VENDOR = 'commandcode';

/**
 * Command Code Chat Provider — implements `vscode.LanguageModelChatProvider`
 * so Command Code Provider models appear directly in the Copilot Chat
 * model picker.
 */
export class CommandCodeChatProvider implements vscode.LanguageModelChatProvider {
	private readonly authManager: AuthManager;
	private readonly globalState: vscode.Memento;
	private readonly onDidChangeLanguageModelChatInformationEmitter = new vscode.EventEmitter<void>();
	private isActive = true;
	private modelById = new Map(MODELS.map((m) => [m.id, m]));
	/** Set when the user explicitly asks to re-sync the live catalog. */
	private catalogSyncRequested = false;

	readonly onDidChangeLanguageModelChatInformation =
		this.onDidChangeLanguageModelChatInformationEmitter.event;

	/**
	 * Adaptive chars-per-token ratio, calibrated from real usage data via an
	 * exponential moving average each time the API reports token counts.
	 */
	private charsPerToken = 4.0;

	/** Maps each conversation's message history to a stable API session ID. */
	private readonly sessionTracker: ConversationSessionTracker;

	/** Status-bar readout of the last completed request's usage. Created on first use. */
	private usageStatusBar: UsageStatusBar | undefined;

	/** Persisted per-conversation token/cost totals, keyed by conversation session id. */
	private readonly usageAccounting: UsageAccounting;

	/** Published model rates from the last live catalog read, keyed by model id. */
	private readonly pricingByModel = new Map<string, ModelPricing>();
	private pricingLoaded = false;

	constructor(context: vscode.ExtensionContext) {
		this.authManager = new AuthManager(context);
		this.globalState = context.globalState;
		this.sessionTracker = new ConversationSessionTracker(context.globalState);
		this.usageAccounting = new UsageAccounting(context.globalState);

		context.subscriptions.push(
			this.onDidChangeLanguageModelChatInformationEmitter,
			// Settings-based API key + base URL changes.
			vscode.workspace.onDidChangeConfiguration((e) => {
				if (
					e.affectsConfiguration('commandcode-copilot.apiKey') ||
					e.affectsConfiguration('commandcode-copilot.baseUrl') ||
					e.affectsConfiguration('commandcode-copilot.modelBlacklist') ||
					e.affectsConfiguration('commandcode-copilot.modelDetailStyle') ||
					e.affectsConfiguration('commandcode-copilot.modelIdOverrides') ||
					e.affectsConfiguration('commandcode-copilot.maxContextTokens') ||
					e.affectsConfiguration('commandcode-copilot.showModels')
				) {
					this.refreshModelPicker();
				}
			}),
			// Multi-window: SecretStorage changes don't fire onDidChangeConfiguration.
			context.secrets.onDidChange((e) => {
				if (e.key === 'commandcode-copilot.apiKey') {
					this.refreshModelPicker();
				}
			}),
		);
	}

	// ---- Public commands ----

	async configureApiKey(): Promise<void> {
		const saved = await this.authManager.promptForApiKey();
		if (saved) {
			this.refreshModelPicker();
		}
	}

	async clearApiKey(): Promise<void> {
		await this.authManager.deleteApiKey();
		this.refreshModelPicker();
		vscode.window.showInformationMessage(t('auth.removed'));
	}

	async hasApiKey(): Promise<boolean> {
		return this.authManager.hasApiKey();
	}

	/**
	 * Force Copilot Chat to re-query model information.
	 *
	 * @param forceCatalogSync When true (the "Command Code: Refresh Models"
	 * command), the next picker load re-fetches the live catalog from the API.
	 * Otherwise only persisted data is used — no network traffic.
	 */
	refreshModelPicker(forceCatalogSync = false): void {
		this.catalogSyncRequested = this.catalogSyncRequested || forceCatalogSync;
		this.onDidChangeLanguageModelChatInformationEmitter.fire();
	}

	async prepareForDeactivate(): Promise<void> {
		this.isActive = false;
		this.dispose();
		this.onDidChangeLanguageModelChatInformationEmitter.fire();

		// Trigger one final sync pull so the picker drops our entries immediately
		// instead of waiting for the host to invalidate its cache. With
		// `isActive = false` we return [], which makes Copilot Chat drop
		// Command Code models from the picker immediately on deactivate.
		try {
			await vscode.lm.selectChatModels({ vendor: PROVIDER_VENDOR });
		} catch (error) {
			logger.warn('Failed to refresh Command Code models during deactivate', error);
		}
	}

	// ---- LanguageModelChatProvider ----

	async provideLanguageModelChatInformation(
		_options: vscode.PrepareLanguageModelChatModelOptions,
		token: vscode.CancellationToken,
	): Promise<vscode.LanguageModelChatInformation[]> {
		if (!this.isActive) {
			return [];
		}

		const hasKey = await this.authManager.hasApiKey();
		const { getModelBlacklist, getShowModelsFilter } = await import('../config');
		const blacklist = new Set(getModelBlacklist());
		// `showModels` plan filter — hides maintained registry models the
		// selected Command Code plan doesn't include. Auto-discovered entries
		// are never plan-filtered.
		const planFilter = getShowModelsFilter();

		// Live catalog (context windows + names), persisted across sessions
		// and refreshed only on first run or explicit user action. It drives
		// context overrides for known models and auto-discovers new ones.
		const forceSync = this.catalogSyncRequested;
		this.catalogSyncRequested = false;
		const liveCatalog = hasKey
			? await getLiveCatalog(this.globalState, this.authManager, token, forceSync)
			: new Map<string, LiveModelInfo>();
		this.syncPricingFromCatalog(liveCatalog);

		// Auto-discover models the provider API serves but the static registry
		// doesn't know about yet. They're marked "(fetched)" and merged into
		// `modelById` so chat requests resolve their capabilities.
		const knownIds = new Set(MODELS.map((m) => m.id));
		const fetchedModels: ModelDefinition[] = [];
		for (const [id, info] of liveCatalog) {
			if (!knownIds.has(id) && !blacklist.has(id)) {
				const definition = liveModelToDefinition(id, info);
				fetchedModels.push(definition);
				this.modelById.set(id, definition);
			}
		}

		// Overlay the tiers the catalog declares onto maintained models, so a
		// model that offers `max` / `xhigh` exposes them in the picker and the
		// request layer accepts them. Store the resolved definition even when it
		// is the static one: a refreshed catalog can drop tiers again, and
		// `modelById` is what validates the effort sent with each request.
		const maintainedModels = MODELS.map((m) => {
			const definition = applyDeclaredThinking(m, liveCatalog.get(m.id));
			this.modelById.set(definition.id, definition);
			return definition;
		});

		return [...maintainedModels, ...fetchedModels]
			.filter((m) => !blacklist.has(m.id))
			.filter((m) => m.fetched || isModelVisibleForPlan(m.id, planFilter))
			.map((m) => toChatInfo(m, hasKey, liveCatalog.get(m.id)?.contextLength));
	}

	async provideLanguageModelChatResponse(
		modelInfo: vscode.LanguageModelChatInformation,
		messages: readonly vscode.LanguageModelChatRequestMessage[],
		options: vscode.ProvideLanguageModelChatResponseOptions,
		progress: vscode.Progress<vscode.LanguageModelResponsePart>,
		token: vscode.CancellationToken,
	): Promise<void> {
		const modelDefinition = this.modelById.get(modelInfo.id);
		// Pricing usually arrives with the picker refresh above, but a model list
		// can be restored from Copilot's cache without calling us first. Load the
		// persisted/live catalog now so the completed turn can be priced.
		await this.ensurePricingLoaded(token);

		const prepared = await prepareChatRequest({
			authManager: this.authManager,
			modelInfo,
			modelDefinition,
			messages,
			options,
			token,
			sessionTracker: this.sessionTracker,
		});

		return streamChatCompletion({
			prepared,
			progress,
			token,
			getCharsPerToken: () => this.charsPerToken,
			setCharsPerToken: (charsPerToken) => {
				this.charsPerToken = charsPerToken;
			},
			onUsageSummary: (summary, context) => this.recordUsage(summary, context),
		});
	}

	private syncPricingFromCatalog(liveCatalog: ReadonlyMap<string, LiveModelInfo>): void {
		this.pricingByModel.clear();
		for (const [id, info] of liveCatalog) {
			if (info.pricing) {
				this.pricingByModel.set(id, info.pricing);
			}
		}
		this.pricingLoaded = true;
	}

	private async ensurePricingLoaded(token: vscode.CancellationToken): Promise<void> {
		if (this.pricingLoaded || !(await this.authManager.hasApiKey())) {
			return;
		}
		try {
			this.syncPricingFromCatalog(
				await getLiveCatalog(this.globalState, this.authManager, token, false),
			);
		} catch (error) {
			logger.warn('Failed to load catalog pricing for usage accounting', error);
		}
	}

	/**
	 * Record a completed request: token counts, cached tokens, cache hit ratio,
	 * per-turn cost, running session cost, and response/trace ids.
	 * Returns the markdown footer to append to the visible response, or
	 * `undefined` when accounting is unavailable. Safe to call before VS Code
	 * is ready to create the status-bar item.
	 */
	recordUsage(summary: UsageSummary, context: UsageContext): string | undefined {
		try {
			const pricing =
				this.pricingByModel.get(context.modelId) ?? this.pricingByModel.get(context.apiModelId);
			const costUsd = calculateRequestCost(summary, pricing);
			const turn: TurnUsage = {
				summary,
				modelId: context.modelId,
				apiModelId: context.apiModelId,
				sessionId: context.sessionId,
				...(costUsd === undefined ? {} : { costUsd }),
				...(context.traceId ? { traceId: context.traceId } : {}),
				...(context.responseId ? { responseId: context.responseId } : {}),
			};
			if (!this.usageStatusBar) {
				this.usageStatusBar = new UsageStatusBar(this.usageAccounting);
			}
			return formatTurnFooter(this.usageStatusBar.report(turn));
		} catch (error) {
			logger.warn('Failed to update the Command Code usage status bar', error);
			return undefined;
		}
	}

	dispose(): void {
		this.usageStatusBar?.dispose();
		this.usageStatusBar = undefined;
		void this.usageAccounting.flush();
		void this.sessionTracker.flush();
	}

	async provideTokenCount(
		_modelInfo: vscode.LanguageModelChatInformation,
		text: string | vscode.LanguageModelChatRequestMessage,
		_token: vscode.CancellationToken,
	): Promise<number> {
		return estimateTokenCount(text, this.charsPerToken);
	}
}

export { PROVIDER_VENDOR };
