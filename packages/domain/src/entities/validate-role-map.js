import { DomainValidationError, InvalidTokenError } from '../errors/index.js';

/**
 * Validate a single scheme appearance map (`role -> ARGB int`).
 * @param {unknown} map
 * @param {string} appearance
 * @returns {Record<string, number>}
 */
export function validateRoleMap(map, appearance) {
    if (!map || typeof map !== 'object' || Array.isArray(map)) {
        throw new DomainValidationError(`ColorScheme.${appearance} must be a non-null role map`);
    }
    const entries = Object.entries(map);
    if (entries.length === 0) {
        throw new DomainValidationError(`ColorScheme.${appearance} must not be empty`);
    }
    const frozen = {};
    for (const [role, value] of entries) {
        if (typeof value !== 'number' || !Number.isInteger(value)) {
            throw new InvalidTokenError(
                `ColorScheme.${appearance}.${role} must be an integer ARGB value, got ${JSON.stringify(value)}`
            );
        }
        frozen[role] = value;
    }
    return Object.freeze(frozen);
}
