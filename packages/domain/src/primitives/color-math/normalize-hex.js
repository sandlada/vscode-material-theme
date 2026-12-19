import { InvalidTokenError } from '../../errors/index.js';

const HEX_3 = /^#([0-9a-fA-F]{3})$/;
const HEX_6 = /^#([0-9a-fA-F]{6})$/;
const HEX_8 = /^#([0-9a-fA-F]{8})$/;

/**
 * Normalize a hex color string (`#rgb`, `#rrggbb`, or `#rrggbbaa`) to lowercase `#rrggbb` or `#rrggbbaa`.
 * @param {string} hex
 * @returns {string}
 */
export function normalizeHex(hex) {
    if (typeof hex !== 'string') {
        throw new InvalidTokenError(`Expected hex color string, got ${typeof hex}`);
    }
    const trimmed = hex.trim();
    const match3 = HEX_3.exec(trimmed);
    if (match3) {
        const [r, g, b] = match3[1].toLowerCase();
        return `#${r}${r}${g}${g}${b}${b}`;
    }
    if (HEX_6.test(trimmed) || HEX_8.test(trimmed)) {
        return trimmed.toLowerCase();
    }
    throw new InvalidTokenError(`Invalid hex color '${hex}' (expected #rgb, #rrggbb, or #rrggbbaa)`);
}
