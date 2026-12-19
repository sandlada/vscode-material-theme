/**
 * Type guard for `{ palette, tier, alpha? }` mapping values.
 * @param {unknown} value
 * @returns {value is { palette: string, tier: 'text' | 'muted' | 'wash', alpha?: string }}
 */
export function isSemanticColorValue(value) {
    return typeof value === 'object' && value !== null && typeof (/** @type {{ palette?: unknown }} */ (value).palette) === 'string';
}
