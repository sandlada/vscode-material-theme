import { TonalPalette } from '@material/material-color-utilities';
import { createPaletteTones } from '@sandlada/mcu-helper';
import {
    assertValidPaletteBank,
    PALETTE_CHROMA,
    PALETTE_HUES,
    PALETTE_TONES
} from '@md3-theme/domain';

let cachedBank = null;

/**
 * Build (once, cached) the global MD3 tonal-palette bank.
 * @returns {{ bank: Record<number, Record<number, number>>, neutralBank: Record<number, number> }}
 */
function buildBank() {
    if (cachedBank) {
        return cachedBank;
    }
    const getTones = createPaletteTones({ tones: [...PALETTE_TONES] });
    /** @type {Record<number, Record<number, number>>} */
    const bank = {};
    for (const hue of PALETTE_HUES) {
        bank[hue] = Object.freeze({ ...getTones(TonalPalette.fromHueAndChroma(hue, PALETTE_CHROMA)) });
    }
    const neutralBank = Object.freeze({ ...getTones(TonalPalette.fromHueAndChroma(0, 0)) });
    cachedBank = assertValidPaletteBank(
        Object.freeze({
            bank: Object.freeze(bank),
            neutralBank
        })
    );
    return cachedBank;
}

/**
 * Create an outbound PaletteBankPort backed by Material Color Utilities tonal palettes.
 * @returns {import('@md3-theme/application').PaletteBankPort}
 */
export function createMcuPaletteBank() {
    return Object.freeze({
        getBank: () => buildBank()
    });
}
