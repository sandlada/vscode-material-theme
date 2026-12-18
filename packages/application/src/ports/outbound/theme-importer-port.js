import { DomainValidationError } from '@md3-theme/domain';

/**
 * Outbound port for importing external theme formats into normalized MD3 scheme inputs.
 *
 * @typedef {{
 *   colors?: Record<string, unknown>,
 *   tokenColors?: Record<string, string>,
 *   semanticColors?: Record<string, string>
 * }} ThemeTokenPatches
 *
 * @typedef {{
 *   name: string,
 *   appearances: {
 *     light?: Record<string, number>,
 *     dark?: Record<string, number>,
 *     'dark-oled'?: Record<string, number>
 *   },
 *   tokenPatches?: ThemeTokenPatches,
 *   sourceMeta?: Record<string, unknown>
 * }} ImportedThemeData
 *
 * @typedef {'light' | 'dark' | 'dark-oled'} ImportAppearance
 * @typedef {{ appearances: readonly ImportAppearance[], needsAppearance: boolean }} ThemeImportInspection
 *
 * @typedef {{
 *   readonly id: string,
 *   supports: (input: unknown) => boolean | Promise<boolean>,
 *   inspect?: (input: unknown) => ThemeImportInspection | Promise<ThemeImportInspection>,
 *   importTheme: (rawContent: unknown, options?: Record<string, unknown>) => ImportedThemeData | Promise<ImportedThemeData>
 * }} ThemeImporterPort
 */

/**
 * Runtime contract assertion for ThemeImporterPort.
 * @param {unknown} port
 * @returns {ThemeImporterPort}
 */
export function assertThemeImporterPort(port) {
    if (!port || typeof port !== 'object') {
        throw new DomainValidationError('ThemeImporterPort must be a non-null object');
    }
    const candidate = /** @type {Record<string, unknown>} */ (port);
    if (typeof candidate.id !== 'string' || candidate.id.length === 0) {
        throw new DomainValidationError('ThemeImporterPort.id must be a non-empty string');
    }
    if (typeof candidate.supports !== 'function') {
        throw new DomainValidationError(`ThemeImporterPort(${candidate.id}).supports must be a function`);
    }
    if (typeof candidate.importTheme !== 'function') {
        throw new DomainValidationError(`ThemeImporterPort(${candidate.id}).importTheme must be a function`);
    }
    if (candidate.inspect !== undefined && typeof candidate.inspect !== 'function') {
        throw new DomainValidationError(`ThemeImporterPort(${candidate.id}).inspect must be a function`);
    }
    return /** @type {ThemeImporterPort} */ (port);
}
