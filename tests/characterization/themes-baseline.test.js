import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createGenerateMatrixUseCase } from '../../packages/application/src/index.js';
import { createFsThemeSink } from '../../packages/adapter-outbound-fs/src/index.js';
import { createMcuPaletteBank, createMcuSchemeGenerator } from '../../packages/adapter-outbound-mcu/src/index.js';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TOKEN_CATALOG } from '../../packages/domain/src/index.js';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const THEMES_DIR = join(ROOT_DIR, 'themes');
const FILENAME_RE = /^md3-(monochrome|neutral|tonal-spot|vibrant|expressive|fidelity|content|rainbow|fruit-salad)-(0|[1-9]\d*)-(light|dark|dark-oled)-color-theme\.json$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

const REPRESENTATIVE_SHA256 = {
    'md3-monochrome-0-light-color-theme.json': '91a877e6ff816e71b8d973e205a231edf350a6d134aabfe6d269749ac3404deb',
    'md3-monochrome-0-dark-color-theme.json': 'a07dba1a8ddf14a9c26ce73b86c57259d687c0120615b54181faa97e01112ee0',
    'md3-monochrome-0-dark-oled-color-theme.json': '49cb965e4a66fc221d1f693b49c55f25b47b170a71e9249b005626ad36d3d346',
    'md3-neutral-150-light-color-theme.json': 'a333083adbdb63d694fb8664d5ccfdceb2872d84d4253da679310c4fb756f1c1',
    'md3-neutral-150-dark-color-theme.json': '921a749071f357714c42071b35c986b3a9eac4f9725613e5e16ac8cbb18d846e',
    'md3-neutral-150-dark-oled-color-theme.json': 'ca667b46cf31f4cc8827c51afbaf9cfadc89d770e2e8f06c1109644974dff6f8',
    'md3-tonal-spot-150-light-color-theme.json': '6398c6191fe2c3ae9ca95d7cfc214e29890fc91615643303755ff6273971618f',
    'md3-tonal-spot-150-dark-color-theme.json': 'f271e76170b895a35239aa8bb8417e2f2ba5eee36c8775267084524ead896e6f',
    'md3-tonal-spot-150-dark-oled-color-theme.json': 'fb9357019c4dd15394e1f2cda37b102ef16d7582d46d9faf56e3fe3e672914d8',
    'md3-vibrant-150-light-color-theme.json': '076a8d0e10d1ffaf337e3232617c7cd9a09cfbd9f537361621f8df69a0d7401b',
    'md3-vibrant-150-dark-color-theme.json': '416a8c71a841e0e2e94ff2448fa06d6611c46003b6c91a28f0efe3ee26cca7c2',
    'md3-vibrant-150-dark-oled-color-theme.json': '89b444172b861a1212528b579320deb874660103da6e44537b018a12373affd8',
    'md3-expressive-150-light-color-theme.json': 'b90d804daf651ec71154e60efec6fc0bb1d2a6a3975cc0d529adafd6d25b72cd',
    'md3-expressive-150-dark-color-theme.json': '09bba3bc0e88e4f8cbadaa5fb777ad358ae3e4e6212e0e248fe8b75ddff569a4',
    'md3-expressive-150-dark-oled-color-theme.json': 'a49a2a5e12fe5bad9bfb5ab7422ffeef07e813a54f89ccbbf24524da8e7b490a',
    'md3-fidelity-150-light-color-theme.json': '149573b609dbb46daed654c02c96570972d25b0bc549c614cb68674cc51ff904',
    'md3-fidelity-150-dark-color-theme.json': '8585dff515e999107ec887276606a1c2810f42a9e6f4520edc0421df6688b1e6',
    'md3-fidelity-150-dark-oled-color-theme.json': '530d30b6d9e4b3c1578cdf76728521e55508abcf788e0c0e89e76ae1c46bbfd4',
    'md3-content-150-light-color-theme.json': '24be927e1e0da44b2d2736f68d01f40978bed848b74875b1d1685ac77a50d9be',
    'md3-content-150-dark-color-theme.json': '2d82962d07a8ce605c05ed3d5e3c656d2addd1adb1760a34f73b03c0b3f77669',
    'md3-content-150-dark-oled-color-theme.json': '0d1d194320915b9e2a96808bd5e60f5d3bb24184f333dd30ff383e9ade53d669',
    'md3-rainbow-150-light-color-theme.json': '5b09a34143355328ce4dcf8abf9da6b8aa008844a08eb88fb0553214c03f20da',
    'md3-rainbow-150-dark-color-theme.json': '5956e776ee33b056f280d3570c1f8a10a8eea0757c8f04ce99257d35a7f72aa3',
    'md3-rainbow-150-dark-oled-color-theme.json': '5200bcd2dc23617253a403efba9ee23d0e390321b01c57d37d165d70f5c9497d',
    'md3-fruit-salad-150-light-color-theme.json': 'cb80b6b3573f90a22c1156cb9355f76c91ac08035343e2ff7431fff32a67cd2a',
    'md3-fruit-salad-150-dark-color-theme.json': '50779b7edd4cb8d4f3acebb933585f5b39a7aa809526bc73544c79478078c335',
    'md3-fruit-salad-150-dark-oled-color-theme.json': '24373396b0c75c0ceb20ef41a537ca734975b07bf1eb2897a72e96c7bdc51244',
};

/** @param {string} hex @returns {number} */
function luminance(hex) {
    return [1, 3, 5].reduce((sum, offset, channel) => {
        const n = parseInt(hex.slice(offset, offset + 2), 16) / 255;
        const linear = n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
        return sum + [0.2126, 0.7152, 0.0722][channel] * linear;
    }, 0);
}

/** @param {string} foreground @param {string} background @returns {number} */
function contrast(foreground, background) {
    const a = luminance(foreground);
    const b = luminance(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function sha256(filePath) {
    return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

describe('themes characterization baseline', () => {
    const themeFiles = readdirSync(THEMES_DIR)
        .filter((f) => f.endsWith('.json'))
        .sort();

    it('contains exactly 291 theme files matching package.json contributes.themes', () => {
        expect(themeFiles).toHaveLength(291);

        const pkg = JSON.parse(readFileSync(join(ROOT_DIR, 'package.json'), 'utf8'));
        expect(pkg.contributes.themes).toHaveLength(291);

        const declaredPaths = pkg.contributes.themes.map((t) => t.path.replace(/^\.\/themes\//, '')).sort();
        expect(declaredPaths).toEqual(themeFiles);
    });

    it.each(Object.entries(REPRESENTATIVE_SHA256))(
        'matches baseline SHA-256 for %s',
        (filename, expectedHash) => {
            expect(sha256(join(THEMES_DIR, filename))).toBe(expectedHash);
        },
    );

    it('enforces structural and hex invariants across all 291 theme files', () => {
        for (const filename of themeFiles) {
            const theme = JSON.parse(readFileSync(join(THEMES_DIR, filename), 'utf8'));

            expect(theme.$schema).toBe('vscode://schemas/color-theme');
            expect(typeof theme.name).toBe('string');
            expect(theme.name.startsWith('MD3:')).toBe(true);
            expect(theme.semanticHighlighting).toBe(true);

            const colorEntries = Object.entries(theme.colors);
            expect(colorEntries.length).toBe(190);
            for (const [, value] of colorEntries) {
                expect(value).toMatch(HEX_COLOR_RE);
            }

            expect(Array.isArray(theme.tokenColors)).toBe(true);
            expect(theme.tokenColors).toHaveLength(26);
            for (const rule of theme.tokenColors) {
                expect(rule.settings).toBeDefined();
                if (rule.settings.foreground !== undefined) {
                    expect(rule.settings.foreground).toMatch(HEX_COLOR_RE);
                }
            }

            const semanticEntries = Object.entries(theme.semanticTokenColors);
            expect(semanticEntries).toHaveLength(4);
            for (const [, value] of semanticEntries) {
                expect(value).toMatch(HEX_COLOR_RE);
            }

            if (filename.includes('-dark-oled-')) {
                expect(theme.colors['editor.background']).toBe('#000000');
            }
        }
    });

    it('preserves filename, catalog, static semantic palette and measured contrast contracts', () => {
        const { contributes } = JSON.parse(readFileSync(join(ROOT_DIR, 'package.json'), 'utf8'));
        const fixed = new Map();
        const uiPairs = [
            ['menu.foreground', 'menu.background'],
            ['menu.selectionForeground', 'menu.selectionBackground'],
            ['notifications.foreground', 'notifications.background'],
            ['quickInput.foreground', 'quickInput.background'],
            ['list.activeSelectionForeground', 'quickInputList.focusBackground'],
            ...['tab.active', 'tab.inactive', 'tab.hover', 'tab.selected', 'tab.unfocusedInactive',
                'tab.unfocusedActive', 'tab.unfocusedHover', 'modernEditorTab.active', 'modernEditorTab.hover',
                'modernTab.active'].map((key) => [key + 'Foreground', key + 'Background'])
        ];
        for (const entry of contributes.themes) {
            const filename = entry.path.split('/').at(-1);
            const match = FILENAME_RE.exec(filename);
            expect(match, filename).not.toBeNull();
            const [, variant, hue, appearance] = match;
            expect(Number(hue) % 30, filename).toBe(0);
            expect(Number(hue), filename).toBeLessThanOrEqual(variant === 'monochrome' ? 0 : 330);
            const doc = JSON.parse(readFileSync(join(THEMES_DIR, filename), 'utf8'));
            expect(entry.label).toBe(doc.name);
            expect(entry.uiTheme).toBe(appearance === 'light' ? 'vs' : 'vs-dark');
            expect(Object.keys(doc.colors).sort()).toEqual([...DEFAULT_TOKEN_CATALOG.colorKeys].sort());
            expect(Object.keys(doc.semanticTokenColors).sort()).toEqual([...DEFAULT_TOKEN_CATALOG.semanticKeys].sort());
            expect(doc.tokenColors.map(({ name, scope, settings }) => ({ name, scope, fontStyle: settings.fontStyle ?? '' })))
                .toEqual(DEFAULT_TOKEN_CATALOG.tokenRules.map(({ key, scopes, fontStyle }) => ({ name: key, scope: scopes, fontStyle })));
            expect(doc.colors['editorGutter.background']).toBe(doc.colors['editor.background']);
            expect(doc.colors['breadcrumb.background']).toBe(doc.colors['editor.background']);
            expect(doc.colors['editor.border']).toBe(doc.colors['modernPanel.border']);
            for (const [id, value] of Object.entries(doc.colors)) {
                if (/^(gitDecoration|editorOverviewRuler|editorError|editorWarning|editorInfo|diffEditor)\.|^editorGutter\.(?:added|modified|deleted)/.test(id)) {
                    const key = entry.uiTheme + id;
                    if (!fixed.has(key)) fixed.set(key, value);
                    expect(value, filename + ' ' + id).toBe(fixed.get(key));
                }
                if (id.startsWith('scrollbarSlider.')) {
                    expect(value).toMatch(/^#[a-f0-9]{8}$/i);
                    expect(parseInt(value.slice(-2), 16)).toBeLessThanOrEqual(0xb3);
                }
            }
            for (const [foreground, background] of uiPairs) {
                expect(contrast(doc.colors[foreground], doc.colors[background]), filename + ' ' + foreground)
                    .toBeGreaterThanOrEqual(4.5);
            }
            for (const background of ['editor.background', 'editor.selectionBackground', 'editor.inactiveSelectionBackground']) {
                expect(contrast(doc.colors['editor.foreground'], doc.colors[background]), filename).toBeGreaterThanOrEqual(4.5);
                for (const rule of doc.tokenColors) {
                    const floor = ['comment', 'markdownQuote'].includes(rule.name) ? 3 : 4.5;
                    expect(contrast(rule.settings.foreground, doc.colors[background]), filename + ' ' + rule.name)
                        .toBeGreaterThanOrEqual(floor);
                }
                for (const [token, value] of Object.entries(doc.semanticTokenColors)) {
                    expect(contrast(value, doc.colors[background]), filename + ' ' + token).toBeGreaterThanOrEqual(4.5);
                }
            }
        }
    });

    it('regenerates the default matrix and manifest byte for byte', async () => {
        const root = await mkdtemp(join(tmpdir(), 'md3-baseline-'));
        try {
            const manifest = readFileSync(join(ROOT_DIR, 'package.json'));
            const manifestPath = join(root, 'package.json');
            await writeFile(manifestPath, manifest);
            const outDir = join(root, 'themes');
            await createGenerateMatrixUseCase({
                schemeGenerator: createMcuSchemeGenerator(),
                paletteBank: createMcuPaletteBank(),
                themeSink: createFsThemeSink({ outDir, manifestPath })
            }).execute();
            expect(readFileSync(manifestPath).equals(manifest)).toBe(true);
            expect(readdirSync(outDir).sort()).toEqual(themeFiles);
            for (const file of themeFiles) {
                expect(readFileSync(join(outDir, file)).equals(readFileSync(join(THEMES_DIR, file))), file).toBe(true);
            }
        } finally {
            await rm(root, { recursive: true, force: true });
        }
    }, 15000);
});
