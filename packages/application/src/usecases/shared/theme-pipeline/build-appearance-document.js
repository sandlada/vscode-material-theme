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
    resolveSemanticColors,
    resolveSyntaxPalettes,
    resolveVscodeMapping,
    SYNTAX_SEMANTIC_SOURCE,
    SYNTAX_TIER_BY_RULE
} from '@md3-theme/domain';
import { APPEARANCE_META } from './appearance-meta.js';
import { CONTRAST_PROFILES } from './contrast-profiles.js';
import { validatePatches } from './validate-patches.js';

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
 *   paletteBank: import('../../../ports/outbound/palette-bank-port.js').PaletteBankData,
 *   tokenPatches?: import('../../../ports/outbound/theme-importer-port.js').ThemeTokenPatches,
 *   roleOverrides?: import('../../../ports/outbound/theme-importer-port.js').ThemeTokenPatches,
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
