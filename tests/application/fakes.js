import {
    argbFromHex,
    PALETTE_HUES,
    PALETTE_TONES,
    relativeLuminance
} from '../../packages/domain/src/index.js';

export function createFakePaletteBank() {
    const toneToGray = (tone) => {
        const v = Math.round((tone / 100) * 255);
        return (255 << 24) | (v << 16) | (v << 8) | v;
    };
    const toneToHueRgb = (hue, tone) => {
        if (tone === 0) return argbFromHex('#000000');
        if (tone === 100) return argbFromHex('#ffffff');
        const targetY = tone <= 8 ? (tone / 903.3) : Math.pow((tone + 16) / 116, 3);
        const h = hue / 60;
        const x = 1 - Math.abs((h % 2) - 1);
        let r1 = 0;
        let g1 = 0;
        let b1 = 0;
        if (h < 1) { r1 = 1; g1 = x; }
        else if (h < 2) { r1 = x; g1 = 1; }
        else if (h < 3) { g1 = 1; b1 = x; }
        else if (h < 4) { g1 = x; b1 = 1; }
        else if (h < 5) { r1 = x; b1 = 1; }
        else { r1 = 1; b1 = x; }

        const makeRgb = (t) => {
            const mix = (ch) => (t >= 0.5
                ? Math.round((ch + (1 - ch) * ((t - 0.5) * 2)) * 255)
                : Math.round((ch * (t * 2)) * 255));
            return (255 << 24) | (mix(r1) << 16) | (mix(g1) << 8) | mix(b1);
        };

        let lo = 0;
        let hi = 1;
        for (let i = 0; i < 24; i += 1) {
            const mid = (lo + hi) / 2;
            if (relativeLuminance(makeRgb(mid)) < targetY) lo = mid;
            else hi = mid;
        }
        return makeRgb((lo + hi) / 2);
    };

    const bank = {};
    for (const hue of PALETTE_HUES) {
        bank[hue] = {};
        for (const tone of PALETTE_TONES) {
            bank[hue][tone] = toneToHueRgb(hue, tone);
        }
    }
    const neutralBank = {};
    for (const tone of PALETTE_TONES) {
        neutralBank[tone] = toneToGray(tone);
    }
    return { bank, neutralBank };
}

export function createFakeSchemeMaps({ oled = false, lowContrast = false } = {}) {
    const dark = {
        primary: argbFromHex('#a8c7fa'),
        onPrimary: argbFromHex('#062e6f'),
        primaryContainer: argbFromHex('#0842a0'),
        onPrimaryContainer: argbFromHex('#d3e3fd'),
        secondary: argbFromHex('#c2e7ff'),
        onSecondaryContainer: argbFromHex('#c2e7ff'),
        secondaryContainer: argbFromHex('#004a77'),
        tertiary: argbFromHex('#c4eed0'),
        error: argbFromHex('#f2b8b5'),
        onError: argbFromHex('#601410'),
        surface: argbFromHex(oled ? '#000000' : '#121316'),
        background: argbFromHex(oled ? '#000000' : '#121316'),
        surfaceBright: argbFromHex('#38393e'),
        surfaceVariant: argbFromHex('#202125'),
        surfaceContainerLowest: argbFromHex('#0d0e11'),
        surfaceContainerLow: argbFromHex('#1a1b1f'),
        surfaceContainer: argbFromHex('#1e1f24'),
        surfaceContainerHigh: argbFromHex('#282a2f'),
        surfaceContainerHighest: argbFromHex('#33353a'),
        onSurface: argbFromHex(lowContrast ? '#1c1d20' : '#e3e3e3'),
        onSurfaceVariant: argbFromHex('#c4c7c5'),
        outline: argbFromHex('#8e918f'),
        outlineVariant: argbFromHex('#444746'),
        shadow: argbFromHex('#000000')
    };

    const light = {
        primary: argbFromHex('#0b57d0'),
        onPrimary: argbFromHex('#ffffff'),
        primaryContainer: argbFromHex('#d3e3fd'),
        onPrimaryContainer: argbFromHex('#041e49'),
        secondary: argbFromHex('#00639b'),
        onSecondaryContainer: argbFromHex('#001d35'),
        secondaryContainer: argbFromHex('#c2e7ff'),
        tertiary: argbFromHex('#146c2e'),
        error: argbFromHex('#b3261e'),
        onError: argbFromHex('#ffffff'),
        surface: argbFromHex('#fcfcfc'),
        background: argbFromHex('#fcfcfc'),
        surfaceBright: argbFromHex('#fcfcfc'),
        surfaceVariant: argbFromHex('#e1e3e1'),
        surfaceContainerLowest: argbFromHex('#ffffff'),
        surfaceContainerLow: argbFromHex('#f4f5f7'),
        surfaceContainer: argbFromHex('#eef0f2'),
        surfaceContainerHigh: argbFromHex('#e8eaed'),
        surfaceContainerHighest: argbFromHex('#dfe1e5'),
        onSurface: argbFromHex(lowContrast ? '#f5f5f5' : '#1f1f1f'),
        onSurfaceVariant: argbFromHex('#444746'),
        outline: argbFromHex('#747775'),
        outlineVariant: argbFromHex('#c4c7c5'),
        shadow: argbFromHex('#000000')
    };

    return { light, dark };
}

export function createFakePaletteBankPort() {
    const data = createFakePaletteBank();
    return {
        getBank: () => data
    };
}

export function createFakeSchemeGeneratorPort({ lowContrast = false, withHct = true } = {}) {
    const calls = [];
    const port = {
        calls,
        generate(input) {
            calls.push(input);
            return createFakeSchemeMaps({ oled: Boolean(input.oled), lowContrast });
        }
    };
    if (withHct) {
        port.hexFromHct = ({ hue }) => {
            const hexHue = ((hue % 360) + 360) % 360;
            const channel = Math.round((hexHue / 360) * 200)
                .toString(16)
                .padStart(2, '0');
            return `#${channel}66aa`;
        };
    }
    return port;
}

export function createFakeThemeSinkPort({ withReset = true, withManifest = true } = {}) {
    const written = [];
    const manifests = [];
    const resets = [];
    const port = {
        written,
        manifests,
        resets,
        writeTheme(payload) {
            written.push(payload);
        }
    };
    if (withReset) {
        port.resetTheme = (options) => {
            resets.push(options ?? {});
            return { cleared: written.length };
        };
    }
    if (withManifest) {
        port.writeMatrix = async (themes) => {
            written.push(...themes);
            const entries = themes.map(({ themeName, uiTheme, fileName }) => ({
                label: themeName, uiTheme, path: './themes/' + fileName
            }));
            manifests.push({ entries });
            return entries;
        };
    }
    return port;
}

export function createFakeImporterPort({ id = 'fake-json', match = true, lowContrast = false } = {}) {
    return {
        id,
        supports(input) {
            if (typeof match === 'function') return match(input);
            return Boolean(match);
        },
        importTheme(rawContent) {
            const parsed = typeof rawContent === 'string' ? JSON.parse(rawContent) : rawContent;
            return {
                name: parsed.name ?? 'Imported Theme',
                appearances: createFakeSchemeMaps({ lowContrast }),
                tokenPatches: parsed.tokenPatches,
                sourceMeta: { importedBy: id }
            };
        }
    };
}
