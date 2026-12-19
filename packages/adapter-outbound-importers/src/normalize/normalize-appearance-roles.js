import { DomainValidationError, InvalidTokenError } from '@md3-theme/domain';
import { isKnownAppearanceRole } from './is-known-appearance-role.js';
import { missingAppearanceRoles } from './missing-appearance-roles.js';
import { parseColorToArgb } from './parse-color-to-argb.js';
import { toCamelRole } from './to-camel-role.js';

/**
 * Normalize a raw role->color map into validated ARGB integers, fail-fast on
 * missing or unknown roles. Scheme roles are opaque colors.
 *
 * @param {Record<string, string>} rawRoles
 * @param {string} contextLabel
 * @param {boolean} [light]
 * @returns {Record<string, number>}
 */
export function normalizeAppearanceRoles(rawRoles, contextLabel, light = false) {
    if (!rawRoles || typeof rawRoles !== 'object' || Array.isArray(rawRoles)) {
        throw new DomainValidationError(`${contextLabel}: appearance must be a non-null role map`);
    }

    /** @type {Record<string, number>} */
    const resolved = {};
    for (const [rawKey, rawValue] of Object.entries(rawRoles)) {
        const role = toCamelRole(rawKey);
        if (typeof rawValue !== 'string') {
            throw new DomainValidationError(`${contextLabel}.${role}: expected color string, got ${typeof rawValue}`);
        }
        if (!isKnownAppearanceRole(role)) throw new InvalidTokenError(contextLabel + ': unknown MD3 role ' + role);
        if (Object.hasOwn(resolved, role)) throw new InvalidTokenError(contextLabel + ': duplicate MD3 role ' + role);
        const argb = parseColorToArgb(rawValue);
        if (argb >>> 24 !== 255) throw new InvalidTokenError(contextLabel + '.' + role + ' requires an opaque color');
        resolved[role] = argb;
    }
    const missing = missingAppearanceRoles((role) => Object.hasOwn(resolved, role), light);
    if (missing.length) throw new DomainValidationError(contextLabel + ': missing required core MD3 roles: ' + missing.join(', '));
    return resolved;
}
