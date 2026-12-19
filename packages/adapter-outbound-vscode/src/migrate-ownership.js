import { isPlainObject } from './is-plain-object.js';
import { trackValues } from './track-values.js';

/**
 * Legacy records lack original values. Only claim entries present in the saved theme.
 * @param {Record<string, any>} legacy
 * @param {Record<string, unknown>} document
 * @returns {Record<string, any>}
 */
export function migrateOwnership(legacy, document) {
    /** @param {unknown} values @param {string[]} [keys] */
    function recorded(values, keys = []) {
        if (!isPlainObject(values)) return {};
        return trackValues({}, Object.fromEntries(Object.entries(values).filter(([key]) => keys.includes(key))));
    }
    const rules = Array.isArray(document.tokenColors) ? document.tokenColors.filter((rule) =>
        isPlainObject(rule) && typeof rule.name === 'string' && legacy.tokenRuleNames?.includes(rule.name)
    ) : [];
    return {
        ...legacy,
        owned: {
            colors: recorded(document.colors, legacy.colorKeys),
            rules,
            semantic: recorded(document.semanticTokenColors, legacy.semanticKeys),
            flags: legacy.managedSemanticEnabled && document.semanticHighlighting === true ? { enabled: { applied: true } } : {},
            hadRuleArray: rules.length === 0,
            hadSemanticRules: !legacy.semanticKeys?.length
        }
    };
}
