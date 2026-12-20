import { DomainValidationError } from '@md3-theme/domain';

/**
 * Metadata for a single persisted appearance file inside a CustomThemeEntry.
 *
 * @typedef {{
 *   appearance: 'light' | 'dark' | 'dark-oled',
 *   stem: string,
 *   fileName: string,
 *   uiTheme: 'vs' | 'vs-dark',
 *   themeName: string
 * }} CustomThemeFileMeta
 *
 * @typedef {{
 *   id: string,
 *   name: string,
 *   kind: 'generated' | 'imported',
 *   variant: string,
 *   contrast: 'default' | 'high' | 'reduced',
 *   source?: {
 *     sourceHex?: string,
 *     hctHue?: number,
 *     importerId?: string,
 *     originFileName?: string
 *   },
 *   appearances: ('light' | 'dark' | 'dark-oled')[],
 *   files: Partial<Record<'light' | 'dark' | 'dark-oled', CustomThemeFileMeta>>,
 *   lastAppliedAppearance?: 'light' | 'dark' | 'dark-oled',
 *   darkAppearance?: 'dark' | 'dark-oled',
 *   rawContent?: string,
 *   css?: { appearances: ('light' | 'dark' | 'dark-oled')[], singleAppearance?: 'light' | 'dark' | 'dark-oled' },
 *   createdAt: string,
 *   updatedAt: string
 * }} CustomThemeEntry
 *
 * @typedef {{
 *   list: () => Promise<CustomThemeEntry[]>,
 *   get: (id: string) => Promise<CustomThemeEntry | undefined>,
 *   save: (entry: CustomThemeEntry) => Promise<CustomThemeEntry>,
 *   loadDocument: (entry: CustomThemeEntry, appearance: 'light' | 'dark' | 'dark-oled') => Promise<Record<string, unknown>>,
 *   remove: (id: string) => Promise<boolean>
 * }} CustomThemeRepositoryPort
 */

/**
 * Runtime contract assertion for CustomThemeRepositoryPort.
 * @param {unknown} port
 * @returns {CustomThemeRepositoryPort}
 */
export function assertCustomThemeRepositoryPort(port) {
    if (!port || typeof port !== 'object') {
        throw new DomainValidationError('CustomThemeRepositoryPort must be a non-null object');
    }
    const candidate = /** @type {Record<string, unknown>} */ (port);
    for (const method of ['list', 'get', 'save', 'loadDocument', 'remove']) {
        if (typeof candidate[method] !== 'function') {
            throw new DomainValidationError(`CustomThemeRepositoryPort.${method} must be a function`);
        }
    }
    return /** @type {CustomThemeRepositoryPort} */ (port);
}
