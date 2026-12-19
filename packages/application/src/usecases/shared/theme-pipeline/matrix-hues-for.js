import { MATRIX_HUES } from './matrix-hues.js';

/** @param {string} variant @returns {readonly number[]} */
export function matrixHuesFor(variant) {
    return variant === 'Monochrome' ? [0] : MATRIX_HUES;
}
