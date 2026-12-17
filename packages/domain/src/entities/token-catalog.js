import { InvalidTokenError } from '../errors/domain-errors.js';

/**
 * VSCode color-theme token catalog (SSOT, v1).
 *
 * Consolidates the 190 workbench color IDs, 26 TextMate token rules, and
 * 4 semantic token keys, and provides `createTokenCatalog(patches)` for
 * declarative `add`, `remove`, and `override` patching.
 *
 * @typedef {string} VscodeColorKey
 * @typedef {string} VscodeTokenRuleKey
 * @typedef {string} VscodeSemanticKey
 * @typedef {{ key: string, fontStyle: string, scopes: readonly string[] }} VscodeTokenRule
 * @typedef {{
 *   add?: readonly string[],
 *   remove?: readonly string[],
 *   override?: Record<string, string>
 * }} KeyPatch
 * @typedef {{
 *   add?: readonly VscodeTokenRule[],
 *   remove?: readonly string[],
 *   override?: Record<string, { fontStyle?: string, scopes?: readonly string[] }> | readonly { key: string, fontStyle?: string, scopes?: readonly string[] }[]
 * }} TokenRulePatch
 * @typedef {{
 *   colors?: KeyPatch,
 *   tokenRules?: TokenRulePatch,
 *   semanticKeys?: KeyPatch
 * }} TokenCatalogPatches
 * @typedef {{
 *   colorKeys: readonly string[],
 *   tokenRules: readonly VscodeTokenRule[],
 *   tokenRuleKeys: readonly string[],
 *   semanticKeys: readonly string[],
 *   isColorKey: (key: string) => boolean,
 *   isTokenRule: (key: string) => boolean,
 *   isSemanticKey: (key: string) => boolean
 * }} TokenCatalog
 */

/** Base chrome + text (10). */
export const VSCODE_BASE_KEYS = Object.freeze([
    'focusBorder',
    'foreground',
    'disabledForeground',
    'descriptionForeground',
    'errorForeground',
    'icon.foreground',
    'widget.border',
    'widget.shadow',
    'selection.background',
    'sash.hoverBorder'
]);

/** Buttons + checkboxes (10). */
export const VSCODE_BUTTON_KEYS = Object.freeze([
    'button.background',
    'button.foreground',
    'button.border',
    'button.separator',
    'button.hoverBackground',
    'button.secondaryBackground',
    'button.secondaryForeground',
    'button.secondaryHoverBackground',
    'checkbox.background',
    'checkbox.border'
]);

/** Dropdowns + inputs (8). */
export const VSCODE_INPUT_KEYS = Object.freeze([
    'dropdown.background',
    'dropdown.border',
    'dropdown.foreground',
    'dropdown.listBackground',
    'input.background',
    'input.border',
    'input.foreground',
    'input.placeholderForeground'
]);

/** Scrollbar + badges + progress (6). */
export const VSCODE_BADGE_KEYS = Object.freeze([
    'scrollbarSlider.background',
    'scrollbarSlider.hoverBackground',
    'scrollbarSlider.activeBackground',
    'badge.background',
    'badge.foreground',
    'progressBar.background'
]);

/** Lists + trees (10). */
export const VSCODE_LIST_KEYS = Object.freeze([
    'list.activeSelectionBackground',
    'list.activeSelectionForeground',
    'list.inactiveSelectionBackground',
    'list.inactiveSelectionForeground',
    'list.hoverBackground',
    'list.hoverForeground',
    'list.focusOutline',
    'list.highlightForeground',
    'list.errorForeground',
    'list.warningForeground'
]);

/** Activity bar (10). */
export const VSCODE_ACTIVITY_KEYS = Object.freeze([
    'activityBar.background',
    'activityBar.foreground',
    'activityBar.inactiveForeground',
    'activityBar.border',
    'activityBar.activeBackground',
    'activityBar.activeBorder',
    'modernActivityBarItem.activeBackground',
    'modernActivityBarItem.activeForeground',
    'activityBarBadge.background',
    'activityBarBadge.foreground'
]);

/** Side bar (7). */
export const VSCODE_SIDEBAR_KEYS = Object.freeze([
    'sideBar.background',
    'sideBar.foreground',
    'sideBar.border',
    'sideBarTitle.foreground',
    'sideBarSectionHeader.background',
    'sideBarSectionHeader.foreground',
    'sideBarSectionHeader.border'
]);

/** Editor groups + tabs (36). */
export const VSCODE_TABS_KEYS = Object.freeze([
    'editorGroup.border',
    'editorGroup.dropBackground',
    'editorGroupHeader.tabsBackground',
    'editorGroupHeader.tabsBorder',
    'editorGroupHeader.border',
    'tab.activeBackground',
    'tab.activeForeground',
    'tab.activeBorderTop',
    'tab.inactiveBackground',
    'tab.inactiveForeground',
    'tab.hoverBackground',
    'tab.hoverForeground',
    'tab.border',
    'tab.divider',
    'tab.selectedBackground',
    'tab.selectedForeground',
    'tab.unfocusedActiveBackground',
    'tab.unfocusedActiveForeground',
    'tab.unfocusedHoverBackground',
    'tab.unfocusedHoverForeground',
    'tab.unfocusedInactiveBackground',
    'tab.unfocusedInactiveForeground',
    'modernTab.activeBackground',
    'modernTab.activeForeground',
    'modernTab.hoverBackground',
    'modernTab.hoverForeground',
    'modernEditorTab.activeBackground',
    'modernEditorTab.activeForeground',
    'modernEditorTab.inactiveBackground',
    'modernEditorTab.hoverBackground',
    'modernEditorTab.hoverForeground',
    'modernEditorTab.activeHoverBackground',
    'modernEditorTab.activeActionBackground',
    'modernEditorTab.hoverActionBackground',
    'modernEditorTab.activeHoverActionBackground',
    'modernEditorTab.selectedActionBackground'
]);

/** Editor core and breadcrumbs (32). */
export const VSCODE_EDITOR_KEYS = Object.freeze([
    'editor.background',
    'editor.foreground',
    'editor.border',
    'editorGutter.background',
    'breadcrumb.background',
    'breadcrumb.foreground',
    'breadcrumb.focusForeground',
    'breadcrumb.activeSelectionForeground',
    'editorLineNumber.foreground',
    'editorLineNumber.activeForeground',
    'editorCursor.foreground',
    'editor.selectionBackground',
    'editor.inactiveSelectionBackground',
    'editor.lineHighlightBackground',
    'editorWhitespace.foreground',
    'editorIndentGuide.background',
    'editorIndentGuide.activeBackground',
    'editorBracketMatch.background',
    'editorBracketMatch.border',
    'editor.findMatchBackground',
    'editor.findMatchHighlightBackground',
    'editor.hoverHighlightBackground',
    'editor.rangeHighlightBackground',
    'editorError.foreground',
    'editorWarning.foreground',
    'editorInfo.foreground',
    'editorGutter.addedBackground',
    'editorGutter.modifiedBackground',
    'editorGutter.deletedBackground',
    'editorGutter.addedSecondaryBackground',
    'editorGutter.modifiedSecondaryBackground',
    'editorGutter.deletedSecondaryBackground'
]);

/** Overview ruler marks (6). */
export const VSCODE_OVERVIEW_RULER_KEYS = Object.freeze([
    'editorOverviewRuler.addedForeground',
    'editorOverviewRuler.modifiedForeground',
    'editorOverviewRuler.deletedForeground',
    'editorOverviewRuler.errorForeground',
    'editorOverviewRuler.warningForeground',
    'editorOverviewRuler.infoForeground'
]);

/** Diff editor washes (4). */
export const VSCODE_DIFF_KEYS = Object.freeze([
    'diffEditor.insertedTextBackground',
    'diffEditor.removedTextBackground',
    'diffEditor.insertedLineBackground',
    'diffEditor.removedLineBackground'
]);

/** Git decorations (10). */
export const VSCODE_GIT_KEYS = Object.freeze([
    'gitDecoration.addedResourceForeground',
    'gitDecoration.modifiedResourceForeground',
    'gitDecoration.deletedResourceForeground',
    'gitDecoration.renamedResourceForeground',
    'gitDecoration.untrackedResourceForeground',
    'gitDecoration.ignoredResourceForeground',
    'gitDecoration.conflictingResourceForeground',
    'gitDecoration.stageModifiedResourceForeground',
    'gitDecoration.stageDeletedResourceForeground',
    'gitDecoration.submoduleResourceForeground'
]);

/** Terminal (4). */
export const VSCODE_TERMINAL_KEYS = Object.freeze([
    'terminal.background',
    'terminal.foreground',
    'terminalCursor.foreground',
    'terminal.selectionBackground'
]);

/** Status bar + title bar (12). */
export const VSCODE_STATUS_KEYS = Object.freeze([
    'statusBar.background',
    'statusBar.foreground',
    'statusBar.border',
    'statusBarItem.hoverBackground',
    'statusBar.debuggingBackground',
    'statusBar.debuggingForeground',
    'statusBar.noFolderBackground',
    'titleBar.activeBackground',
    'titleBar.activeForeground',
    'titleBar.inactiveBackground',
    'titleBar.inactiveForeground',
    'titleBar.border'
]);

/** Panel + panel tabs + quick input + notifications (14). */
export const VSCODE_PANEL_KEYS = Object.freeze([
    'panel.background',
    'panel.border',
    'modernPanel.border',
    'panelTitle.activeBorder',
    'panelTitle.activeForeground',
    'panelTitle.inactiveForeground',
    'panelTitleBadge.background',
    'panelTitleBadge.foreground',
    'quickInput.background',
    'quickInput.foreground',
    'quickInputList.focusBackground',
    'notifications.background',
    'notifications.border',
    'notifications.foreground'
]);

/** Markdown text UI (5). */
export const VSCODE_TEXT_KEYS = Object.freeze([
    'textLink.foreground',
    'textLink.activeForeground',
    'textBlockQuote.background',
    'textBlockQuote.border',
    'textCodeBlock.background'
]);

/** Context/right-click menus (6). */
export const VSCODE_MENU_KEYS = Object.freeze([
    'menu.background',
    'menu.foreground',
    'menu.selectionBackground',
    'menu.selectionForeground',
    'menu.separatorBackground',
    'menu.border'
]);

/** All workbench color IDs every emitted file must fill (190). */
export const VSCODE_COLOR_KEYS = Object.freeze([
    ...VSCODE_BASE_KEYS,
    ...VSCODE_BUTTON_KEYS,
    ...VSCODE_INPUT_KEYS,
    ...VSCODE_BADGE_KEYS,
    ...VSCODE_LIST_KEYS,
    ...VSCODE_ACTIVITY_KEYS,
    ...VSCODE_SIDEBAR_KEYS,
    ...VSCODE_TABS_KEYS,
    ...VSCODE_EDITOR_KEYS,
    ...VSCODE_OVERVIEW_RULER_KEYS,
    ...VSCODE_DIFF_KEYS,
    ...VSCODE_GIT_KEYS,
    ...VSCODE_TERMINAL_KEYS,
    ...VSCODE_STATUS_KEYS,
    ...VSCODE_PANEL_KEYS,
    ...VSCODE_TEXT_KEYS,
    ...VSCODE_MENU_KEYS
]);

/** TextMate token rules (26). */
export const VSCODE_TOKEN_RULES = Object.freeze([
    Object.freeze({ key: 'comment', fontStyle: '', scopes: Object.freeze(['comment']) }),
    Object.freeze({ key: 'string', fontStyle: '', scopes: Object.freeze(['string', 'string.tag', 'string.value', 'meta.embedded.assembly', 'meta.preprocessor.string']) }),
    Object.freeze({ key: 'value', fontStyle: '', scopes: Object.freeze(['support.constant.property-value', 'support.constant.font-name', 'support.constant.media-type', 'support.constant.media', 'constant.other.color.rgb-value', 'constant.other.rgb-value', 'support.constant.color', 'punctuation.definition.group.regexp', 'punctuation.definition.group.assertion.regexp', 'punctuation.definition.character-class.regexp', 'punctuation.character.set.begin.regexp', 'punctuation.character.set.end.regexp', 'keyword.operator.negation.regexp', 'support.other.parenthesis.regexp']) }),
    Object.freeze({ key: 'stringRegexp', fontStyle: '', scopes: Object.freeze(['string.regexp', 'constant.regexp', 'constant.character.character-class.regexp', 'constant.other.character-class.set.regexp', 'constant.other.character-class.regexp', 'constant.character.set.regexp']) }),
    Object.freeze({ key: 'number', fontStyle: '', scopes: Object.freeze(['constant.numeric', 'keyword.operator.plus.exponent', 'keyword.operator.minus.exponent', 'meta.preprocessor.numeric']) }),
    Object.freeze({ key: 'constant', fontStyle: '', scopes: Object.freeze(['constant.language', 'variable.other.constant', 'variable.other.enummember', 'constant.character', 'constant.other.option']) }),
    Object.freeze({ key: 'keyword', fontStyle: '', scopes: Object.freeze(['keyword', 'keyword.operator.wordlike', 'keyword.other.unit', 'storage', 'storage.modifier', 'meta.preprocessor', 'entity.name.function.preprocessor', 'punctuation.definition.list.begin.markdown']) }),
    Object.freeze({ key: 'keywordControl', fontStyle: '', scopes: Object.freeze(['keyword.control', 'source.cpp keyword.operator.new', 'keyword.operator.delete', 'keyword.other.using', 'keyword.other.directive.using', 'keyword.other.operator', 'entity.name.operator']) }),
    Object.freeze({ key: 'operator', fontStyle: '', scopes: Object.freeze(['keyword.operator']) }),
    Object.freeze({ key: 'function', fontStyle: '', scopes: Object.freeze(['entity.name.function', 'support.function', 'support.constant.handlebars', 'source.powershell variable.other.member', 'entity.name.operator.custom-literal', 'keyword.operator.or.regexp', 'keyword.control.anchor.regexp']) }),
    Object.freeze({
        key: 'type',
        fontStyle: '',
        scopes: Object.freeze([
            'support.class', 'support.type', 'entity.name.type', 'entity.name.namespace', 'entity.other.attribute',
            'entity.name.scope-resolution', 'entity.name.class', 'storage.type', 'meta.type.cast.expr', 'meta.type.new.expr',
            'support.constant.math', 'support.constant.dom', 'support.constant.json', 'entity.other.inherited-class',
            'punctuation.separator.namespace.ruby', 'storage.type.numeric.go', 'storage.type.byte.go', 'storage.type.boolean.go',
            'storage.type.string.go', 'storage.type.uintptr.go', 'storage.type.error.go', 'storage.type.rune.go',
            'storage.type.cs', 'storage.type.generic.cs', 'storage.type.modifier.cs', 'storage.type.variable.cs',
            'storage.type.annotation.java', 'storage.type.generic.java', 'storage.type.java', 'storage.type.object.array.java',
            'storage.type.primitive.array.java', 'storage.type.primitive.java', 'storage.type.token.java', 'storage.type.groovy',
            'storage.type.annotation.groovy', 'storage.type.parameters.groovy', 'storage.type.generic.groovy',
            'storage.type.object.array.groovy', 'storage.type.primitive.array.groovy', 'storage.type.primitive.groovy'
        ])
    }),
    Object.freeze({ key: 'variable', fontStyle: '', scopes: Object.freeze(['variable', 'meta.definition.variable.name', 'support.variable', 'entity.name.variable', 'constant.other.placeholder', 'meta.object-literal.key']) }),
    Object.freeze({ key: 'property', fontStyle: '', scopes: Object.freeze(['entity.other.attribute-name', 'support.type.property-name', 'support.type.vendored.property-name', 'variable.other.property', 'meta.structure.dictionary.key.python']) }),
    Object.freeze({ key: 'tag', fontStyle: '', scopes: Object.freeze(['entity.name.tag', 'entity.name.tag.css', 'entity.name.tag.less', 'punctuation.definition.tag', 'keyword.operator.quantifier.regexp', 'constant.character.escape']) }),
    Object.freeze({ key: 'interpolation', fontStyle: '', scopes: Object.freeze(['punctuation.definition.template-expression.begin', 'punctuation.definition.template-expression.end', 'punctuation.section.embedded']) }),
    Object.freeze({ key: 'markupHeading', fontStyle: 'bold', scopes: Object.freeze(['markup.heading', 'header']) }),
    Object.freeze({ key: 'markupBold', fontStyle: 'bold', scopes: Object.freeze(['markup.bold']) }),
    Object.freeze({ key: 'markupItalic', fontStyle: 'italic', scopes: Object.freeze(['markup.italic', 'emphasis']) }),
    Object.freeze({ key: 'markupInserted', fontStyle: '', scopes: Object.freeze(['markup.inserted']) }),
    Object.freeze({ key: 'markupDeleted', fontStyle: '', scopes: Object.freeze(['markup.deleted']) }),
    Object.freeze({ key: 'markupChanged', fontStyle: '', scopes: Object.freeze(['markup.changed']) }),
    Object.freeze({ key: 'markdownRaw', fontStyle: '', scopes: Object.freeze(['markup.inline.raw']) }),
    Object.freeze({ key: 'markdownQuote', fontStyle: '', scopes: Object.freeze(['punctuation.definition.quote.begin.markdown']) }),
    Object.freeze({ key: 'link', fontStyle: 'underline', scopes: Object.freeze(['markup.underline.link.markdown']) }),
    Object.freeze({ key: 'diffHeader', fontStyle: '', scopes: Object.freeze(['meta.diff.header']) }),
    Object.freeze({ key: 'invalid', fontStyle: '', scopes: Object.freeze(['invalid']) })
]);

/** Token rule keys in schema order. */
export const VSCODE_TOKEN_RULE_KEYS = Object.freeze(VSCODE_TOKEN_RULES.map((r) => r.key));

/** Semantic tokens (4). */
export const VSCODE_SEMANTIC_KEYS = Object.freeze([
    'newOperator',
    'stringLiteral',
    'customLiteral',
    'numberLiteral'
]);

/** @param {string} key @returns {key is VscodeColorKey} */
export function isVscodeColorKey(key) {
    return VSCODE_COLOR_KEYS.includes(key);
}

/** @param {string} key @returns {key is VscodeTokenRuleKey} */
export function isVscodeTokenRule(key) {
    return VSCODE_TOKEN_RULE_KEYS.includes(key);
}

/** @param {string} key @returns {key is VscodeSemanticKey} */
export function isVscodeSemanticToken(key) {
    return VSCODE_SEMANTIC_KEYS.includes(key);
}

/**
 * Apply add/remove/override patches to a string key list.
 * @param {readonly string[]} baseKeys
 * @param {KeyPatch | undefined} patch
 * @param {string} section
 * @returns {readonly string[]}
 */
function applyKeyPatch(baseKeys, patch, section) {
    if (!patch) return baseKeys;
    const keys = [...baseKeys];

    if (patch.remove) {
        for (const key of patch.remove) {
            const idx = keys.indexOf(key);
            if (idx === -1) {
                throw new InvalidTokenError(`Cannot remove unknown ${section} key '${key}'`);
            }
            keys.splice(idx, 1);
        }
    }

    if (patch.override) {
        for (const [oldKey, newKey] of Object.entries(patch.override)) {
            if (typeof newKey !== 'string' || newKey.length === 0) {
                throw new InvalidTokenError(`Invalid ${section} override target for '${oldKey}'`);
            }
            const idx = keys.indexOf(oldKey);
            if (idx === -1) {
                throw new InvalidTokenError(`Cannot override unknown ${section} key '${oldKey}'`);
            }
            if (newKey !== oldKey && keys.includes(newKey)) {
                throw new InvalidTokenError(`Override target '${newKey}' already exists in ${section}`);
            }
            keys[idx] = newKey;
        }
    }

    if (patch.add) {
        for (const key of patch.add) {
            if (typeof key !== 'string' || key.length === 0) {
                throw new InvalidTokenError(`Invalid ${section} key to add: ${JSON.stringify(key)}`);
            }
            if (keys.includes(key)) {
                throw new InvalidTokenError(`Duplicate ${section} key '${key}'`);
            }
            keys.push(key);
        }
    }

    return Object.freeze(keys);
}

/**
 * Normalize and freeze a TextMate token rule.
 * @param {VscodeTokenRule} rule
 * @returns {VscodeTokenRule}
 */
function freezeTokenRule(rule) {
    if (!rule || typeof rule.key !== 'string' || rule.key.length === 0) {
        throw new InvalidTokenError(`Invalid token rule key: ${JSON.stringify(rule)}`);
    }
    if (!Array.isArray(rule.scopes) || rule.scopes.length === 0 || rule.scopes.some((s) => typeof s !== 'string' || s.length === 0)) {
        throw new InvalidTokenError(`Token rule '${rule.key}' must have a non-empty string[] scopes list`);
    }
    const fontStyle = rule.fontStyle ?? '';
    if (typeof fontStyle !== 'string') {
        throw new InvalidTokenError(`Token rule '${rule.key}' fontStyle must be a string`);
    }
    return Object.freeze({
        key: rule.key,
        fontStyle,
        scopes: Object.freeze([...rule.scopes])
    });
}

/**
 * Apply add/remove/override patches to TextMate token rules.
 * @param {readonly VscodeTokenRule[]} baseRules
 * @param {TokenRulePatch | undefined} patch
 * @returns {readonly VscodeTokenRule[]}
 */
function applyTokenRulePatch(baseRules, patch) {
    if (!patch) return baseRules;
    const rules = [...baseRules];

    if (patch.remove) {
        for (const key of patch.remove) {
            const idx = rules.findIndex((r) => r.key === key);
            if (idx === -1) {
                throw new InvalidTokenError(`Cannot remove unknown token rule '${key}'`);
            }
            rules.splice(idx, 1);
        }
    }

    if (patch.override) {
        const entries = Array.isArray(patch.override)
            ? patch.override.map((item) => [item.key, item])
            : Object.entries(patch.override);
        for (const [key, update] of entries) {
            const idx = rules.findIndex((r) => r.key === key);
            if (idx === -1) {
                throw new InvalidTokenError(`Cannot override unknown token rule '${key}'`);
            }
            const current = rules[idx];
            rules[idx] = freezeTokenRule({
                key,
                fontStyle: update.fontStyle !== undefined ? update.fontStyle : current.fontStyle,
                scopes: update.scopes !== undefined ? update.scopes : current.scopes
            });
        }
    }

    if (patch.add) {
        for (const rule of patch.add) {
            const frozen = freezeTokenRule(rule);
            if (rules.some((r) => r.key === frozen.key)) {
                throw new InvalidTokenError(`Duplicate token rule '${frozen.key}'`);
            }
            rules.push(frozen);
        }
    }

    return Object.freeze(rules);
}

/**
 * Build a declarative VSCode token catalog with optional add/remove/override patches.
 * @param {TokenCatalogPatches} [patches]
 * @returns {TokenCatalog}
 */
export function createTokenCatalog(patches = {}) {
    const colorKeys = applyKeyPatch(VSCODE_COLOR_KEYS, patches.colors, 'color');
    const tokenRules = applyTokenRulePatch(VSCODE_TOKEN_RULES, patches.tokenRules);
    const tokenRuleKeys = Object.freeze(tokenRules.map((r) => r.key));
    const semanticKeys = applyKeyPatch(VSCODE_SEMANTIC_KEYS, patches.semanticKeys, 'semantic');

    const colorSet = new Set(colorKeys);
    const ruleSet = new Set(tokenRuleKeys);
    const semanticSet = new Set(semanticKeys);

    return Object.freeze({
        colorKeys,
        tokenRules,
        tokenRuleKeys,
        semanticKeys,
        isColorKey: (key) => colorSet.has(key),
        isTokenRule: (key) => ruleSet.has(key),
        isSemanticKey: (key) => semanticSet.has(key)
    });
}

/** Default SSOT token catalog (190 workbench colors, 26 TextMate rules, 4 semantic keys). */
export const DEFAULT_TOKEN_CATALOG = createTokenCatalog();
