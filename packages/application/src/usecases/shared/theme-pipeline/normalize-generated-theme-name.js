import { DomainValidationError } from '@md3-theme/domain';

/**
 * @param {unknown} raw
 * @returns {{ name: string, slug: string }}
 */
export function normalizeGeneratedThemeName(raw) {
    if (typeof raw !== 'string' || /[\p{Cc}\p{Cf}]/u.test(raw)) {
        throw new DomainValidationError('Enter a theme name without control characters');
    }
    const name = raw.trim();
    const slug = name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
    if (!/[\p{L}\p{N}]/u.test(slug) || name.length > 48 || slug.length > 48) {
        throw new DomainValidationError('Enter a theme name with a letter or number, up to 48 characters');
    }
    return { name, slug };
}
