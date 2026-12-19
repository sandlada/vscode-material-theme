import { deepEqual } from './deep-equal.js';
import { isPlainObject } from './is-plain-object.js';

/** @param {Record<string, unknown>} current @param {Record<string, { before?: unknown, applied: unknown }>} owned */
function restoreValues(current, owned) {
    const restored = { ...current };
    for (const [key, { before, applied }] of Object.entries(owned)) {
        if (!Object.hasOwn(restored, key) || !deepEqual(restored[key], applied)) continue;
        if (before === undefined) delete restored[key];
        else restored[key] = before;
    }
    return restored;
}

/**
 * Match extension rules from the end of the list where they were appended.
 * @param {unknown[]} current
 * @param {unknown[]} owned
 * @returns {unknown[]}
 */
function restoreRules(current, owned) {
    const rules = [...current];
    for (const rule of [...owned].reverse()) {
        for (let index = rules.length - 1; index >= 0; index--) {
            if (!deepEqual(rules[index], rule)) continue;
            rules.splice(index, 1);
            break;
        }
    }
    return rules;
}

/** @param {Record<string, unknown>} section @param {string} selector @returns {Record<string, unknown>} */
function readScoped(section, selector) {
    const block = section[selector];
    return isPlainObject(block) ? block : {};
}

/**
 * @param {Record<string, unknown>} section
 * @param {string} selector
 * @param {Record<string, unknown>} block
 * @returns {Record<string, unknown>}
 */
function replaceScoped(section, selector, block) {
    const result = { ...section };
    if (Object.keys(block).length) result[selector] = block;
    else delete result[selector];
    return result;
}

/**
 * Restore previously managed settings from the three customization sections.
 * @param {Record<string, unknown>[]} current
 * @param {import('./vscode-theme-sink.js').ManagedCustomizations | undefined} previous
 * @returns {Record<string, unknown>[]}
 */
export function restoreSettings(current, previous) {
    if (!previous) return current;
    const selector = previous.themeSelector;
    const [colors, tokens, semantic] = selector
        ? current.map((section) => readScoped(section, selector))
        : current;
    const baseTokens = { ...tokens };
    if (Array.isArray(tokens.textMateRules)) {
        const remaining = restoreRules(tokens.textMateRules, previous.owned.rules);
        if (remaining.length || previous.owned.hadRuleArray) baseTokens.textMateRules = remaining;
        else delete baseTokens.textMateRules;
    }
    const baseSemantic = restoreValues(semantic, previous.owned.flags);
    if (isPlainObject(semantic.rules)) {
        const remaining = restoreValues(semantic.rules, previous.owned.semantic);
        if (Object.keys(remaining).length || previous.owned.hadSemanticRules) baseSemantic.rules = remaining;
        else delete baseSemantic.rules;
    }
    const restored = [restoreValues(colors, previous.owned.colors), baseTokens, baseSemantic];
    return selector ? current.map((section, index) => replaceScoped(section, selector, restored[index])) : restored;
}
