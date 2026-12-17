import {
    createColorScheme,
    DEFAULT_TOKEN_CATALOG,
    DomainValidationError,
    normalizeHex
} from '@md3-theme/domain';
import { assertColorSchemeGeneratorPort } from '../../ports/outbound/color-scheme-generator-port.js';
import { assertPaletteBankPort } from '../../ports/outbound/palette-bank-port.js';
import { assertThemeSinkPort } from '../../ports/outbound/theme-sink-port.js';
import {
    APPEARANCE_META,
    assertAppearances,
    assertContrastProfile,
    assertSupportedVariant,
    buildAppearanceDocument
} from '../shared/theme-pipeline.js';

/**
 * Create the GenerateTheme use case.
 *
 * @param {{
 *   schemeGenerator: import('../../ports/outbound/color-scheme-generator-port.js').ColorSchemeGeneratorPort,
 *   paletteBank: import('../../ports/outbound/palette-bank-port.js').PaletteBankPort,
 *   themeSink: import('../../ports/outbound/theme-sink-port.js').ThemeSinkPort,
 *   catalog?: ReturnType<typeof import('@md3-theme/domain').createTokenCatalog>
 * }} deps
 */
export function createGenerateThemeUseCase({
    schemeGenerator,
    paletteBank,
    themeSink,
    catalog = DEFAULT_TOKEN_CATALOG
}) {
    assertColorSchemeGeneratorPort(schemeGenerator);
    assertPaletteBankPort(paletteBank);
    assertThemeSinkPort(themeSink);

    /**
     * Generate one or more appearances for a single source color + variant.
     *
     * @param {{
     *   variant: string,
     *   sourceHex?: string,
     *   hctHue?: number,
     *   hctChroma?: number,
     *   hctTone?: number,
     *   appearances?: readonly ('light' | 'dark' | 'dark-oled')[],
     *   contrast?: 'default' | 'high' | 'reduced',
     *   specVersion?: '2025' | '2021',
     *   tokenPatches?: import('../../ports/outbound/theme-importer-port.js').ThemeTokenPatches,
     *   allowContrastWarnings?: boolean
     * }} input
     */
    async function execute(input) {
        if (!input || typeof input !== 'object') {
            throw new DomainValidationError('generateTheme requires an input object');
        }

        const {
            variant,
            sourceHex,
            hctHue,
            hctChroma = 75,
            hctTone = 50,
            appearances = ['light', 'dark'],
            contrast = 'default',
            specVersion = '2025',
            tokenPatches,
            allowContrastWarnings = false
        } = input;

        const variantSlug = assertSupportedVariant(variant);
        const profile = assertContrastProfile(contrast);
        if (specVersion !== '2025' && specVersion !== '2021') {
            throw new DomainValidationError(`unknown specVersion '${specVersion}' (expected 2025|2021)`);
        }
        const targetAppearances = assertAppearances(appearances);

        if (sourceHex !== undefined && hctHue !== undefined) {
            throw new DomainValidationError('sourceHex and hctHue are mutually exclusive');
        }
        if (sourceHex === undefined && hctHue === undefined) {
            throw new DomainValidationError('one of sourceHex or hctHue is required');
        }

        let resolvedSourceHex;
        let hueOrSource;

        if (hctHue !== undefined) {
            if (!Number.isInteger(hctHue) || hctHue < 0 || hctHue > 360) {
                throw new DomainValidationError(`hctHue must be an integer 0-360, got '${hctHue}'`);
            }
            if (typeof hctChroma !== 'number' || hctChroma < 0 || hctChroma > 150) {
                throw new DomainValidationError(`hctChroma must be 0-150, got '${hctChroma}'`);
            }
            if (typeof hctTone !== 'number' || hctTone < 0 || hctTone > 100) {
                throw new DomainValidationError(`hctTone must be 0-100, got '${hctTone}'`);
            }
            if (typeof schemeGenerator.hexFromHct !== 'function') {
                throw new DomainValidationError('schemeGenerator.hexFromHct is required when generating from hctHue');
            }
            const rawHex = await schemeGenerator.hexFromHct({ hue: hctHue, chroma: hctChroma, tone: hctTone });
            resolvedSourceHex = normalizeHex(rawHex);
            hueOrSource = String(hctHue);
        } else {
            resolvedSourceHex = normalizeHex(sourceHex);
            hueOrSource = resolvedSourceHex;
        }

        const bankData = await paletteBank.getBank();
        /** @type {Map<boolean, ReturnType<typeof createColorScheme>>} */
        const schemeCache = new Map();

        const themes = [];
        const allWarnings = [];

        for (const appearance of targetAppearances) {
            const meta = APPEARANCE_META[appearance];
            let scheme = schemeCache.get(meta.oled);
            if (!scheme) {
                const rawScheme = await schemeGenerator.generate({
                    sourceHex: resolvedSourceHex,
                    variant,
                    contrastLevel: profile.level,
                    specVersion,
                    oled: meta.oled
                });
                scheme = createColorScheme(rawScheme);
                schemeCache.set(meta.oled, scheme);
            }

            const stem = `md3-${variantSlug}-${hueOrSource}-${appearance}${profile.slug}`;
            const fileName = `${stem}-color-theme.json`;
            const themeName = `MD3:${variant} ${hueOrSource} ${meta.label}${profile.labelSuffix}`;
            const label = `${stem} (${appearance})`;

            const { document, warnings } = buildAppearanceDocument({
                appearance,
                schemeAppearance: scheme.forAppearance(meta.schemeKey),
                variant,
                contrastGroup: profile.group,
                themeName,
                paletteBank: bankData,
                tokenPatches,
                allowContrastWarnings,
                catalog,
                label
            });

            allWarnings.push(...warnings);
            const payload = {
                appearance,
                stem,
                fileName,
                uiTheme: meta.uiTheme,
                themeName,
                document,
                warnings
            };
            await themeSink.writeTheme(payload);
            themes.push(payload);
        }

        return {
            variant,
            sourceHex: resolvedSourceHex,
            contrast,
            specVersion,
            themes,
            warnings: allWarnings
        };
    }

    return Object.freeze({ execute });
}
