import { ContrastViolationError, DomainValidationError } from '../errors/domain-errors.js';
import { DEFAULT_TOKEN_CATALOG } from '../entities/token-catalog.js';
import { blendInt, calculateContrastRatio, rgbDistance } from './color-math.js';
import { SEMANTIC_DIFF_WASH_IDS } from './semantic-policy.js';
import { SYNTAX_TIER_BY_RULE } from './syntax-policy.js';

/** Foreground/background pairs checked by the contrast guard at textFloor. */
export const TEXT_PAIRS = Object.freeze([
    ['editor.foreground', 'editor'],
    ['foreground', 'editor'],
    ['descriptionForeground', 'editor'],
    ['errorForeground', 'editor'],
    ['icon.foreground', 'editor'],
    ['textLink.foreground', 'editor'],
    ['editorError.foreground', 'editor'],
    ['editorInfo.foreground', 'editor'],
    ['editorLineNumber.activeForeground', 'editorGutter.background'],
    ['breadcrumb.foreground', 'breadcrumb.background'],
    ['breadcrumb.focusForeground', 'breadcrumb.background'],
    ['breadcrumb.activeSelectionForeground', 'breadcrumb.background'],
    ['sideBar.foreground', 'sideBar.background'],
    ['sideBarTitle.foreground', 'sideBar.background'],
    ['sideBarSectionHeader.foreground', 'sideBarSectionHeader.background'],
    ['activityBar.foreground', 'activityBar.activeBackground'],
    ['modernActivityBarItem.activeForeground', 'modernActivityBarItem.activeBackground'],
    ['activityBar.inactiveForeground', 'activityBar.background'],
    ['activityBarBadge.foreground', 'activityBarBadge.background'],
    ['tab.activeForeground', 'tab.activeBackground'],
    ['tab.inactiveForeground', 'tab.inactiveBackground'],
    ['tab.hoverForeground', 'tab.hoverBackground'],
    ['tab.selectedForeground', 'tab.selectedBackground'],
    ['tab.unfocusedActiveForeground', 'tab.unfocusedActiveBackground'],
    ['tab.unfocusedHoverForeground', 'tab.unfocusedHoverBackground'],
    ['tab.unfocusedInactiveForeground', 'tab.unfocusedInactiveBackground'],
    ['modernEditorTab.activeForeground', 'modernEditorTab.activeBackground'],
    ['modernEditorTab.hoverForeground', 'modernEditorTab.hoverBackground'],
    ['modernTab.activeForeground', 'modernTab.activeBackground'],
    ['modernTab.hoverForeground', 'modernTab.hoverBackground'],
    ['modernTab.activeForeground', 'panel.background'],
    ['modernTab.activeForeground', 'sideBar.background'],
    ['statusBar.foreground', 'statusBar.background'],
    ['statusBar.debuggingForeground', 'statusBar.debuggingBackground'],
    ['titleBar.activeForeground', 'titleBar.activeBackground'],
    ['titleBar.inactiveForeground', 'titleBar.inactiveBackground'],
    ['panelTitle.activeForeground', 'panel.background'],
    ['panelTitle.inactiveForeground', 'panel.background'],
    ['panelTitle.inactiveForeground', 'editorGroupHeader.tabsBackground'],
    ['panelTitleBadge.foreground', 'panelTitleBadge.background'],
    ['input.foreground', 'input.background'],
    ['dropdown.foreground', 'dropdown.background'],
    ['button.foreground', 'button.background'],
    ['button.secondaryForeground', 'button.secondaryBackground'],
    ['badge.foreground', 'badge.background'],
    ['list.activeSelectionForeground', 'list.activeSelectionBackground'],
    ['list.inactiveSelectionForeground', 'list.inactiveSelectionBackground'],
    ['list.hoverForeground', 'list.hoverBackground'],
    ['list.highlightForeground', 'editor'],
    ['list.errorForeground', 'editor'],
    ['list.warningForeground', 'editor'],
    ['quickInput.foreground', 'quickInput.background'],
    ['notifications.foreground', 'notifications.background'],
    ['terminal.foreground', 'terminal.background'],
    ['terminal.foreground', 'terminal.selectionBackground'],
    ['editor.foreground', 'editor.selectionBackground'],
    ['editor.foreground', 'editor.inactiveSelectionBackground'],
    ['menu.foreground', 'menu.background'],
    ['menu.selectionForeground', 'menu.selectionBackground'],
    ['list.activeSelectionForeground', 'quickInputList.focusBackground'],
    ['gitDecoration.addedResourceForeground', 'editor'],
    ['gitDecoration.modifiedResourceForeground', 'editor'],
    ['gitDecoration.deletedResourceForeground', 'editor'],
    ['gitDecoration.untrackedResourceForeground', 'editor']
]);

/** Foreground/background pairs checked at the muted 3.0 floor. */
export const MUTED_PAIRS = Object.freeze([
    ['input.placeholderForeground', 'input.background'],
    ['editorLineNumber.foreground', 'editorGutter.background']
]);

const DISTINCT_BACKGROUNDS = [
    ['editor.selectionBackground', 'editor.background'],
    ['editor.inactiveSelectionBackground', 'editor.background'],
    ['menu.selectionBackground', 'menu.background']
];

/** Blended-selection checks: [foreground ID, wash ID, underlying background ID]. */
export const BLEND_PAIRS = Object.freeze([
    ['editor.foreground', 'editor.selectionBackground', 'editor.background'],
    ['editor.foreground', 'editor.inactiveSelectionBackground', 'editor.background'],
    ['input.foreground', 'selection.background', 'input.background'],
    ['list.activeSelectionForeground', 'list.activeSelectionBackground', 'sideBar.background'],
    ['terminal.foreground', 'terminal.selectionBackground', 'terminal.background']
]);

/** Maximum allowed alpha for `scrollbarSlider.*` (0xb3 = 70%). */
export const SLIDER_MAX_ALPHA = 0xb3;

/** Scrollbar slider workbench keys that must remain translucent. */
export const SLIDER_KEYS = Object.freeze([
    'scrollbarSlider.background',
    'scrollbarSlider.hoverBackground',
    'scrollbarSlider.activeBackground'
]);

/**
 * Fail closed when any mapped foreground is unreadable on its background.
 * @param {Record<string, number>} schemeAppearance
 * @param {{ colors: Record<string, unknown> }} mapping
 * @param {string} label
 * @param {number} textFloor
 */
export function guardContrast(schemeAppearance, mapping, label, textFloor) {
    const violations = [];
    const intOf = (id) => {
        if (id === 'editor') {
            const role = mapping.colors['editor.background'];
            return typeof role === 'string' ? (schemeAppearance[role] ?? null) : null;
        }
        const value = mapping.colors[id];
        if (typeof value !== 'string') return null;
        return schemeAppearance[value] ?? null;
    };
    for (const [highlight, surface] of DISTINCT_BACKGROUNDS) {
        const selected = intOf(highlight);
        const base = intOf(surface);
        if (selected !== null && base !== null && rgbDistance(selected, base) === 0) {
            throw new DomainValidationError(`${label}: ${highlight} is indistinguishable from ${surface}`);
        }
    }
    const check = (fgInt, bgInt, floor, tier, what) => {
        if (fgInt === null || bgInt === null) return;
        const ratio = calculateContrastRatio(fgInt, bgInt);
        if (ratio < floor) violations.push(`${tier} ${what} ratio ${ratio.toFixed(2)} < ${floor}`);
    };

    for (const [fg, bg] of TEXT_PAIRS) check(intOf(fg), intOf(bg), textFloor, 'text', `${fg} on ${bg}`);
    for (const [fg, bg] of MUTED_PAIRS) check(intOf(fg), intOf(bg), 3.0, 'muted', `${fg} on ${bg}`);
    for (const [fg, wash, bg] of BLEND_PAIRS) {
        const washValue = mapping.colors[wash];
        if (!washValue || typeof washValue === 'string') continue;
        const w = /** @type {{ role?: string, alpha?: string }} */ (washValue);
        if (typeof w.role !== 'string' || typeof w.alpha !== 'string') continue;
        const washInt = schemeAppearance[w.role];
        const bgInt = intOf(bg);
        if (washInt === undefined || bgInt === null) continue;
        check(intOf(fg), blendInt(washInt, bgInt, w.alpha), 3.0, 'blend', `${fg} on ${wash} over ${bg}`);
    }

    if (violations.length > 0) {
        throw new ContrastViolationError(
            `unreadable ${label} mapping:\n  ${violations.join('\n  ')}`,
            violations
        );
    }
}

/**
 * Fail closed when any `scrollbarSlider.*` value is not translucent (alpha <= b3).
 * @param {{ colors: Record<string, unknown> }} mapping
 * @param {string} label
 */
export function guardSliderTranslucency(mapping, label) {
    const violations = [];
    for (const key of SLIDER_KEYS) {
        const value = mapping.colors[key];
        const alpha = typeof value === 'object' && value !== null ? /** @type {{ alpha?: unknown }} */ (value).alpha : undefined;
        if (typeof value === 'string' || typeof alpha !== 'string' || !/^[0-9a-fA-F]{2}$/.test(alpha) || parseInt(alpha, 16) > SLIDER_MAX_ALPHA) {
            violations.push(`${key} must be { role, alpha } with alpha <= b3, got ${JSON.stringify(value)}`);
        }
    }
    if (violations.length > 0) {
        throw new DomainValidationError(
            `opaque scrollbar slider in ${label} (overview-ruler marks would be hidden):\n  ${violations.join('\n  ')}`,
            violations
        );
    }
}

/**
 * Fail closed when any palette syntax color is unreadable on the editor
 * surface or inside the opaque selection steps.
 * @param {Record<string, number>} tokenColors
 * @param {Record<string, number>} tokenTones
 * @param {number} editorBg
 * @param {readonly number[]} selectionBgs
 * @param {'default' | 'reduced' | 'high'} contrastGroup
 * @param {string} label
 * @param {readonly { key: string, tier?: string }[]} [tokenRules]
 */
export function guardSyntaxContrast(
    tokenColors,
    tokenTones,
    editorBg,
    selectionBgs,
    contrastGroup,
    label,
    tokenRules = DEFAULT_TOKEN_CATALOG.tokenRules
) {
    const textFloor = contrastGroup === 'reduced' ? 3.0 : 4.5;
    const violations = [];
    for (const rule of tokenRules) {
        const argb = tokenColors[rule.key];
        if (argb === undefined) {
            throw new DomainValidationError(`syntax missing rule ${rule.key}`);
        }
        const tier = rule.tier ?? SYNTAX_TIER_BY_RULE[rule.key];
        const floor = tier === 'muted' ? 3.0 : textFloor;
        const worst = Math.min(...[editorBg, ...selectionBgs].map((bg) => calculateContrastRatio(argb, bg)));
        if (worst < floor) {
            violations.push(`syntax ${rule.key} (${tokenTones[rule.key] === undefined ? 'resolved color' : 'T' + tokenTones[rule.key]}) ratio ${worst.toFixed(2)} < ${floor}`);
        }
    }
    if (violations.length > 0) {
        throw new ContrastViolationError(
            `unreadable ${label} syntax:\n  ${violations.join('\n  ')}`,
            violations
        );
    }
}

/**
 * Fail closed when fixed red/green diff washes hide text or collapse to indistinguishable colors.
 * @param {{
 *   schemeAppearance?: Record<string, number>,
 *   mapping: { colors: Record<string, unknown> },
 *   semanticInts: Record<string, number>,
 *   editorBg: number,
 *   editorFgInt: number,
 *   syntax: { tokenColors: Record<string, number> },
 *   contrastGroup: 'default' | 'reduced' | 'high',
 *   label: string,
 *   tokenRules?: readonly { key: string, tier?: string }[]
 * }} params
 */
export function guardDiffWashContrast({
    schemeAppearance,
    mapping,
    semanticInts,
    editorBg,
    editorFgInt,
    syntax,
    contrastGroup,
    label,
    tokenRules = DEFAULT_TOKEN_CATALOG.tokenRules
}) {
    const textFloor = contrastGroup === 'reduced' ? 3.0 : 4.5;
    const violations = [];
    const blends = {};

    for (const id of SEMANTIC_DIFF_WASH_IDS) {
        const value = mapping.colors[id];
        const washArgb = semanticInts[id];
        if (typeof value !== 'object' || value === null || /** @type {{ tier?: unknown }} */ (value).tier !== 'wash' || typeof washArgb !== 'number') {
            throw new DomainValidationError(`diff wash '${id}' must be { palette, tier: 'wash', alpha }, got ${JSON.stringify(value)}`);
        }
        const alpha = /** @type {{ alpha: string }} */ (value).alpha;
        const blended = blendInt(washArgb, editorBg, alpha);
        blends[id] = blended;
        const fgRatio = calculateContrastRatio(editorFgInt, blended);
        if (fgRatio < textFloor) {
            violations.push(`diff wash ${id} (blend) editor.foreground ratio ${fgRatio.toFixed(2)} < ${textFloor}`);
        }
        for (const rule of tokenRules) {
            const argb = syntax.tokenColors[rule.key];
            if (argb === undefined) {
                violations.push(`diff wash ${id} syntax missing rule ${rule.key}`);
                continue;
            }
            const tier = rule.tier ?? SYNTAX_TIER_BY_RULE[rule.key];
            const floor = tier === 'muted' ? 3.0 : textFloor;
            const ratio = calculateContrastRatio(argb, blended);
            if (ratio < floor) {
                violations.push(`diff wash ${id} (blend) syntax ${rule.key} ratio ${ratio.toFixed(2)} < ${floor}`);
                break;
            }
        }
    }

    for (const [a, b] of [
        ['diffEditor.insertedLineBackground', 'diffEditor.removedLineBackground'],
        ['diffEditor.insertedTextBackground', 'diffEditor.removedTextBackground']
    ]) {
        if (blends[a] !== undefined && blends[b] !== undefined) {
            const distance = rgbDistance(blends[a], blends[b]);
            if (distance < 40) {
                violations.push(`diff wash ${a} vs ${b} distance ${distance.toFixed(0)} < 40 (inserted vs removed indistinguishable)`);
            }
        }
    }

    void schemeAppearance;
    if (violations.length > 0) {
        throw new ContrastViolationError(
            `unreadable ${label} diff washes:\n  ${violations.join('\n  ')}`,
            violations
        );
    }
}
