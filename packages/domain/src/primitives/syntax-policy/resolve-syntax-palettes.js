import { ContrastViolationError, DomainValidationError, InvalidTokenError, SchemaDriftError } from '../../errors/index.js';
import { DEFAULT_TOKEN_CATALOG } from '../../entities/default-token-catalog.js';
import { calculateContrastRatio } from '../color-math/index.js';
import { assertValidPaletteBank } from './assert-valid-palette-bank.js';
import { paletteFloors } from './palette-floors.js';
import { SYNTAX_HUE_BY_RULE } from './syntax-hue-by-rule.js';
import { SYNTAX_SEMANTIC_SOURCE } from './syntax-semantic-source.js';
import { SYNTAX_START_TONE } from './syntax-start-tone.js';
import { SYNTAX_TIER_BY_RULE } from './syntax-tier-by-rule.js';

/**
 * Resolve one rule to an ARGB int with an adaptive tone walk.
 * @param {number | 'neutral'} hue
 * @param {'text' | 'muted'} tier
 * @param {'light' | 'dark'} appearance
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
 * @param {'light' | 'dark'} appearance
 * @param {'default' | 'reduced' | 'high'} contrastGroup
 * @param {readonly number[]} backgrounds
 * @param {{ bank: Record<number, Record<number, number>>, neutralBank: Record<number, number> }} paletteBank
 * @param {import('../../entities/token-catalog.js').TokenCatalog} [catalog]
 * @param {(warning: string) => void} [warn]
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
