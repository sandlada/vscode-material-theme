import { describe, expect, it } from 'vitest';
import { ContrastViolationError, DomainValidationError } from '../../packages/domain/src/index.js';
import {
    createGenerateMatrixUseCase,
    createGenerateThemeUseCase,
    createImportThemeUseCase,
    createResetCustomThemeUseCase
} from '../../packages/application/src/index.js';
import {
    createFakeImporterPort,
    createFakePaletteBankPort,
    createFakeSchemeGeneratorPort,
    createFakeThemeSinkPort
} from './fakes.js';

describe('GenerateThemeUseCase', () => {
    it('generates light and dark themes from sourceHex and writes to ThemeSinkPort', async () => {
        const schemeGenerator = createFakeSchemeGeneratorPort();
        const paletteBank = createFakePaletteBankPort();
        const themeSink = createFakeThemeSinkPort();

        const useCase = createGenerateThemeUseCase({ schemeGenerator, paletteBank, themeSink });
        const result = await useCase.execute({
            variant: 'Expressive',
            sourceHex: '#068F12'
        });

        expect(result.sourceHex).toBe('#068f12');
        expect(result.themes).toHaveLength(2);
        expect(themeSink.written).toHaveLength(2);
        expect(themeSink.written[0].fileName).toBe('md3-expressive-#068f12-light-color-theme.json');
        expect(themeSink.written[0].uiTheme).toBe('vs');
        expect(themeSink.written[1].fileName).toBe('md3-expressive-#068f12-dark-color-theme.json');
        expect(themeSink.written[1].uiTheme).toBe('vs-dark');
        expect(themeSink.written[0].document.$schema).toBe('vscode://schemas/color-theme');
        expect(themeSink.written[0].document.semanticHighlighting).toBe(true);
        // Caches scheme per oled flag so light+dark only calls generate once.
        expect(schemeGenerator.calls).toHaveLength(1);
    });

    it('generates dark-oled theme from hctHue via schemeGenerator.hexFromHct', async () => {
        const schemeGenerator = createFakeSchemeGeneratorPort();
        const paletteBank = createFakePaletteBankPort();
        const themeSink = createFakeThemeSinkPort();

        const useCase = createGenerateThemeUseCase({ schemeGenerator, paletteBank, themeSink });
        const result = await useCase.execute({
            variant: 'Expressive',
            hctHue: 150,
            appearances: ['dark-oled'],
            contrast: 'high'
        });

        expect(result.themes).toHaveLength(1);
        expect(themeSink.written[0].fileName).toBe('md3-expressive-150-dark-oled-high-color-theme.json');
        expect(themeSink.written[0].themeName).toBe('MD3:Expressive 150 Dark OLED High');
        expect(themeSink.written[0].document.colors['editor.background']).toBe('#000000');
        expect(schemeGenerator.calls[0].oled).toBe(true);
        expect(schemeGenerator.calls[0].contrastLevel).toBe(1);
    });

    it('applies tokenPatches to colors, tokenColors, and semanticColors', async () => {
        const schemeGenerator = createFakeSchemeGeneratorPort();
        const paletteBank = createFakePaletteBankPort();
        const themeSink = createFakeThemeSinkPort();

        const useCase = createGenerateThemeUseCase({ schemeGenerator, paletteBank, themeSink });
        await useCase.execute({
            variant: 'TonalSpot',
            sourceHex: '#336699',
            appearances: ['dark'],
            tokenPatches: {
                colors: { focusBorder: 'tertiary' },
                tokenColors: { comment: '#999999' },
                semanticColors: { numberLiteral: '#abcdef' }
            }
        });

        const doc = themeSink.written[0].document;
        const commentRule = doc.tokenColors.find((r) => r.name === 'comment');
        expect(commentRule.settings.foreground).toBe('#999999');
        expect(doc.semanticTokenColors.numberLiteral).toBe('#abcdef');
    });

    it('fails closed on contrast violations by default and emits warnings when allowContrastWarnings is true', async () => {
        const schemeGenerator = createFakeSchemeGeneratorPort({ lowContrast: true });
        const paletteBank = createFakePaletteBankPort();
        const themeSink = createFakeThemeSinkPort();

        const useCase = createGenerateThemeUseCase({ schemeGenerator, paletteBank, themeSink });
        await expect(
            useCase.execute({ variant: 'Expressive', sourceHex: '#112233', appearances: ['dark'] })
        ).rejects.toThrow(ContrastViolationError);
        expect(themeSink.written).toHaveLength(0);

        const warned = await useCase.execute({
            variant: 'Expressive',
            sourceHex: '#112233',
            appearances: ['dark'],
            allowContrastWarnings: true
        });
        expect(warned.warnings.length).toBeGreaterThan(0);
        expect(themeSink.written).toHaveLength(1);
    });

    it('validates input combinations and missing hexFromHct', async () => {
        const schemeGenerator = createFakeSchemeGeneratorPort({ withHct: false });
        const paletteBank = createFakePaletteBankPort();
        const themeSink = createFakeThemeSinkPort();

        const useCase = createGenerateThemeUseCase({ schemeGenerator, paletteBank, themeSink });
        await expect(useCase.execute({ variant: 'Expressive' })).rejects.toThrow(DomainValidationError);
        await expect(
            useCase.execute({ variant: 'Expressive', sourceHex: '#112233', hctHue: 120 })
        ).rejects.toThrow(DomainValidationError);
        await expect(
            useCase.execute({ variant: 'UnknownVariant', sourceHex: '#112233' })
        ).rejects.toThrow(DomainValidationError);
        await expect(
            useCase.execute({ variant: 'Expressive', hctHue: 120 })
        ).rejects.toThrow(DomainValidationError);
    });
});

describe('ImportThemeUseCase', () => {
    it('auto-selects matching importer, normalizes scheme, runs guards, and emits to sink', async () => {
        const nonMatching = createFakeImporterPort({ id: 'yaml', match: false });
        const matching = createFakeImporterPort({ id: 'json', match: (raw) => typeof raw === 'string' });
        const paletteBank = createFakePaletteBankPort();
        const themeSink = createFakeThemeSinkPort();

        const useCase = createImportThemeUseCase({
            importers: [nonMatching, matching],
            paletteBank,
            themeSink
        });

        const result = await useCase.execute({
            rawContent: JSON.stringify({ name: 'My Custom Theme' }),
            options: { variant: 'Vibrant', appearances: ['light', 'dark'] }
        });

        expect(result.importerId).toBe('json');
        expect(result.name).toBe('My Custom Theme');
        expect(result.sourceMeta).toEqual({ importedBy: 'json' });
        expect(themeSink.written).toHaveLength(2);
        expect(themeSink.written[0].fileName).toBe('my-custom-theme-light-color-theme.json');
        expect(themeSink.written[1].fileName).toBe('my-custom-theme-dark-color-theme.json');
    });

    it('supports explicit importerId and fails when no importer matches', async () => {
        const importer = createFakeImporterPort({ id: 'custom-a', match: false });
        const paletteBank = createFakePaletteBankPort();
        const themeSink = createFakeThemeSinkPort();

        const useCase = createImportThemeUseCase({
            importers: [importer],
            paletteBank,
            themeSink
        });

        await expect(useCase.execute({ rawContent: '{}' })).rejects.toThrow(DomainValidationError);
        await expect(useCase.execute({ rawContent: '{}', importerId: 'missing' })).rejects.toThrow(
            DomainValidationError
        );

        const result = await useCase.execute({
            rawContent: { name: 'Direct' },
            importerId: 'custom-a'
        });
        expect(result.importerId).toBe('custom-a');
        expect(themeSink.written).toHaveLength(2);
    });
});

describe('GenerateMatrixUseCase', () => {
    it('sweeps 97 combos x 3 appearances = 291 themes and updates manifest', async () => {
        const schemeGenerator = createFakeSchemeGeneratorPort();
        const paletteBank = createFakePaletteBankPort();
        const themeSink = createFakeThemeSinkPort();

        const useCase = createGenerateMatrixUseCase({ schemeGenerator, paletteBank, themeSink });
        const result = await useCase.execute({ contrast: 'default', specVersion: '2025' });

        expect(result.totalCombos).toBe(97);
        expect(result.totalThemes).toBe(291);
        expect(themeSink.written).toHaveLength(291);
        expect(themeSink.manifests).toHaveLength(1);
        expect(themeSink.manifests[0].entries).toHaveLength(291);
        expect(themeSink.manifests[0].entries[0]).toEqual({
            label: 'MD3:Monochrome 0 Light',
            uiTheme: 'vs',
            path: './themes/md3-monochrome-0-light-color-theme.json'
        });
        expect(themeSink.manifests[0].entries[3]).toEqual({
            label: 'MD3:Neutral 0 Light',
            uiTheme: 'vs',
            path: './themes/md3-neutral-0-light-color-theme.json'
        });
    });
});

describe('ResetCustomThemeUseCase', () => {
    it('delegates reset to ThemeSinkPort.resetTheme', async () => {
        const themeSink = createFakeThemeSinkPort({ withReset: true });
        const useCase = createResetCustomThemeUseCase({ themeSink });

        const result = await useCase.execute({ target: 'user-settings' });
        expect(result.reset).toBe(true);
        expect(themeSink.resets).toEqual([{ target: 'user-settings' }]);
    });

    it('fails when ThemeSinkPort does not implement resetTheme', () => {
        const themeSink = createFakeThemeSinkPort({ withReset: false });
        expect(() => createResetCustomThemeUseCase({ themeSink })).toThrow(DomainValidationError);
    });
});

describe('roleOverrides resolution', () => {
    it('resolves MD3 role names for colors, tokenColors, and semanticColors and fails fast on unknown roles', async () => {
        const schemeGenerator = createFakeSchemeGeneratorPort();
        const paletteBank = createFakePaletteBankPort();
        const themeSink = createFakeThemeSinkPort();

        const useCase = createGenerateThemeUseCase({ schemeGenerator, paletteBank, themeSink });
        const result = await useCase.execute({
            variant: 'Expressive',
            sourceHex: '#6750A4',
            appearances: ['dark'],
            roleOverrides: {
                colors: { 'editorGroupHeader.tabsBackground': 'surface' },
                tokenColors: { comment: 'onSurfaceVariant' },
                semanticColors: { stringLiteral: 'primary' }
            }
        });

        const doc = result.themes[0].document;
        expect(doc.colors['editorGroupHeader.tabsBackground']).toBe(doc.colors['editor.background']);
        const commentRule = doc.tokenColors.find((r) => r.name === 'comment');
        expect(commentRule?.settings?.foreground).toBe('#c4c7c5');
        expect(doc.semanticTokenColors.stringLiteral).toBe('#a8c7fa');

        await expect(useCase.execute({
            variant: 'Expressive',
            sourceHex: '#6750A4',
            appearances: ['dark'],
            roleOverrides: {
                tokenColors: { comment: 'nonExistentRole' }
            }
        })).rejects.toThrow(DomainValidationError);
    });
});

describe('final theme document validation', () => {
    const input = { variant: 'TonalSpot', sourceHex: '#6750a4', appearances: ['dark'] };
    function setup() {
        const themeSink = createFakeThemeSinkPort();
        const { execute } = createGenerateThemeUseCase({
            schemeGenerator: createFakeSchemeGeneratorPort(), paletteBank: createFakePaletteBankPort(), themeSink
        });
        return { execute, themeSink };
    }

    it.each([{ tokenColors: { string: 'surface' } }, { semanticColors: { stringLiteral: 'surface' } }])(
        'checks final overridden foregrounds %j', async (roleOverrides) => {
            const { execute, themeSink } = setup();
            await expect(execute({ ...input, roleOverrides })).rejects.toThrow(ContrastViolationError);
            expect(themeSink.written).toEqual([]);
            const result = await execute({ ...input, roleOverrides, allowContrastWarnings: true });
            expect(result.warnings.some((warning) => warning.includes('ratio 1.00'))).toBe(true);
        }
    );

    it.each([
        { colors: { focusBorder: { role: 'primary', alpha: 'gg' } } },
        { colors: { 'menu.foreground': { role: 'surfaceContainer', alpha: 'ff' } } },
        { colors: { 'gitDecoration.addedResourceForeground': 'primary' } },
        { colors: { 'diffEditor.insertedLineBackground': 'primary' } },
        { colors: 'malformed' },
        { unknown: {} }
    ])('rejects structural overrides even with contrast warnings enabled %j', async (roleOverrides) => {
        const { execute, themeSink } = setup();
        await expect(execute({ ...input, roleOverrides, allowContrastWarnings: true })).rejects.toThrow(DomainValidationError);
        expect(themeSink.written).toEqual([]);
    });

    it.each([{ variant: 'constructor' }, { sourceHex: '#12345678' }, { appearances: ['toString'] }])(
        'rejects malformed input %j', async (patch) => {
            await expect(setup().execute({ ...input, ...patch })).rejects.toThrow(DomainValidationError);
        }
    );

    it('rejects an override that makes the OLED editor background nonblack', async () => {
        await expect(setup().execute({
            ...input, appearances: ['dark-oled'], roleOverrides: { colors: { 'editor.background': 'surfaceContainerLow' } }
        })).rejects.toThrow(/pitch-black/);
    });
});
