import { argbFromHex, DomainValidationError, InvalidTokenError } from '@md3-theme/domain';

/**
 * Parse a color string (`#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb(r, g, b)`, or
 * `rgba(r, g, b, a)`) into an unsigned 32-bit ARGB integer.
 * @param {string} rawValue
 * @returns {number}
 */
export function parseColorToArgb(rawValue) {
    const trimmed = rawValue.trim();
    if (trimmed.startsWith('#')) {
        return argbFromHex(trimmed);
    }
    const rgbMatch = /^(rgb|rgba)\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)(?:\s*,\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+)%?))?\s*\)$/i.exec(trimmed);
    if (!rgbMatch) {
        return argbFromHex(trimmed);
    }
    if ((rgbMatch[1].toLowerCase() === 'rgba') !== (rgbMatch[5] !== undefined)) {
        throw new InvalidTokenError('Invalid channel count in ' + rawValue);
    }
    const channels = [Number(rgbMatch[2]), Number(rgbMatch[3]), Number(rgbMatch[4])];
    if (channels.some((c) => !Number.isFinite(c) || c < 0 || c > 255)) {
        throw new DomainValidationError(`Invalid rgb/rgba channel in '${rawValue}' (expected 0-255)`);
    }
    const [r, g, b] = channels.map((c) => Math.round(c));
    let a = 255;
    if (rgbMatch[5] !== undefined) {
        const rawAlpha = rgbMatch[5];
        const parsedAlpha = rawAlpha.endsWith('%')
            ? Number(rawAlpha.slice(0, -1)) / 100
            : Number(rawAlpha);
        if (!Number.isFinite(parsedAlpha) || parsedAlpha < 0 || parsedAlpha > 1) {
            throw new DomainValidationError(`Invalid rgba alpha in '${rawValue}' (expected 0-1)`);
        }
        a = Math.round(parsedAlpha * 255);
    }
    return ((a & 0xff) << 24) | ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff);
}
