import { DomainValidationError } from '@md3-theme/domain';

/**
 * Resolve theme name from options or parsed payload.
 * @param {Record<string, unknown> | undefined} options
 * @param {unknown} candidateName
 * @param {string} fallback
 * @param {string} importerId
 * @returns {string}
 */
export function resolveThemeName(options, candidateName, fallback, importerId) {
    const raw = options?.name ?? candidateName ?? fallback;
    if (typeof raw !== 'string' || raw.trim().length === 0) {
        throw new DomainValidationError(`${importerId}: theme name must be a non-empty string`);
    }
    return raw.trim();
}
