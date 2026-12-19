import { APPEARANCE_META } from './appearance-meta.js';
import { CONTRAST_PROFILES } from './contrast-profiles.js';
import { matrixHuesFor } from './matrix-hues-for.js';
import { SUPPORTED_VARIANTS } from './supported-variants.js';
import { VARIANT_SLUGS } from './variant-slugs.js';

const matrixStems = new Set();
for (const variant of SUPPORTED_VARIANTS) {
    for (const hue of matrixHuesFor(variant)) {
        for (const appearance of Object.keys(APPEARANCE_META)) {
            for (const { slug } of Object.values(CONTRAST_PROFILES)) {
                matrixStems.add(`md3-${VARIANT_SLUGS[variant]}-${hue}-${appearance}${slug}`);
            }
        }
    }
}

/** @param {string} stem @returns {boolean} */
export function isMatrixThemeStem(stem) {
    return matrixStems.has(stem);
}
