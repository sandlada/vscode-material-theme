import { ContrastViolationError, DomainValidationError } from '../../errors/index.js';
import { DEFAULT_TOKEN_CATALOG } from '../../entities/default-token-catalog.js';
import { calculateContrastRatio } from '../color-math/index.js';
import { SYNTAX_TIER_BY_RULE } from '../syntax-policy/index.js';

/**
 * Fail closed when any palette syntax color is unreadable on the editor
 * surface or inside the opaque selection steps.
 * @param {Record<string, number>} tokenColors
 * @param {Record<string, number>} tokenTones
 * @param {number} editorBg
 * @param {readonly number[]} selectionBgs
 * @param {'default' | 'reduced' | 'high'} contrastGroup
 * @param {string} label
 * @param {readonly { key: string, tier?: string }[]} [tokenRules]
 */
export function guardSyntaxContrast(
    tokenColors,
    tokenTones,
    editorBg,
    selectionBgs,
    contrastGroup,
    label,
    tokenRules = DEFAULT_TOKEN_CATALOG.tokenRules
) {
    const textFloor = contrastGroup === 'reduced' ? 3.0 : 4.5;
    const violations = [];
    for (const rule of tokenRules) {
        const argb = tokenColors[rule.key];
        if (argb === undefined) {
            throw new DomainValidationError(`syntax missing rule ${rule.key}`);
        }
        const tier = rule.tier ?? SYNTAX_TIER_BY_RULE[rule.key];
        const floor = tier === 'muted' ? 3.0 : textFloor;
        const worst = Math.min(...[editorBg, ...selectionBgs].map((bg) => calculateContrastRatio(argb, bg)));
        if (worst < floor) {
            violations.push(`syntax ${rule.key} (${tokenTones[rule.key] === undefined ? 'resolved color' : 'T' + tokenTones[rule.key]}) ratio ${worst.toFixed(2)} < ${floor}`);
        }
    }
    if (violations.length > 0) {
        throw new ContrastViolationError(
            `unreadable ${label} syntax:\n  ${violations.join('\n  ')}`,
            violations
        );
    }
}
