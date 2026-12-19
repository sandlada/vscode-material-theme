import { DomainValidationError, InvalidTokenError } from '../errors/index.js';
import { formatHex } from '../primitives/color-math/index.js';
import { DEFAULT_TOKEN_CATALOG } from './default-token-catalog.js';
import { assertMappingMatchesCatalog } from './assert-mapping-matches-catalog.js';

/**
 * Resolve one mapping value to a static hex string (`#rrggbb` or `#rrggbbaa`).
 * @param {Record<string, number>} schemeAppearance
 * @param {string} key
 * @param {import('./token-mapping.js').VscodeColorValue} value
 * @param {Record<string, number>} semanticInts
 * @returns {string}
 */
function resolveColorToHex(schemeAppearance, key, value, semanticInts) {
    if (typeof value === 'string') {
        if (!(value in schemeAppearance)) {
            throw new InvalidTokenError(`mapping role '${value}' for '${key}' missing from generated scheme`);
        }
        return formatHex(schemeAppearance[value]);
    }
    if (value && typeof value === 'object' && value.palette !== undefined) {
        const int = semanticInts[key];
        if (typeof int !== 'number') {
            throw new InvalidTokenError(`semantic palette '${key}' unresolved (no frozen tone for '${value.palette}')`);
        }
        return `${formatHex(int)}${value.alpha ?? ''}`;
    }
    if (value && typeof value === 'object' && typeof value.role === 'string' && typeof value.alpha === 'string') {
        if (!(value.role in schemeAppearance)) {
            throw new InvalidTokenError(`mapping role '${value.role}' for '${key}' missing from generated scheme`);
        }
        return `${formatHex(schemeAppearance[value.role])}${value.alpha}`;
    }
    throw new InvalidTokenError(`invalid mapping value for '${key}': ${JSON.stringify(value)}`);
}

/**
 * Build a VSCode color-theme JSON document for a single appearance.
 *
 * @param {{
 *   name: string,
 *   schemeAppearance: Record<string, number>,
 *   mapping: { colors: Record<string, import('./token-mapping.js').VscodeColorValue> },
 *   syntaxHex: { tokenColors: Record<string, string>, semanticColors: Record<string, string> },
 *   semanticInts: Record<string, number>,
 *   catalog?: import('./token-catalog.js').TokenCatalog
 * }} params
 * @returns {{
 *   $schema: 'vscode://schemas/color-theme',
 *   name: string,
 *   colors: Record<string, string>,
 *   tokenColors: Array<{ name: string, scope: readonly string[], settings: { foreground: string, fontStyle?: string } }>,
 *   semanticHighlighting: true,
 *   semanticTokenColors: Record<string, string>
 * }}
 */
export function buildThemeDocument({
    name,
    schemeAppearance,
    mapping,
    syntaxHex,
    semanticInts,
    catalog = DEFAULT_TOKEN_CATALOG
}) {
    if (typeof name !== 'string' || name.length === 0) {
        throw new DomainValidationError('buildThemeDocument requires a non-empty theme name');
    }
    if (!schemeAppearance || typeof schemeAppearance !== 'object') {
        throw new DomainValidationError('buildThemeDocument requires schemeAppearance');
    }
    if (!syntaxHex || typeof syntaxHex !== 'object' || !syntaxHex.tokenColors || !syntaxHex.semanticColors) {
        throw new DomainValidationError('buildThemeDocument requires syntaxHex with tokenColors and semanticColors');
    }

    assertMappingMatchesCatalog(mapping, catalog, name);

    const colors = {};
    for (const key of catalog.colorKeys) {
        colors[key] = resolveColorToHex(schemeAppearance, key, mapping.colors[key], semanticInts ?? {});
    }

    const tokenColors = catalog.tokenRules.map((rule) => {
        const foreground = syntaxHex.tokenColors[rule.key];
        if (typeof foreground !== 'string') {
            throw new InvalidTokenError(`syntaxHex.tokenColors missing '${rule.key}'`);
        }
        const settings = { foreground };
        if (rule.fontStyle) settings.fontStyle = rule.fontStyle;
        return { name: rule.key, scope: [...rule.scopes], settings };
    });

    const semanticTokenColors = {};
    for (const key of catalog.semanticKeys) {
        const color = syntaxHex.semanticColors[key];
        if (typeof color !== 'string') {
            throw new InvalidTokenError(`syntaxHex.semanticColors missing '${key}'`);
        }
        semanticTokenColors[key] = color;
    }

    return {
        $schema: 'vscode://schemas/color-theme',
        name,
        colors,
        tokenColors,
        semanticHighlighting: true,
        semanticTokenColors
    };
}
