import { DomainValidationError } from '../../errors/index.js';

/**
 * Text floor per contrast group (reduced is a soft aesthetic by design).
 * Muted floor is always 3.0.
 * @param {'default' | 'reduced' | 'high'} contrastGroup
 * @returns {{ readonly text: number, readonly muted: number }}
 */
export function paletteFloors(contrastGroup) {
    if (contrastGroup === 'reduced') return Object.freeze({ text: 3.0, muted: 3.0 });
    if (contrastGroup === 'default' || contrastGroup === 'high') return Object.freeze({ text: 4.5, muted: 3.0 });
    throw new DomainValidationError(`unknown contrast group '${contrastGroup}' (expected default|reduced|high)`);
}
