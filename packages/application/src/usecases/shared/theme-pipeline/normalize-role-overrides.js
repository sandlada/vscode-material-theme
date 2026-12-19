import { DEFAULT_TOKEN_CATALOG } from '@md3-theme/domain';
import { validatePatches } from './validate-patches.js';

/**
 * @param {unknown} raw
 * @returns {import('../../../ports/outbound/theme-importer-port.js').ThemeTokenPatches | undefined}
 */
export function normalizeRoleOverrides(raw) {
    const sections = validatePatches(raw, DEFAULT_TOKEN_CATALOG, 'md3Theme.roleOverrides');
    return Object.keys(sections).length ? sections : undefined;
}
