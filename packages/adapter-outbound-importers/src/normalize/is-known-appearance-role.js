import { resolveVscodeMapping, VSCODE_TOKEN_BASE } from '@md3-theme/domain';

const workbenchRoles = new Set(
    ['light', 'dark'].flatMap((appearance) => Object.values(resolveVscodeMapping(appearance, 'default', 'TonalSpot').colors)
        .flatMap((value) => typeof value === 'string' ? [value] : 'role' in value ? [value.role] : []))
);

const knownRoles = new Set([
    ...workbenchRoles, ...Object.values(VSCODE_TOKEN_BASE),
    'background', 'onBackground', 'shadow', 'scrim', 'surfaceTint', 'surfaceDim', 'surfaceVariant', 'surfaceBright',
    'inverseOnSurface', 'inversePrimary', 'inverseSurface', 'errorContainer', 'onErrorContainer',
    'neutralPaletteKeyColor', 'neutralVariantPaletteKeyColor', 'errorPaletteKeyColor', 'errorDim',
    ...['primary', 'secondary', 'tertiary'].flatMap((role) => {
        const cap = role[0].toUpperCase() + role.slice(1);
        return [role + 'Container', role + 'Dim', role + 'Fixed', role + 'FixedDim', role + 'PaletteKeyColor',
            'on' + cap, 'on' + cap + 'Container', 'on' + cap + 'Fixed', 'on' + cap + 'FixedVariant'];
    })
]);

/** @param {string} role A canonical camelCase MD3 role. @returns {boolean} */
export function isKnownAppearanceRole(role) {
    return knownRoles.has(role);
}
