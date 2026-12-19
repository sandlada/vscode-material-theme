import { ContrastViolationError, DomainValidationError } from '../../errors/index.js';
import { calculateContrastRatio } from '../color-math/index.js';
import { paletteFloors } from '../syntax-policy/index.js';
import { SEMANTIC_BACKGROUND_IDS } from './semantic-background-ids.js';
import { SEMANTIC_DIFF_WASH_IDS } from './semantic-diff-wash-ids.js';
import { SEMANTIC_TONES } from './semantic-tones.js';

/**
 * Fail closed when a frozen semantic tone does not hold its floor on the
 * real scheme backgrounds, or when a wash-tier entry violates structural rules.
 * @param {'light' | 'dark'} appearance
 * @param {Record<string, number>} schemeAppearance
 * @param {Record<string, unknown>} colors
 * @param {Record<string, number>} semanticColors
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
            throw new DomainValidationError(`semantic background '${id}' must be an opaque role string, got ${JSON.stringify(role)}`);
        }
        const int = schemeAppearance[role];
        if (int === undefined) {
            throw new DomainValidationError(`semantic background role '${role}' (${id}) missing from generated scheme`);
        }
        backgrounds.push([id, int]);
    }

    const tonesByTier = (SEMANTIC_TONES[appearance] ?? {})[contrastGroup] ?? {};
    for (const [key, argb] of Object.entries(semanticColors)) {
        const value = /** @type {{ palette: string, tier: 'text' | 'muted' | 'wash', alpha?: string }} */ (colors[key]);
        if (value.tier === 'wash') {
            if (!SEMANTIC_DIFF_WASH_IDS.includes(key)) {
                throw new DomainValidationError(`wash tier on non-diff ID '${key}' (wash is diffEditor.*Background only)`);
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
