import { InvalidTokenError } from '../errors/domain-errors.js';

const HEX_3 = /^#([0-9a-fA-F]{3})$/;
const HEX_6 = /^#([0-9a-fA-F]{6})$/;
const HEX_8 = /^#([0-9a-fA-F]{8})$/;
const ALPHA_2 = /^[0-9a-fA-F]{2}$/;

/**
 * Assert that a value is a 32-bit integer ARGB color.
 * @param {unknown} argb
 * @param {string} [label]
 * @returns {number}
 */
function assertArgbInt(argb, label = 'color') {
    if (typeof argb !== 'number' || !Number.isInteger(argb)) {
        throw new InvalidTokenError(`Expected integer ARGB value for ${label}, got ${JSON.stringify(argb)}`);
    }
    return argb;
}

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

/**
 * Format an ARGB integer as lowercase `#rrggbb`.
 * @param {number} argb
 * @returns {string}
 */
export function formatHex(argb) {
    assertArgbInt(argb, 'formatHex');
    const r = ((argb >> 16) & 255).toString(16).padStart(2, '0');
    const g = ((argb >> 8) & 255).toString(16).padStart(2, '0');
    const b = (argb & 255).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
}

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
    assertArgbInt(argb, 'relativeLuminance');
    const r = linearizeChannel((argb >> 16) & 255);
    const g = linearizeChannel((argb >> 8) & 255);
    const b = linearizeChannel(argb & 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Compute the WCAG 2.1 contrast ratio between two opaque ARGB colors.
 * @param {number} argb1
 * @param {number} argb2
 * @returns {number}
 */
export function calculateContrastRatio(argb1, argb2) {
    const l1 = relativeLuminance(argb1);
    const l2 = relativeLuminance(argb2);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Alpha-blend a foreground ARGB integer over a background ARGB integer using a 2-digit hex alpha.
 * @param {number} fgInt
 * @param {number} bgInt
 * @param {string} alphaHex 2-digit hex string (e.g. `'66'`, `'99'`)
 * @returns {number}
 */
export function blendInt(fgInt, bgInt, alphaHex) {
    assertArgbInt(fgInt, 'blendInt foreground');
    assertArgbInt(bgInt, 'blendInt background');
    if (typeof alphaHex !== 'string' || !ALPHA_2.test(alphaHex)) {
        throw new InvalidTokenError(`Invalid 2-digit hex alpha '${alphaHex}'`);
    }
    const alpha = parseInt(alphaHex, 16) / 255;
    const fr = (fgInt >> 16) & 255;
    const fg = (fgInt >> 8) & 255;
    const fb = fgInt & 255;
    const br = (bgInt >> 16) & 255;
    const bg = (bgInt >> 8) & 255;
    const bb = bgInt & 255;
    const r = Math.round(fr * alpha + br * (1 - alpha));
    const g = Math.round(fg * alpha + bg * (1 - alpha));
    const b = Math.round(fb * alpha + bb * (1 - alpha));
    return (255 << 24) | (r << 16) | (g << 8) | b;
}

/**
 * Compute Euclidean RGB distance between two ARGB integers.
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
export function rgbDistance(a, b) {
    assertArgbInt(a, 'rgbDistance a');
    assertArgbInt(b, 'rgbDistance b');
    const dr = ((a >> 16) & 255) - ((b >> 16) & 255);
    const dg = ((a >> 8) & 255) - ((b >> 8) & 255);
    const db = (a & 255) - (b & 255);
    return Math.sqrt(dr * dr + dg * dg + db * db);
}
