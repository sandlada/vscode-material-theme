import { ContrastViolationError, DomainValidationError } from '../../errors/index.js';
import { blendInt, calculateContrastRatio, rgbDistance } from '../color-math/index.js';
import { BLEND_PAIRS } from './blend-pairs.js';
import { MUTED_PAIRS } from './muted-pairs.js';
import { TEXT_PAIRS } from './text-pairs.js';

const DISTINCT_BACKGROUNDS = [
    ['editor.selectionBackground', 'editor.background'],
    ['editor.inactiveSelectionBackground', 'editor.background'],
    ['menu.selectionBackground', 'menu.background']
];

/**
 * Fail closed when any mapped foreground is unreadable on its background.
 * @param {Record<string, number>} schemeAppearance
 * @param {{ colors: Record<string, unknown> }} mapping
 * @param {string} label
 * @param {number} textFloor
 */
export function guardContrast(schemeAppearance, mapping, label, textFloor) {
    const violations = [];
    const intOf = (id) => {
        if (id === 'editor') {
            const role = mapping.colors['editor.background'];
            return typeof role === 'string' ? (schemeAppearance[role] ?? null) : null;
        }
        const value = mapping.colors[id];
        if (typeof value !== 'string') return null;
        return schemeAppearance[value] ?? null;
    };
    for (const [highlight, surface] of DISTINCT_BACKGROUNDS) {
        const selected = intOf(highlight);
        const base = intOf(surface);
        if (selected !== null && base !== null && rgbDistance(selected, base) === 0) {
            throw new DomainValidationError(`${label}: ${highlight} is indistinguishable from ${surface}`);
        }
    }
    const check = (fgInt, bgInt, floor, tier, what) => {
        if (fgInt === null || bgInt === null) return;
        const ratio = calculateContrastRatio(fgInt, bgInt);
        if (ratio < floor) violations.push(`${tier} ${what} ratio ${ratio.toFixed(2)} < ${floor}`);
    };

    for (const [fg, bg] of TEXT_PAIRS) check(intOf(fg), intOf(bg), textFloor, 'text', `${fg} on ${bg}`);
    for (const [fg, bg] of MUTED_PAIRS) check(intOf(fg), intOf(bg), 3.0, 'muted', `${fg} on ${bg}`);
    for (const [fg, wash, bg] of BLEND_PAIRS) {
        const washValue = mapping.colors[wash];
        if (!washValue || typeof washValue === 'string') continue;
        const w = /** @type {{ role?: string, alpha?: string }} */ (washValue);
        if (typeof w.role !== 'string' || typeof w.alpha !== 'string') continue;
        const washInt = schemeAppearance[w.role];
        const bgInt = intOf(bg);
        if (washInt === undefined || bgInt === null) continue;
        check(intOf(fg), blendInt(washInt, bgInt, w.alpha), 3.0, 'blend', `${fg} on ${wash} over ${bg}`);
    }

    if (violations.length > 0) {
        throw new ContrastViolationError(
            `unreadable ${label} mapping:\n  ${violations.join('\n  ')}`,
            violations
        );
    }
}
