import { DomainValidationError } from '@md3-theme/domain';

/**
 * Outbound port for persisting/applying generated VSCode themes and resetting custom themes.
 *
 * @typedef {{
 *   appearance: 'light' | 'dark' | 'dark-oled',
 *   stem: string,
 *   fileName: string,
 *   uiTheme: 'vs' | 'vs-dark',
 *   themeName: string,
 *   document: Record<string, unknown>,
 *   warnings?: readonly string[]
 * }} ThemeSinkWritePayload
 *
 * @typedef {{
 *   label: string,
 *   uiTheme: 'vs' | 'vs-dark',
 *   path: string
 * }} ThemeManifestEntry
 *
 * @typedef {{
 *   writeTheme: (payload: ThemeSinkWritePayload, shouldApply?: () => boolean) => unknown | Promise<unknown>,
 *   writeThemeSet?: (themes: readonly ThemeSinkWritePayload[], activeAppearance: ThemeSinkWritePayload['appearance'], shouldApply?: () => boolean) => Promise<{ directory: string }>,
 *   writeMatrix?: (themes: readonly ThemeSinkWritePayload[]) => Promise<readonly ThemeManifestEntry[]>,
 *   resetTheme?: (options?: Record<string, unknown>) => unknown | Promise<unknown>,
 *   exportTheme?: (document: Record<string, unknown>, target: unknown) => unknown | Promise<unknown>,
 *   writeManifest?: (entries: readonly ThemeManifestEntry[], options?: Record<string, unknown>) => unknown | Promise<unknown>
 * }} ThemeSinkPort
 */

/**
 * Runtime contract assertion for ThemeSinkPort.
 * @param {unknown} port
 * @returns {ThemeSinkPort}
 */
export function assertThemeSinkPort(port) {
    if (!port || typeof port !== 'object') {
        throw new DomainValidationError('ThemeSinkPort must be a non-null object');
    }
    const candidate = /** @type {Record<string, unknown>} */ (port);
    if (typeof candidate.writeTheme !== 'function') {
        throw new DomainValidationError('ThemeSinkPort.writeTheme must be a function');
    }
    if (candidate.writeThemeSet !== undefined && typeof candidate.writeThemeSet !== 'function') {
        throw new DomainValidationError('ThemeSinkPort.writeThemeSet must be a function when provided');
    }
    if (candidate.writeMatrix !== undefined && typeof candidate.writeMatrix !== 'function') {
        throw new DomainValidationError('ThemeSinkPort.writeMatrix must be a function when provided');
    }
    if (candidate.resetTheme !== undefined && typeof candidate.resetTheme !== 'function') {
        throw new DomainValidationError('ThemeSinkPort.resetTheme must be a function when provided');
    }
    if (candidate.exportTheme !== undefined && typeof candidate.exportTheme !== 'function') {
        throw new DomainValidationError('ThemeSinkPort.exportTheme must be a function when provided');
    }
    if (candidate.writeManifest !== undefined && typeof candidate.writeManifest !== 'function') {
        throw new DomainValidationError('ThemeSinkPort.writeManifest must be a function when provided');
    }
    return /** @type {ThemeSinkPort} */ (port);
}
