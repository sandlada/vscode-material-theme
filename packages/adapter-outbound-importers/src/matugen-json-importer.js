import { DomainValidationError } from '@md3-theme/domain';
import {
    normalizeAppearanceRoles,
    parseJsonObject,
    resolveThemeName,
    tryParseJsonObject
} from './normalize.js';

const IMPORTER_ID = 'matugen-json';
const APPEARANCE_KEYS = new Set(['light', 'dark', 'amoled']);

/**
 * Extract a color string from a Matugen color entry.
 * Supports raw `'#rrggbb'` / `'rgb(...)'` strings, or `{ hex | color | rgb | rgba }` objects.
 * @param {unknown} entry
 * @param {string} label
 * @returns {string}
 */
function extractHexValue(entry, label) {
    if (typeof entry === 'string') return entry;
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const obj = /** @type {Record<string, unknown>} */ (entry);
        if (typeof obj.hex === 'string') return obj.hex;
        if (typeof obj.color === 'string') return obj.color;
        if (typeof obj.rgb === 'string') return obj.rgb;
        if (typeof obj.rgba === 'string') return obj.rgba;
    }
    throw new DomainValidationError(`${label}: expected color string or { hex | color | rgb | rgba } object`);
}

/**
 * Check if `colors` uses appearance-keyed layout (`{ light: {...}, dark: {...}, amoled?: {...} }`).
 * @param {Record<string, unknown>} colors
 * @returns {boolean}
 */
function isAppearanceKeyedColors(colors) {
    const keys = Object.keys(colors);
    if (keys.length === 0) return false;
    const hasAppearanceKey = keys.some((k) => APPEARANCE_KEYS.has(k));
    if (!hasAppearanceKey) return false;
    return keys.every((k) => {
        if (!APPEARANCE_KEYS.has(k)) return false;
        const val = colors[k];
        return Boolean(val && typeof val === 'object' && !Array.isArray(val));
    });
}

/**
 * Check if `colors` uses role-keyed layout (`{ <role>: { default: { hex } } }` or `{ <role>: { light, dark } }`).
 * @param {Record<string, unknown>} colors
 * @returns {boolean}
 */
function isRoleKeyedColors(colors) {
    const entries = Object.values(colors);
    if (entries.length === 0) return false;
    return entries.some((val) => {
        if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
        const obj = /** @type {Record<string, unknown>} */ (val);
        return (
            Object.hasOwn(obj, 'default') ||
            Object.hasOwn(obj, 'light') ||
            Object.hasOwn(obj, 'dark')
        );
    });
}

/**
 * Create a ThemeImporterPort for `matugen image ... --json hex` output.
 * @returns {import('@md3-theme/application').ThemeImporterPort}
 */
export function createMatugenJsonImporter() {
    return Object.freeze({
        id: IMPORTER_ID,

        supports(input) {
            const parsed = tryParseJsonObject(input);
            if (!parsed || !parsed.colors || typeof parsed.colors !== 'object' || Array.isArray(parsed.colors)) {
                return false;
            }
            const colors = /** @type {Record<string, unknown>} */ (parsed.colors);
            return isAppearanceKeyedColors(colors) || isRoleKeyedColors(colors);
        },

        importTheme(rawContent, options) {
            const parsed = parseJsonObject(rawContent, IMPORTER_ID);
            if (!parsed.colors || typeof parsed.colors !== 'object' || Array.isArray(parsed.colors)) {
                throw new DomainValidationError(`${IMPORTER_ID}: missing 'colors' object`);
            }
            const colors = /** @type {Record<string, unknown>} */ (parsed.colors);
            if (Object.keys(colors).length === 0) {
                throw new DomainValidationError(`${IMPORTER_ID}: 'colors' must not be empty`);
            }

            /** @type {Record<string, string>} */
            const lightRaw = Object.create(null);
            /** @type {Record<string, string>} */
            const darkRaw = Object.create(null);
            /** @type {Record<string, string>} */
            const amoledRaw = Object.create(null);
            let hasLight = false;
            let hasDark = false;
            let hasAmoled = false;

            if (isAppearanceKeyedColors(colors)) {
                if (colors.light && typeof colors.light === 'object') {
                    hasLight = true;
                    for (const [role, val] of Object.entries(colors.light)) {
                        lightRaw[role] = extractHexValue(val, `${IMPORTER_ID}.colors.light.${role}`);
                    }
                }
                if (colors.dark && typeof colors.dark === 'object') {
                    hasDark = true;
                    for (const [role, val] of Object.entries(colors.dark)) {
                        darkRaw[role] = extractHexValue(val, `${IMPORTER_ID}.colors.dark.${role}`);
                    }
                }
                if (colors.amoled && typeof colors.amoled === 'object') {
                    hasAmoled = true;
                    for (const [role, val] of Object.entries(colors.amoled)) {
                        amoledRaw[role] = extractHexValue(val, `${IMPORTER_ID}.colors.amoled.${role}`);
                    }
                }
            } else {
                for (const [role, entry] of Object.entries(colors)) {
                    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
                        throw new DomainValidationError(`${IMPORTER_ID}.colors.${role}: expected role color object`);
                    }
                    if (!['light', 'dark', 'default', 'amoled'].some((key) => Object.hasOwn(entry, key))) {
                        throw new DomainValidationError(IMPORTER_ID + ': no appearance color for role ' + role);
                    }
                    const roleObj = /** @type {Record<string, unknown>} */ (entry);
                    if (roleObj.light !== undefined) {
                        hasLight = true;
                        lightRaw[role] = extractHexValue(roleObj.light, `${IMPORTER_ID}.colors.${role}.light`);
                    }
                    if (roleObj.dark !== undefined) {
                        hasDark = true;
                        darkRaw[role] = extractHexValue(roleObj.dark, `${IMPORTER_ID}.colors.${role}.dark`);
                    }
                    if (roleObj.amoled !== undefined) {
                        hasAmoled = true;
                        amoledRaw[role] = extractHexValue(roleObj.amoled, `${IMPORTER_ID}.colors.${role}.amoled`);
                    }
                    if (roleObj.default !== undefined) {
                        const defaultHex = extractHexValue(roleObj.default, `${IMPORTER_ID}.colors.${role}.default`);
                        if (roleObj.light === undefined) {
                            hasLight = true;
                            lightRaw[role] = defaultHex;
                        }
                        if (roleObj.dark === undefined) {
                            hasDark = true;
                            darkRaw[role] = defaultHex;
                        }
                    }
                }
            }

            if (!hasLight || !hasDark) {
                throw new DomainValidationError(`${IMPORTER_ID}: both light and dark appearances are required`);
            }

            const appearances = {
                light: normalizeAppearanceRoles(lightRaw, `${IMPORTER_ID}.light`, true),
                dark: normalizeAppearanceRoles(darkRaw, `${IMPORTER_ID}.dark`),
                ...(hasAmoled
                    ? { 'dark-oled': normalizeAppearanceRoles(amoledRaw, `${IMPORTER_ID}.dark-oled`) }
                    : {})
            };

            const name = resolveThemeName(options, parsed.name ?? parsed.themeName, 'Matugen Theme', IMPORTER_ID);

            return {
                name,
                appearances,
                sourceMeta: {
                    format: IMPORTER_ID,
                    ...(typeof parsed.image === 'string' ? { image: parsed.image } : {}),
                    ...(typeof parsed.mode === 'string' ? { mode: parsed.mode } : {})
                }
            };
        }
    });
}
