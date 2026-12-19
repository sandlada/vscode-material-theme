import { InvalidTokenError } from '../../errors/index.js';

/**
 * Format an ARGB integer as lowercase `#rrggbb`.
 * @param {number} argb
 * @returns {string}
 */
export function formatHex(argb) {
    if (typeof argb !== 'number' || !Number.isInteger(argb)) {
        throw new InvalidTokenError(`Expected integer ARGB value for formatHex, got ${JSON.stringify(argb)}`);
    }
    const r = ((argb >> 16) & 255).toString(16).padStart(2, '0');
    const g = ((argb >> 8) & 255).toString(16).padStart(2, '0');
    const b = (argb & 255).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
}
