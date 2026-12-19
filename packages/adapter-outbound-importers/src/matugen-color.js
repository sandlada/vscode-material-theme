import { formatHex, InvalidTokenError } from '@md3-theme/domain';
import { parseColorToArgb } from './normalize/index.js';

const HSL = /^(hsl|hsla)\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)%\s*,\s*(\d+(?:\.\d+)?)%\s*(?:,\s*((?:\d+(?:\.\d+)?|\.\d+)%?)\s*)?\)$/i;

/**
 * Convert Matugen hex, strip, RGB or HSL output to an opaque #RRGGBB role.
 * @param {string} value
 * @param {string} label
 * @returns {string}
 */
export function decodeMatugenColor(value, label) {
    const color = value.trim();
    const match = HSL.exec(color);
    if (!match) {
        const argb = parseColorToArgb(/^[0-9a-f]{6}$/i.test(color) ? '#' + color : color);
        if (argb >>> 24 !== 255) throw new InvalidTokenError(label + ' requires an opaque color');
        return formatHex(argb);
    }

    const [, fn, rawHue, rawSaturation, rawLightness, rawAlpha] = match;
    if ((fn.toLowerCase() === 'hsla') !== (rawAlpha !== undefined)) {
        throw new InvalidTokenError(label + ': invalid HSL channel count');
    }
    const hue = Number(rawHue);
    const saturation = Number(rawSaturation) / 100;
    const lightness = Number(rawLightness) / 100;
    if (!Number.isFinite(hue) || saturation > 1 || lightness > 1) {
        throw new InvalidTokenError(label + ': HSL saturation and lightness must be between 0% and 100%');
    }
    if (rawAlpha !== undefined) {
        const alpha = rawAlpha.endsWith('%') ? Number(rawAlpha.slice(0, -1)) / 100 : Number(rawAlpha);
        if (alpha !== 1) throw new InvalidTokenError(label + ' requires an opaque color');
    }

    const sector = ((hue % 360) + 360) % 360 / 60;
    const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
    const secondary = chroma * (1 - Math.abs(sector % 2 - 1));
    const offset = lightness - chroma / 2;
    const channels = [
        [chroma, secondary, 0], [secondary, chroma, 0], [0, chroma, secondary],
        [0, secondary, chroma], [secondary, 0, chroma], [chroma, 0, secondary]
    ][Math.floor(sector)];
    return '#' + channels.map((channel) => Math.round((channel + offset) * 255).toString(16).padStart(2, '0')).join('');
}
