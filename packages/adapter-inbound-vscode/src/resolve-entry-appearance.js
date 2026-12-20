import { resolveTargetAppearance } from './resolve-target-appearance.js';

/**
 * Pick the best available appearance from a saved CustomThemeEntry matching current VS Code mode.
 *
 * @param {typeof import('vscode')} vscodeApi
 * @param {import('@md3-theme/application').CustomThemeEntry} entry
 * @returns {'light' | 'dark' | 'dark-oled' | undefined}
 */
export function resolveEntryAppearance(vscodeApi, entry) {
    const available = entry?.appearances ?? [];
    if (available.length === 0) {
        return undefined;
    }
    const target = resolveTargetAppearance(vscodeApi);
    if (available.includes(target)) {
        return target;
    }
    if (target === 'dark-oled' && available.includes('dark')) {
        return 'dark';
    }
    if (target === 'dark' && available.includes('dark-oled')) {
        return 'dark-oled';
    }
    if (entry.lastAppliedAppearance && available.includes(entry.lastAppliedAppearance)) {
        return entry.lastAppliedAppearance;
    }
    return available[0];
}
