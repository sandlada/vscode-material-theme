import {
    validateRoleMap,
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
} from '../shared/theme-pipeline/index.js';

/**
 * @typedef {import('../../ports/outbound/theme-importer-port.js').ImportAppearance} ImportAppearance
 * @typedef {{ rawContent: unknown, importerId?: string }} ImportSource
 * @typedef {ImportSource & { options?: {
 *   variant?: string,
 *   contrast?: 'default' | 'high' | 'reduced',
 *   appearances?: readonly ImportAppearance[],
 *   activeAppearance?: ImportAppearance,
 *   singleAppearance?: ImportAppearance,
 *   roleOverrides?: import('../../ports/outbound/theme-importer-port.js').ThemeTokenPatches,
 *   allowContrastWarnings?: boolean,
 *   shouldApply?: () => boolean,
 *   stemPrefix?: string
 * } & Record<string, unknown> }} ImportRequest
 */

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

    /** @param {ImportSource} input */
    async function selectImporter(input) {
        if (!input || typeof input !== 'object') {
            throw new DomainValidationError('importTheme requires an input object');
        }
        const { rawContent, importerId } = input;
        if (importerId !== undefined) {
            const selected = importers.find((item) => item.id === importerId);
            if (selected) return selected;
            throw new DomainValidationError(`unknown theme importer '${importerId}'`);
        }
        for (const candidate of importers) {
            if (await candidate.supports(rawContent)) return candidate;
        }
        throw new DomainValidationError('no registered ThemeImporterPort supports the provided input');
    }

    /** @param {ImportSource} input */
    async function inspect(input) {
        const importer = await selectImporter(input);
        return importer.inspect?.(input.rawContent);
    }

    /** @param {ImportRequest} input */
    async function validate(input) {
        const selectedImporter = await selectImporter(input);
        const { rawContent, options = {} } = input;
        if (!options || typeof options !== 'object' || Array.isArray(options)) {
            throw new DomainValidationError('importTheme options must be an object');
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

        const { variant = 'TonalSpot', contrast = 'default', appearances } = options;
        assertSupportedVariant(variant);
        const profile = assertContrastProfile(contrast);
        /** @type {readonly ImportAppearance[]} */
        const standardModes = ['light', 'dark'];
        /** @type {readonly ImportAppearance[]} */
        const knownModes = [...standardModes, 'dark-oled'];
        const availableModes = knownModes.filter((mode) => Object.hasOwn(imported.appearances, mode));
        const requiredModes = selectedImporter.inspect ? availableModes : [...standardModes, ...availableModes.filter((mode) => mode === 'dark-oled')];
        const roleMaps = Object.fromEntries(requiredModes.map((mode) => [mode, validateRoleMap(imported.appearances[mode], mode)]));
        const targetAppearances = assertAppearances(appearances === undefined
            ? (selectedImporter.inspect ? availableModes : standardModes)
            : appearances);
        for (const mode of targetAppearances) {
            if (!Object.hasOwn(roleMaps, mode)) throw new DomainValidationError(`Imported theme has no ${mode} appearance`);
        }
        const allowContrastWarnings = options.allowContrastWarnings === undefined ? false : options.allowContrastWarnings;
        const stemPrefix = options.stemPrefix ? slugifyThemeName(options.stemPrefix) : slugifyThemeName(imported.name);

        const { shouldApply } = options;
        if (shouldApply !== undefined && typeof shouldApply !== 'function') {
            throw new DomainValidationError('shouldApply must be a function');
        }
        const bankData = await paletteBank.getBank();
        const themes = [];
        const allWarnings = [];

        for (const appearance of targetAppearances) {
            const meta = APPEARANCE_META[appearance];
            const schemeAppearance = roleMaps[appearance];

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
                roleOverrides: options.roleOverrides,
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

    /** @param {ImportRequest} input */
    async function execute(input) {
        const result = await validate(input);
        const shouldApply = input.options?.shouldApply;
        const activeAppearance = input.options?.activeAppearance;
        if (activeAppearance !== undefined) {
            if (!result.themes.some((theme) => theme.appearance === activeAppearance)) {
                throw new DomainValidationError(`Imported theme has no '${activeAppearance}' appearance to apply`);
            }
            if (typeof themeSink.writeThemeSet === 'function') {
                if (shouldApply && !shouldApply()) throw new DomainValidationError('Theme application was superseded');
                const saved = await themeSink.writeThemeSet(result.themes, activeAppearance, shouldApply);
                return { ...result, savedDirectory: saved.directory };
            }
            const active = result.themes.find((theme) => theme.appearance === activeAppearance);
            if (shouldApply && !shouldApply()) throw new DomainValidationError('Theme application was superseded');
            await themeSink.writeTheme(active, shouldApply);
            return result;
        }
        for (const theme of result.themes) {
            if (shouldApply && !shouldApply()) throw new DomainValidationError('Theme application was superseded');
            await themeSink.writeTheme(theme, shouldApply);
        }
        return result;
    }

    return Object.freeze({ execute, inspect, validate });
}
