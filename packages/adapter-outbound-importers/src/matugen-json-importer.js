import { DomainValidationError, InvalidTokenError } from '@md3-theme/domain';
import { decodeMatugenColor } from './matugen-color.js';
import {
    isKnownAppearanceRole,
    normalizeAppearanceRoles,
    parseJsonObject,
    resolveThemeName,
    toCamelRole,
    tryParseJsonObject
} from './normalize/index.js';

const IMPORTER_ID = 'matugen-json';
const APPEARANCE_KEYS = new Set(['light', 'dark', 'amoled']);

/**
 * Locate the end of the first export without treating braces in strings as
 * delimiters. JSON.parse still validates the entire first document.
 * @param {string} text Trimmed file contents.
 * @returns {string}
 */
function firstExport(text) {
    if (!text.startsWith('{')) return text;
    let depth = 0;
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted && ch === '\\') {
            i++;
        } else if (ch === '"') {
            quoted = !quoted;
        } else if (!quoted && ch === '{') {
            depth++;
        } else if (!quoted && ch === '}' && --depth === 0) {
            return text.slice(0, i + 1);
        }
    }
    return text;
}

/**
 * Accept appended copies only when every export is textually identical.
 * @param {unknown} input
 * @returns {Record<string, unknown>}
 */
function parseMatugenExport(input) {
    if (typeof input !== 'string') return parseJsonObject(input, IMPORTER_ID);
    const text = input.trim();
    const first = firstExport(text);
    const parsed = parseJsonObject(first, IMPORTER_ID);
    let rest = text.slice(first.length).trimStart();
    while (rest) {
        if (!rest.startsWith(first)) {
            throw new DomainValidationError(
                'Matugen JSON contains different exports or trailing data. Export one theme to a new file using > instead of >>.'
            );
        }
        rest = rest.slice(first.length).trimStart();
    }
    return parsed;
}

/**
 * Extract a color string from a Matugen color entry.
 * Accept a legacy string or a wrapped Matugen color value.
 * @param {unknown} entry
 * @param {string} label
 * @returns {string}
 */
function readColorValue(entry, label) {
    if (typeof entry === 'string') return entry;
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const obj = /** @type {Record<string, unknown>} */ (entry);
        for (const field of ['color', 'hex', 'hex_stripped', 'rgb', 'rgba', 'hsl', 'hsla']) {
            if (typeof obj[field] === 'string') return obj[field];
        }
    }
    throw new DomainValidationError(`${label}: expected a Matugen color string or color object`);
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
 * Matugen custom colors have six related entries. Identify complete sets so
 * extensions remain metadata and misspelled MD3 roles still fail validation.
 * @param {Record<string, string>} raw
 * @returns {Set<string>}
 */
function findCustomColorKeys(raw) {
    const custom = new Set();
    for (const key of Object.keys(raw)) {
        if (!key.endsWith('_source')) continue;
        const name = key.slice(0, -'_source'.length);
        const group = [key, name + '_value', name, 'on_' + name, name + '_container', 'on_' + name + '_container'];
        if (!group.every((entry) => Object.hasOwn(raw, entry))) continue;
        if (group.some((entry) => isKnownAppearanceRole(toCamelRole(entry)))) {
            throw new InvalidTokenError(`Matugen custom color '${name}' overlaps a standard MD3 role`);
        }
        for (const entry of group) custom.add(entry);
    }
    return custom;
}

/**
 * @param {Record<string, string>} raw
 * @param {'light' | 'dark' | 'dark-oled'} appearance
 * @returns {{ roles: Record<string, number>, sourceColor?: string, customColors: Record<string, string> }}
 */
function normalizeMatugenAppearance(raw, appearance) {
    const label = `${IMPORTER_ID}.${appearance}`;
    const roles = Object.create(null);
    const customKeys = findCustomColorKeys(raw);
    const customColors = Object.create(null);
    let sourceColor;
    for (const [key, value] of Object.entries(raw)) {
        const color = decodeMatugenColor(value, `${label}.${key}`);
        if (toCamelRole(key) === 'sourceColor') {
            if (sourceColor !== undefined) throw new InvalidTokenError(`${label}: duplicate source color`);
            sourceColor = color;
        } else if (customKeys.has(key)) {
            customColors[key] = color;
        } else {
            roles[key] = color;
        }
    }
    return { roles: normalizeAppearanceRoles(roles, label, appearance === 'light'), sourceColor, customColors };
}

/**
 * Create a ThemeImporterPort for Matugen scheme JSON exports.
 * @returns {import('@md3-theme/application').ThemeImporterPort}
 */
export function createMatugenJsonImporter() {
    return Object.freeze({
        id: IMPORTER_ID,

        supports(input) {
            const parsed = tryParseJsonObject(typeof input === 'string' ? firstExport(input.trim()) : input);
            if (!parsed || !parsed.colors || typeof parsed.colors !== 'object' || Array.isArray(parsed.colors)) {
                return false;
            }
            const colors = /** @type {Record<string, unknown>} */ (parsed.colors);
            return isAppearanceKeyedColors(colors) || isRoleKeyedColors(colors);
        },

        importTheme(rawContent, options) {
            const parsed = parseMatugenExport(rawContent);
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
                        lightRaw[role] = readColorValue(val, `${IMPORTER_ID}.colors.light.${role}`);
                    }
                }
                if (colors.dark && typeof colors.dark === 'object') {
                    hasDark = true;
                    for (const [role, val] of Object.entries(colors.dark)) {
                        darkRaw[role] = readColorValue(val, `${IMPORTER_ID}.colors.dark.${role}`);
                    }
                }
                if (colors.amoled && typeof colors.amoled === 'object') {
                    hasAmoled = true;
                    for (const [role, val] of Object.entries(colors.amoled)) {
                        amoledRaw[role] = readColorValue(val, `${IMPORTER_ID}.colors.amoled.${role}`);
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
                        lightRaw[role] = readColorValue(roleObj.light, `${IMPORTER_ID}.colors.${role}.light`);
                    }
                    if (roleObj.dark !== undefined) {
                        hasDark = true;
                        darkRaw[role] = readColorValue(roleObj.dark, `${IMPORTER_ID}.colors.${role}.dark`);
                    }
                    if (roleObj.amoled !== undefined) {
                        hasAmoled = true;
                        amoledRaw[role] = readColorValue(roleObj.amoled, `${IMPORTER_ID}.colors.${role}.amoled`);
                    }
                    if (roleObj.default !== undefined) {
                        const defaultHex = readColorValue(roleObj.default, `${IMPORTER_ID}.colors.${role}.default`);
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

            const light = normalizeMatugenAppearance(lightRaw, 'light');
            const dark = normalizeMatugenAppearance(darkRaw, 'dark');
            const oled = hasAmoled ? normalizeMatugenAppearance(amoledRaw, 'dark-oled') : undefined;
            const appearances = { light: light.roles, dark: dark.roles, ...(oled ? { 'dark-oled': oled.roles } : {}) };
            const sourceColors = {
                ...(light.sourceColor ? { light: light.sourceColor } : {}),
                ...(dark.sourceColor ? { dark: dark.sourceColor } : {}),
                ...(oled?.sourceColor ? { 'dark-oled': oled.sourceColor } : {})
            };

            const customColors = Object.fromEntries(
                [['light', light], ['dark', dark], ['dark-oled', oled]]
                    .filter(([, entry]) => entry && Object.keys(entry.customColors).length)
                    .map(([appearance, entry]) => [appearance, entry.customColors])
            );
            const name = resolveThemeName(options, parsed.name ?? parsed.themeName, 'Matugen Theme', IMPORTER_ID);

            return {
                name,
                appearances,
                sourceMeta: {
                    format: IMPORTER_ID,
                    ...(Object.keys(sourceColors).length ? { sourceColors } : {}),
                    ...(Object.keys(customColors).length ? { customColors } : {}),
                    ...(typeof parsed.image === 'string' ? { image: parsed.image } : {}),
                    ...(typeof parsed.mode === 'string' ? { mode: parsed.mode } : {})
                }
            };
        }
    });
}
