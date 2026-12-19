import vscode from 'vscode';
import { t } from '../i18n';
import { logger } from '../logger';
import { CommandCodeChatProvider } from '../provider';
import { COPY_USAGE_ID_COMMAND } from '../provider/usage-tooltip';

export async function registerProvider(
	context: vscode.ExtensionContext,
): Promise<CommandCodeChatProvider> {
	const provider = new CommandCodeChatProvider(context);

	context.subscriptions.push(
		vscode.commands.registerCommand('commandcode-copilot.setApiKey', () =>
			provider.configureApiKey(),
		),
		vscode.commands.registerCommand('commandcode-copilot.clearApiKey', () =>
			provider.clearApiKey(),
		),
		vscode.commands.registerCommand('commandcode-copilot.refreshModels', () =>
			provider.refreshModelPicker(true),
		),
		// Invoked by the copy icons in the usage hover card (trusted command
		// links only). Not a contributed command; the status bar stays inert.
		vscode.commands.registerCommand(COPY_USAGE_ID_COMMAND, async (value: unknown) => {
			if (typeof value !== 'string' || value.length === 0 || value.length > 4096) {
				return;
			}
			try {
				await vscode.env.clipboard.writeText(value);
				vscode.window.setStatusBarMessage(t('usage.copied'), 1500);
			} catch (error) {
				logger.warn('Failed to copy usage identifier to the clipboard', error);
			}
		}),
		vscode.lm.registerLanguageModelChatProvider('commandcode', provider),
	);

	// Copilot Chat can serve cached model info without configurationSchema.
	// Activate it first so this refresh reaches a live listener and re-queries the provider.
	await activateCopilotChat();
	provider.refreshModelPicker();

	return provider;
}

async function activateCopilotChat(): Promise<void> {
	try {
		await vscode.extensions.getExtension('github.copilot-chat')?.activate();
	} catch (error) {
		logger.warn('Copilot Chat activation unavailable; model picker refresh may be delayed', error);
	}
}
