import { DomainValidationError, InvalidTokenError } from '../../errors/index.js';
import { assertValidPaletteBank } from '../syntax-policy/index.js';
import { SEMANTIC_PALETTE_HUES } from './semantic-palette-hues.js';
import { SEMANTIC_TONES } from './semantic-tones.js';

/**
 * Resolve one `{ palette, tier }` value to an ARGB int at the frozen tone.
 * @param {{ palette: string, tier: 'text' | 'muted' | 'wash', alpha?: string }} value
 * @param {'light' | 'dark'} appearance
 * @param {'default' | 'high' | 'reduced'} contrastGroup
 * @param {{ bank: Record<number, Record<number, number>>, neutralBank: Record<number, number> }} paletteBank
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
    const hue = SEMANTIC_PALETTE_HUES[value.palette];
    if (hue === undefined) {
        throw new InvalidTokenError(`unknown semantic palette '${value.palette}' (expected ${Object.keys(SEMANTIC_PALETTE_HUES).join('|')})`);
    }
    const tones = hue === 'neutral' ? neutralBank : bank[hue];
    if (!tones) {
        throw new InvalidTokenError(`semantic palette hue '${hue}' missing from bank`);
    }
    const argb = tones[tone];
    if (argb === undefined) {
        throw new InvalidTokenError(`tone ${tone} missing from semantic palette '${value.palette}'`);
    }
    return argb;
}
