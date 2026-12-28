import { t } from '../i18n';
import { formatUsdEstimate } from './pricing';
import type { UsageSnapshot } from './usage-accounting';
import { formatCacheHitRatio, formatTokenCount } from './usage-summary';

/**
 * Internal command opened by the copy icons in the hover card. It only copies
 * a validated string to the clipboard; the status-bar item itself stays
 * non-clickable.
 */
export const COPY_USAGE_ID_COMMAND = 'commandcode-copilot.copyUsageId';

/**
 * Colours for the SVG tiles and the session pill. VS Code's hover style
 * grammar cannot express a border, so tiles are drawn as small SVG images;
 * SVG cannot read CSS theme variables, so the active theme kind selects one
 * of these palettes instead.
 */
export interface UsagePalette {
	readonly tileFill: string;
	readonly tileStroke: string;
	readonly text: string;
	readonly muted: string;
	readonly barFill: string;
	readonly barTrack: string;
	readonly pillFill: string;
	readonly pillStroke: string;
	readonly pillText: string;
}

export const LIGHT_PALETTE: UsagePalette = {
	tileFill: '#fafafd',
	tileStroke: '#e4e5e6',
	text: '#1f1f1f',
	muted: '#606060',
	barFill: '#2a9d8f',
	barTrack: '#d9d9d9',
	pillFill: '#fafafd',
	pillStroke: '#e4e5e6',
	pillText: '#606060',
};

export const DARK_PALETTE: UsagePalette = {
	tileFill: '#2b2b2b',
	tileStroke: '#3c3c3c',
	text: '#cccccc',
	muted: '#9d9d9d',
	barFill: '#2a9d8f',
	barTrack: '#4a4a4a',
	pillFill: '#2b2b2b',
	pillStroke: '#3c3c3c',
	pillText: '#9d9d9d',
};

export const HIGH_CONTRAST_PALETTE: UsagePalette = {
	tileFill: '#000000',
	tileStroke: '#ffffff',
	text: '#ffffff',
	muted: '#ffffff',
	barFill: '#00ff00',
	barTrack: '#ffffff',
	pillFill: '#000000',
	pillStroke: '#ffffff',
	pillText: '#ffffff',
};

const TILE_WIDTH = 280;
const TILE_HEIGHT = 48;
const TILE_RADIUS = 8;
const TILE_PADDING_X = 12;
const TILE_TEXT_BASELINE = 28;
const TILE_RATIO_TEXT_BASELINE = 20;
const TILE_BAR_Y = 31;
const TILE_BAR_HEIGHT = 8;
const TILE_BAR_WIDTH = TILE_WIDTH - 2 * TILE_PADDING_X;
const GRID_WIDTH = TILE_WIDTH * 2 + 12;
const FONT_FAMILY = 'Segoe UI, system-ui, -apple-system, sans-serif';
const FONT_SIZE = 13;
const SMALL_FONT_SIZE = 11;
const SESSION_PILL_FONT_SIZE = 12;
const SESSION_PILL_HEIGHT = 22;

const HTML_ESCAPES: Readonly<Record<string, string>> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;',
};

/** Escape text for use in HTML content, an attribute, or SVG text. */
export function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

/** Encode an inline SVG as a data-URI image element (allowed by the hover sanitizer). */
function svgImage(svg: string, width: number, height: number, alt = ''): string {
	const encoded = Buffer.from(svg, 'utf8').toString('base64');
	return `<img width="${width}" height="${height}" alt="${escapeHtml(alt)}" src="data:image/svg+xml;base64,${encoded}">`;
}

const CHIP_ICON = svgImage(
	'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><g fill="none" stroke="#7a7a7a" stroke-width="1.2"><rect x="4" y="4" width="8" height="8" rx="1.5"/><path d="M6 1v2M8 1v2M10 1v2M6 13v2M8 13v2M10 13v2M1 6h2M1 8h2M1 10h2M13 6h2M13 8h2M13 10h2"/></g><rect x="6.2" y="6.2" width="3.6" height="3.6" rx="0.6" fill="#7a7a7a"/></svg>',
	18,
	18,
);

const COPY_ICON = svgImage(
	'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><rect x="5" y="5" width="8" height="9" rx="1.5" fill="#7a7a7a"/><rect x="3" y="3" width="8" height="9" rx="1.5" fill="none" stroke="#7a7a7a" stroke-width="1.4"/></svg>',
	20,
	20,
);

/** One styled text run inside a tile. */
interface Run {
	readonly text: string;
	readonly bold?: boolean;
	readonly small?: boolean;
}

/** Bold, thousands-grouped token count followed by the unit. */
function tokenRuns(count: number): Run[] {
	return [{ text: formatTokenCount(count), bold: true }, { text: ` ${t('usage.tokensUnit')}` }];
}

/**
 * Inline styles for the hover card.
 *
 * VS Code renders a trusted `MarkdownString` with `supportHtml` through
 * DOMPurify, and only preserves `style` on `<span>` when the value matches a
 * very small grammar: optional theme `color`, optional theme
 * `background-color`, optional `display:inline-block`, optional
 * `border-radius:<n>px`, in that order, with no whitespace. These constants
 * follow that grammar exactly — edit them carefully.
 */
const STYLES = {
	muted: 'color:var(--vscode-descriptionForeground);',
	neutralPill:
		'color:var(--vscode-descriptionForeground);background-color:var(--vscode-list-hoverBackground);display:inline-block;border-radius:10px;',
	accentPill:
		'color:var(--vscode-charts-green);background-color:var(--vscode-diffEditor-insertedTextBackground);display:inline-block;border-radius:10px;',
} as const;

function span(content: string, style: string): string {
	return `<span style="${style}">${content}</span>`;
}

/** Rough advance width used only to size the session pill around its text. */
function estimateTextWidth(text: string, fontSize: number): number {
	let width = 0;
	for (const character of text) {
		const code = character.codePointAt(0) ?? 0;
		width += code >= 0x2e80 ? fontSize : fontSize * 0.55;
	}
	return width;
}

/** Outlined session-count pill, drawn as SVG so it can have a border. */
function renderSessionPill(text: string, palette: UsagePalette): string {
	const width = Math.max(80, Math.ceil(estimateTextWidth(text, SESSION_PILL_FONT_SIZE) + 24));
	const height = SESSION_PILL_HEIGHT;
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
		`<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="${height / 2}" fill="${palette.pillFill}" stroke="${palette.pillStroke}"/>` +
		`<text x="${width / 2}" y="15" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${SESSION_PILL_FONT_SIZE}" fill="${palette.pillText}">${escapeHtml(text)}</text>` +
		'</svg>';
	return svgImage(svg, width, height, text);
}

/** Rounded cache-hit bar drawn inside the ratio tile's SVG. */
function renderBarSvg(ratio: number, palette: UsagePalette): string {
	const clamped = Number.isFinite(ratio) ? Math.min(Math.max(ratio, 0), 1) : 0;
	const filled = Math.round(clamped * TILE_BAR_WIDTH);
	const fill =
		filled > 0
			? `<rect x="${TILE_PADDING_X}" y="${TILE_BAR_Y}" width="${filled}" height="${TILE_BAR_HEIGHT}" rx="${TILE_BAR_HEIGHT / 2}" fill="${palette.barFill}"/>`
			: '';
	return (
		`<rect x="${TILE_PADDING_X}" y="${TILE_BAR_Y}" width="${TILE_BAR_WIDTH}" height="${TILE_BAR_HEIGHT}" rx="${TILE_BAR_HEIGHT / 2}" fill="${palette.barTrack}"/>` +
		fill
	);
}

/**
 * A rounded tile for one figure, shared by the turn and the session grid.
 *
 * VS Code's hover style grammar has no border, padding, width or height, so
 * the tile is a small SVG image: near-white fill, 1px border, rounded corners,
 * text and (for the ratio tile) the bar. Every tile is the same 228×44 size,
 * which also removes the old nbsp width-equalisation hack.
 */
function tile(
	labelKey: string,
	runs: readonly Run[],
	palette: UsagePalette,
	barRatio?: number,
): string {
	const allRuns: Run[] = [{ text: `${t(labelKey)}: ` }, ...runs];
	const alt = allRuns.map((run) => run.text).join('');
	const tspans = allRuns
		.map((run) => {
			const text = escapeHtml(run.text);
			if (run.bold) {
				return `<tspan font-weight="600">${text}</tspan>`;
			}
			if (run.small) {
				return `<tspan font-size="${SMALL_FONT_SIZE}" fill="${palette.muted}">${text}</tspan>`;
			}
			return text;
		})
		.join('');
	const baseline = barRatio !== undefined ? TILE_RATIO_TEXT_BASELINE : TILE_TEXT_BASELINE;
	const bar = barRatio !== undefined ? renderBarSvg(barRatio, palette) : '';
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_WIDTH}" height="${TILE_HEIGHT}" viewBox="0 0 ${TILE_WIDTH} ${TILE_HEIGHT}">` +
		`<rect x="0.5" y="0.5" width="${TILE_WIDTH - 1}" height="${TILE_HEIGHT - 1}" rx="${TILE_RADIUS}" fill="${palette.tileFill}" stroke="${palette.tileStroke}"/>` +
		`<text x="${TILE_PADDING_X}" y="${baseline}" font-family="${FONT_FAMILY}" font-size="${FONT_SIZE}" fill="${palette.text}" xml:space="preserve">${tspans}</text>` +
		bar +
		'</svg>';
	return svgImage(svg, TILE_WIDTH, TILE_HEIGHT, alt);
}

/** Rounded badge (turn/session cost). */
function pill(content: string, style: string, title?: string): string {
	const titleAttribute = title ? ` title="${escapeHtml(title)}"` : '';
	return `<span${titleAttribute} style="${style}">&nbsp;${content}&nbsp;</span>`;
}

function costPill(amount: number | undefined, title: string): string {
	const style = amount === undefined ? STYLES.neutralPill : STYLES.accentPill;
	return pill(`<b>${escapeHtml(formatUsdEstimate(amount))}</b>`, style, title);
}

function copyLink(value: string, title: string): string {
	const args = encodeURIComponent(JSON.stringify([value]));
	return `<a href="command:${COPY_USAGE_ID_COMMAND}?${args}" title="${escapeHtml(title)}">${COPY_ICON}</a>`;
}

function identifierRow(labelKey: string, value: string | undefined, copyTitleKey: string): string {
	const label = escapeHtml(t(labelKey));
	if (!value) {
		return `<tr><td>${label}: ${span('—', STYLES.muted)}</td><td align="right"></td></tr>`;
	}
	return `<tr><td>${label}: <samp>${escapeHtml(value)}</samp></td><td align="right">${copyLink(value, t(copyTitleKey))}</td></tr>`;
}

/** The six token tiles shared by THIS TURN and SESSION CUMULATIVE. */
function tokenGrid(
	figures: {
		inputTokens: number;
		outputTokens: number;
		cachedTokens: number;
		uncachedInputTokens: number;
		cacheWriteTokens: number;
		totalTokens: number;
		cacheHitRatio: number;
	},
	palette: UsagePalette,
): string {
	const row = (left: string, right: string): string =>
		`<tr><td width="50%">${left}</td><td width="50%">${right}</td></tr>`;
	const rows = [
		row(
			tile('usage.input', tokenRuns(figures.inputTokens), palette),
			tile(
				'usage.output',
				[
					...tokenRuns(figures.outputTokens),
					{ text: ' ' },
					{ text: t('usage.includesReasoning'), small: true },
				],
				palette,
			),
		),
		row(
			tile('usage.cached', tokenRuns(figures.cachedTokens), palette),
			tile('usage.uncached', tokenRuns(figures.uncachedInputTokens), palette),
		),
		row(
			tile('usage.total', tokenRuns(figures.totalTokens), palette),
			tile(
				'usage.cacheHitRatio',
				[{ text: formatCacheHitRatio(figures.cacheHitRatio), bold: true }],
				palette,
				figures.cacheHitRatio,
			),
		),
	];
	if (figures.cacheWriteTokens > 0) {
		rows.push(
			`<tr><td colspan="2">${tile('usage.cacheWrite', tokenRuns(figures.cacheWriteTokens), palette)}</td></tr>`,
		);
	}
	return `<table width="${GRID_WIDTH}" align="center"><tbody>${rows.join('')}</tbody></table>`;
}

/** Section heading with a cost pill aligned to the right. */
function sectionHeading(labelKey: string, cost: number | undefined, costTitleKey: string): string {
	const heading = `<b>${escapeHtml(t(labelKey))}</b>`;
	return `<table width="${GRID_WIDTH}" align="center"><tbody><tr><td>${heading}</td><td align="right">${costPill(cost, t(costTitleKey))}</td></tr></tbody></table>`;
}

/**
 * Render the status-bar hover as a self-contained HTML card.
 *
 * The output is passed to `MarkdownString` with `supportHtml`,
 * `supportThemeIcons` and a trusted command allowlist; VS Code sanitises it
 * before display. Every dynamic string (model id, ids) is HTML-escaped, every
 * inline style is on a `<span>` and follows VS Code's style grammar, and the
 * only link targets are the internal copy command. The status-bar item itself
 * has no command and remains non-clickable.
 */
export function renderUsageTooltip(
	snapshot: UsageSnapshot,
	palette: UsagePalette = LIGHT_PALETTE,
): string {
	const { turn, session } = snapshot;
	const requests = t(
		session.requests === 1 ? 'usage.sessionRequestsOne' : 'usage.sessionRequestsMany',
		formatTokenCount(session.requests),
	);
	const header = `<table width="${GRID_WIDTH}" align="center"><tbody><tr><td>${CHIP_ICON}&nbsp;&nbsp;<b>${escapeHtml(turn.apiModelId)}</b></td><td align="right">${renderSessionPill(requests, palette)}</td></tr></tbody></table>`;

	const identifierRows = [
		identifierRow('usage.responseId', turn.responseId, 'usage.copyResponseId'),
		identifierRow('usage.traceId', turn.traceId, 'usage.copyTraceId'),
	].join('');

	// Join with newlines but never a blank line: the whole card is one raw HTML
	// block so the Markdown renderer does not reinterpret any of it.
	return [
		header,
		'<hr>',
		sectionHeading('usage.turnHeading', turn.costUsd, 'usage.turnCostTitle'),
		tokenGrid(turn.summary, palette),
		'<hr>',
		sectionHeading('usage.sessionHeading', session.costUsd, 'usage.sessionCostTitle'),
		tokenGrid(session, palette),
		'<hr>',
		`<p>${span(`<small><b>${escapeHtml(t('usage.identifiersHeading'))}</b></small>`, STYLES.muted)}</p>`,
		`<table width="${GRID_WIDTH}" align="center"><tbody>${identifierRows}</tbody></table>`,
		'<hr>',
		`<table width="${GRID_WIDTH}" align="center"><tbody><tr><td><p>${span(escapeHtml(t('usage.estimateNote')), STYLES.muted)}</p></td></tr></tbody></table>`,
	].join('\n');
}
