import { assertValidPaletteBank } from '../syntax-policy/index.js';
import { isSemanticColorValue } from './is-semantic-color-value.js';
import { resolveSemanticColor } from './resolve-semantic-color.js';

/**
 * Resolve every semantic value of a mapping `colors` map.
 * @param {'light' | 'dark'} appearance
 * @param {'default' | 'high' | 'reduced'} contrastGroup
 * @param {Record<string, unknown>} colors
 * @param {{ bank: Record<number, Record<number, number>>, neutralBank: Record<number, number> }} paletteBank
 * @returns {Record<string, number>}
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
