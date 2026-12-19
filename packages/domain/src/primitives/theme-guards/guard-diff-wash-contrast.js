import { ContrastViolationError, DomainValidationError } from '../../errors/index.js';
import { DEFAULT_TOKEN_CATALOG } from '../../entities/default-token-catalog.js';
import { blendInt, calculateContrastRatio, rgbDistance } from '../color-math/index.js';
import { SEMANTIC_DIFF_WASH_IDS } from '../semantic-policy/index.js';
import { SYNTAX_TIER_BY_RULE } from '../syntax-policy/index.js';

/**
 * Fail closed when fixed red/green diff washes hide text or collapse to indistinguishable colors.
 * @param {{
 *   schemeAppearance?: Record<string, number>,
 *   mapping: { colors: Record<string, unknown> },
 *   semanticInts: Record<string, number>,
 *   editorBg: number,
 *   editorFgInt: number,
 *   syntax: { tokenColors: Record<string, number> },
 *   contrastGroup: 'default' | 'reduced' | 'high',
 *   label: string,
 *   tokenRules?: readonly { key: string, tier?: string }[]
 * }} params
 */
export function guardDiffWashContrast({
    schemeAppearance,
    mapping,
    semanticInts,
    editorBg,
    editorFgInt,
    syntax,
    contrastGroup,
    label,
    tokenRules = DEFAULT_TOKEN_CATALOG.tokenRules
}) {
    const textFloor = contrastGroup === 'reduced' ? 3.0 : 4.5;
    const violations = [];
    const blends = {};

    for (const id of SEMANTIC_DIFF_WASH_IDS) {
        const value = mapping.colors[id];
        const washArgb = semanticInts[id];
        if (typeof value !== 'object' || value === null || /** @type {{ tier?: unknown }} */ (value).tier !== 'wash' || typeof washArgb !== 'number') {
            throw new DomainValidationError(`diff wash '${id}' must be { palette, tier: 'wash', alpha }, got ${JSON.stringify(value)}`);
        }
        const alpha = /** @type {{ alpha: string }} */ (value).alpha;
        const blended = blendInt(washArgb, editorBg, alpha);
        blends[id] = blended;
        const fgRatio = calculateContrastRatio(editorFgInt, blended);
        if (fgRatio < textFloor) {
            violations.push(`diff wash ${id} (blend) editor.foreground ratio ${fgRatio.toFixed(2)} < ${textFloor}`);
        }
        for (const rule of tokenRules) {
            const argb = syntax.tokenColors[rule.key];
            if (argb === undefined) {
                violations.push(`diff wash ${id} syntax missing rule ${rule.key}`);
                continue;
            }
            const tier = rule.tier ?? SYNTAX_TIER_BY_RULE[rule.key];
            const floor = tier === 'muted' ? 3.0 : textFloor;
            const ratio = calculateContrastRatio(argb, blended);
            if (ratio < floor) {
                violations.push(`diff wash ${id} (blend) syntax ${rule.key} ratio ${ratio.toFixed(2)} < ${floor}`);
                break;
            }
        }
    }

    for (const [a, b] of [
        ['diffEditor.insertedLineBackground', 'diffEditor.removedLineBackground'],
        ['diffEditor.insertedTextBackground', 'diffEditor.removedTextBackground']
    ]) {
        if (blends[a] !== undefined && blends[b] !== undefined) {
            const distance = rgbDistance(blends[a], blends[b]);
            if (distance < 40) {
                violations.push(`diff wash ${a} vs ${b} distance ${distance.toFixed(0)} < 40 (inserted vs removed indistinguishable)`);
            }
        }
    }

    void schemeAppearance;
    if (violations.length > 0) {
        throw new ContrastViolationError(
            `unreadable ${label} diff washes:\n  ${violations.join('\n  ')}`,
            violations
        );
    }
}
