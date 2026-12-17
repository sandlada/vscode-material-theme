import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const THEMES_DIR = join(ROOT_DIR, 'themes');
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

const REPRESENTATIVE_SHA256 = {
    'md3-monochrome-0-light-color-theme.json': '0d4c1bd179ddbbdf3e5d40d246c715c2179aac656cc2fb5fdebfd456b242e723',
    'md3-monochrome-0-dark-color-theme.json': '0862fb0e04e46ef3b15c87657ee0461a5643b5f7335ef218ab3c88793e7f4bd7',
    'md3-monochrome-0-dark-oled-color-theme.json': 'e5e51806262d11dd90b0e6f2ce9853a8917966f1b7fd6c146c3325bac3e65504',
    'md3-neutral-150-light-color-theme.json': 'b3f1cdb1926cfd83c102d63012fd08711a4ba8b1c6c7c0043d1d5e6e458bf75e',
    'md3-neutral-150-dark-color-theme.json': '941684a91a654f1252b4476a71373984a5d830e112e877f5876fe57db831904c',
    'md3-neutral-150-dark-oled-color-theme.json': 'c31000a0e2e0e917d7261a8946c7027bba6cd5620e9838fb6babc1936cf4b6f2',
    'md3-tonal-spot-150-light-color-theme.json': '5b6c038d54b1b85a3ac31d4ee4afa0ce2e1ea0d3638bdcacae2442c35fcd28c6',
    'md3-tonal-spot-150-dark-color-theme.json': 'fe7df9377c480784033b66724fd30dfe26a7526e3a3e5b99f7db5925dcc99a2f',
    'md3-tonal-spot-150-dark-oled-color-theme.json': '89c544b7d57af5b8c4a37d02bb812125a69462e43dfe24b19fb6f8fb7f8e4358',
    'md3-vibrant-150-light-color-theme.json': 'ec304a142ec1b49c0fd34535941c1504b657a2e424e85b9ce1ba9dcb094b83e6',
    'md3-vibrant-150-dark-color-theme.json': 'e93efe5a61d8aa8120e55af2823de8b32cfb56a2f3cea4eacb5fb340642cd2a8',
    'md3-vibrant-150-dark-oled-color-theme.json': '01b5de04a1b91e7a7ef448a70fc2f9f656e8a34e7c7b650c4a8b97645e3ae9af',
    'md3-expressive-150-light-color-theme.json': '32a5789402dacd45b94a0c1a8e253f3c8311613c3f746a597656602abcf8255c',
    'md3-expressive-150-dark-color-theme.json': 'cd65dba95db1de3368aa5e190e7b702d2e6b68620ad60671d2066a239356acda',
    'md3-expressive-150-dark-oled-color-theme.json': '54ea74d35b1b6a2a01cbe32e50efa802a21b10288eb64b9f1a2eff5064fb6b8b',
    'md3-fidelity-150-light-color-theme.json': '206522796c6df89f69ecb09474f69800517aeffe625a4badf1ede2bc4e05608b',
    'md3-fidelity-150-dark-color-theme.json': '8550f92362c9b739268a72bb18ed48cc4a7588e33234cbcd5c7dc7d10739da14',
    'md3-fidelity-150-dark-oled-color-theme.json': '7d65ab0328c68244bec25ad0eb58db2f7bdfc28cf7c77928c43d4e4f6c60569e',
    'md3-content-150-light-color-theme.json': '36c50c6c81511f27d7ef5c08fba57af9f96ca8b9cfcdfca409045b166704285b',
    'md3-content-150-dark-color-theme.json': '9a295d29d862d13698901facc9ab1d9680005206f56b3de3d849502ee8bb7032',
    'md3-content-150-dark-oled-color-theme.json': '907845b9a8f4069245eb6ec4c93faf0657b92ef041c03700ec13442b8de36687',
    'md3-rainbow-150-light-color-theme.json': 'd08f71a9e979878b0e834d82388d5b78be7d5510c57e7cb999e5fce1be1c60cc',
    'md3-rainbow-150-dark-color-theme.json': 'e0065162d3be7392d723a54245dfdb75347a1cec2c11f98ea305d7ed4a65953c',
    'md3-rainbow-150-dark-oled-color-theme.json': '1bdbfa37442171f9e5980920ac067bc172a2bc34e7ee46f75cc9249e50b5ca5c',
    'md3-fruit-salad-150-light-color-theme.json': 'f5a876b5c05f250984ea7883d016a96f251f1daa3e073335bae7c5f7197dbd6c',
    'md3-fruit-salad-150-dark-color-theme.json': '2ecf931255b1d5a0af313b00e67833795ac3e5b55ccf1647dfc53bcddb84a346',
    'md3-fruit-salad-150-dark-oled-color-theme.json': '25d56dbb0800991603dfa4e0aaef6cce11c8625afe05b3b2440d214ec294eb28',
};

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
});
