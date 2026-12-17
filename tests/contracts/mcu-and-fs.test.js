import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
    argbFromHex,
    calculateContrastRatio,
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
    createImportThemeUseCase,
    createGenerateMatrixUseCase,
    createGenerateThemeUseCase
} from '../../packages/application/src/index.js';
import { createGenericJsonImporter } from '../../packages/adapter-outbound-importers/src/index.js';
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

describe('matrix publication', () => {
    async function setup() {
        const root = await makeTempDir('md3-matrix-');
        const outDir = join(root, 'preview');
        const manifestPath = join(root, 'package.json');
        const oldTheme = join(outDir, 'md3-neutral-120-light-high-color-theme.json');
        await mkdir(outDir);
        await writeFile(oldTheme, 'previous theme');
        await writeFile(manifestPath, '{"name":"test","contributes":{"themes":[]}}');
        return { outDir, manifestPath, oldTheme, sink: createFsThemeSink({ outDir, manifestPath }) };
    }

    const payload = { stem: 'md3-new', themeName: 'New', uiTheme: 'vs', document: { name: 'New' } };

    it('registers actual relative output paths and replaces the previous matrix', async () => {
        const { outDir, manifestPath, oldTheme, sink } = await setup();
        await writeFile(join(outDir, 'md3-neutral-#123456-light-color-theme.json'), 'one-off');
        const singles = createGenerateThemeUseCase({
            schemeGenerator: createMcuSchemeGenerator(), paletteBank: createMcuPaletteBank(), themeSink: sink
        });
        const oneOffs = new Map();
        for (const [variant, hctHue] of [['Expressive', 17], ['Expressive', 360], ['Monochrome', 30]]) {
            const { themes } = await singles.execute({ variant, hctHue });
            for (const { fileName } of themes) oneOffs.set(fileName, await readFile(join(outDir, fileName), 'utf8'));
        }
        await writeFile(join(outDir, 'keep.txt'), 'untouched');
        const entries = await sink.writeMatrix([payload]);
        for (const [name, original] of oneOffs) expect(await readFile(join(outDir, name), 'utf8')).toBe(original);
        expect(entries).toEqual([{ label: 'New', uiTheme: 'vs', path: './preview/md3-new-color-theme.json' }]);
        expect(JSON.parse(await readFile(manifestPath, 'utf8')).contributes.themes).toEqual(entries);
        expect(JSON.parse(await readFile(join(outDir, 'md3-new-color-theme.json'), 'utf8'))).toEqual({ name: 'New' });
        await expect(readFile(oldTheme)).rejects.toMatchObject({ code: 'ENOENT' });
        expect(await readFile(join(outDir, 'keep.txt'), 'utf8')).toBe('untouched');
        expect(await readFile(join(outDir, 'md3-neutral-#123456-light-color-theme.json'), 'utf8')).toBe('one-off');
    });

    it('preserves existing output on invalid parameters or staging failure', async () => {
        const { oldTheme, manifestPath, sink } = await setup();
        const matrix = createGenerateMatrixUseCase({
            schemeGenerator: createMcuSchemeGenerator(), paletteBank: createMcuPaletteBank(), themeSink: sink
        });
        const manifest = await readFile(manifestPath, 'utf8');
        await expect(matrix.execute({ specVersion: 'bad' })).rejects.toThrow(/unknown specVersion/);
        await expect(sink.writeMatrix([payload, { ...payload, stem: 'bad:name' }])).rejects.toThrow(/invalid theme stem/);
        await expect(sink.writeMatrix([payload, { ...payload, stem: 'md3-other', document: null }])).rejects.toThrow(/document/i);
        expect(await readFile(oldTheme, 'utf8')).toBe('previous theme');
        expect(await readFile(manifestPath, 'utf8')).toBe(manifest);
    });

    it('restores moved files if the commit fails after cleanup starts', async () => {
        const { outDir, oldTheme, manifestPath, sink } = await setup();
        await mkdir(join(outDir, 'md3-vibrant-330-dark-oled-color-theme.json'));
        const manifest = await readFile(manifestPath, 'utf8');
        await expect(sink.writeMatrix([payload])).rejects.toThrow(/non-file/);
        expect(await readFile(oldTheme, 'utf8')).toBe('previous theme');
        expect(await readFile(manifestPath, 'utf8')).toBe(manifest);
    });
});

describe('final interaction colors with MCU palettes', () => {
    const schemeGenerator = createMcuSchemeGenerator();
    const paletteBank = createMcuPaletteBank();
    const input = { variant: 'TonalSpot', sourceHex: '#6750a4', appearances: ['dark'] };

    it('rejects the 3.37:1 active selection and reports it under explicit warning mode', async () => {
        const useCase = createGenerateThemeUseCase({ schemeGenerator, paletteBank, themeSink: { writeTheme() {} } });
        const roleOverrides = { colors: { 'editor.selectionBackground': 'primaryContainer', 'editor.foreground': 'onSurfaceVariant' } };
        await expect(useCase.execute({ ...input, roleOverrides })).rejects.toThrow(/editor.selectionBackground ratio 3.37/);
        const result = await useCase.execute({ ...input, roleOverrides, allowContrastWarnings: true });
        expect(result.warnings.join(' ')).toMatch(/editor.selectionBackground ratio 3.37/);
    });

    it.each(['default', 'high', 'reduced'])('checks the 1.45:1 imported selection at %s contrast', async (contrast) => {
        const scheme = schemeGenerator.generate(input);
        const appearances = Object.fromEntries(['light', 'dark'].map((mode) => [
            mode, Object.fromEntries(Object.entries(scheme[mode]).map(([role, color]) => [role, formatHex(color)]))
        ]));
        appearances.light.inversePrimary = '#787878';
        const useCase = createImportThemeUseCase({
            importers: [createGenericJsonImporter()], paletteBank, themeSink: { writeTheme() {} }
        });
        const colors = { 'editor.selectionBackground': 'inversePrimary', 'editor.foreground': 'onSurfaceVariant' };
        await expect(useCase.execute({
            rawContent: { appearances }, options: { appearances: ['light'], contrast, roleOverrides: { colors } }
        })).rejects.toThrow('editor.selectionBackground ratio 1.45 < ' + (contrast === 'reduced' ? 3 : 4.5));
    });

    it.each([
        ['editor.selectionBackground', 'surface'],
        ['editor.inactiveSelectionBackground', 'surface'],
        ['menu.selectionBackground', 'surfaceContainer']
    ])('rejects invisible %s even in warning mode', async (key, role) => {
        const useCase = createGenerateThemeUseCase({ schemeGenerator, paletteBank, themeSink: { writeTheme() {} } });
        await expect(useCase.execute({
            ...input, allowContrastWarnings: true, roleOverrides: { colors: { [key]: role } }
        })).rejects.toThrow(/indistinguishable/);
    });
});

it('renders high-contrast editor gutters, breadcrumbs and borders from the generated scheme', async () => {
    const useCase = createGenerateThemeUseCase({
        schemeGenerator: createMcuSchemeGenerator(),
        paletteBank: createMcuPaletteBank(),
        themeSink: { writeTheme() {} }
    });
    const { themes } = await useCase.execute({
        variant: 'Content', sourceHex: '#123456', contrast: 'high',
        appearances: ['light', 'dark', 'dark-oled']
    });
    for (const { document: { colors } } of themes) {
        expect(colors['editorGutter.background']).toBe(colors['editor.background']);
        expect(colors['breadcrumb.background']).toBe(colors['editor.background']);
        expect(colors['editor.border']).toBe(colors['modernPanel.border']);
        expect(colors['editorGroupHeader.border']).toBe(colors['editorGroupHeader.tabsBorder']);
        const ratio = (foreground, background) => calculateContrastRatio(argbFromHex(colors[foreground]), argbFromHex(colors[background]));
        expect(ratio('editor.border', 'editor.background')).toBeGreaterThanOrEqual(3);
        expect(ratio('editorLineNumber.foreground', 'editorGutter.background')).toBeGreaterThanOrEqual(3);
        expect(ratio('editorLineNumber.activeForeground', 'editorGutter.background')).toBeGreaterThanOrEqual(4.5);
        expect(ratio('breadcrumb.foreground', 'breadcrumb.background')).toBeGreaterThanOrEqual(4.5);
        expect(ratio('breadcrumb.focusForeground', 'breadcrumb.background')).toBeGreaterThanOrEqual(4.5);
        expect(ratio('breadcrumb.activeSelectionForeground', 'breadcrumb.background')).toBeGreaterThanOrEqual(4.5);
    }
});
