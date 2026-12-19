import { DEFAULT_TOKEN_CATALOG } from './default-token-catalog.js';
import { SchemaDriftError } from '../errors/index.js';

/**
 * Assert that a resolved mapping's `colors` keys match a token catalog's `colorKeys` exactly.
 * @param {{ colors: Record<string, unknown> }} mapping
 * @param {import('./token-catalog.js').TokenCatalog} [catalog]
 * @param {string} [label]
 */
export function assertMappingMatchesCatalog(mapping, catalog = DEFAULT_TOKEN_CATALOG, label = 'mapping') {
    const missing = catalog.colorKeys.filter((k) => !(k in mapping.colors));
    const extra = Object.keys(mapping.colors).filter((k) => !catalog.isColorKey(k));
    if (missing.length > 0 || extra.length > 0) {
        throw new SchemaDriftError(
            `${label} schema drift (colors missing: ${missing.join(',') || 'none'}; extra: ${extra.join(',') || 'none'})`,
            { missing, extra }
        );
    }
}
