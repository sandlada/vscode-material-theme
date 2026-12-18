import { DomainValidationError, InvalidTokenError } from '../errors/domain-errors.js';

/**
 * Validated Material Design 3 ColorScheme value object.
 *
 * Holds immutable `light` and `dark` role maps (`roleName -> ARGB int`)
 * with fail-fast validation so downstream guards and document builders
 * can trust every role value is an integer ARGB color.
 *
 * @typedef {'light' | 'dark'} SchemeAppearance
 * @typedef {{
 *   readonly light: Record<string, number>,
 *   readonly dark: Record<string, number>,
 *   readonly palettes?: Record<string, unknown>,
 *   forAppearance: (appearance: SchemeAppearance) => Record<string, number>,
 *   getRole: (appearance: SchemeAppearance, role: string) => number
 * }} ColorScheme
 */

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

/**
 * Create a validated, immutable MD3 ColorScheme value object.
 * @param {{ light: Record<string, number>, dark: Record<string, number>, palettes?: Record<string, unknown> }} input
 * @returns {ColorScheme}
 */
export function createColorScheme(input) {
    if (!input || typeof input !== 'object') {
        throw new DomainValidationError('createColorScheme requires an object with { light, dark }');
    }
    const light = validateRoleMap(input.light, 'light');
    const dark = validateRoleMap(input.dark, 'dark');
    const palettes = input.palettes !== undefined ? Object.freeze({ ...input.palettes }) : undefined;

    /** @param {SchemeAppearance} appearance */
    const forAppearance = (appearance) => {
        if (appearance === 'light') return light;
        if (appearance === 'dark') return dark;
        throw new DomainValidationError(`unknown appearance '${appearance}' (expected light|dark)`);
    };

    /**
     * @param {SchemeAppearance} appearance
     * @param {string} role
     * @returns {number}
     */
    const getRole = (appearance, role) => {
        const map = forAppearance(appearance);
        if (!(role in map)) {
            throw new InvalidTokenError(`mapping role '${role}' missing from ${appearance} scheme`);
        }
        return map[role];
    };

    return Object.freeze({
        light,
        dark,
        ...(palettes !== undefined ? { palettes } : {}),
        forAppearance,
        getRole
    });
}
