import { resolveVscodeMapping } from '@md3-theme/domain';

const workbenchRoles = new Set(
    ['light', 'dark'].flatMap((appearance) => Object.values(resolveVscodeMapping(appearance, 'default', 'TonalSpot').colors)
        .flatMap((value) => typeof value === 'string' ? [value] : 'role' in value ? [value.role] : []))
);

const requiredRoles = new Set([...workbenchRoles].filter((role) => role !== 'surfaceBright'));

/** @param {(role: string) => boolean} hasRole @param {boolean} light @returns {string[]} */
export function missingAppearanceRoles(hasRole, light) {
    const expected = light ? [...requiredRoles, 'surfaceBright'] : [...requiredRoles];
    return expected.filter((role) => !hasRole(role));
}
