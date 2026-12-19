import { DomainValidationError } from '@md3-theme/domain';

/**
 * Parse a JSON string or return an already-parsed plain object.
 * Throws DomainValidationError on malformed JSON or non-object values.
 * @param {unknown} rawContent
 * @param {string} importerId
 * @returns {Record<string, unknown>}
 */
export function parseJsonObject(rawContent, importerId) {
    let parsed = rawContent;
    if (typeof rawContent === 'string') {
        try {
            parsed = JSON.parse(rawContent);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            throw new DomainValidationError(`${importerId}: invalid JSON input (${message})`);
        }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new DomainValidationError(`${importerId}: expected a JSON object`);
    }
    return /** @type {Record<string, unknown>} */ (parsed);
}
