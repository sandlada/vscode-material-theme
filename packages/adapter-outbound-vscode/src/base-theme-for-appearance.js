/**
 * Map a target MD3 appearance to a built-in neutral MD3 base theme label.
 * Switching to a matching base theme keeps VS Code's activeColorTheme.kind aligned
 * without requiring Reload Window.
 *
 * @param {'light' | 'dark' | 'dark-oled'} appearance
 * @returns {string}
 */
export function baseThemeForAppearance(appearance) {
    if (appearance === 'light') {
        return 'MD3:Neutral 0 Light';
    }
    if (appearance === 'dark-oled') {
        return 'MD3:Neutral 0 Dark OLED';
    }
    return 'MD3:Neutral 0 Dark';
}
