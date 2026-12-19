import { DomainValidationError } from '@md3-theme/domain';
import { normalizeAppearanceRoles, resolveThemeName } from './normalize/index.js';
import { parseXmlDocument } from './xml-parser.js';

const IMPORTER_ID = 'xml-theme';

const ANDROID_PREFIXES = [
    { prefix: 'md_theme_light_', appearance: 'light' },
    { prefix: 'md_theme_dark_oled_', appearance: 'dark-oled' },
    { prefix: 'md_theme_dark-oled_', appearance: 'dark-oled' },
    { prefix: 'md_theme_amoled_', appearance: 'dark-oled' },
    { prefix: 'md_theme_dark_', appearance: 'dark' }
];

/**
 * Strip leading XML declaration/comments to inspect the root tag cheaply.
 * @param {unknown} input
 * @returns {string}
 */
function stripXmlPreamble(input) {
    if (typeof input !== 'string') return '';
    return input
        .replace(/^\uFEFF/, '')
        .replace(/^(\s*(<\?[\s\S]*?\?>|<!--[\s\S]*?-->))*\s*/, '');
}

/**
 * Parse Android `<resources><color name="md_theme_light_primary">#...</color></resources>`.
 * @param {import('./xml-parser.js').XmlElement} root
 * @param {Record<string, unknown> | undefined} options
 * @returns {import('@md3-theme/application').ImportedThemeData}
 */
function importAndroidResources(root, options) {
    /** @type {Record<string, string>} */
    const lightRaw = Object.create(null);
    /** @type {Record<string, string>} */
    const darkRaw = Object.create(null);
    /** @type {Record<string, string>} */
    const oledRaw = Object.create(null);
    let hasOled = false;

    for (const child of root.children) {
        if (child.tag !== 'color') continue;
        const colorName = child.attrs.name;
        if (typeof colorName !== 'string' || colorName.trim().length === 0) {
            throw new DomainValidationError(`${IMPORTER_ID}: <color> element requires a non-empty 'name' attribute`);
        }

        const matched = ANDROID_PREFIXES.find(({ prefix }) => colorName.startsWith(prefix));
        if (!matched) continue;

        const roleKey = colorName.slice(matched.prefix.length);
        if (roleKey.length === 0) {
            throw new DomainValidationError(`${IMPORTER_ID}: empty role name in '${colorName}'`);
        }

        const target = matched.appearance === 'light' ? lightRaw : matched.appearance === 'dark' ? darkRaw : oledRaw;
        if (Object.hasOwn(target, roleKey)) throw new DomainValidationError(IMPORTER_ID + ': duplicate role ' + colorName);
        const hexValue = child.text.trim();
        if (matched.appearance === 'light') {
            lightRaw[roleKey] = hexValue;
        } else if (matched.appearance === 'dark') {
            darkRaw[roleKey] = hexValue;
        } else {
            hasOled = true;
            oledRaw[roleKey] = hexValue;
        }
    }

    if (Object.keys(lightRaw).length === 0 || Object.keys(darkRaw).length === 0) {
        throw new DomainValidationError(
            `${IMPORTER_ID}: <resources> must contain both md_theme_light_* and md_theme_dark_* color entries`
        );
    }

    const appearances = {
        light: normalizeAppearanceRoles(lightRaw, `${IMPORTER_ID}.light`, true),
        dark: normalizeAppearanceRoles(darkRaw, `${IMPORTER_ID}.dark`),
        ...(hasOled ? { 'dark-oled': normalizeAppearanceRoles(oledRaw, `${IMPORTER_ID}.dark-oled`) } : {})
    };

    const name = resolveThemeName(options, root.attrs.name, 'Android MD3 Theme', IMPORTER_ID);

    return {
        name,
        appearances,
        sourceMeta: { format: IMPORTER_ID, rootTag: 'resources' }
    };
}

/**
 * Parse `<md3-theme name="..."><light><color name="primary">#...</color></light><dark>...</dark></md3-theme>`.
 * @param {import('./xml-parser.js').XmlElement} root
 * @param {Record<string, unknown> | undefined} options
 * @returns {import('@md3-theme/application').ImportedThemeData}
 */
function importMd3ThemeXml(root, options) {
    /** @type {Record<string, Record<string, string>>} */
    const rawAppearances = {};

    for (const section of root.children) {
        const key = section.tag === 'amoled' ? 'dark-oled' : section.tag;
        if (key !== 'light' && key !== 'dark' && key !== 'dark-oled') {
            throw new DomainValidationError(`${IMPORTER_ID}: unexpected section '<${section.tag}>' in <md3-theme>`);
        }

        /** @type {Record<string, string>} */
        const roles = Object.create(null);
        if (Object.hasOwn(rawAppearances, key)) throw new DomainValidationError(IMPORTER_ID + ": duplicate appearance " + key);
        for (const child of section.children) {
            if (child.tag !== 'color') {
                throw new DomainValidationError(
                    `${IMPORTER_ID}: expected <color> inside <${section.tag}>, got <${child.tag}>`
                );
            }
            const roleName = child.attrs.name;
            if (typeof roleName !== 'string' || roleName.trim().length === 0) {
                throw new DomainValidationError(
                    `${IMPORTER_ID}: <color> inside <${section.tag}> requires a non-empty 'name' attribute`
                );
            }
            if (Object.hasOwn(roles, roleName.trim())) throw new DomainValidationError(IMPORTER_ID + ": duplicate role " + roleName);
            roles[roleName.trim()] = child.text.trim();
        }
        rawAppearances[key] = roles;
    }

    if (!rawAppearances.light || !rawAppearances.dark) {
        throw new DomainValidationError(`${IMPORTER_ID}: <md3-theme> requires both <light> and <dark> sections`);
    }

    const appearances = {
        light: normalizeAppearanceRoles(rawAppearances.light, `${IMPORTER_ID}.light`, true),
        dark: normalizeAppearanceRoles(rawAppearances.dark, `${IMPORTER_ID}.dark`),
        ...(rawAppearances['dark-oled']
            ? { 'dark-oled': normalizeAppearanceRoles(rawAppearances['dark-oled'], `${IMPORTER_ID}.dark-oled`) }
            : {})
    };

    const name = resolveThemeName(options, root.attrs.name, 'XML MD3 Theme', IMPORTER_ID);

    return {
        name,
        appearances,
        sourceMeta: { format: IMPORTER_ID, rootTag: 'md3-theme' }
    };
}

/**
 * Create a ThemeImporterPort for Android `colors.xml` (`<resources>`) and `<md3-theme>` XML files.
 * @returns {import('@md3-theme/application').ThemeImporterPort}
 */
export function createXmlThemeImporter() {
    return Object.freeze({
        id: IMPORTER_ID,

        supports(input) {
            const head = stripXmlPreamble(input);
            return /^<(resources|md3-theme)[\s>]/.test(head);
        },

        importTheme(rawContent, options) {
            if (typeof rawContent !== 'string') {
                throw new DomainValidationError(`${IMPORTER_ID}: expected XML string input`);
            }
            const root = parseXmlDocument(rawContent);
            if (root.tag === 'resources') {
                return importAndroidResources(root, options);
            }
            if (root.tag === 'md3-theme') {
                return importMd3ThemeXml(root, options);
            }
            throw new DomainValidationError(
                `${IMPORTER_ID}: unsupported root XML element '<${root.tag}>' (expected <resources> or <md3-theme>)`
            );
        }
    });
}
