import {
    assertMappingMatchesCatalog,
    assertValidPaletteBank,
    buildThemeDocument,
    ContrastViolationError,
    DEFAULT_TOKEN_CATALOG,
    DomainValidationError,
    formatHex,
    guardContrast,
    guardDiffWashContrast,
    guardSemanticContrast,
    guardSliderTranslucency,
    guardSyntaxContrast,
    resolveSemanticColors,
    resolveSyntaxPalettes,
    resolveVscodeMapping,
    SYNTAX_SEMANTIC_SOURCE
} from '@md3-theme/domain';

export const VARIANT_SLUGS = Object.freeze({
    Monochrome: 'monochrome',
    Neutral: 'neutral',
    TonalSpot: 'tonal-spot',
    Vibrant: 'vibrant',
    Expressive: 'expressive',
    Fidelity: 'fidelity',
    Content: 'content',
    Rainbow: 'rainbow',
    FruitSalad: 'fruit-salad'
});

export const SUPPORTED_VARIANTS = Object.freeze(Object.keys(VARIANT_SLUGS));

export const MATRIX_HUES = Object.freeze([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]);

export const CONTRAST_PROFILES = Object.freeze({
    default: Object.freeze({ level: 0, slug: '', labelSuffix: '', group: 'default', textFloor: 4.5 }),
    high: Object.freeze({ level: 1, slug: '-high', labelSuffix: ' High', group: 'high', textFloor: 4.5 }),
    reduced: Object.freeze({ level: -1, slug: '-reduced', labelSuffix: ' Reduced', group: 'reduced', textFloor: 3.0 })
});

export const APPEARANCE_META = Object.freeze({
    light: Object.freeze({ schemeKey: 'light', uiTheme: 'vs', label: 'Light', oled: false }),
    dark: Object.freeze({ schemeKey: 'dark', uiTheme: 'vs-dark', label: 'Dark', oled: false }),
    'dark-oled': Object.freeze({ schemeKey: 'dark', uiTheme: 'vs-dark', label: 'Dark OLED', oled: true })
});

/**
 * Validate and return variant metadata.
 * @param {string} variant
 * @returns {string}
 */
export function assertSupportedVariant(variant) {
    if (typeof variant !== 'string' || !(variant in VARIANT_SLUGS)) {
        throw new DomainValidationError(
            `unknown variant '${variant}' (expected ${SUPPORTED_VARIANTS.join('|')})`
        );
    }
    return VARIANT_SLUGS[variant];
}

/**
 * Validate and return contrast profile.
 * @param {string} [contrast]
 */
export function assertContrastProfile(contrast = 'default') {
    if (typeof contrast !== 'string' || !(contrast in CONTRAST_PROFILES)) {
        throw new DomainValidationError(
            `unknown contrast '${contrast}' (expected ${Object.keys(CONTRAST_PROFILES).join('|')})`
        );
    }
    return CONTRAST_PROFILES[contrast];
}

/**
 * Validate requested appearances list.
 * @param {unknown} appearances
 * @returns {readonly ('light' | 'dark' | 'dark-oled')[]}
 */
export function assertAppearances(appearances) {
    if (!Array.isArray(appearances) || appearances.length === 0) {
        throw new DomainValidationError('appearances must be a non-empty array of light|dark|dark-oled');
    }
    for (const item of appearances) {
        if (typeof item !== 'string' || !(item in APPEARANCE_META)) {
            throw new DomainValidationError(
                `unknown appearance '${item}' (expected ${Object.keys(APPEARANCE_META).join('|')})`
            );
        }
    }
    return /** @type {readonly ('light' | 'dark' | 'dark-oled')[]} */ (appearances);
}

/**
 * Convert a human theme name into a safe lowercase kebab stem.
 * @param {string} name
 * @returns {string}
 */
export function slugifyThemeName(name) {
    const slug = String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return slug.length > 0 ? slug : 'custom-theme';
}

/**
 * Run a contrast guard, either failing closed or recording warnings when allowed.
 * @param {() => void} fn
 * @param {boolean} allowContrastWarnings
 * @param {string[]} warnings
 */
function runContrastGuard(fn, allowContrastWarnings, warnings) {
    try {
        fn();
    } catch (error) {
        if (allowContrastWarnings && error instanceof ContrastViolationError) {
            warnings.push(error.message);
            return;
        }
        throw error;
    }
}

/**
 * Execute the full domain guard + document-build pipeline for one appearance.
 *
 * @param {{
 *   appearance: 'light' | 'dark' | 'dark-oled',
 *   schemeAppearance: Record<string, number>,
 *   variant: string,
 *   contrastGroup: 'default' | 'high' | 'reduced',
 *   themeName: string,
 *   paletteBank: import('../../ports/outbound/palette-bank-port.js').PaletteBankData,
 *   tokenPatches?: import('../../ports/outbound/theme-importer-port.js').ThemeTokenPatches,
 *   allowContrastWarnings?: boolean,
 *   catalog?: ReturnType<typeof import('@md3-theme/domain').createTokenCatalog>,
 *   label: string
 * }} params
 */
export function buildAppearanceDocument({
    appearance,
    schemeAppearance,
    variant,
    contrastGroup,
    themeName,
    paletteBank,
    tokenPatches,
    allowContrastWarnings = false,
    catalog = DEFAULT_TOKEN_CATALOG,
    label
}) {
    const meta = APPEARANCE_META[appearance];
    if (!meta) {
        throw new DomainValidationError(`unknown appearance '${appearance}'`);
    }
    const profile = CONTRAST_PROFILES[contrastGroup];
    if (!profile) {
        throw new DomainValidationError(`unknown contrast group '${contrastGroup}'`);
    }

    assertValidPaletteBank(paletteBank);
    const warnings = [];

    const baseMapping = resolveVscodeMapping(meta.schemeKey, contrastGroup, variant);
    const mapping = tokenPatches?.colors && typeof tokenPatches.colors === 'object'
        ? {
            ...baseMapping,
            colors: {
                ...baseMapping.colors,
                ...tokenPatches.colors
            }
        }
        : baseMapping;

    assertMappingMatchesCatalog(mapping, catalog, label);

    runContrastGuard(
        () => guardContrast(schemeAppearance, mapping, label, profile.textFloor),
        allowContrastWarnings,
        warnings
    );

    guardSliderTranslucency(mapping, label);

    const semanticInts = resolveSemanticColors(meta.schemeKey, contrastGroup, mapping.colors, paletteBank);
    runContrastGuard(
        () => guardSemanticContrast(meta.schemeKey, schemeAppearance, mapping.colors, semanticInts, contrastGroup, label),
        allowContrastWarnings,
        warnings
    );

    const editorRole = mapping.colors['editor.background'];
    const selectionRole = mapping.colors['editor.selectionBackground'];
    const inactiveRole = mapping.colors['editor.inactiveSelectionBackground'];
    if (typeof editorRole !== 'string' || typeof selectionRole !== 'string' || typeof inactiveRole !== 'string') {
        throw new DomainValidationError(`syntax background roles must be opaque strings for ${label}`);
    }

    const editorBg = schemeAppearance[editorRole];
    const selectionBgs = [schemeAppearance[selectionRole], schemeAppearance[inactiveRole]];
    if (typeof editorBg !== 'number' || selectionBgs.some((bg) => typeof bg !== 'number')) {
        throw new DomainValidationError(`syntax background roles missing from scheme for ${label}`);
    }

    const syntax = resolveSyntaxPalettes(meta.schemeKey, contrastGroup, [editorBg, ...selectionBgs], paletteBank);

    runContrastGuard(
        () => guardSyntaxContrast(syntax.tokenColors, syntax.tokenTones, editorBg, selectionBgs, contrastGroup, label, catalog.tokenRules),
        allowContrastWarnings,
        warnings
    );

    const editorFgRole = mapping.colors['editor.foreground'];
    if (typeof editorFgRole !== 'string' || typeof schemeAppearance[editorFgRole] !== 'number') {
        throw new DomainValidationError(`editor foreground must be an opaque role string for ${label}`);
    }

    runContrastGuard(
        () => guardDiffWashContrast({
            schemeAppearance,
            mapping,
            semanticInts,
            editorBg,
            editorFgInt: schemeAppearance[editorFgRole],
            syntax,
            contrastGroup,
            label,
            tokenRules: catalog.tokenRules
        }),
        allowContrastWarnings,
        warnings
    );

    const tokenColorsHex = Object.fromEntries(
        Object.entries(syntax.tokenColors).map(([key, value]) => [key, formatHex(value)])
    );
    const semanticColorsHex = Object.fromEntries(
        Object.entries(syntax.semanticColors).map(([key, value]) => [key, formatHex(value)])
    );

    for (const [semanticKey, ruleKey] of Object.entries(SYNTAX_SEMANTIC_SOURCE)) {
        if (semanticColorsHex[semanticKey] !== tokenColorsHex[ruleKey]) {
            throw new DomainValidationError(
                `${label} semantic '${semanticKey}' diverged from token '${ruleKey}'`
            );
        }
    }

    const syntaxHex = {
        tokenColors: tokenPatches?.tokenColors && typeof tokenPatches.tokenColors === 'object'
            ? { ...tokenColorsHex, ...tokenPatches.tokenColors }
            : tokenColorsHex,
        semanticColors: tokenPatches?.semanticColors && typeof tokenPatches.semanticColors === 'object'
            ? { ...semanticColorsHex, ...tokenPatches.semanticColors }
            : semanticColorsHex
    };

    const document = buildThemeDocument({
        name: themeName,
        schemeAppearance,
        mapping,
        syntaxHex,
        semanticInts,
        catalog
    });

    return { document, warnings };
}
