import vscode from 'vscode';
import { t } from '../i18n';
import { logger } from '../logger';
import { formatCacheHitRatio, formatCompactTokenCount, formatUsageLogLine } from './usage-summary';
import type { TurnUsage, UsageAccounting, UsageSnapshot } from './usage-accounting';
import { formatUsdEstimate } from './pricing';
import {
	TURN_FOOTER_COST_PREFIX,
	TURN_FOOTER_PREFIX,
	TURN_FOOTER_TRACE_PREFIX,
} from './turn-footer';
import {
	COPY_USAGE_ID_COMMAND,
	DARK_PALETTE,
	HIGH_CONTRAST_PALETTE,
	LIGHT_PALETTE,
	renderUsageTooltip,
} from './usage-tooltip';

/**
 * Session usage readout in the status bar.
 *
 * The compact label shows only the cumulative conversation session (keyed by
 * the `CommandCode-Session-Id` sent upstream). Hovering still opens the full
 * breakdown with both the latest request and the session; the item is
 * deliberately not clickable.
 */
export class UsageStatusBar implements vscode.Disposable {
	private readonly item: vscode.StatusBarItem;
	private snapshot: UsageSnapshot | undefined;

	constructor(private readonly accounting: UsageAccounting) {
		this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
		this.item.name = 'Command Code Usage';
		// Deliberately not clickable: hovering shows everything; no command or picker is attached.
	}

	/**
	 * Record a finished request, refresh the status-bar readout, and return the
	 * snapshot so the provider can also embed the turn stats in the message.
	 */
	report(turn: TurnUsage): UsageSnapshot {
		this.snapshot = this.accounting.record(turn.sessionId, turn);
		const { turn: currentTurn, session } = this.snapshot;
		const summary = currentTurn.summary;
		this.item.text =
			'$(chip) ' +
			t(
				'usage.statusBar',
				formatCompactTokenCount(session.inputTokens),
				formatCompactTokenCount(session.outputTokens),
				formatCompactTokenCount(session.cachedTokens),
				formatCacheHitRatio(session.cacheHitRatio),
				formatUsdEstimate(session.costUsd),
			);
		this.item.tooltip = this.buildTooltip(this.snapshot);
		this.item.show();

		// Metadata/verbose debug modes also persist the per-turn line in the output channel.
		logger.debug(
			formatUsageLogLine(summary, turn.apiModelId) +
				(turn.traceId ? ` traceId=${turn.traceId}` : '') +
				` turnCost=${formatUsdEstimate(turn.costUsd)} sessionCost=${formatUsdEstimate(session.costUsd)}`,
		);
		return this.snapshot;
	}

	dispose(): void {
		this.item.dispose();
	}

	/**
	 * Build the hover tooltip as a trusted HTML card. Only the copy icons
	 * inside the card can run a command (the narrow `enabledCommands`
	 * allowlist); the status-bar item itself has no command.
	 */
	private buildTooltip(snapshot: UsageSnapshot): vscode.MarkdownString {
		const kind = vscode.window.activeColorTheme.kind;
		const palette =
			kind === vscode.ColorThemeKind.Dark
				? DARK_PALETTE
				: kind === vscode.ColorThemeKind.HighContrast
					? HIGH_CONTRAST_PALETTE
					: LIGHT_PALETTE;
		const tooltip = new vscode.MarkdownString(renderUsageTooltip(snapshot, palette), true);
		tooltip.supportHtml = true;
		tooltip.isTrusted = { enabledCommands: [COPY_USAGE_ID_COMMAND] };
		return tooltip;
	}
}

/**
 * The compact footer appended to the assistant's response for one completed
 * request — the cache hit ratio, the trace id, and the estimated cost of the
 * turn, on three lines:
 *
 *   Cache Hit: 68.2%
 *   Trace ID: 851a…
 *   Turn Cost: ~$0.0011
 *
 * Markdown italic so it reads as metadata, not model prose; the two trailing
 * spaces before each newline are hard line breaks. `Turn Cost` uses the same
 * published-rate estimate as the status bar: a `~` prefix, `<$0.0001` below
 * one ten-thousandth, `$0.0000` for zero-rated models, and `n/a` when the
 * model (or the request's cache-write tokens) has no published price. Token
 * counts, the response id and the session totals stay in the status-bar hover
 * and debug output.
 */
export function formatTurnFooter(snapshot: UsageSnapshot): string {
	const { turn } = snapshot;
	const cacheHit = `${TURN_FOOTER_PREFIX} ${formatCacheHitRatio(turn.summary.cacheHitRatio)}`;
	const traceId = `${TURN_FOOTER_TRACE_PREFIX} ${turn.traceId ?? '—'}`;
	const turnCost = `${TURN_FOOTER_COST_PREFIX} ${formatUsdEstimate(turn.costUsd)}`;
	return `\n\n*${cacheHit}  \n${traceId}  \n${turnCost}*`;
}
