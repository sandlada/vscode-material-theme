import { DomainValidationError } from '@md3-theme/domain';

/**
 * VS Code applies this selector only when the matching theme is displayed.
 * @param {typeof import('vscode')} vscodeApi
 * @param {'light' | 'dark' | 'dark-oled'} appearance
 * @returns {string}
 */
export function getThemeSelector(vscodeApi, appearance) {
    const workbench = vscodeApi.workspace.getConfiguration('workbench');
    const windowSettings = vscodeApi.workspace.getConfiguration('window');
    const kind = vscodeApi.window.activeColorTheme.kind;
    let key = 'colorTheme';
    if (windowSettings.get('autoDetectHighContrast') && kind === vscodeApi.ColorThemeKind.HighContrast) {
        key = 'preferredHighContrastColorTheme';
    } else if (windowSettings.get('autoDetectHighContrast') && kind === vscodeApi.ColorThemeKind.HighContrastLight) {
        key = 'preferredHighContrastLightColorTheme';
    } else if (windowSettings.get('autoDetectColorScheme')) {
        key = appearance === 'light' ? 'preferredLightColorTheme' : 'preferredDarkColorTheme';
    }
    const name = workbench.get(key);
    if (typeof name !== 'string' || !name.trim() || /[\[\]*]/.test(name)) {
        throw new DomainValidationError('Cannot scope colors to the configured VS Code theme');
    }
    return `[${name}]`;
}
