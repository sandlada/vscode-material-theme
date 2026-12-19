import { normalizeHex } from './normalize-hex.js';

/**
 * Convert a hex color string (`#rgb`, `#rrggbb`, or `#rrggbbaa`) to an ARGB 32-bit integer.
 * @param {string} hex
 * @returns {number}
 */
export function argbFromHex(hex) {
    const normalized = normalizeHex(hex);
    const r = parseInt(normalized.slice(1, 3), 16);
    const g = parseInt(normalized.slice(3, 5), 16);
    const b = parseInt(normalized.slice(5, 7), 16);
    const a = normalized.length === 9 ? parseInt(normalized.slice(7, 9), 16) : 255;
    return (a << 24) | (r << 16) | (g << 8) | b;
}
