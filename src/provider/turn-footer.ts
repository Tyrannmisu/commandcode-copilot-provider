/**
 * Per-response usage footer embedded in the assistant message.
 *
 * VS Code's built-in "Response details" hover is rendered by the workbench
 * from its own usage bookkeeping (model, input, cached input, output tokens)
 * and cannot be extended by a provider extension. So the three extra facts
 * that hover has no row for — cache hit ratio, the request's trace id, and
 * the estimated cost of the turn — are attached to the assistant message
 * itself as a small italic footer.
 *
 * When conversation history is sent back to the API this footer is stripped
 * so the model never sees it.
 */

/** First line label; also part of the anchor the stripper matches. */
export const TURN_FOOTER_PREFIX = 'Cache Hit:';

/** Second line label: the request's `x-trace-id`. */
export const TURN_FOOTER_TRACE_PREFIX = 'Trace ID:';

/** Third line label: estimated USD cost of this turn from published catalog rates. */
export const TURN_FOOTER_COST_PREFIX = 'Turn Cost:';

/**
 * Matches the footer we append at the very end of an assistant message:
 *
 *   *Cache Hit: 68.2%  \nTrace ID: 851a…  \nTurn Cost: ~$0.0011*
 *
 * (two trailing spaces before each newline are Markdown hard line breaks, so
 * the labels render on separate lines inside one italic block). Earlier
 * two-line footers (`Cache Hit` + `Trace ID`) and the long-form
 * `Command Code turn — …` footer emitted by older builds are also matched, so
 * old history is cleaned before it is replayed.
 *
 * VS Code does not necessarily hand the text back byte-for-byte: it may trim
 * the trailing spaces that make the Markdown hard breaks, normalise CRLF, or
 * store the footer as its own text part with the leading newlines trimmed.
 * The pattern is therefore whitespace-tolerant and treats the italic markers
 * as optional, so the footer is still removed before the next request.
 */
const TURN_FOOTER_PATTERN = new RegExp(
	'\\s*\\*?(?:' +
		'Cache Hit: [^*\\r\\n]*?' +
		'(?:[ \\t]*\\r?\\nTrace ID: [^*\\r\\n]*?' +
		'(?:[ \\t]*\\r?\\n' +
		TURN_FOOTER_COST_PREFIX +
		' [^*\\r\\n]*)?' +
		')?' +
		'|Command Code turn[^*\\r\\n]*' +
		')\\*?\\s*$',
);

/** Remove our footer from an assistant text so it is not replayed to the model. */
export function stripTurnFooter(text: string): string {
	return text.replace(TURN_FOOTER_PATTERN, '');
}
