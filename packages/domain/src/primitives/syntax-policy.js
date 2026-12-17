import { ContrastViolationError, DomainValidationError, InvalidTokenError, SchemaDriftError } from '../errors/domain-errors.js';
import { DEFAULT_TOKEN_CATALOG } from '../entities/token-catalog.js';
import { calculateContrastRatio } from './color-math.js';

/**
 * VSCode syntax colors from MD3 tonal palettes (domain policy, v1).
 *
 * Pure policy: accepts a pre-built `paletteBank` (`{ bank, neutralBank }`)
 * rather than importing Material Color Utilities directly.
 *
 * @typedef {'light' | 'dark'} SyntaxAppearance
 * @typedef {'default' | 'reduced' | 'high'} SyntaxContrastGroup
 * @typedef {{ bank: Record<number, Record<number, number>>, neutralBank: Record<number, number> }} PaletteBank
 */

/** 12 palette hues (HCT hue numbers). */
export const PALETTE_HUES = Object.freeze([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]);

/** 11 tones per palette (HCT tone numbers). */
export const PALETTE_TONES = Object.freeze([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);

/** Fixed chroma for the 12 chromatic palettes. */
export const PALETTE_CHROMA = 75;

/** Bank constants, re-exported under the v1 syntax names. */
export { PALETTE_CHROMA as SYNTAX_CHROMA, PALETTE_HUES as SYNTAX_HUES, PALETTE_TONES as SYNTAX_TONES };

/**
 * Text floor per contrast group (reduced is a soft aesthetic by design).
 * Muted floor is always 3.0.
 * @param {SyntaxContrastGroup} contrastGroup
 * @returns {{ readonly text: number, readonly muted: number }}
 */
export function paletteFloors(contrastGroup) {
    if (contrastGroup === 'reduced') return Object.freeze({ text: 3.0, muted: 3.0 });
    if (contrastGroup === 'default' || contrastGroup === 'high') return Object.freeze({ text: 4.5, muted: 3.0 });
    throw new DomainValidationError(`unknown contrast group '${contrastGroup}' (expected default|reduced|high)`);
}

/**
 * Validate a pre-built palette bank object.
 * @param {unknown} paletteBank
 * @returns {PaletteBank}
 */
export function assertValidPaletteBank(paletteBank) {
    if (!paletteBank || typeof paletteBank !== 'object' || typeof paletteBank.bank !== 'object' || typeof paletteBank.neutralBank !== 'object') {
        throw new DomainValidationError('paletteBank must be an object with { bank, neutralBank }');
    }
    return /** @type {PaletteBank} */ (paletteBank);
}

/** Token rule -> palette hue, or `'neutral'` for the grayscale palette. */
export const SYNTAX_HUE_BY_RULE = Object.freeze({
    comment: 'neutral',
    string: 150,
    value: 150,
    stringRegexp: 330,
    number: 30,
    constant: 60,
    keyword: 270,
    keywordControl: 240,
    operator: 'neutral',
    function: 120,
    type: 180,
    variable: 210,
    property: 90,
    tag: 300,
    interpolation: 300,
    markupHeading: 270,
    markupBold: 270,
    markupItalic: 270,
    markupInserted: 150,
    markupDeleted: 30,
    markupChanged: 210,
    markdownRaw: 150,
    markdownQuote: 'neutral',
    link: 240,
    diffHeader: 210,
    invalid: 30
});

/** Token rule -> contrast tier (`muted` = 3.0 floor, else text floor). */
export const SYNTAX_TIER_BY_RULE = Object.freeze({
    comment: 'muted',
    markdownQuote: 'muted',
    string: 'text',
    value: 'text',
    stringRegexp: 'text',
    number: 'text',
    constant: 'text',
    keyword: 'text',
    keywordControl: 'text',
    operator: 'text',
    function: 'text',
    type: 'text',
    variable: 'text',
    property: 'text',
    tag: 'text',
    interpolation: 'text',
    markupHeading: 'text',
    markupBold: 'text',
    markupItalic: 'text',
    markupInserted: 'text',
    markupDeleted: 'text',
    markupChanged: 'text',
    markdownRaw: 'text',
    link: 'text',
    diffHeader: 'text',
    invalid: 'text'
});

/** Adaptive tone walk start points per appearance and tier. */
export const SYNTAX_START_TONE = Object.freeze({
    light: Object.freeze({ text: 40, muted: 50 }),
    dark: Object.freeze({ text: 80, muted: 70 })
});

/** Semantic token -> TextMate rule it tracks (same hue + tone). */
export const SYNTAX_SEMANTIC_SOURCE = Object.freeze({
    newOperator: 'keywordControl',
    stringLiteral: 'string',
    customLiteral: 'function',
    numberLiteral: 'number'
});

/**
 * Resolve one rule to an ARGB int with an adaptive tone walk.
 * Light walks toward 0 (darker), dark walks toward 100 (lighter).
 * @param {number | 'neutral'} hue
 * @param {'text' | 'muted'} tier
 * @param {SyntaxAppearance} appearance
 * @param {{ readonly text: number, readonly muted: number }} floors
 * @param {readonly number[]} backgrounds
 * @param {Record<number, Record<number, number>>} bank
 * @param {Record<number, number>} neutralBank
 * @param {string} rule
 * @param {(warning: string) => void} [warn]
 * @returns {{ argb: number, tone: number }}
 */
function resolveOne(hue, tier, appearance, floors, backgrounds, bank, neutralBank, rule, warn) {
    if (appearance !== 'light' && appearance !== 'dark') {
        throw new DomainValidationError(`unknown appearance '${appearance}' (expected light|dark)`);
    }
    const floor = floors[tier];
    const tonesFor = hue === 'neutral' ? neutralBank : bank[hue];
    if (!tonesFor) {
        throw new InvalidTokenError(`unknown palette hue '${hue}' for rule '${rule}'`);
    }
    let tone = SYNTAX_START_TONE[appearance][tier];
    if (tone === undefined) {
        throw new InvalidTokenError(`unknown tier '${tier}' for rule '${rule}'`);
    }
    for (;;) {
        const argb = tonesFor[tone];
        if (argb === undefined) {
            throw new InvalidTokenError(`tone ${tone} missing from palette hue '${hue}'`);
        }
        const worst = Math.min(...backgrounds.map((bg) => calculateContrastRatio(argb, bg)));
        if (worst >= floor) return { argb, tone };
        if (appearance === 'light') {
            if (tone === 0) break;
            tone -= 10;
        } else {
            if (tone === 100) break;
            tone += 10;
        }
    }
    const ratios = backgrounds.map((bg) => {
        const edge = appearance === 'light' ? tonesFor[0] : tonesFor[100];
        return calculateContrastRatio(edge, bg).toFixed(2);
    });
    const message = `palette tone unreachable for rule '${rule}' (hue ${hue}, ${appearance}, floor ${floor}, bg ratios ${ratios.join('/')})`;
    if (!warn) throw new ContrastViolationError(message);
    warn(message);
    return { argb: tonesFor[tone], tone };
}

/**
 * Resolve every TextMate rule + semantic token to ARGB ints.
 * @param {SyntaxAppearance} appearance
 * @param {SyntaxContrastGroup} contrastGroup
 * @param {readonly number[]} backgrounds ARGB ints the syntax must survive on:
 *   `[editorBg, selectionBg, inactiveSelectionBg]`
 * @param {PaletteBank} paletteBank
 * @param {import('../entities/token-catalog.js').TokenCatalog} [catalog]
 * @param {(warning: string) => void} [warn]
 * @returns {{ readonly tokenColors: Record<string, number>, readonly tokenTones: Record<string, number>, readonly semanticColors: Record<string, number> }}
 */
export function resolveSyntaxPalettes(appearance, contrastGroup, backgrounds, paletteBank, catalog = DEFAULT_TOKEN_CATALOG, warn) {
    if (!Array.isArray(backgrounds) || backgrounds.length === 0) {
        throw new DomainValidationError('resolveSyntaxPalettes requires a non-empty backgrounds array');
    }
    const { bank, neutralBank } = assertValidPaletteBank(paletteBank);
    const floors = paletteFloors(contrastGroup);

    const missing = catalog.tokenRuleKeys.filter((k) => !(k in SYNTAX_HUE_BY_RULE));
    const extra = Object.keys(SYNTAX_HUE_BY_RULE).filter((k) => !catalog.isTokenRule(k));
    if (missing.length > 0 || extra.length > 0) {
        throw new SchemaDriftError(
            `syntax palette drift (rules missing: ${missing.join(',') || 'none'}; extra: ${extra.join(',') || 'none'})`
        );
    }

    const tokenColors = {};
    const tokenTones = {};
    for (const rule of catalog.tokenRuleKeys) {
        const hue = SYNTAX_HUE_BY_RULE[rule];
        const tier = SYNTAX_TIER_BY_RULE[rule];
        if (tier !== 'text' && tier !== 'muted') {
            throw new InvalidTokenError(`unknown tier '${tier}' for rule '${rule}'`);
        }
        const { argb, tone } = resolveOne(hue, tier, appearance, floors, backgrounds, bank, neutralBank, rule, warn);
        tokenColors[rule] = argb;
        tokenTones[rule] = tone;
    }

    const semanticColors = {};
    for (const key of catalog.semanticKeys) {
        const source = SYNTAX_SEMANTIC_SOURCE[key];
        if (!source || !(source in tokenColors)) {
            throw new InvalidTokenError(`unknown semantic source '${source}' for '${key}'`);
        }
        semanticColors[key] = tokenColors[source];
    }

    return Object.freeze({
        tokenColors: Object.freeze(tokenColors),
        tokenTones: Object.freeze(tokenTones),
        semanticColors: Object.freeze(semanticColors)
    });
}
