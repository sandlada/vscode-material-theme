/**
 * Record original and applied values for keys managed by the extension.
 * @param {Record<string, unknown>} base
 * @param {Record<string, unknown>} incoming
 * @returns {Record<string, { before?: unknown, applied: unknown }>}
 */
export function trackValues(base, incoming) {
    return Object.fromEntries(Object.entries(incoming).map(([key, applied]) => [
        key, { before: Object.hasOwn(base, key) ? base[key] : undefined, applied }
    ]));
}
