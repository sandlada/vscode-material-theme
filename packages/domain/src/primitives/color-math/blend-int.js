import { InvalidTokenError } from '../../errors/index.js';

const ALPHA_2 = /^[0-9a-fA-F]{2}$/;

/**
 * Alpha-blend a foreground ARGB integer over a background ARGB integer using a 2-digit hex alpha.
 * @param {number} fgInt
 * @param {number} bgInt
 * @param {string} alphaHex 2-digit hex string (e.g. `'66'`, `'99'`)
 * @returns {number}
 */
export function blendInt(fgInt, bgInt, alphaHex) {
    if (typeof fgInt !== 'number' || !Number.isInteger(fgInt)) {
        throw new InvalidTokenError(`Expected integer ARGB value for blendInt foreground, got ${JSON.stringify(fgInt)}`);
    }
    if (typeof bgInt !== 'number' || !Number.isInteger(bgInt)) {
        throw new InvalidTokenError(`Expected integer ARGB value for blendInt background, got ${JSON.stringify(bgInt)}`);
    }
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
