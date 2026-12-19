import { DomainValidationError } from '@md3-theme/domain';
import { APPEARANCE_META } from './appearance-meta.js';

/**
 * Validate requested appearances list.
 * @param {unknown} appearances
 * @returns {readonly ('light' | 'dark' | 'dark-oled')[]}
 */
export function assertAppearances(appearances) {
    if (!Array.isArray(appearances) || appearances.length === 0) {
        throw new DomainValidationError('appearances must be a non-empty array of light|dark|dark-oled');
    }
    for (const item of appearances) {
        if (typeof item !== 'string' || !Object.hasOwn(APPEARANCE_META, item)) {
            throw new DomainValidationError(
                `unknown appearance '${item}' (expected ${Object.keys(APPEARANCE_META).join('|')})`
            );
        }
    }
    if (new Set(appearances).size !== appearances.length) throw new DomainValidationError('Duplicate appearances');
    return /** @type {readonly ('light' | 'dark' | 'dark-oled')[]} */ (appearances);
}
