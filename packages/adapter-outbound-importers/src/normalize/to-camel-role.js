import { DomainValidationError } from '@md3-theme/domain';

/**
 * Convert a snake_case or kebab-case role key to camelCase while preserving
 * keys that are already camelCase.
 * @param {string} key
 * @returns {string}
 */
export function toCamelRole(key) {
    if (typeof key !== 'string' || key.length === 0) {
        throw new DomainValidationError('Role key must be a non-empty string');
    }
    return key.replace(/[-_]+([a-zA-Z0-9])/g, (_, ch) => ch.toUpperCase());
}
