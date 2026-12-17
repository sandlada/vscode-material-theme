import {
    createColorScheme,
    DEFAULT_TOKEN_CATALOG,
    DomainValidationError
} from '@md3-theme/domain';
import { assertPaletteBankPort } from '../../ports/outbound/palette-bank-port.js';
import { assertThemeImporterPort } from '../../ports/outbound/theme-importer-port.js';
import { assertThemeSinkPort } from '../../ports/outbound/theme-sink-port.js';
import {
    APPEARANCE_META,
    assertAppearances,
    assertContrastProfile,
    assertSupportedVariant,
    buildAppearanceDocument,
    slugifyThemeName
} from '../shared/theme-pipeline.js';

/**
 * Create the ImportTheme use case.
 *
 * @param {{
 *   importers: readonly import('../../ports/outbound/theme-importer-port.js').ThemeImporterPort[],
 *   paletteBank: import('../../ports/outbound/palette-bank-port.js').PaletteBankPort,
 *   themeSink: import('../../ports/outbound/theme-sink-port.js').ThemeSinkPort,
 *   catalog?: ReturnType<typeof import('@md3-theme/domain').createTokenCatalog>
 * }} deps
 */
export function createImportThemeUseCase({
    importers,
    paletteBank,
    themeSink,
    catalog = DEFAULT_TOKEN_CATALOG
}) {
    if (!Array.isArray(importers) || importers.length === 0) {
        throw new DomainValidationError('createImportThemeUseCase requires at least one ThemeImporterPort');
    }
    for (const importer of importers) {
        assertThemeImporterPort(importer);
    }
    assertPaletteBankPort(paletteBank);
    assertThemeSinkPort(themeSink);

    /**
     * Select a matching importer, normalize the imported scheme, run domain guards,
     * build ThemeDocuments, and emit them to the ThemeSinkPort.
     *
     * @param {{
     *   rawContent: unknown,
     *   importerId?: string,
     *   options?: {
     *     variant?: string,
     *     contrast?: 'default' | 'high' | 'reduced',
     *     appearances?: readonly ('light' | 'dark' | 'dark-oled')[],
     *     allowContrastWarnings?: boolean,
     *     stemPrefix?: string
     *   } & Record<string, unknown>
     * }} input
     */
    async function execute(input) {
        if (!input || typeof input !== 'object') {
            throw new DomainValidationError('importTheme requires an input object');
        }
        const { rawContent, importerId, options = {} } = input;

        let selectedImporter;
        if (importerId !== undefined) {
            selectedImporter = importers.find((item) => item.id === importerId);
            if (!selectedImporter) {
                throw new DomainValidationError(`unknown theme importer '${importerId}'`);
            }
        } else {
            for (const candidate of importers) {
                if (await candidate.supports(rawContent)) {
                    selectedImporter = candidate;
                    break;
                }
            }
            if (!selectedImporter) {
                throw new DomainValidationError('no registered ThemeImporterPort supports the provided input');
            }
        }

        const imported = await selectedImporter.importTheme(rawContent, options);
        if (!imported || typeof imported !== 'object') {
            throw new DomainValidationError(`importer '${selectedImporter.id}' returned invalid theme data`);
        }
        if (typeof imported.name !== 'string' || imported.name.length === 0) {
            throw new DomainValidationError(`importer '${selectedImporter.id}' must return a non-empty theme name`);
        }
        if (!imported.appearances || typeof imported.appearances !== 'object') {
            throw new DomainValidationError(`importer '${selectedImporter.id}' must return appearances`);
        }

        const scheme = createColorScheme({
            light: imported.appearances.light,
            dark: imported.appearances.dark,
            ...(imported.sourceMeta !== undefined ? { palettes: imported.sourceMeta } : {})
        });

        const variant = options.variant ?? 'TonalSpot';
        assertSupportedVariant(variant);
        const contrast = options.contrast ?? 'default';
        const profile = assertContrastProfile(contrast);
        const targetAppearances = assertAppearances(options.appearances ?? ['light', 'dark']);
        const allowContrastWarnings = Boolean(options.allowContrastWarnings);
        const stemPrefix = options.stemPrefix ? slugifyThemeName(options.stemPrefix) : slugifyThemeName(imported.name);

        const bankData = await paletteBank.getBank();
        const themes = [];
        const allWarnings = [];

        for (const appearance of targetAppearances) {
            const meta = APPEARANCE_META[appearance];
            let schemeAppearance;
            if (appearance === 'dark-oled' && imported.appearances['dark-oled']) {
                const oledScheme = createColorScheme({
                    light: imported.appearances.light,
                    dark: imported.appearances['dark-oled']
                });
                schemeAppearance = oledScheme.forAppearance('dark');
            } else {
                schemeAppearance = scheme.forAppearance(meta.schemeKey);
            }

            const stem = `${stemPrefix}-${appearance}${profile.slug}`;
            const fileName = `${stem}-color-theme.json`;
            const themeName = `${imported.name} ${meta.label}${profile.labelSuffix}`;
            const label = `${stem} (${appearance})`;

            const { document, warnings } = buildAppearanceDocument({
                appearance,
                schemeAppearance,
                variant,
                contrastGroup: profile.group,
                themeName,
                paletteBank: bankData,
                tokenPatches: imported.tokenPatches,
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
            importerId: selectedImporter.id,
            name: imported.name,
            ...(imported.sourceMeta !== undefined ? { sourceMeta: imported.sourceMeta } : {}),
            themes,
            warnings: allWarnings
        };
    }

    return Object.freeze({ execute });
}
