/**
 * Determine whether the active VSCode theme kind is light.
 * @param {typeof import('vscode')} vscodeApi
 * @returns {boolean}
 */
function isLightThemeKind(vscodeApi) {
    const kind = vscodeApi?.window?.activeColorTheme?.kind;
    if (typeof kind !== 'number') {
        return false;
    }
    const kindEnum = vscodeApi.ColorThemeKind ?? {};
    return kind === (kindEnum.Light ?? 1) || kind === (kindEnum.HighContrastLight ?? 4);
}

/**
 * Resolve the MD3 appearance, preserving a custom session's light/dark mode during previews.
 * @param {typeof import('vscode')} vscodeApi
 * @param {'light' | 'dark' | 'dark-oled'} [sessionAppearance]
 * @returns {'light' | 'dark' | 'dark-oled'}
 */
export function resolveTargetAppearance(vscodeApi, sessionAppearance) {
    const light = sessionAppearance === undefined ? isLightThemeKind(vscodeApi) : sessionAppearance === 'light';
    if (light) {
        return 'light';
    }
    const config = vscodeApi.workspace.getConfiguration('md3Theme');
    const preferDarkOled = Boolean(config?.get?.('preferDarkOled'));
    return preferDarkOled ? 'dark-oled' : 'dark';
}
