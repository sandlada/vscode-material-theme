/**
 * Safely try to parse a JSON string or plain object without throwing.
 * @param {unknown} rawContent
 * @returns {Record<string, unknown> | null}
 */
export function tryParseJsonObject(rawContent) {
    if (typeof rawContent === 'string') {
        const trimmed = rawContent.trim();
        if (!trimmed.startsWith('{')) return null;
        try {
            const parsed = JSON.parse(trimmed);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
            return /** @type {Record<string, unknown>} */ (parsed);
        } catch {
            return null;
        }
    }
    if (!rawContent || typeof rawContent !== 'object' || Array.isArray(rawContent)) {
        return null;
    }
    return /** @type {Record<string, unknown>} */ (rawContent);
}
