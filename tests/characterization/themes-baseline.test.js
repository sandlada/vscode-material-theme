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
    'md3-monochrome-0-light-color-theme.json': 'f6feec12476436d6051984028102aeab0e49f903ce9b73e3afea0379ca7a64bf',
    'md3-monochrome-0-dark-color-theme.json': '9c113941a69b806bfe697019d539d1d2a2117d962c499ee781e375deb9ce7263',
    'md3-monochrome-0-dark-oled-color-theme.json': 'e67f37525115b228ec5f41ba5e946ce987fe7d487a652097670f4f90a4c77534',
    'md3-neutral-150-light-color-theme.json': '5b66ba54c0cad4d9c2b7963c62557cd3d8699d579c297b9a67d6158056824bbf',
    'md3-neutral-150-dark-color-theme.json': '9039054db3dc70311a5c54f0ad0b117d1417b7ecd5f2dc1378f906802ca5cfaa',
    'md3-neutral-150-dark-oled-color-theme.json': 'c9f0f7eaf6beca2132beda9457e6bd3f5400cc6f39daa234dc7e1c273653f356',
    'md3-tonal-spot-150-light-color-theme.json': '304b895f993c3054f986ee70a94fa6a8c4f21488489b2ea08f4f1d69ecd9eb1c',
    'md3-tonal-spot-150-dark-color-theme.json': '0b3c8457a536050c15b985f8c21b7084070136e73fcda52a3fbd7334c400bd63',
    'md3-tonal-spot-150-dark-oled-color-theme.json': '6b29eb4fb62de6ca5762f511a8d825a6e8e3fdabcd83943eecc50e7e70bea7ec',
    'md3-vibrant-150-light-color-theme.json': '5d8ee993459835669a93baf50df64d370615d1ff1dd671e6de601a4734cb33f9',
    'md3-vibrant-150-dark-color-theme.json': '4445719f6359f0748aa19e602be93eef3c17a7a20cd376b62d4aa90575df01d3',
    'md3-vibrant-150-dark-oled-color-theme.json': '54cfe90eb3d397f4330f59e42796c5d976d09c67c0fca6f9c8539ea6dc5ca46e',
    'md3-expressive-150-light-color-theme.json': '8b946b0b704f9f99966ff12d67312e624cc180f64ac9fe2f6ba91ab8fe772304',
    'md3-expressive-150-dark-color-theme.json': '8027b999c0f1a89b8af66b8177c24e7c9e422fe16df2430638e10dafc10798e6',
    'md3-expressive-150-dark-oled-color-theme.json': '7c353cd27815f32c1215fd430bf0914558e145cb96f05617eca05aa3578bf4e9',
    'md3-fidelity-150-light-color-theme.json': '892be9b9df4f396f4fd61729bb51e5ef92e87c1e5d56d6353fe865119aa071d4',
    'md3-fidelity-150-dark-color-theme.json': 'ca61d1c1c0c301f45906081baa5b5133690c366bf2b8cc13e4a633b754aaebca',
    'md3-fidelity-150-dark-oled-color-theme.json': '814b28d2b8920f6545dd9451d5778542eed59f1033ee69ddb1a5da4da1f5c134',
    'md3-content-150-light-color-theme.json': '9bb59cc76771fb9d4598b7132ceb141a4697b2ad6be0b8076d91bfdc2fb73474',
    'md3-content-150-dark-color-theme.json': '9f0bcda7d263cb2e5901df8bdc8d5ff8b5d48066b6fb2a02894ee712b174431a',
    'md3-content-150-dark-oled-color-theme.json': '1c2e586ee42deb24105f834298aeb22f5d5ddf3245059fdc3b4469b12d3fcc49',
    'md3-rainbow-150-light-color-theme.json': '3ed7941395bfa3a5f46c107a50ebc5b56e41ef9ae978338e04beeebcc63f45a4',
    'md3-rainbow-150-dark-color-theme.json': 'e5bfe8d136ed3e2bd65c12b78ba72628cb5e5e3751c7cabded37f11d53ee24ef',
    'md3-rainbow-150-dark-oled-color-theme.json': '360ea28f6395670dd761b969e873851acdabad11fbf280516fac0542ea1c32d1',
    'md3-fruit-salad-150-light-color-theme.json': '21f3edb3b4f295ed9f529b88a28b967a31b5010a387cde0ff32ec09a86465689',
    'md3-fruit-salad-150-dark-color-theme.json': 'd36acea3ff2b574fc46ea67c19449cbe3e57d8ab362305efe19358248360faf6',
    'md3-fruit-salad-150-dark-oled-color-theme.json': '05401b070021b0eed4dc29395034e31b2fb0fa6e906e85488465abdaebd46497',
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
            expect(colorEntries.length).toBe(183);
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
            for (const [id, value] of Object.entries(doc.colors)) {
                if (/^(gitDecoration|editorGutter|editorOverviewRuler|editorError|editorWarning|editorInfo|diffEditor)\./.test(id)) {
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
