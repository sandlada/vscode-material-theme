import { DomainValidationError } from '../../errors/index.js';
import { SLIDER_KEYS } from './slider-keys.js';
import { SLIDER_MAX_ALPHA } from './slider-max-alpha.js';

/**
 * Fail closed when any `scrollbarSlider.*` value is not translucent (alpha <= b3).
 * @param {{ colors: Record<string, unknown> }} mapping
 * @param {string} label
 */
export function guardSliderTranslucency(mapping, label) {
    const violations = [];
    for (const key of SLIDER_KEYS) {
        const value = mapping.colors[key];
        const alpha = typeof value === 'object' && value !== null ? /** @type {{ alpha?: unknown }} */ (value).alpha : undefined;
        if (typeof value === 'string' || typeof alpha !== 'string' || !/^[0-9a-fA-F]{2}$/.test(alpha) || parseInt(alpha, 16) > SLIDER_MAX_ALPHA) {
            violations.push(`${key} must be { role, alpha } with alpha <= b3, got ${JSON.stringify(value)}`);
        }
    }
    if (violations.length > 0) {
        throw new DomainValidationError(
            `opaque scrollbar slider in ${label} (overview-ruler marks would be hidden):\n  ${violations.join('\n  ')}`,
            violations
        );
    }
}
