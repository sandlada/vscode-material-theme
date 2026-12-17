import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
    assertValidPaletteBank,
    createColorScheme,
    DomainValidationError,
    formatHex,
    PALETTE_HUES,
    PALETTE_TONES
} from '../../packages/domain/src/index.js';
import {
    assertColorSchemeGeneratorPort,
    assertPaletteBankPort,
    assertThemeSinkPort,
    createGenerateThemeUseCase
} from '../../packages/application/src/index.js';
import * as mcuAdapter from '../../packages/adapter-outbound-mcu/src/index.js';
import * as fsAdapter from '../../packages/adapter-outbound-fs/src/index.js';

const { createMcuPaletteBank, createMcuSchemeGenerator } = mcuAdapter;
const { createFsThemeSink } = fsAdapter;

const tempDirs = [];

async function makeTempDir(prefix) {
    const dir = await mkdtemp(join(tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
}

afterEach(async () => {
    while (tempDirs.length > 0) {
        const dir = tempDirs.pop();
        await rm(dir, { recursive: true, force: true });
    }
});

describe('adapter-outbound-mcu contract', () => {
    it('exports only factory functions and no raw MCU SDK types', () => {
        expect(Object.keys(mcuAdapter).sort()).toEqual([
            'createMcuPaletteBank',
            'createMcuSchemeGenerator'
        ]);
        expect(typeof createMcuSchemeGenerator).toBe('function');
        expect(typeof createMcuPaletteBank).toBe('function');
    });

    it('satisfies ColorSchemeGeneratorPort and generates valid plain schemes', async () => {
        const generator = createMcuSchemeGenerator();
        expect(assertColorSchemeGeneratorPort(generator)).toBe(generator);

        const hex = await generator.hexFromHct({ hue: 150, chroma: 75, tone: 50 });
        expect(hex).toMatch(/^#[0-9a-f]{6}$/);
        expect(await generator.hexFromHct({ hue: 150 })).toBe(hex);

        const rawScheme = await generator.generate({
            sourceHex: hex,
            variant: 'Expressive',
            contrastLevel: 0,
            specVersion: '2025',
            oled: false
        });

        expect(Object.keys(rawScheme).sort()).toEqual(['dark', 'light']);
        const scheme = createColorScheme(rawScheme);
        expect(typeof scheme.getRole('light', 'surface')).toBe('number');
        expect(typeof scheme.getRole('dark', 'surface')).toBe('number');

        const oledScheme = await generator.generate({
            sourceHex: hex,
            variant: 'Expressive',
            contrastLevel: 0,
            specVersion: '2025',
            oled: true
        });
        expect(formatHex(oledScheme.dark.surface)).toBe('#000000');
        expect(formatHex(oledScheme.dark.background)).toBe('#000000');
    });

    it('rejects invalid inputs on ColorSchemeGeneratorPort with DomainValidationError', () => {
        const generator = createMcuSchemeGenerator();
        expect(() => generator.generate({ sourceHex: '#008749', variant: 'Unknown' })).toThrow(
            DomainValidationError
        );
        expect(() => generator.generate({ sourceHex: 'not-a-hex', variant: 'Expressive' })).toThrow(
            DomainValidationError
        );
        expect(() => generator.generate({ sourceHex: '#008749', variant: 'Expressive', specVersion: '2099' })).toThrow(
            DomainValidationError
        );
        expect(() => generator.hexFromHct({ hue: 999 })).toThrow(DomainValidationError);
        expect(() => generator.hexFromHct({ hue: 150, chroma: 200 })).toThrow(DomainValidationError);
        expect(() => generator.hexFromHct({ hue: 150, tone: -1 })).toThrow(DomainValidationError);
    });

    it('satisfies PaletteBankPort with 12 hues, 11 tones, and neutral bank', async () => {
        const paletteBank = createMcuPaletteBank();
        expect(assertPaletteBankPort(paletteBank)).toBe(paletteBank);

        const bankData = await paletteBank.getBank();
        expect(assertValidPaletteBank(bankData)).toBe(bankData);
        expect(Object.keys(bankData.bank).map(Number).sort((a, b) => a - b)).toEqual([...PALETTE_HUES]);
        for (const hue of PALETTE_HUES) {
            expect(Object.keys(bankData.bank[hue]).map(Number).sort((a, b) => a - b)).toEqual([...PALETTE_TONES]);
        }
        expect(Object.keys(bankData.neutralBank).map(Number).sort((a, b) => a - b)).toEqual([...PALETTE_TONES]);
    });
});

describe('adapter-outbound-fs contract', () => {
    it('exports only createFsThemeSink and satisfies ThemeSinkPort', async () => {
        expect(Object.keys(fsAdapter)).toEqual(['createFsThemeSink']);
        const outDir = await makeTempDir('md3-fs-port-');
        const sink = createFsThemeSink({ outDir });
        expect(assertThemeSinkPort(sink)).toBe(sink);
    });

    it('writes formatted ${stem}-color-theme.json for themeDocument and document payloads', async () => {
        const tempRoot = await makeTempDir('md3-fs-write-');
        const outDir = join(tempRoot, 'nested', 'themes');
        const sink = createFsThemeSink({ outDir });

        const doc = { $schema: 'vscode://schemas/color-theme', name: 'MD3:Expressive 150 Dark', colors: {} };
        await sink.writeTheme({ stem: 'md3-expressive-150-dark', themeDocument: doc });

        const written = await readFile(join(outDir, 'md3-expressive-150-dark-color-theme.json'), 'utf8');
        expect(written).toBe(`${JSON.stringify(doc, null, 2)}\n`);

        const doc2 = { $schema: 'vscode://schemas/color-theme', name: 'MD3:Expressive 150 Light', colors: {} };
        await sink.writeTheme({ stem: 'md3-expressive-150-light', document: doc2 });

        const written2 = await readFile(join(outDir, 'md3-expressive-150-light-color-theme.json'), 'utf8');
        expect(written2).toBe(`${JSON.stringify(doc2, null, 2)}\n`);
    });

    it('updates package.json contributes.themes cleanly via writeManifest', async () => {
        const tempRoot = await makeTempDir('md3-fs-manifest-');
        const manifestPath = join(tempRoot, 'package.json');
        await writeFile(
            manifestPath,
            `${JSON.stringify({ name: 'test-ext', version: '0.0.1', contributes: { themes: [] } }, null, 2)}\n`,
            'utf8'
        );

        const sink = createFsThemeSink({ outDir: join(tempRoot, 'themes'), manifestPath });
        const entries = [
            {
                label: 'MD3:Expressive 150 Dark',
                uiTheme: 'vs-dark',
                path: './themes/md3-expressive-150-dark-color-theme.json'
            }
        ];
        await sink.writeManifest(entries);

        const raw = await readFile(manifestPath, 'utf8');
        expect(raw.endsWith('\n')).toBe(true);
        const parsed = JSON.parse(raw);
        expect(parsed.name).toBe('test-ext');
        expect(parsed.contributes.themes).toEqual(entries);
    });

    it('rejects invalid options, stems, or missing manifestPath with DomainValidationError', async () => {
        expect(() => createFsThemeSink({ outDir: '' })).toThrow(DomainValidationError);
        const outDir = await makeTempDir('md3-fs-err-');
        const sink = createFsThemeSink({ outDir });

        await expect(sink.writeTheme({ stem: '../escape', themeDocument: {} })).rejects.toThrow(DomainValidationError);
        await expect(sink.writeTheme({ stem: 'ok', themeDocument: null })).rejects.toThrow(DomainValidationError);
        await expect(sink.writeManifest([])).rejects.toThrow(DomainValidationError);
    });
});

describe('application use case integration with mcu + fs adapters', () => {
    it('generates real VSCode theme files into a temp dir', async () => {
        const outDir = await makeTempDir('md3-e2e-');
        const useCase = createGenerateThemeUseCase({
            schemeGenerator: createMcuSchemeGenerator(),
            paletteBank: createMcuPaletteBank(),
            themeSink: createFsThemeSink({ outDir })
        });

        const result = await useCase.execute({
            variant: 'Expressive',
            hctHue: 150,
            appearances: ['light', 'dark', 'dark-oled']
        });

        expect(result.themes).toHaveLength(3);
        const darkOledRaw = await readFile(
            join(outDir, 'md3-expressive-150-dark-oled-color-theme.json'),
            'utf8'
        );
        const darkOledDoc = JSON.parse(darkOledRaw);
        expect(darkOledDoc.name).toBe('MD3:Expressive 150 Dark OLED');
        expect(darkOledDoc.colors['editor.background']).toBe('#000000');
    });
});
