import { InvalidTokenError } from '../../errors/index.js';

/**
 * Compute Euclidean RGB distance between two ARGB integers.
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
export function rgbDistance(a, b) {
    if (typeof a !== 'number' || !Number.isInteger(a)) {
        throw new InvalidTokenError(`Expected integer ARGB value for rgbDistance a, got ${JSON.stringify(a)}`);
    }
    if (typeof b !== 'number' || !Number.isInteger(b)) {
        throw new InvalidTokenError(`Expected integer ARGB value for rgbDistance b, got ${JSON.stringify(b)}`);
    }
    const dr = ((a >> 16) & 255) - ((b >> 16) & 255);
    const dg = ((a >> 8) & 255) - ((b >> 8) & 255);
    const db = (a & 255) - (b & 255);
    return Math.sqrt(dr * dr + dg * dg + db * db);
}
