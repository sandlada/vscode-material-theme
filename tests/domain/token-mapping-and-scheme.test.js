import { describe, it, expect } from 'vitest';
import {
    argbFromHex,
    assertMappingMatchesCatalog,
    createColorScheme,
    DEFAULT_TOKEN_CATALOG,
    DomainValidationError,
    InvalidTokenError,
    resolveVscodeMapping,
    SchemaDriftError
} from '../../packages/domain/src/index.js';

const VARIANTS = [
    'Monochrome', 'Neutral', 'TonalSpot', 'Vibrant',
    'Expressive', 'Fidelity', 'Content', 'Rainbow', 'FruitSalad'
];

describe('token-mapping and color-scheme', () => {
    it('covers the 183-key catalog across all 54 (appearance x contrastGroup x variant) combos', () => {
        for (const appearance of ['light', 'dark']) {
            for (const contrastGroup of ['default', 'reduced', 'high']) {
                for (const variant of VARIANTS) {
                    const mapping = resolveVscodeMapping(appearance, contrastGroup, variant);
                    expect(() => assertMappingMatchesCatalog(mapping, DEFAULT_TOKEN_CATALOG, `${variant}:${appearance}:${contrastGroup}`)).not.toThrow();
                }
            }
        }
    });

    it('supports mapping patches and detects schema drift', () => {
        const patched = resolveVscodeMapping('dark', 'default', 'Expressive', {
            colors: { 'editor.background': null, 'extra.unknown': 'primary' }
        });
        expect(() => assertMappingMatchesCatalog(patched, DEFAULT_TOKEN_CATALOG)).toThrow(SchemaDriftError);

        expect(() => resolveVscodeMapping('sepia', 'default', 'Expressive')).toThrow(DomainValidationError);
        expect(() => resolveVscodeMapping('dark', 'ultra', 'Expressive')).toThrow(DomainValidationError);
    });

    it('validates and freezes ColorScheme value objects', () => {
        const scheme = createColorScheme({
            light: { surface: argbFromHex('#fefefe'), onSurface: argbFromHex('#111111') },
            dark: { surface: argbFromHex('#111111'), onSurface: argbFromHex('#eeeeee') }
        });
        expect(scheme.getRole('light', 'surface')).toBe(argbFromHex('#fefefe'));
        expect(scheme.getRole('dark', 'onSurface')).toBe(argbFromHex('#eeeeee'));
        expect(() => scheme.getRole('dark', 'missingRole')).toThrow(InvalidTokenError);
        expect(() => scheme.forAppearance('oled')).toThrow(DomainValidationError);

        expect(() => createColorScheme({ light: { surface: '#fefefe' }, dark: { surface: 0 } })).toThrow(InvalidTokenError);
        expect(() => createColorScheme({ light: {}, dark: { surface: 0 } })).toThrow(DomainValidationError);
    });
});
