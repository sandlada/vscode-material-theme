import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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
                    assert.doesNotThrow(() => assertMappingMatchesCatalog(mapping, DEFAULT_TOKEN_CATALOG, `${variant}:${appearance}:${contrastGroup}`));
                }
            }
        }
    });

    it('supports mapping patches and detects schema drift', () => {
        const patched = resolveVscodeMapping('dark', 'default', 'Expressive', {
            colors: { 'editor.background': null, 'extra.unknown': 'primary' }
        });
        assert.throws(() => assertMappingMatchesCatalog(patched, DEFAULT_TOKEN_CATALOG), SchemaDriftError);

        assert.throws(() => resolveVscodeMapping('sepia', 'default', 'Expressive'), DomainValidationError);
        assert.throws(() => resolveVscodeMapping('dark', 'ultra', 'Expressive'), DomainValidationError);
    });

    it('validates and freezes ColorScheme value objects', () => {
        const scheme = createColorScheme({
            light: { surface: argbFromHex('#fefefe'), onSurface: argbFromHex('#111111') },
            dark: { surface: argbFromHex('#111111'), onSurface: argbFromHex('#eeeeee') }
        });
        assert.equal(scheme.getRole('light', 'surface'), argbFromHex('#fefefe'));
        assert.equal(scheme.getRole('dark', 'onSurface'), argbFromHex('#eeeeee'));
        assert.throws(() => scheme.getRole('dark', 'missingRole'), InvalidTokenError);
        assert.throws(() => scheme.forAppearance('oled'), DomainValidationError);

        assert.throws(
            () => createColorScheme({ light: { surface: '#fefefe' }, dark: { surface: 0 } }),
            InvalidTokenError
        );
        assert.throws(
            () => createColorScheme({ light: {}, dark: { surface: 0 } }),
            DomainValidationError
        );
    });
});
