import { DomainValidationError } from '@md3-theme/domain';
import { CONTRAST_PROFILES } from './contrast-profiles.js';

/**
 * Validate and return contrast profile.
 * @param {string} [contrast]
 * @returns {{level: number, slug: string, labelSuffix: string, group: string, textFloor: number}}
 */
export function assertContrastProfile(contrast = 'default') {
    if (typeof contrast !== 'string' || !Object.hasOwn(CONTRAST_PROFILES, contrast)) {
        throw new DomainValidationError(
            `unknown contrast '${contrast}' (expected ${Object.keys(CONTRAST_PROFILES).join('|')})`
        );
    }
    return CONTRAST_PROFILES[contrast];
}
