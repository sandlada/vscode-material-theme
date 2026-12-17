import {
    argbFromHex,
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
    InvalidTokenError,
    normalizeHex,
    SYNTAX_TIER_BY_RULE,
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

/** @param {string} variant @returns {readonly number[]} */
export function matrixHuesFor(variant) {
    return variant === 'Monochrome' ? [0] : MATRIX_HUES;
}

const matrixStems = new Set();
for (const variant of SUPPORTED_VARIANTS) {
    for (const hue of matrixHuesFor(variant)) {
        for (const appearance of Object.keys(APPEARANCE_META)) {
            for (const { slug } of Object.values(CONTRAST_PROFILES)) {
                matrixStems.add(`md3-${VARIANT_SLUGS[variant]}-${hue}-${appearance}${slug}`);
            }
        }
    }
}

/** @param {string} stem @returns {boolean} */
export function isMatrixThemeStem(stem) {
    return matrixStems.has(stem);
}

/**
 * Validate and return variant metadata.
 * @param {string} variant
 * @returns {string}
 */
export function assertSupportedVariant(variant) {
    if (typeof variant !== 'string' || !Object.hasOwn(VARIANT_SLUGS, variant)) {
        throw new DomainValidationError(
            `unknown variant '${variant}' (expected ${SUPPORTED_VARIANTS.join('|')})`
        );
    }
    return VARIANT_SLUGS[variant];
}

/**
 * Validate and return contrast profile.
 * @param {string} [contrast]
 * @returns {{level: number, slug: string, labelSuffix: string, group: string, textFloor: number}}
 */
export function assertContrastProfile(contrast = 'default') {
    if (typeof contrast !== 'string' || !Object.hasOwn(CONTRAST_PROFILES, contrast)) {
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
        if (typeof item !== 'string' || !Object.hasOwn(APPEARANCE_META, item)) {
            throw new DomainValidationError(
                `unknown appearance '${item}' (expected ${Object.keys(APPEARANCE_META).join('|')})`
            );
        }
    }
    if (new Set(appearances).size !== appearances.length) throw new DomainValidationError('Duplicate appearances');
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
 * @param {unknown} raw
 * @returns {{ name: string, slug: string }}
 */
export function normalizeGeneratedThemeName(raw) {
    if (typeof raw !== 'string' || /[\p{Cc}\p{Cf}]/u.test(raw)) {
        throw new DomainValidationError('Enter a theme name without control characters');
    }
    const name = raw.trim();
    const slug = name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
    if (!/[\p{L}\p{N}]/u.test(slug) || name.length > 48 || slug.length > 48) {
        throw new DomainValidationError('Enter a theme name with a letter or number, up to 48 characters');
    }
    return { name, slug };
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
 * @param {unknown} value
 * @param {string} label
 * @returns {Record<string, unknown>}
 */
function assertRecord(value, label) {
    if (!value || typeof value !== 'object' || ![null, Object.prototype].includes(Object.getPrototypeOf(value))) {
        throw new DomainValidationError(label + ' must be an object');
    }
    return /** @type {Record<string, unknown>} */ (value);
}

/**
 * @param {unknown} patches
 * @param {typeof DEFAULT_TOKEN_CATALOG} catalog
 * @param {string} label
 * @returns {Record<string, Record<string, unknown>>}
 */
function validatePatches(patches, catalog, label) {
    if (patches === undefined) return {};
    const validators = {
        colors: catalog.isColorKey,
        tokenColors: catalog.isTokenRule,
        semanticColors: catalog.isSemanticKey
    };
    const result = {};
    for (const [name, section] of Object.entries(assertRecord(patches, label))) {
        if (!Object.hasOwn(validators, name)) throw new InvalidTokenError(label + ': unknown section ' + name);
        const values = assertRecord(section, label + '.' + name);
        for (const key of Object.keys(values)) {
            if (!validators[name](key)) throw new InvalidTokenError(label + ': unknown ' + name + ' key ' + key);
        }
        if (Object.keys(values).length) result[name] = values;
    }
    return result;
}

/**
 * @param {unknown} raw
 * @returns {import('../../ports/outbound/theme-importer-port.js').ThemeTokenPatches | undefined}
 */
export function normalizeRoleOverrides(raw) {
    const sections = validatePatches(raw, DEFAULT_TOKEN_CATALOG, 'md3Theme.roleOverrides');
    return Object.keys(sections).length ? sections : undefined;
}

/**
 * @param {Record<string, unknown>} values
 * @param {Record<string, number>} scheme
 * @param {boolean} allowRoles
 * @returns {Record<string, number>}
 */
function resolveSyntaxPatches(values = {}, scheme, allowRoles) {
    return Object.fromEntries(Object.entries(values).map(([key, value]) => {
        if (allowRoles && typeof value === 'string' && Object.hasOwn(scheme, value)) return [key, scheme[value]];
        if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) return [key, argbFromHex(value)];
        if (allowRoles && typeof value === 'string' && !value.startsWith('#')) {
            throw new DomainValidationError('Unknown MD3 color role ' + value + ' for ' + key);
        }
        throw new InvalidTokenError('Expected an opaque #RRGGBB value for ' + key);
    }));
}

/**
 * @param {Record<string, unknown>} colors
 * @param {Record<string, import('@md3-theme/domain').VscodeColorValue>} base
 * @param {Record<string, number>} scheme
 */
function validateWorkbenchColors(colors, base, scheme) {
    for (const [key, value] of Object.entries(colors)) {
        const original = base[key];
        if (typeof original === 'object' && 'palette' in original) {
            const candidate = assertRecord(value, key);
            if (candidate.palette !== original.palette || candidate.tier !== original.tier ||
                candidate.alpha !== original.alpha || Object.keys(candidate).some((part) => !['palette', 'tier', 'alpha'].includes(part))) {
                throw new InvalidTokenError('Fixed semantic mapping cannot be changed for ' + key);
            }
            continue;
        }
        if (typeof value === 'string' && typeof original === 'string' && Object.hasOwn(scheme, value)) continue;
        if (typeof original === 'object' && 'alpha' in original) {
            const candidate = assertRecord(value, key);
            if (Object.keys(candidate).length === 2 && typeof candidate.role === 'string' &&
                Object.hasOwn(scheme, candidate.role) && typeof candidate.alpha === 'string' &&
                /^[0-9a-f]{2}$/i.test(candidate.alpha) &&
                (parseInt(original.alpha, 16) === 255 || parseInt(candidate.alpha, 16) < 255)) continue;
        }
        throw new InvalidTokenError('Invalid role, shape or alpha for ' + key);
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
 *   roleOverrides?: import('../../ports/outbound/theme-importer-port.js').ThemeTokenPatches,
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
    roleOverrides,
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

    if (typeof allowContrastWarnings !== 'boolean') throw new DomainValidationError('allowContrastWarnings must be a boolean');
    const patches = validatePatches(tokenPatches, catalog, 'tokenPatches');
    const overrides = validatePatches(roleOverrides, catalog, 'roleOverrides');
    const baseMapping = resolveVscodeMapping(meta.schemeKey, contrastGroup, variant);
    const mapping = { ...baseMapping, colors: { ...baseMapping.colors, ...patches.colors, ...overrides.colors } };
    assertMappingMatchesCatalog(mapping, catalog, label);
    validateWorkbenchColors(mapping.colors, baseMapping.colors, schemeAppearance);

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

    if (appearance === 'dark-oled' && formatHex(editorBg) !== '#000000') {
        throw new DomainValidationError('Dark OLED requires a pitch-black editor background');
    }

    const baseSyntax = resolveSyntaxPalettes(
        meta.schemeKey, contrastGroup, [editorBg, ...selectionBgs], paletteBank, catalog,
        allowContrastWarnings ? (warning) => warnings.push(warning) : undefined
    );
    const tokenColors = {
        ...baseSyntax.tokenColors,
        ...resolveSyntaxPatches(patches.tokenColors, schemeAppearance, false),
        ...resolveSyntaxPatches(overrides.tokenColors, schemeAppearance, true)
    };
    const semanticColors = {
        ...Object.fromEntries(Object.entries(SYNTAX_SEMANTIC_SOURCE).map(([key, rule]) => [key, tokenColors[rule]])),
        ...resolveSyntaxPatches(patches.semanticColors, schemeAppearance, false),
        ...resolveSyntaxPatches(overrides.semanticColors, schemeAppearance, true)
    };
    // Check semantic foregrounds under the same conditions as their TextMate sources.
    const effectiveColors = { ...tokenColors, ...semanticColors };
    const effectiveRules = [
        ...catalog.tokenRules,
        ...catalog.semanticKeys.map((key) => ({ key, tier: SYNTAX_TIER_BY_RULE[SYNTAX_SEMANTIC_SOURCE[key]] }))
    ];

    runContrastGuard(
        () => guardSyntaxContrast(effectiveColors, baseSyntax.tokenTones, editorBg, selectionBgs, contrastGroup, label, effectiveRules),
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
            syntax: { tokenColors: effectiveColors },
            contrastGroup,
            label,
            tokenRules: effectiveRules
        }),
        allowContrastWarnings,
        warnings
    );

    const syntaxHex = {
        tokenColors: Object.fromEntries(Object.entries(tokenColors).map(([key, value]) => [key, formatHex(value)])),
        semanticColors: Object.fromEntries(Object.entries(semanticColors).map(([key, value]) => [key, formatHex(value)]))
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
