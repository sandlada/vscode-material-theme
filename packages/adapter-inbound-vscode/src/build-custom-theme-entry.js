/**
 * Build a CustomThemeEntry record for persisting in CustomThemeRepositoryPort.
 *
 * @param {{
 *   kind: 'generated' | 'imported',
 *   name: string,
 *   variant: string,
 *   contrast: 'default' | 'high' | 'reduced',
 *   themes: readonly import('@md3-theme/application').ThemeSinkWritePayload[],
 *   lastAppliedAppearance?: 'light' | 'dark' | 'dark-oled',
 *   darkAppearance?: 'dark' | 'dark-oled',
 *   source?: {
 *     sourceHex?: string,
 *     hctHue?: number,
 *     importerId?: string,
 *     originFileName?: string
 *   },
 *   rawContent?: string,
 *   css?: { appearances: ('light' | 'dark' | 'dark-oled')[], singleAppearance?: 'light' | 'dark' | 'dark-oled' }
 * }} input
 * @returns {import('@md3-theme/application').CustomThemeEntry}
 */
export function buildCustomThemeEntry({
    kind,
    name,
    variant,
    contrast,
    themes,
    lastAppliedAppearance,
    darkAppearance,
    source,
    rawContent,
    css
}) {
    const firstStem = themes[0]?.stem ?? name;
    const baseStem = firstStem.replace(/-(?:dark-oled|light|dark)(?:-(?:high|reduced))?$/, '');
    const id = `${kind}:${baseStem}`;
    const now = new Date().toISOString();
    /** @type {Partial<Record<'light' | 'dark' | 'dark-oled', import('@md3-theme/application').CustomThemeFileMeta>>} */
    const files = {};
    /** @type {('light' | 'dark' | 'dark-oled')[]} */
    const appearances = [];

    for (const theme of themes) {
        appearances.push(theme.appearance);
        files[theme.appearance] = {
            appearance: theme.appearance,
            stem: theme.stem,
            fileName: theme.fileName,
            uiTheme: theme.uiTheme,
            themeName: theme.themeName
        };
    }

    return {
        id,
        name,
        kind,
        variant,
        contrast,
        ...(source ? { source } : {}),
        appearances,
        files,
        ...(lastAppliedAppearance ? { lastAppliedAppearance } : {}),
        ...(darkAppearance ? { darkAppearance } : {}),
        ...(rawContent !== undefined ? { rawContent } : {}),
        ...(css ? { css } : {}),
        createdAt: now,
        updatedAt: now
    };
}
