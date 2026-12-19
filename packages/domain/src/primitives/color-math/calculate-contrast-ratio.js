import { relativeLuminance } from './relative-luminance.js';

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
