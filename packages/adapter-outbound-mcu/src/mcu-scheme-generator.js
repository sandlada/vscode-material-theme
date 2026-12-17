import { Hct } from '@material/material-color-utilities';
import { createTheme, formatHex, MaterialVariant } from '@sandlada/mcu-helper';
import { DomainValidationError, normalizeHex } from '@md3-theme/domain';

const VARIANTS = Object.freeze({
    Monochrome: MaterialVariant.Monochrome,
    Neutral: MaterialVariant.Neutral,
    TonalSpot: MaterialVariant.TonalSpot,
    Vibrant: MaterialVariant.Vibrant,
    Expressive: MaterialVariant.Expressive,
    Fidelity: MaterialVariant.Fidelity,
    Content: MaterialVariant.Content,
    Rainbow: MaterialVariant.Rainbow,
    FruitSalad: MaterialVariant.FruitSalad
});

/**
 * Copy a generated MCU scheme map into a plain frozen `role -> ARGB int` object.
 * @param {Record<string, unknown>} rawMap
 * @returns {Record<string, number>}
 */
function toPlainRoleMap(rawMap) {
    /** @type {Record<string, number>} */
    const out = {};
    for (const [role, value] of Object.entries(rawMap)) {
        if (!Number.isInteger(value)) throw new DomainValidationError('Invalid MCU color for role ' + role);
        out[role] = /** @type {number} */ (value);
    }
    return Object.freeze(out);
}

/**
 * Create an outbound ColorSchemeGeneratorPort backed by Material Color Utilities.
 * @returns {import('@md3-theme/application').ColorSchemeGeneratorPort}
 */
export function createMcuSchemeGenerator() {
    /**
     * Generate light and dark MD3 color schemes from a source hex color.
     * @param {{
     *   sourceHex: string,
     *   variant: string,
     *   contrastLevel?: number,
     *   specVersion?: '2021' | '2025',
     *   oled?: boolean
     * }} input
     */
    function generate(input) {
        if (!input || typeof input !== 'object') {
            throw new DomainValidationError('schemeGenerator.generate requires an options object');
        }
        const {
            sourceHex,
            variant,
            contrastLevel = 0,
            specVersion = '2025',
            oled = false
        } = input;

        if (!Object.hasOwn(VARIANTS, variant)) {
            throw new DomainValidationError(
                `unknown variant '${variant}' (expected ${Object.keys(VARIANTS).join('|')})`
            );
        }
        if (typeof contrastLevel !== 'number' || !Number.isFinite(contrastLevel)) {
            throw new DomainValidationError(`contrastLevel must be a finite number, got '${contrastLevel}'`);
        }
        if (specVersion !== '2021' && specVersion !== '2025') {
            throw new DomainValidationError(`unknown specVersion '${specVersion}' (expected 2025|2021)`);
        }

        const normalizedHex = normalizeHex(sourceHex);
        const scheme = createTheme({
            variant: VARIANTS[variant],
            contrastLevel,
            specVersion,
            platform: 'phone',
            oled: Boolean(oled)
        })(normalizedHex);

        return Object.freeze({
            light: toPlainRoleMap(scheme.light),
            dark: toPlainRoleMap(scheme.dark)
        });
    }

    /**
     * Derive a lowercase `#rrggbb` hex color from HCT coordinates.
     * @param {{ hue: number, chroma?: number, tone?: number }} input
     * @returns {string}
     */
    function hexFromHct(input) {
        if (!input || typeof input !== 'object') {
            throw new DomainValidationError('schemeGenerator.hexFromHct requires an object with { hue }');
        }
        const { hue, chroma = 75, tone = 50 } = input;
        if (typeof hue !== 'number' || !Number.isFinite(hue) || hue < 0 || hue > 360) {
            throw new DomainValidationError(`hue must be 0-360, got '${hue}'`);
        }
        if (typeof chroma !== 'number' || !Number.isFinite(chroma) || chroma < 0 || chroma > 150) {
            throw new DomainValidationError(`chroma must be 0-150, got '${chroma}'`);
        }
        if (typeof tone !== 'number' || !Number.isFinite(tone) || tone < 0 || tone > 100) {
            throw new DomainValidationError(`tone must be 0-100, got '${tone}'`);
        }
        return formatHex(Hct.from(hue, chroma, tone).toInt());
    }

    return Object.freeze({
        generate,
        hexFromHct
    });
}
