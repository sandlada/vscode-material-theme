import { DomainValidationError } from '../../errors/index.js';

/**
 * Validate a pre-built palette bank object.
 * @param {unknown} paletteBank
 * @returns {{ bank: Record<number, Record<number, number>>, neutralBank: Record<number, number> }}
 */
export function assertValidPaletteBank(paletteBank) {
    if (!paletteBank || typeof paletteBank !== 'object' || typeof /** @type {any} */ (paletteBank).bank !== 'object' || typeof /** @type {any} */ (paletteBank).neutralBank !== 'object') {
        throw new DomainValidationError('paletteBank must be an object with { bank, neutralBank }');
    }
    return /** @type {{ bank: Record<number, Record<number, number>>, neutralBank: Record<number, number> }} */ (paletteBank);
}
