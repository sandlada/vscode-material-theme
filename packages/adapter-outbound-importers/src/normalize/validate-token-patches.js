import { DEFAULT_TOKEN_CATALOG, DomainValidationError, InvalidTokenError } from '@md3-theme/domain';

/**
 * Validate optional tokenPatches shape.
 * @param {unknown} rawPatches
 * @param {string} importerId
 * @returns {import('@md3-theme/application').ThemeTokenPatches | undefined}
 */
export function validateTokenPatches(rawPatches, importerId) {
    if (rawPatches === undefined) return undefined;
    if (!rawPatches || typeof rawPatches !== 'object' || Array.isArray(rawPatches)) {
        throw new DomainValidationError(`${importerId}: tokenPatches must be an object`);
    }
    const patches = /** @type {Record<string, unknown>} */ (rawPatches);
    const validators = {
        colors: DEFAULT_TOKEN_CATALOG.isColorKey,
        tokenColors: DEFAULT_TOKEN_CATALOG.isTokenRule,
        semanticColors: DEFAULT_TOKEN_CATALOG.isSemanticKey
    };
    for (const key of Object.keys(patches)) {
        if (!Object.hasOwn(validators, key)) {
            throw new DomainValidationError(`${importerId}: unknown tokenPatches section '${key}'`);
        }
        const section = patches[key];
        if (!section || typeof section !== 'object' || Array.isArray(section)) {
            throw new DomainValidationError(`${importerId}: tokenPatches.${key} must be an object`);
        }
        for (const [token, value] of Object.entries(section)) {
            if (!validators[key](token)) throw new InvalidTokenError(importerId + ': unknown token ' + token);
            if (key !== 'colors' && (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))) {
                throw new InvalidTokenError(importerId + ': expected opaque #RRGGBB for ' + token);
            }
        }
    }
    return /** @type {import('@md3-theme/application').ThemeTokenPatches} */ (patches);
}
