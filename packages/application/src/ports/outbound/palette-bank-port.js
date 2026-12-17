import { DomainValidationError } from '@md3-theme/domain';

/**
 * Outbound port providing pre-built fixed MD3 tonal palette banks for syntax and semantic tokens.
 *
 * @typedef {{
 *   bank: Record<number, Record<number, number>>,
 *   neutralBank: Record<number, number>
 * }} PaletteBankData
 *
 * @typedef {{
 *   getBank: () => PaletteBankData | Promise<PaletteBankData>
 * }} PaletteBankPort
 */

/**
 * Runtime contract assertion for PaletteBankPort.
 * @param {unknown} port
 * @returns {PaletteBankPort}
 */
export function assertPaletteBankPort(port) {
    if (!port || typeof port !== 'object') {
        throw new DomainValidationError('PaletteBankPort must be a non-null object');
    }
    const candidate = /** @type {Record<string, unknown>} */ (port);
    if (typeof candidate.getBank !== 'function') {
        throw new DomainValidationError('PaletteBankPort.getBank must be a function');
    }
    return /** @type {PaletteBankPort} */ (port);
}
