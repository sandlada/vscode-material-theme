/**
 * Determine which `workbench.*` theme setting controls the given MD3 appearance.
 * @param {typeof import('vscode')} vscodeApi
 * @param {'light' | 'dark' | 'dark-oled'} appearance
 * @returns {'colorTheme' | 'preferredLightColorTheme' | 'preferredDarkColorTheme' | 'preferredHighContrastColorTheme' | 'preferredHighContrastLightColorTheme'}
 */
export function getBaseThemeSettingKey(vscodeApi, appearance) {
    const windowSettings = vscodeApi.workspace.getConfiguration('window');
    const kind = vscodeApi.window.activeColorTheme?.kind;
    const kindEnum = vscodeApi.ColorThemeKind ?? {};
    if (windowSettings.get('autoDetectHighContrast') && kind === (kindEnum.HighContrast ?? 3)) {
        return 'preferredHighContrastColorTheme';
    }
    if (windowSettings.get('autoDetectHighContrast') && kind === (kindEnum.HighContrastLight ?? 4)) {
        return 'preferredHighContrastLightColorTheme';
    }
    if (windowSettings.get('autoDetectColorScheme')) {
        return appearance === 'light' ? 'preferredLightColorTheme' : 'preferredDarkColorTheme';
    }
    return 'colorTheme';
}
