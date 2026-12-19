import { DomainValidationError, InvalidTokenError } from '@md3-theme/domain';

/**
 * @param {unknown} value
 * @param {string} label
 * @returns {Record<string, unknown>}
 */
function assertRecord(value, label) {
    if (!value || typeof value !== 'object' || ![null, Object.prototype].includes(Object.getPrototypeOf(value))) {
        throw new DomainValidationError(label + ' must be an object');
    }
    return /** @type {Record<string, unknown>} */ (value);
}

/**
 * @param {unknown} patches
 * @param {typeof import('@md3-theme/domain').DEFAULT_TOKEN_CATALOG} catalog
 * @param {string} label
 * @returns {Record<string, Record<string, unknown>>}
 */
export function validatePatches(patches, catalog, label) {
    if (patches === undefined) return {};
    const validators = {
        colors: catalog.isColorKey,
        tokenColors: catalog.isTokenRule,
        semanticColors: catalog.isSemanticKey
    };
    const result = {};
    for (const [name, section] of Object.entries(assertRecord(patches, label))) {
        if (!Object.hasOwn(validators, name)) throw new InvalidTokenError(label + ': unknown section ' + name);
        const values = assertRecord(section, label + '.' + name);
        for (const key of Object.keys(values)) {
            if (!validators[name](key)) throw new InvalidTokenError(label + ': unknown ' + name + ' key ' + key);
        }
        if (Object.keys(values).length) result[name] = values;
    }
    return result;
}
