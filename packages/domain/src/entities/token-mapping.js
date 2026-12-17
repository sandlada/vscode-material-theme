import { DomainValidationError, SchemaDriftError } from '../errors/domain-errors.js';
import { DEFAULT_TOKEN_CATALOG } from './token-catalog.js';

/**
 * M3 -> VSCode color-theme mapping (SSOT, v1).
 *
 * @typedef {string | { role: string, alpha: string } | { palette: string, tier: 'text' | 'muted' | 'wash', alpha?: string }} VscodeColorValue
 * @typedef {Record<string, VscodeColorValue>} VscodeColorMap
 * @typedef {Record<string, string>} VscodeTokenMap
 * @typedef {Record<string, string>} VscodeSemanticMap
 * @typedef {'light' | 'dark'} VscodeAppearance
 * @typedef {'default' | 'reduced' | 'high'} VscodeContrastGroup
 * @typedef {{
 *   colors?: Record<string, VscodeColorValue | null>,
 *   tokenRoles?: Record<string, string | null>,
 *   semanticRoles?: Record<string, string | null>
 * }} MappingPatches
 */

/** Appearance- and contrast-neutral workbench entries. */
export const VSCODE_COLOR_BASE = Object.freeze({
    // Base chrome + text
    focusBorder: 'primary',
    foreground: 'onSurface',
    disabledForeground: 'outline',
    descriptionForeground: 'onSurfaceVariant',
    errorForeground: { palette: 'red', tier: 'text' },
    'icon.foreground': 'onSurface',
    'widget.border': 'outlineVariant',
    'widget.shadow': 'shadow',
    'selection.background': { role: 'secondary', alpha: '4d' },
    'sash.hoverBorder': 'primary',
    // Buttons + checkboxes
    'button.background': 'primary',
    'button.foreground': 'onPrimary',
    'button.border': 'outlineVariant',
    'button.separator': 'outlineVariant',
    'button.hoverBackground': 'primary',
    'button.secondaryBackground': 'surfaceContainerHighest',
    'button.secondaryForeground': 'onSurface',
    'button.secondaryHoverBackground': 'surfaceContainerHighest',
    'checkbox.background': 'surfaceContainerHighest',
    'checkbox.border': 'outline',
    // Dropdowns + inputs
    'dropdown.background': 'surfaceContainerHighest',
    'dropdown.border': 'outlineVariant',
    'dropdown.foreground': 'onSurface',
    'input.background': 'surfaceContainerHighest',
    'input.border': 'outlineVariant',
    'input.foreground': 'onSurface',
    'input.placeholderForeground': 'onSurfaceVariant',
    // Scrollbar slider (must stay translucent, alpha <= b3)
    'scrollbarSlider.background': { role: 'onSurfaceVariant', alpha: '66' },
    'scrollbarSlider.hoverBackground': { role: 'onSurfaceVariant', alpha: '99' },
    'scrollbarSlider.activeBackground': { role: 'onSurfaceVariant', alpha: 'b3' },
    'badge.background': 'primary',
    'badge.foreground': 'onPrimary',
    'progressBar.background': 'primary',
    // Lists + trees
    'list.activeSelectionBackground': 'surfaceContainerHighest',
    'list.activeSelectionForeground': 'onSurface',
    'list.inactiveSelectionBackground': 'surfaceContainerHigh',
    'list.inactiveSelectionForeground': 'onSurface',
    'list.hoverBackground': 'surfaceContainerHigh',
    'list.hoverForeground': 'onSurface',
    'list.focusOutline': 'primary',
    'list.highlightForeground': 'primary',
    'list.errorForeground': { palette: 'red', tier: 'text' },
    'list.warningForeground': { palette: 'amber', tier: 'text' },
    // Activity bar
    'activityBar.background': 'surfaceContainerLow',
    'activityBar.foreground': 'onPrimary',
    'activityBar.inactiveForeground': 'onSurfaceVariant',
    'activityBar.border': 'outlineVariant',
    'activityBar.activeBackground': 'primary',
    'activityBar.activeBorder': 'onPrimary',
    'modernActivityBarItem.activeBackground': 'primary',
    'modernActivityBarItem.activeForeground': 'onPrimary',
    'activityBarBadge.background': 'primaryContainer',
    'activityBarBadge.foreground': 'onPrimaryContainer',
    // Side bar
    'sideBar.background': 'surface',
    'sideBar.foreground': 'onSurface',
    'sideBar.border': 'outlineVariant',
    'sideBarTitle.foreground': 'onSurface',
    'sideBarSectionHeader.background': 'surface',
    'sideBarSectionHeader.foreground': 'onSurfaceVariant',
    'sideBarSectionHeader.border': 'outlineVariant',
    // Editor groups + tabs
    'editorGroup.border': 'outlineVariant',
    'editorGroupHeader.tabsBackground': 'surfaceContainerLow',
    'editorGroupHeader.tabsBorder': 'outlineVariant',
    'editorGroupHeader.border': 'outlineVariant',
    'tab.activeBackground': 'primaryContainer',
    'tab.activeForeground': 'onPrimaryContainer',
    'tab.activeBorderTop': 'primary',
    'tab.inactiveBackground': 'surfaceContainerLow',
    'tab.inactiveForeground': 'onSurfaceVariant',
    'tab.hoverBackground': 'surfaceContainerHighest',
    'tab.hoverForeground': 'onSurface',
    'tab.border': 'outlineVariant',
    'tab.divider': 'outlineVariant',
    'tab.selectedBackground': 'surfaceContainerHighest',
    'tab.selectedForeground': 'onSurface',
    'tab.unfocusedActiveBackground': 'surfaceContainer',
    'tab.unfocusedActiveForeground': 'onSurface',
    'tab.unfocusedHoverBackground': 'surfaceContainerHighest',
    'tab.unfocusedHoverForeground': 'onSurface',
    'tab.unfocusedInactiveBackground': 'surfaceContainerLow',
    'tab.unfocusedInactiveForeground': 'onSurfaceVariant',
    'modernTab.activeBackground': 'surfaceContainerHighest',
    'modernTab.activeForeground': 'onSurface',
    'modernTab.hoverBackground': 'surfaceContainerHighest',
    'modernTab.hoverForeground': 'onSurface',
    'modernEditorTab.activeBackground': 'surfaceContainerHighest',
    'modernEditorTab.activeForeground': 'onSurface',
    'modernEditorTab.inactiveBackground': 'surfaceContainerLow',
    'modernEditorTab.hoverBackground': 'surfaceContainerHighest',
    'modernEditorTab.hoverForeground': 'onSurfaceVariant',
    'modernEditorTab.activeHoverBackground': 'surfaceContainerHighest',
    'modernEditorTab.activeActionBackground': 'surfaceContainerHighest',
    'modernEditorTab.hoverActionBackground': 'surfaceContainerHighest',
    'modernEditorTab.activeHoverActionBackground': 'surfaceContainerHighest',
    'modernEditorTab.selectedActionBackground': 'surfaceContainerHighest',
    // Editor core
    'editor.background': 'surface',
    'editor.foreground': 'onSurface',
    'editor.border': 'outlineVariant',
    'editorGutter.background': 'surface',
    'breadcrumb.background': 'surface',
    'breadcrumb.foreground': 'onSurfaceVariant',
    'breadcrumb.focusForeground': 'onSurface',
    'breadcrumb.activeSelectionForeground': 'onSurface',
    'editorLineNumber.activeForeground': 'onSurface',
    'editorCursor.foreground': 'primary',
    'editor.selectionBackground': 'surfaceContainerHighest',
    'editor.inactiveSelectionBackground': 'surfaceContainerHigh',
    'editor.lineHighlightBackground': 'surfaceContainer',
    'editorWhitespace.foreground': 'outlineVariant',
    'editorIndentGuide.background': 'outlineVariant',
    'editorIndentGuide.activeBackground': 'outline',
    'editorBracketMatch.border': 'outline',
    // Diagnostics + git gutter bars
    'editorError.foreground': { palette: 'red', tier: 'text' },
    'editorWarning.foreground': { palette: 'amber', tier: 'text' },
    'editorInfo.foreground': { palette: 'blue', tier: 'text' },
    'editorGutter.addedBackground': { palette: 'green', tier: 'text' },
    'editorGutter.modifiedBackground': { palette: 'blue', tier: 'text' },
    'editorGutter.deletedBackground': { palette: 'red', tier: 'text' },
    'editorGutter.addedSecondaryBackground': { palette: 'green', tier: 'text', alpha: '99' },
    'editorGutter.modifiedSecondaryBackground': { palette: 'blue', tier: 'text', alpha: '99' },
    'editorGutter.deletedSecondaryBackground': { palette: 'red', tier: 'text', alpha: '99' },
    // Overview ruler marks
    'editorOverviewRuler.addedForeground': { palette: 'green', tier: 'text', alpha: '99' },
    'editorOverviewRuler.modifiedForeground': { palette: 'blue', tier: 'text', alpha: '99' },
    'editorOverviewRuler.deletedForeground': { palette: 'red', tier: 'text', alpha: '99' },
    'editorOverviewRuler.errorForeground': { palette: 'red', tier: 'text', alpha: '99' },
    'editorOverviewRuler.warningForeground': { palette: 'amber', tier: 'text', alpha: '99' },
    'editorOverviewRuler.infoForeground': { palette: 'blue', tier: 'text', alpha: '99' },
    // Git decorations
    'gitDecoration.addedResourceForeground': { palette: 'green', tier: 'text' },
    'gitDecoration.modifiedResourceForeground': { palette: 'blue', tier: 'text' },
    'gitDecoration.deletedResourceForeground': { palette: 'red', tier: 'text' },
    'gitDecoration.renamedResourceForeground': { palette: 'purple', tier: 'text' },
    'gitDecoration.untrackedResourceForeground': { palette: 'green', tier: 'text' },
    'gitDecoration.ignoredResourceForeground': { palette: 'gray', tier: 'muted' },
    'gitDecoration.conflictingResourceForeground': { palette: 'red', tier: 'text' },
    'gitDecoration.stageModifiedResourceForeground': { palette: 'amber', tier: 'text' },
    'gitDecoration.stageDeletedResourceForeground': { palette: 'red', tier: 'text' },
    'gitDecoration.submoduleResourceForeground': { palette: 'blue', tier: 'text' },
    // Terminal
    'terminal.background': 'surface',
    'terminal.foreground': 'onSurface',
    'terminalCursor.foreground': 'primary',
    'terminal.selectionBackground': 'surfaceContainerHighest',
    // Status bar + title bar
    'statusBar.background': 'surfaceContainer',
    'statusBar.foreground': 'onSurface',
    'statusBar.border': 'outlineVariant',
    'statusBarItem.hoverBackground': 'surfaceContainerHigh',
    'statusBar.debuggingBackground': 'error',
    'statusBar.debuggingForeground': 'onError',
    'statusBar.noFolderBackground': 'surfaceContainer',
    'titleBar.activeBackground': 'surfaceContainer',
    'titleBar.activeForeground': 'onSurface',
    'titleBar.inactiveBackground': 'surfaceContainerLow',
    'titleBar.inactiveForeground': 'onSurfaceVariant',
    'titleBar.border': 'outlineVariant',
    // Panel + tabs
    'panel.background': 'surface',
    'panel.border': 'outlineVariant',
    'modernPanel.border': 'outlineVariant',
    'panelTitle.activeBorder': 'primary',
    'panelTitle.activeForeground': 'onSurface',
    'panelTitle.inactiveForeground': 'onSurfaceVariant',
    'panelTitleBadge.background': 'primary',
    'panelTitleBadge.foreground': 'onPrimary',
    // Quick input + notifications
    'quickInput.foreground': 'onSurface',
    'notifications.border': 'outlineVariant',
    'notifications.foreground': 'onSurface',
    // Markdown text UI
    'textLink.foreground': 'primary',
    'textLink.activeForeground': 'primary',
    'textBlockQuote.background': 'surfaceContainerHigh',
    'textBlockQuote.border': 'outlineVariant',
    'textCodeBlock.background': 'surfaceContainerLowest',
    // Menus
    'menu.foreground': 'onSurface',
    'menu.selectionForeground': 'onSurface',
    'menu.separatorBackground': 'outlineVariant',
    'menu.border': 'outlineVariant'
});

/** Light-mode top-level popup layer. */
export const VSCODE_COLOR_LIGHT_POPUP = Object.freeze({
    'dropdown.listBackground': 'surfaceBright',
    'menu.background': 'surfaceBright',
    'quickInput.background': 'surface',
    'notifications.background': 'surfaceBright',
    'menu.selectionBackground': 'surfaceContainerHighest',
    'quickInputList.focusBackground': 'surfaceContainerHighest'
});

/** Dark-mode top-level popup layer. */
export const VSCODE_COLOR_DARK_POPUP = Object.freeze({
    'dropdown.listBackground': 'surfaceContainer',
    'menu.background': 'surfaceContainer',
    'quickInput.background': 'surface',
    'notifications.background': 'surfaceContainer',
    'menu.selectionBackground': 'surfaceContainerHighest',
    'quickInputList.focusBackground': 'surfaceContainerHighest'
});

/** Translucent washes + drop feedback. */
export const VSCODE_COLOR_WASH = Object.freeze({
    'editor.findMatchBackground': { role: 'primary', alpha: '66' },
    'editor.findMatchHighlightBackground': { role: 'secondaryContainer', alpha: '66' },
    'editor.hoverHighlightBackground': { role: 'secondaryContainer', alpha: '66' },
    'editor.rangeHighlightBackground': { role: 'secondaryContainer', alpha: '66' },
    'editorBracketMatch.background': { role: 'secondaryContainer', alpha: '66' },
    'editorGroup.dropBackground': { role: 'primary', alpha: '66' }
});

/** Standard-contrast light-only diff washes. */
export const VSCODE_COLOR_LIGHT_STD = Object.freeze({
    'diffEditor.insertedTextBackground': { palette: 'green', tier: 'wash', alpha: '99' },
    'diffEditor.removedTextBackground': { palette: 'red', tier: 'wash', alpha: '99' },
    'diffEditor.insertedLineBackground': { palette: 'green', tier: 'wash', alpha: '66' },
    'diffEditor.removedLineBackground': { palette: 'red', tier: 'wash', alpha: '66' }
});

/** Standard-contrast dark-only diff washes. */
export const VSCODE_COLOR_DARK_STD = Object.freeze({
    'diffEditor.insertedTextBackground': { palette: 'green', tier: 'wash', alpha: '99' },
    'diffEditor.removedTextBackground': { palette: 'red', tier: 'wash', alpha: '99' },
    'diffEditor.insertedLineBackground': { palette: 'green', tier: 'wash', alpha: '66' },
    'diffEditor.removedLineBackground': { palette: 'red', tier: 'wash', alpha: '66' }
});

/** Reduced-only entries. */
export const VSCODE_COLOR_REDUCED = Object.freeze({
    'editorLineNumber.foreground': 'onSurfaceVariant'
});

/** Base line-number color. */
export const VSCODE_COLOR_LINE_NUMBER_BASE = Object.freeze({
    'editorLineNumber.foreground': 'outline'
});

/** Monochrome-only entries. */
export const VSCODE_COLOR_MONOCHROME = Object.freeze({});

/** High-contrast entries. */
export const VSCODE_COLOR_HIGH = Object.freeze({
    'diffEditor.insertedTextBackground': { palette: 'green', tier: 'wash', alpha: '99' },
    'diffEditor.removedTextBackground': { palette: 'red', tier: 'wash', alpha: '99' },
    'diffEditor.insertedLineBackground': { palette: 'green', tier: 'wash', alpha: '66' },
    'diffEditor.removedLineBackground': { palette: 'red', tier: 'wash', alpha: '66' }
});

/** Token rule -> M3 role at standard contrast. */
export const VSCODE_TOKEN_BASE = Object.freeze({
    comment: 'outline',
    string: 'tertiary',
    value: 'tertiary',
    stringRegexp: 'error',
    number: 'onSecondaryContainer',
    constant: 'secondary',
    keyword: 'secondary',
    keywordControl: 'primary',
    operator: 'onSurfaceVariant',
    function: 'primary',
    type: 'secondary',
    variable: 'tertiary',
    property: 'primary',
    tag: 'secondary',
    interpolation: 'secondary',
    markupHeading: 'primary',
    markupBold: 'primary',
    markupItalic: 'primary',
    markupInserted: 'tertiary',
    markupDeleted: 'error',
    markupChanged: 'secondary',
    markdownRaw: 'tertiary',
    markdownQuote: 'outline',
    link: 'primary',
    diffHeader: 'secondary',
    invalid: 'error'
});

/** Reduced-only token entries. */
export const VSCODE_TOKEN_REDUCED = Object.freeze({
    comment: 'onSurfaceVariant',
    markdownQuote: 'onSurfaceVariant'
});

/** High-contrast token entries. */
export const VSCODE_TOKEN_HIGH = Object.freeze({
    string: 'primaryContainer',
    number: 'secondary',
    type: 'primary'
});

/** Monochrome-only token entries. */
export const VSCODE_TOKEN_MONOCHROME = Object.freeze({
    type: 'secondary'
});

/** Per-(variant, appearance) `property` overrides. */
export const VSCODE_TOKEN_PROPERTY_TWEAKS = Object.freeze({
    'Monochrome:light': { property: 'secondary' },
    'Neutral:dark': { property: 'secondary' },
    'Neutral:light': { property: 'onSurfaceVariant' },
    'TonalSpot:dark': { property: 'onSurfaceVariant' },
    'TonalSpot:light': { property: 'onSurfaceVariant' },
    'Vibrant:light': { property: 'onSurfaceVariant' },
    'Expressive:dark': { property: 'onSurfaceVariant' },
    'Expressive:light': { property: 'onSurfaceVariant' }
});

/**
 * Apply optional `{ [key]: value | null }` patches to a base record.
 * @template T
 * @param {Record<string, T>} base
 * @param {Record<string, T | null> | undefined} patch
 * @returns {Record<string, T>}
 */
function applyMapPatch(base, patch) {
    if (!patch) return Object.freeze({ ...base });
    const next = { ...base };
    for (const [key, value] of Object.entries(patch)) {
        if (value === null) {
            delete next[key];
        } else {
            next[key] = value;
        }
    }
    return Object.freeze(next);
}

/**
 * Resolve the workbench `colors`, legacy `tokenRoles`, and `semanticRoles` map
 * for a `(appearance, contrastGroup, variantName)` tuple, with optional patches.
 *
 * @param {VscodeAppearance} appearance
 * @param {VscodeContrastGroup} contrastGroup
 * @param {string} variantName PascalCase MCU variant name (`Monochrome`, …)
 * @param {MappingPatches} [patches]
 * @returns {{ readonly colors: VscodeColorMap, readonly tokenRoles: VscodeTokenMap, readonly semanticRoles: VscodeSemanticMap }}
 */
export function resolveVscodeMapping(appearance, contrastGroup, variantName, patches = {}) {
    if (appearance !== 'light' && appearance !== 'dark') {
        throw new DomainValidationError(`unknown appearance '${appearance}' (expected light|dark)`);
    }
    if (contrastGroup !== 'default' && contrastGroup !== 'reduced' && contrastGroup !== 'high') {
        throw new DomainValidationError(`unknown contrast group '${contrastGroup}' (expected default|reduced|high)`);
    }
    if (typeof variantName !== 'string' || variantName.length === 0) {
        throw new DomainValidationError(`variantName must be a non-empty string, got ${JSON.stringify(variantName)}`);
    }

    const monoColor = variantName === 'Monochrome' ? VSCODE_COLOR_MONOCHROME : {};
    const monoToken = variantName === 'Monochrome' ? VSCODE_TOKEN_MONOCHROME : {};
    const propTweak = VSCODE_TOKEN_PROPERTY_TWEAKS[`${variantName}:${appearance}`] ?? {};
    const modeWash = appearance === 'light' ? VSCODE_COLOR_LIGHT_STD : VSCODE_COLOR_DARK_STD;
    const modePopup = appearance === 'light' ? VSCODE_COLOR_LIGHT_POPUP : VSCODE_COLOR_DARK_POPUP;

    const rawColors = contrastGroup === 'high'
        ? { ...VSCODE_COLOR_BASE, ...modePopup, ...VSCODE_COLOR_LINE_NUMBER_BASE, ...VSCODE_COLOR_WASH, ...VSCODE_COLOR_HIGH, ...monoColor }
        : { ...VSCODE_COLOR_BASE, ...modePopup, ...VSCODE_COLOR_LINE_NUMBER_BASE, ...VSCODE_COLOR_WASH, ...modeWash, ...(contrastGroup === 'reduced' ? VSCODE_COLOR_REDUCED : {}), ...monoColor };

    const rawTokenRoles = contrastGroup === 'high'
        ? { ...VSCODE_TOKEN_BASE, ...VSCODE_TOKEN_HIGH, ...monoToken, ...propTweak }
        : contrastGroup === 'reduced'
            ? { ...VSCODE_TOKEN_BASE, ...VSCODE_TOKEN_REDUCED, ...monoToken, ...propTweak }
            : { ...VSCODE_TOKEN_BASE, ...monoToken, ...propTweak };

    const tokenRoles = applyMapPatch(rawTokenRoles, patches.tokenRoles);
    const rawSemanticRoles = {
        newOperator: tokenRoles.keywordControl,
        stringLiteral: tokenRoles.string,
        customLiteral: tokenRoles.function,
        numberLiteral: tokenRoles.number
    };

    return Object.freeze({
        colors: applyMapPatch(rawColors, patches.colors),
        tokenRoles,
        semanticRoles: applyMapPatch(rawSemanticRoles, patches.semanticRoles)
    });
}

/**
 * Assert that a resolved mapping's `colors` keys match a token catalog's `colorKeys` exactly.
 * @param {{ colors: Record<string, unknown> }} mapping
 * @param {import('./token-catalog.js').TokenCatalog} [catalog]
 * @param {string} [label]
 */
export function assertMappingMatchesCatalog(mapping, catalog = DEFAULT_TOKEN_CATALOG, label = 'mapping') {
    const missing = catalog.colorKeys.filter((k) => !(k in mapping.colors));
    const extra = Object.keys(mapping.colors).filter((k) => !catalog.isColorKey(k));
    if (missing.length > 0 || extra.length > 0) {
        throw new SchemaDriftError(
            `${label} schema drift (colors missing: ${missing.join(',') || 'none'}; extra: ${extra.join(',') || 'none'})`,
            { missing, extra }
        );
    }
}
