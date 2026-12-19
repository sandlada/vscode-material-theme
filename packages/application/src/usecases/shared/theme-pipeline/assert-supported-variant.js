import { DomainValidationError } from '@md3-theme/domain';
import { SUPPORTED_VARIANTS } from './supported-variants.js';
import { VARIANT_SLUGS } from './variant-slugs.js';

/**
 * Validate and return variant metadata.
 * @param {string} variant
 * @returns {string}
 */
export function assertSupportedVariant(variant) {
    if (typeof variant !== 'string' || !Object.hasOwn(VARIANT_SLUGS, variant)) {
        throw new DomainValidationError(
            `unknown variant '${variant}' (expected ${SUPPORTED_VARIANTS.join('|')})`
        );
    }
    return VARIANT_SLUGS[variant];
}
