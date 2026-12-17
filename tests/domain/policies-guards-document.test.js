import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    argbFromHex,
    buildThemeDocument,
    ContrastViolationError,
    createColorScheme,
    createTokenCatalog,
    DomainValidationError,
    formatHex,
    guardContrast,
    guardDiffWashContrast,
    guardSemanticContrast,
    guardSliderTranslucency,
    guardSyntaxContrast,
    PALETTE_HUES,
    PALETTE_TONES,
    relativeLuminance,
    resolveSemanticColors,
    resolveSyntaxPalettes,
    resolveVscodeMapping,
    SchemaDriftError
} from '../../packages/domain/src/index.js';

/**
 * Build a pure-JS deterministic palette bank for domain tests (no MCU dependency).
 * Generates grayscale tones 0..100 for neutral and distinct chromatic colors for hues.
 */
function createTestPaletteBank() {
    const toneToGray = (tone) => {
        const v = Math.round((tone / 100) * 255);
        return (255 << 24) | (v << 16) | (v << 8) | v;
    };
    const toneToHueRgb = (hue, tone) => {
        if (tone === 0) return argbFromHex('#000000');
        if (tone === 100) return argbFromHex('#ffffff');
        const targetY = tone <= 8 ? (tone / 903.3) : Math.pow((tone + 16) / 116, 3);
        const h = hue / 60;
        const x = 1 - Math.abs((h % 2) - 1);
        let r1 = 0; let g1 = 0; let b1 = 0;
        if (h < 1) { r1 = 1; g1 = x; }
        else if (h < 2) { r1 = x; g1 = 1; }
        else if (h < 3) { g1 = 1; b1 = x; }
        else if (h < 4) { g1 = x; b1 = 1; }
        else if (h < 5) { r1 = x; b1 = 1; }
        else { r1 = 1; b1 = x; }
        const makeRgb = (t) => {
            const mix = (ch) => t >= 0.5
                ? Math.round((ch + (1 - ch) * ((t - 0.5) * 2)) * 255)
                : Math.round((ch * (t * 2)) * 255);
            return (255 << 24) | (mix(r1) << 16) | (mix(g1) << 8) | mix(b1);
        };
        let lo = 0; let hi = 1;
        for (let i = 0; i < 24; i += 1) {
            const mid = (lo + hi) / 2;
            if (relativeLuminance(makeRgb(mid)) < targetY) lo = mid;
            else hi = mid;
        }
        return makeRgb((lo + hi) / 2);
    };
    const bank = {};
    for (const hue of PALETTE_HUES) {
        bank[hue] = {};
        for (const tone of PALETTE_TONES) {
            bank[hue][tone] = toneToHueRgb(hue, tone);
        }
    }
    const neutralBank = {};
    for (const tone of PALETTE_TONES) {
        neutralBank[tone] = toneToGray(tone);
    }
    return { bank, neutralBank };
}

function createTestScheme() {
    const dark = {
        primary: argbFromHex('#a8c7fa'),
        onPrimary: argbFromHex('#062e6f'),
        primaryContainer: argbFromHex('#0842a0'),
        onPrimaryContainer: argbFromHex('#d3e3fd'),
        secondary: argbFromHex('#c2e7ff'),
        onSecondaryContainer: argbFromHex('#c2e7ff'),
        secondaryContainer: argbFromHex('#004a77'),
        tertiary: argbFromHex('#c4eed0'),
        error: argbFromHex('#f2b8b5'),
        onError: argbFromHex('#601410'),
        surface: argbFromHex('#121316'),
        surfaceBright: argbFromHex('#38393e'),
        surfaceVariant: argbFromHex('#202125'),
        surfaceContainerLowest: argbFromHex('#0d0e11'),
        surfaceContainerLow: argbFromHex('#1a1b1f'),
        surfaceContainer: argbFromHex('#1e1f24'),
        surfaceContainerHigh: argbFromHex('#282a2f'),
        surfaceContainerHighest: argbFromHex('#33353a'),
        onSurface: argbFromHex('#e3e3e3'),
        onSurfaceVariant: argbFromHex('#c4c7c5'),
        outline: argbFromHex('#8e918f'),
        outlineVariant: argbFromHex('#444746'),
        shadow: argbFromHex('#000000')
    };
    const light = {
        primary: argbFromHex('#0b57d0'),
        onPrimary: argbFromHex('#ffffff'),
        primaryContainer: argbFromHex('#d3e3fd'),
        onPrimaryContainer: argbFromHex('#041e49'),
        secondary: argbFromHex('#00639b'),
        onSecondaryContainer: argbFromHex('#001d35'),
        secondaryContainer: argbFromHex('#c2e7ff'),
        tertiary: argbFromHex('#146c2e'),
        error: argbFromHex('#b3261e'),
        onError: argbFromHex('#ffffff'),
        surface: argbFromHex('#fcfcfc'),
        surfaceBright: argbFromHex('#fcfcfc'),
        surfaceVariant: argbFromHex('#e1e3e1'),
        surfaceContainerLowest: argbFromHex('#ffffff'),
        surfaceContainerLow: argbFromHex('#f4f5f7'),
        surfaceContainer: argbFromHex('#eef0f2'),
        surfaceContainerHigh: argbFromHex('#e8eaed'),
        surfaceContainerHighest: argbFromHex('#dfe1e5'),
        onSurface: argbFromHex('#1f1f1f'),
        onSurfaceVariant: argbFromHex('#444746'),
        outline: argbFromHex('#747775'),
        outlineVariant: argbFromHex('#c4c7c5'),
        shadow: argbFromHex('#000000')
    };
    return createColorScheme({ light, dark });
}

describe('policies, guards, and theme-document', () => {
    const paletteBank = createTestPaletteBank();
    const scheme = createTestScheme();

    it('resolves syntax and semantic palettes, runs all guards, and builds a valid VSCode theme document', () => {
        const appearance = 'dark';
        const contrastGroup = 'default';
        const mapping = resolveVscodeMapping(appearance, contrastGroup, 'Expressive');
        const schemeHalf = scheme.forAppearance(appearance);

        guardContrast(schemeHalf, mapping, 'test-dark', 4.5);
        guardSliderTranslucency(mapping, 'test-dark');

        const semanticInts = resolveSemanticColors(appearance, contrastGroup, mapping.colors, paletteBank);
        guardSemanticContrast(appearance, schemeHalf, mapping.colors, semanticInts, contrastGroup, 'test-dark');

        const editorBg = schemeHalf[mapping.colors['editor.background']];
        const selectionBgs = [
            schemeHalf[mapping.colors['editor.selectionBackground']],
            schemeHalf[mapping.colors['editor.inactiveSelectionBackground']]
        ];
        const syntax = resolveSyntaxPalettes(appearance, contrastGroup, [editorBg, ...selectionBgs], paletteBank);
        guardSyntaxContrast(syntax.tokenColors, syntax.tokenTones, editorBg, selectionBgs, contrastGroup, 'test-dark');
        guardDiffWashContrast({
            schemeAppearance: schemeHalf,
            mapping,
            semanticInts,
            editorBg,
            editorFgInt: schemeHalf[mapping.colors['editor.foreground']],
            syntax,
            contrastGroup,
            label: 'test-dark'
        });

        const syntaxHex = {
            tokenColors: Object.fromEntries(Object.entries(syntax.tokenColors).map(([k, v]) => [k, formatHex(v)])),
            semanticColors: Object.fromEntries(Object.entries(syntax.semanticColors).map(([k, v]) => [k, formatHex(v)]))
        };
        const doc = buildThemeDocument({
            name: 'MD3:Expressive 150 Dark',
            schemeAppearance: schemeHalf,
            mapping,
            syntaxHex,
            semanticInts
        });

        assert.equal(doc.$schema, 'vscode://schemas/color-theme');
        assert.equal(doc.name, 'MD3:Expressive 150 Dark');
        assert.equal(Object.keys(doc.colors).length, 183);
        assert.equal(doc.tokenColors.length, 26);
        assert.equal(doc.semanticHighlighting, true);
        assert.equal(Object.keys(doc.semanticTokenColors).length, 4);
    });

    it('fails closed on contrast violations, opaque sliders, and schema drift', () => {
        const darkHalf = scheme.forAppearance('dark');
        const badMapping = resolveVscodeMapping('dark', 'default', 'Expressive', {
            colors: {
                'editor.foreground': 'surface',
                'scrollbarSlider.background': 'onSurfaceVariant'
            }
        });
        assert.throws(() => guardContrast(darkHalf, badMapping, 'bad', 4.5), ContrastViolationError);
        assert.throws(() => guardSliderTranslucency(badMapping, 'bad'), DomainValidationError);

        const driftedCatalog = createTokenCatalog({ tokenRules: { remove: ['invalid'] } });
        assert.throws(
            () => resolveSyntaxPalettes('dark', 'default', [darkHalf.surface], paletteBank, driftedCatalog),
            SchemaDriftError
        );
    });
});
