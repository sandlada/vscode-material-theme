import { DomainValidationError } from '@md3-theme/domain';
import {
    normalizeAppearanceRoles,
    parseJsonObject,
    resolveThemeName,
    tryParseJsonObject,
    validateTokenPatches
} from './normalize/index.js';

const IMPORTER_ID = 'generic-json';

/**
 * Create a ThemeImporterPort for generic MD3 theme JSON:
 * `{ name?, appearances: { light, dark, 'dark-oled'? }, tokenPatches? }`.
 * @returns {import('@md3-theme/application').ThemeImporterPort}
 */
export function createGenericJsonImporter() {
    return Object.freeze({
        id: IMPORTER_ID,

        supports(input) {
            const parsed = tryParseJsonObject(input);
            return Boolean(
                parsed &&
                parsed.appearances &&
                typeof parsed.appearances === 'object' &&
                !Array.isArray(parsed.appearances)
            );
        },

        importTheme(rawContent, options) {
            const parsed = parseJsonObject(rawContent, IMPORTER_ID);
            if (!parsed.appearances || typeof parsed.appearances !== 'object' || Array.isArray(parsed.appearances)) {
                throw new DomainValidationError(`${IMPORTER_ID}: missing 'appearances' object`);
            }
            const rawAppearances = /** @type {Record<string, unknown>} */ (parsed.appearances);

            if (!rawAppearances.light || typeof rawAppearances.light !== 'object' || Array.isArray(rawAppearances.light)) {
                throw new DomainValidationError(`${IMPORTER_ID}: appearances.light is required`);
            }
            if (!rawAppearances.dark || typeof rawAppearances.dark !== 'object' || Array.isArray(rawAppearances.dark)) {
                throw new DomainValidationError(`${IMPORTER_ID}: appearances.dark is required`);
            }

            const light = normalizeAppearanceRoles(
                /** @type {Record<string, string>} */ (rawAppearances.light),
                `${IMPORTER_ID}.appearances.light`, true
            );
            const dark = normalizeAppearanceRoles(
                /** @type {Record<string, string>} */ (rawAppearances.dark),
                `${IMPORTER_ID}.appearances.dark`
            );

            const hasOled = rawAppearances['dark-oled'] !== undefined;
            if (
                hasOled &&
                (!rawAppearances['dark-oled'] ||
                    typeof rawAppearances['dark-oled'] !== 'object' ||
                    Array.isArray(rawAppearances['dark-oled']))
            ) {
                throw new DomainValidationError(`${IMPORTER_ID}: appearances['dark-oled'] must be an object`);
            }

            const appearances = {
                light,
                dark,
                ...(hasOled
                    ? {
                        'dark-oled': normalizeAppearanceRoles(
                            /** @type {Record<string, string>} */ (rawAppearances['dark-oled']),
                            `${IMPORTER_ID}.appearances.dark-oled`
                        )
                    }
                    : {})
            };

            const tokenPatches = validateTokenPatches(parsed.tokenPatches, IMPORTER_ID);
            const name = resolveThemeName(options, parsed.name, 'Imported Theme', IMPORTER_ID);

            return {
                name,
                appearances,
                ...(tokenPatches !== undefined ? { tokenPatches } : {}),
                sourceMeta: { format: IMPORTER_ID }
            };
        }
    });
}
