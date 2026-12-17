import { DomainValidationError } from '@md3-theme/domain';

/**
 * Outbound port for generating Material Design 3 color schemes from a source hex or HCT color.
 *
 * @typedef {{
 *   sourceHex: string,
 *   variant: string,
 *   contrastLevel?: number,
 *   specVersion?: '2021' | '2025',
 *   oled?: boolean
 * }} ColorSchemeGenerateInput
 *
 * @typedef {{
 *   hue: number,
 *   chroma?: number,
 *   tone?: number
 * }} HctColorInput
 *
 * @typedef {{
 *   light: Record<string, number>,
 *   dark: Record<string, number>,
 *   palettes?: Record<string, unknown>
 * }} GeneratedColorScheme
 *
 * @typedef {{
 *   generate: (input: ColorSchemeGenerateInput) => GeneratedColorScheme | Promise<GeneratedColorScheme>,
 *   hexFromHct?: (input: HctColorInput) => string | Promise<string>
 * }} ColorSchemeGeneratorPort
 */

/**
 * Runtime contract assertion for ColorSchemeGeneratorPort.
 * @param {unknown} port
 * @returns {ColorSchemeGeneratorPort}
 */
export function assertColorSchemeGeneratorPort(port) {
    if (!port || typeof port !== 'object') {
        throw new DomainValidationError('ColorSchemeGeneratorPort must be a non-null object');
    }
    const candidate = /** @type {Record<string, unknown>} */ (port);
    if (typeof candidate.generate !== 'function') {
        throw new DomainValidationError('ColorSchemeGeneratorPort.generate must be a function');
    }
    if (candidate.hexFromHct !== undefined && typeof candidate.hexFromHct !== 'function') {
        throw new DomainValidationError('ColorSchemeGeneratorPort.hexFromHct must be a function when provided');
    }
    return /** @type {ColorSchemeGeneratorPort} */ (port);
}
