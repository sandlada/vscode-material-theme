const VARIANTS = [
    'Monochrome',
    'Neutral',
    'TonalSpot',
    'Vibrant',
    'Expressive',
    'Fidelity',
    'Content',
    'Rainbow',
    'FruitSalad'
];

/**
 * Parse a built-in `MD3:<Variant> <hue> <Light|Dark|Dark OLED>[ High| Reduced]` theme label
 * into generation parameters when no explicit custom session is stored.
 * @param {unknown} themeName
 * @returns {{ variant: string, hctHue: number, contrast: 'default' | 'high' | 'reduced', appearance: 'light' | 'dark' | 'dark-oled' } | undefined}
 */
export function parseBuiltinMd3ThemeName(themeName) {
    if (typeof themeName !== 'string') {
        return undefined;
    }
    const match = /^MD3:([A-Za-z]+)\s+(\d+)\s+(Light|Dark OLED|Dark)(?:\s+(High|Reduced))?$/.exec(themeName.trim());
    if (!match) {
        return undefined;
    }
    const [, variant, rawHue, rawAppearance, rawContrast] = match;
    if (!VARIANTS.includes(variant)) {
        return undefined;
    }
    const hctHue = Number.parseInt(rawHue, 10);
    if (!Number.isInteger(hctHue) || hctHue < 0 || hctHue > 360) {
        return undefined;
    }
    const contrast = rawContrast === 'High'
        ? 'high'
        : rawContrast === 'Reduced'
            ? 'reduced'
            : 'default';
    const appearance = rawAppearance === 'Light' ? 'light' : rawAppearance === 'Dark OLED' ? 'dark-oled' : 'dark';
    return { variant, hctHue, contrast, appearance };
}
