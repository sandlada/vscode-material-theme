import { DEFAULT_TOKEN_CATALOG, DomainValidationError } from '@md3-theme/domain';
import { assertColorSchemeGeneratorPort } from '../../ports/outbound/color-scheme-generator-port.js';
import { assertPaletteBankPort } from '../../ports/outbound/palette-bank-port.js';
import { assertThemeSinkPort } from '../../ports/outbound/theme-sink-port.js';
import { createGenerateThemeUseCase } from '../generate-theme/generate-theme-usecase.js';
import { assertContrastProfile, MATRIX_HUES, SUPPORTED_VARIANTS } from '../shared/theme-pipeline.js';

/**
 * Create the GenerateMatrix use case (9 variants x 12 hues, Monochrome hue 0 only = 97 combos x 3 appearances = 291 themes).
 *
 * @param {{
 *   schemeGenerator: import('../../ports/outbound/color-scheme-generator-port.js').ColorSchemeGeneratorPort,
 *   paletteBank: import('../../ports/outbound/palette-bank-port.js').PaletteBankPort,
 *   themeSink: import('../../ports/outbound/theme-sink-port.js').ThemeSinkPort,
 *   catalog?: ReturnType<typeof import('@md3-theme/domain').createTokenCatalog>
 * }} deps
 */
export function createGenerateMatrixUseCase({
    schemeGenerator,
    paletteBank,
    themeSink,
    catalog = DEFAULT_TOKEN_CATALOG
}) {
    assertColorSchemeGeneratorPort(schemeGenerator);
    assertPaletteBankPort(paletteBank);
    assertThemeSinkPort(themeSink);

    const generateTheme = createGenerateThemeUseCase({
        schemeGenerator,
        paletteBank,
        themeSink,
        catalog
    });

    /**
     * Sweep the full 97-combo matrix across light, dark, and dark-oled.
     *
     * @param {{
     *   contrast?: 'default' | 'high' | 'reduced',
     *   specVersion?: '2025' | '2021',
     *   hctChroma?: number,
     *   hctTone?: number,
     *   allowContrastWarnings?: boolean
     * }} [options]
     */
    async function execute(options = {}) {
        if (!options || typeof options !== 'object') {
            throw new DomainValidationError('generateMatrix options must be an object');
        }
        const {
            contrast = 'default',
            specVersion = '2025',
            hctChroma = 75,
            hctTone = 50,
            allowContrastWarnings = false
        } = options;

        assertContrastProfile(contrast);
        if (specVersion !== '2025' && specVersion !== '2021') {
            throw new DomainValidationError(`unknown specVersion '${specVersion}' (expected 2025|2021)`);
        }

        const manifestEntries = [];
        const warnings = [];
        let totalCombos = 0;

        for (const variant of SUPPORTED_VARIANTS) {
            const hues = variant === 'Monochrome' ? [0] : MATRIX_HUES;
            for (const hctHue of hues) {
                totalCombos += 1;
                const result = await generateTheme.execute({
                    variant,
                    hctHue,
                    hctChroma,
                    hctTone,
                    appearances: ['light', 'dark', 'dark-oled'],
                    contrast,
                    specVersion,
                    allowContrastWarnings
                });
                for (const theme of result.themes) {
                    manifestEntries.push({
                        label: theme.themeName,
                        uiTheme: theme.uiTheme,
                        path: `./themes/${theme.fileName}`
                    });
                }
                warnings.push(...result.warnings);
            }
        }

        if (typeof themeSink.writeManifest === 'function') {
            await themeSink.writeManifest(manifestEntries, { contrast, specVersion });
        }

        return {
            totalCombos,
            totalThemes: manifestEntries.length,
            contrast,
            specVersion,
            manifestEntries,
            warnings
        };
    }

    return Object.freeze({ execute });
}
