import { ContrastViolationError, DomainValidationError, InvalidTokenError } from '../errors/domain-errors.js';
import { calculateContrastRatio } from './color-math.js';
import { assertValidPaletteBank, paletteFloors } from './syntax-policy.js';

/**
 * Semantic git-diff + problem colors from fixed MD3 tonal palettes (domain policy).
 *
 * Pure policy: accepts a pre-built `paletteBank` (`{ bank, neutralBank }`)
 * rather than importing Material Color Utilities directly.
 *
 * @typedef {'light' | 'dark'} SemanticAppearance
 * @typedef {'text' | 'muted' | 'wash'} SemanticTier
 * @typedef {{ palette: string, tier: SemanticTier, alpha?: string }} SemanticColorValue
 */

/** Named palette -> HCT hue (`'neutral'` = the grayscale palette). */
export const SEMANTIC_PALETTE_HUES = Object.freeze({
    red: 30,
    amber: 60,
    green: 150,
    blue: 240,
    purple: 300,
    gray: 'neutral'
});

/** Frozen tone per appearance / contrast group / tier. */
export const SEMANTIC_TONES = Object.freeze({
    light: Object.freeze({
        default: Object.freeze({ text: 30, muted: 50, wash: 90 }),
        high: Object.freeze({ text: 30, muted: 40, wash: 90 }),
        reduced: Object.freeze({ text: 30, muted: 50, wash: 90 })
    }),
    dark: Object.freeze({
        default: Object.freeze({ text: 70, muted: 60, wash: 30 }),
        high: Object.freeze({ text: 80, muted: 70, wash: 30 }),
        reduced: Object.freeze({ text: 70, muted: 60, wash: 30 })
    })
});

/** Diff-editor wash IDs (the only consumers of `tier: 'wash'`). */
export const SEMANTIC_DIFF_WASH_IDS = Object.freeze([
    'diffEditor.insertedLineBackground',
    'diffEditor.insertedTextBackground',
    'diffEditor.removedLineBackground',
    'diffEditor.removedTextBackground'
]);

/** Workbench IDs whose role value is a background every semantic color must survive on. */
export const SEMANTIC_BACKGROUND_IDS = Object.freeze([
    'editor.background',
    'sideBar.background',
    'list.activeSelectionBackground',
    'list.inactiveSelectionBackground'
]);

/**
 * Type guard for `{ palette, tier, alpha? }` mapping values.
 * @param {unknown} value
 * @returns {value is SemanticColorValue}
 */
export function isSemanticColorValue(value) {
    return typeof value === 'object' && value !== null && typeof (/** @type {SemanticColorValue} */ (value).palette) === 'string';
}

/**
 * @param {string} palette
 * @param {Record<number, Record<number, number>>} bank
 * @param {Record<number, number>} neutralBank
 * @returns {Record<number, number>}
 */
function tonesForPalette(palette, bank, neutralBank) {
    const hue = SEMANTIC_PALETTE_HUES[palette];
    if (hue === undefined) {
        throw new InvalidTokenError(`unknown semantic palette '${palette}' (expected ${Object.keys(SEMANTIC_PALETTE_HUES).join('|')})`);
    }
    if (hue === 'neutral') return neutralBank;
    const tones = bank[hue];
    if (!tones) {
        throw new InvalidTokenError(`semantic palette hue '${hue}' missing from bank`);
    }
    return tones;
}

/**
 * Resolve one `{ palette, tier }` value to an ARGB int at the frozen tone.
 * @param {SemanticColorValue} value
 * @param {SemanticAppearance} appearance
 * @param {'default' | 'high' | 'reduced'} contrastGroup
 * @param {import('./syntax-policy.js').PaletteBank} paletteBank
 * @returns {number}
 */
export function resolveSemanticColor(value, appearance, contrastGroup, paletteBank) {
    const { bank, neutralBank } = assertValidPaletteBank(paletteBank);
    const groupTones = SEMANTIC_TONES[appearance];
    if (!groupTones) {
        throw new DomainValidationError(`unknown appearance '${appearance}' (expected light|dark)`);
    }
    const tonesByTier = groupTones[contrastGroup];
    if (!tonesByTier) {
        throw new DomainValidationError(`unknown contrast group '${contrastGroup}' (expected default|high|reduced)`);
    }
    const tone = tonesByTier[value.tier];
    if (tone === undefined) {
        throw new InvalidTokenError(`unknown semantic tier '${value.tier}' (expected text|muted|wash)`);
    }
    const argb = tonesForPalette(value.palette, bank, neutralBank)[tone];
    if (argb === undefined) {
        throw new InvalidTokenError(`tone ${tone} missing from semantic palette '${value.palette}'`);
    }
    return argb;
}

/**
 * Resolve every semantic value of a mapping `colors` map.
 * @param {SemanticAppearance} appearance
 * @param {'default' | 'high' | 'reduced'} contrastGroup
 * @param {Record<string, unknown>} colors workbench ID -> mapping value
 * @param {import('./syntax-policy.js').PaletteBank} paletteBank
 * @returns {Record<string, number>} workbench ID -> ARGB int (semantic IDs only)
 */
export function resolveSemanticColors(appearance, contrastGroup, colors, paletteBank) {
    assertValidPaletteBank(paletteBank);
    const resolved = {};
    for (const [key, value] of Object.entries(colors)) {
        if (isSemanticColorValue(value)) {
            resolved[key] = resolveSemanticColor(value, appearance, contrastGroup, paletteBank);
        }
    }
    return Object.freeze(resolved);
}

/**
 * Fail closed when a frozen semantic tone does not hold its floor on the
 * real scheme backgrounds, or when a wash-tier entry violates structural rules.
 * @param {SemanticAppearance} appearance
 * @param {Record<string, number>} schemeAppearance one DynamicScheme half (ARGB ints)
 * @param {Record<string, unknown>} colors mapping values (role backgrounds + tiers)
 * @param {Record<string, number>} semanticColors output of {@link resolveSemanticColors}
 * @param {'default' | 'high' | 'reduced'} contrastGroup
 * @param {string} label
 */
export function guardSemanticContrast(appearance, schemeAppearance, colors, semanticColors, contrastGroup, label) {
    const violations = [];
    const floors = paletteFloors(contrastGroup);
    const backgrounds = [];

    for (const id of SEMANTIC_BACKGROUND_IDS) {
        const role = colors[id];
        if (typeof role !== 'string') {
            violations.push(`semantic background '${id}' must be an opaque role string, got ${JSON.stringify(role)}`);
            continue;
        }
        const int = schemeAppearance[role];
        if (int === undefined) {
            violations.push(`semantic background role '${role}' (${id}) missing from generated scheme`);
            continue;
        }
        backgrounds.push([id, int]);
    }

    const tonesByTier = (SEMANTIC_TONES[appearance] ?? {})[contrastGroup] ?? {};
    for (const [key, argb] of Object.entries(semanticColors)) {
        const value = /** @type {SemanticColorValue} */ (colors[key]);
        if (value.tier === 'wash') {
            if (!SEMANTIC_DIFF_WASH_IDS.includes(key)) {
                violations.push(`wash tier on non-diff ID '${key}' (wash is diffEditor.*Background only)`);
                continue;
            }
            const expectPalette = key.startsWith('diffEditor.inserted') ? 'green' : 'red';
            if (value.palette !== expectPalette) {
                violations.push(`wash ${key} must use palette '${expectPalette}', got '${value.palette}'`);
            }
            const expectAlpha = key.endsWith('LineBackground') ? '66' : '99';
            if (value.alpha !== expectAlpha) {
                violations.push(`wash ${key} must carry alpha '${expectAlpha}' (line 66 / text 99), got ${JSON.stringify(value.alpha)}`);
            }
            continue;
        }
        const floor = floors[value.tier];
        const tone = tonesByTier[value.tier];
        for (const [bgId, bgInt] of backgrounds) {
            const ratio = calculateContrastRatio(argb, bgInt);
            if (ratio < floor) {
                violations.push(`semantic ${key} (${value.palette} T${tone}) ratio ${ratio.toFixed(2)} < ${floor} on ${bgId}`);
            }
        }
    }

    if (violations.length > 0) {
        throw new ContrastViolationError(
            `unreadable ${label} semantic palettes:\n  ${violations.join('\n  ')}`,
            violations
        );
    }
}
