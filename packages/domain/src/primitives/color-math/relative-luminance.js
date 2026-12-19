import { InvalidTokenError } from '../../errors/index.js';

/**
 * Linearize a single 8-bit sRGB channel per WCAG 2.1.
 * @param {number} channel 0..255
 * @returns {number}
 */
function linearizeChannel(channel) {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

/**
 * Compute WCAG 2.1 relative luminance for an ARGB integer.
 * @param {number} argb
 * @returns {number}
 */
export function relativeLuminance(argb) {
    if (typeof argb !== 'number' || !Number.isInteger(argb)) {
        throw new InvalidTokenError(`Expected integer ARGB value for relativeLuminance, got ${JSON.stringify(argb)}`);
    }
    const r = linearizeChannel((argb >> 16) & 255);
    const g = linearizeChannel((argb >> 8) & 255);
    const b = linearizeChannel(argb & 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
