import { describe, expect, it } from 'vitest';
import {
    createDefaultImporters,
    createGenericJsonImporter,
    createMatugenJsonImporter,
    createXmlThemeImporter
} from '../../packages/adapter-outbound-importers/src/index.js';
import {
    assertThemeImporterPort,
    createImportThemeUseCase
} from '../../packages/application/src/index.js';
import {
    argbFromHex,
    DomainValidationError,
    InvalidTokenError
} from '../../packages/domain/src/index.js';
import {
    createFakePaletteBankPort,
    createFakeThemeSinkPort
} from '../application/fakes.js';

const LIGHT_CORE_SNAKE = {
    primary: '#0b57d0',
    on_primary: '#ffffff',
    primary_container: '#d3e3fd',
    on_primary_container: '#041e49',
    secondary: '#00639b',
    secondary_container: '#c2e7ff',
    on_secondary_container: '#001d35',
    tertiary: '#146c2e',
    error: '#b3261e',
    on_error: '#ffffff',
    surface: '#fcfcfc',
    on_surface: '#1f1f1f',
    on_surface_variant: '#444746',
    outline: '#747775',
    outline_variant: '#c4c7c5',
    surface_container_lowest: '#fdfdfd',
    surface_container_low: '#f5f6f7',
    surface_container: '#eef0f2',
    surface_container_high: '#e8eaed',
    surface_container_highest: '#dfe1e5',
    surface_bright: '#fcfcfc',
    background: '#fcfcfc',
    shadow: '#000000'
};

const DARK_CORE_SNAKE = {
    primary: '#a8c7fa',
    on_primary: '#062e6f',
    primary_container: '#0842a0',
    on_primary_container: '#d3e3fd',
    secondary: '#c2e7ff',
    secondary_container: '#004a77',
    on_secondary_container: '#c2e7ff',
    tertiary: '#c4eed0',
    error: '#f2b8b5',
    on_error: '#601410',
    surface: '#121316',
    on_surface: '#e3e3e3',
    on_surface_variant: '#c4c7c5',
    outline: '#8e918f',
    outline_variant: '#444746',
    surface_container_lowest: '#101114',
    surface_container_low: '#141519',
    surface_container: '#1b1c21',
    surface_container_high: '#212228',
    surface_container_highest: '#282a2f',
    surface_bright: '#313238',
    background: '#121316',
    shadow: '#000000'
};

const LIGHT_CORE_CAMEL = {
    primary: '#0b57d0',
    onPrimary: '#ffffff',
    primaryContainer: '#d3e3fd',
    onPrimaryContainer: '#041e49',
    secondary: '#00639b',
    secondaryContainer: '#c2e7ff',
    onSecondaryContainer: '#001d35',
    tertiary: '#146c2e',
    error: '#b3261e',
    onError: '#ffffff',
    surface: '#fcfcfc',
    onSurface: '#1f1f1f',
    onSurfaceVariant: '#444746',
    outline: '#747775',
    outlineVariant: '#c4c7c5',
    surfaceContainerLowest: '#fdfdfd',
    surfaceContainerLow: '#f5f6f7',
    surfaceContainer: '#eef0f2',
    surfaceContainerHigh: '#e8eaed',
    surfaceContainerHighest: '#dfe1e5',
    surfaceBright: '#fcfcfc',
    background: '#fcfcfc',
    shadow: '#000000'
};

const DARK_CORE_CAMEL = {
    primary: '#a8c7fa',
    onPrimary: '#062e6f',
    primaryContainer: '#0842a0',
    onPrimaryContainer: '#d3e3fd',
    secondary: '#c2e7ff',
    secondaryContainer: '#004a77',
    onSecondaryContainer: '#c2e7ff',
    tertiary: '#c4eed0',
    error: '#f2b8b5',
    onError: '#601410',
    surface: '#121316',
    onSurface: '#e3e3e3',
    onSurfaceVariant: '#c4c7c5',
    outline: '#8e918f',
    outlineVariant: '#444746',
    surfaceContainerLowest: '#101114',
    surfaceContainerLow: '#141519',
    surfaceContainer: '#1b1c21',
    surfaceContainerHigh: '#212228',
    surfaceContainerHighest: '#282a2f',
    surfaceBright: '#313238',
    background: '#121316',
    shadow: '#000000'
};

describe('ThemeImporterPort adapters', () => {
    it('exports default importers satisfying assertThemeImporterPort', () => {
        const importers = createDefaultImporters();
        expect(importers).toHaveLength(3);
        expect(importers.map((i) => i.id)).toEqual(['matugen-json', 'generic-json', 'xml-theme']);
        for (const importer of importers) {
            expect(assertThemeImporterPort(importer)).toBe(importer);
        }
    });

    describe('MatugenJsonImporter', () => {
        const importer = createMatugenJsonImporter();

        it('parses appearance-keyed matugen JSON, converts snake_case, maps amoled, and preserves explicit surface tokens', () => {
            const raw = JSON.stringify({
                name: 'Wallpaper Forest',
                image: '/tmp/forest.png',
                colors: {
                    light: {
                        ...LIGHT_CORE_SNAKE,
                        surface_container_high: '#e8eaed'
                    },
                    dark: {
                        ...DARK_CORE_SNAKE,
                        surface_container_high: '#282a2f'
                    },
                    amoled: {
                        ...DARK_CORE_SNAKE,
                        surface: '#000000'
                    }
                }
            });

            expect(importer.supports(raw)).toBe(true);
            const result = importer.importTheme(raw);

            expect(result.name).toBe('Wallpaper Forest');
            expect(result.appearances.light.primary).toBe(argbFromHex('#0b57d0'));
            expect(result.appearances.light.surfaceContainerHigh).toBe(argbFromHex('#e8eaed'));
            expect(result.appearances.light.background).toBe(argbFromHex('#fcfcfc'));
            expect(result.appearances.dark.surfaceContainerHigh).toBe(argbFromHex('#282a2f'));
            expect(result.appearances['dark-oled']?.surface).toBe(argbFromHex('#000000'));
            expect(result.sourceMeta).toEqual({
                format: 'matugen-json',
                image: '/tmp/forest.png'
            });
        });

        it('parses role-keyed matugen { colors: { <role>: { default: { hex } } } } output', () => {
            const colors = {};
            for (const [role, hex] of Object.entries(DARK_CORE_SNAKE)) {
                colors[role] = { default: { hex } };
            }
            const payload = { colors };

            expect(importer.supports(payload)).toBe(true);
            const result = importer.importTheme(payload, { name: 'Matugen Default' });

            expect(result.name).toBe('Matugen Default');
            expect(result.appearances.light.primary).toBe(argbFromHex('#a8c7fa'));
            expect(result.appearances.dark.onPrimary).toBe(argbFromHex('#062e6f'));
        });

        it('imports role-keyed Matugen RGB output with source_color metadata', async () => {
            const colors = Object.fromEntries(Object.entries(LIGHT_CORE_SNAKE).map(([key, value]) => [
                key, { light: { hex: value }, dark: { hex: DARK_CORE_SNAKE[key] }, default: { hex: value } }
            ]));
            const seed = { color: 'rgb(255, 191, 155)' };
            colors.source_color = { light: seed, dark: seed, default: seed };
            const themeSink = createFakeThemeSinkPort();
            const useCase = createImportThemeUseCase({
                importers: createDefaultImporters(), paletteBank: createFakePaletteBankPort(), themeSink
            });
            const input = { colors, palettes: {}, base16: {}, is_dark_mode: false };
            expect(importer.importTheme(input).appearances.light).not.toHaveProperty('sourceColor');
            const result = await useCase.execute({ rawContent: JSON.stringify(input) });
            expect(result.sourceMeta.sourceColors).toEqual({ light: '#ffbf9b', dark: '#ffbf9b' });
            expect(themeSink.written.map(({ appearance }) => appearance)).toEqual(['light', 'dark']);
            expect(result.warnings).toEqual([]);
        });

        it.each([
            ['hex', '#ff0000'],
            ['strip', 'ff0000'],
            ['rgb', 'rgb(255, 0, 0)'],
            ['rgba', 'rgba(255, 0, 0, 1)'],
            ['hsl', 'hsl(0, 100%, 50%)'],
            ['hsla', 'hsla(360, 100%, 50%, 1)']
        ])('decodes %s in wrapped and legacy Matugen output', (_format, value) => {
            for (const legacy of [false, true]) {
                const wrap = (color) => legacy ? color : { color };
                const colors = Object.fromEntries(Object.keys(LIGHT_CORE_SNAKE).map((role) => [
                    role, { light: wrap(LIGHT_CORE_SNAKE[role]), dark: wrap(DARK_CORE_SNAKE[role]), default: wrap('#000000') }
                ]));
                colors.source_color = { light: wrap(value), dark: wrap(value) };
                expect(importer.importTheme({ colors }).sourceMeta.sourceColors).toEqual({ light: '#ff0000', dark: '#ff0000' });
            }
        });

        it('preserves complete Matugen custom color groups separately from standard roles', () => {
            const custom = {
                brand_accent: '#ff0000', brand_accent_source: 'ff0000', brand_accent_value: '#ff0000',
                on_brand_accent: '#ffffff', brand_accent_container: '#ffaaaa', on_brand_accent_container: '#220000'
            };
            const result = importer.importTheme({
                colors: { light: { ...LIGHT_CORE_SNAKE, ...custom }, dark: { ...DARK_CORE_SNAKE, ...custom } }
            });
            expect(result.appearances.light).not.toHaveProperty('brandAccent');
            expect(result.sourceMeta.customColors).toEqual({
                light: { ...custom, brand_accent_source: '#ff0000' },
                dark: { ...custom, brand_accent_source: '#ff0000' }
            });
        });

        it.each(['hsl(30, 101%, 40%)', 'hsla(30, 50%, 40%)', 'hsla(30, 50%, 40%, .5)'])(
            'rejects malformed or nonopaque color %s', (source_color) => {
                expect(() => importer.importTheme({
                    colors: { light: { ...LIGHT_CORE_SNAKE, source_color }, dark: DARK_CORE_SNAKE }
                })).toThrow(InvalidTokenError);
            }
        );

        it('validates seed metadata and still rejects unknown scheme roles', () => {
            const light = { ...LIGHT_CORE_SNAKE, source_color: 'rgba(255, 191, 155, 0.5)' };
            expect(() => importer.importTheme({ colors: { light, dark: DARK_CORE_SNAKE } }))
                .toThrow(/source_color requires an opaque color/);
            expect(() => importer.importTheme({
                colors: { light: { ...LIGHT_CORE_SNAKE, some_role: '#ffffff' }, dark: DARK_CORE_SNAKE }
            })).toThrow(/unknown MD3 role someRole/);
        });

        it('rejects generic JSON and malformed or incomplete matugen payloads', () => {
            expect(importer.supports({ appearances: { light: LIGHT_CORE_CAMEL, dark: DARK_CORE_CAMEL } })).toBe(false);
            expect(() => importer.importTheme('{bad json')).toThrow(DomainValidationError);
            expect(() => importer.importTheme({ colors: { light: LIGHT_CORE_SNAKE } })).toThrow(DomainValidationError);

            const { primary: _omitted, ...missingPrimary } = LIGHT_CORE_SNAKE;
            expect(() =>
                importer.importTheme({ colors: { light: missingPrimary, dark: DARK_CORE_SNAKE } })
            ).toThrow(/missing required core MD3 roles: primary/);
        });
    });

    describe('GenericJsonImporter', () => {
        const importer = createGenericJsonImporter();

        it('parses generic JSON with optional dark-oled and tokenPatches', () => {
            const payload = {
                name: 'Oceanic Generic',
                appearances: {
                    light: LIGHT_CORE_CAMEL,
                    dark: DARK_CORE_CAMEL,
                    'dark-oled': {
                        ...DARK_CORE_CAMEL,
                        surface: '#000000'
                    }
                },
                tokenPatches: {
                    tokenColors: { comment: '#6b7280' }
                }
            };

            expect(importer.supports(payload)).toBe(true);
            const result = importer.importTheme(JSON.stringify(payload));

            expect(result.name).toBe('Oceanic Generic');
            expect(result.appearances.light.onPrimaryContainer).toBe(argbFromHex('#041e49'));
            expect(result.appearances['dark-oled']?.surface).toBe(argbFromHex('#000000'));
            expect(result.tokenPatches).toEqual({ tokenColors: { comment: '#6b7280' } });
        });

        it('fails fast on missing appearances, missing core roles, or invalid hex', () => {
            expect(importer.supports({ colors: { light: LIGHT_CORE_SNAKE } })).toBe(false);
            expect(() => importer.importTheme({ appearances: { light: LIGHT_CORE_CAMEL } })).toThrow(
                DomainValidationError
            );
            expect(() =>
                importer.importTheme({
                    appearances: {
                        light: { ...LIGHT_CORE_CAMEL, primary: 'not-a-hex' },
                        dark: DARK_CORE_CAMEL
                    }
                })
            ).toThrow(InvalidTokenError);
        });
    });

    describe('XmlThemeImporter', () => {
        const importer = createXmlThemeImporter();

        it('parses Android colors.xml (<resources>) with md_theme_* prefixes', () => {
            const lightTags = Object.entries(LIGHT_CORE_SNAKE)
                .map(([role, hex]) => `    <color name="md_theme_light_${role}">${hex}</color>`)
                .join('\n');
            const darkTags = Object.entries(DARK_CORE_SNAKE)
                .map(([role, hex]) => `    <color name="md_theme_dark_${role}">${hex}</color>`)
                .join('\n');
            const xml = `<?xml version="1.0" encoding="utf-8"?>
<!-- Android Material Theme Builder export -->
<resources>
    <color name="seed">#0b57d0</color>
${lightTags}
${darkTags}
</resources>`;

            expect(importer.supports(xml)).toBe(true);
            const result = importer.importTheme(xml, { name: 'Android Export' });

            expect(result.name).toBe('Android Export');
            expect(result.appearances.light.primary).toBe(argbFromHex('#0b57d0'));
            expect(result.appearances.dark.onPrimaryContainer).toBe(argbFromHex('#d3e3fd'));
            expect(result.appearances.dark.background).toBe(argbFromHex('#121316'));
        });

        it('parses <md3-theme> XML with <light>, <dark>, and optional <dark-oled>', () => {
            const toColorTags = (map) =>
                Object.entries(map)
                    .map(([role, hex]) => `        <color name="${role}">${hex}</color>`)
                    .join('\n');

            const xml = `<md3-theme name="Custom XML">
    <light>
${toColorTags(LIGHT_CORE_CAMEL)}
    </light>
    <dark>
${toColorTags(DARK_CORE_CAMEL)}
    </dark>
    <dark-oled>
${toColorTags({ ...DARK_CORE_CAMEL, surface: '#000000' })}
    </dark-oled>
</md3-theme>`;

            expect(importer.supports(xml)).toBe(true);
            const result = importer.importTheme(xml);

            expect(result.name).toBe('Custom XML');
            expect(result.appearances.light.primary).toBe(argbFromHex('#0b57d0'));
            expect(result.appearances['dark-oled']?.surface).toBe(argbFromHex('#000000'));
        });

        it('fails fast on malformed XML and missing required roles', () => {
            expect(importer.supports('{"appearances":{}}')).toBe(false);
            expect(() => importer.importTheme('<resources><color name="a">#fff</resources>')).toThrow(
                DomainValidationError
            );
            expect(() => importer.importTheme('<md3-theme><light><color>#ffffff</color></light></md3-theme>')).toThrow(
                DomainValidationError
            );
            expect(() =>
                importer.importTheme(
                    '<resources><color name="md_theme_light_primary">#0b57d0</color></resources>'
                )
            ).toThrow(DomainValidationError);
        });
    });

    it('integrates end-to-end with createImportThemeUseCase', async () => {
        const paletteBank = createFakePaletteBankPort();
        const themeSink = createFakeThemeSinkPort();
        const useCase = createImportThemeUseCase({
            importers: createDefaultImporters(),
            paletteBank,
            themeSink
        });

        const result = await useCase.execute({
            rawContent: JSON.stringify({
                name: 'End To End Import',
                appearances: {
                    light: LIGHT_CORE_CAMEL,
                    dark: DARK_CORE_CAMEL
                }
            }),
            options: {
                appearances: ['light', 'dark']
            }
        });

        expect(result.importerId).toBe('generic-json');
        expect(result.themes).toHaveLength(2);
        expect(themeSink.written[0].fileName).toBe('end-to-end-import-light-color-theme.json');
        expect(themeSink.written[1].fileName).toBe('end-to-end-import-dark-color-theme.json');
    });

    it('accepts rgb(...) / rgba(...) strings and { rgb } entries in Matugen JSON', () => {
        const importer = createMatugenJsonImporter();
        const toRgb = (hex) => {
            const r = parseInt(hex.slice(1, 3), 16);
            const g = parseInt(hex.slice(3, 5), 16);
            const b = parseInt(hex.slice(5, 7), 16);
            return `rgb(${r}, ${g}, ${b})`;
        };
        const toSnakeRgbMap = (roles) =>
            Object.fromEntries(
                Object.entries(roles).map(([k, v], idx) => [
                    k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`),
                    idx % 2 === 0 ? toRgb(v) : { rgb: toRgb(v) }
                ])
            );

        const result = importer.importTheme(
            JSON.stringify({
                colors: {
                    light: toSnakeRgbMap(LIGHT_CORE_CAMEL),
                    dark: toSnakeRgbMap(DARK_CORE_CAMEL)
                }
            })
        );
        expect(result.appearances.light.surface).toBe(argbFromHex(LIGHT_CORE_CAMEL.surface));
        expect(result.appearances.dark.primary).toBe(argbFromHex(DARK_CORE_CAMEL.primary));

        expect(() =>
            importer.importTheme(
                JSON.stringify({
                    colors: {
                        light: { ...toSnakeRgbMap(LIGHT_CORE_CAMEL), surface: 'rgb(300, 0, 0)' },
                        dark: toSnakeRgbMap(DARK_CORE_CAMEL)
                    }
                })
            )
        ).toThrow(DomainValidationError);
    });
});

describe('strict import contracts', () => {
    const appearances = { light: LIGHT_CORE_CAMEL, dark: DARK_CORE_CAMEL };

    it('auto-selects Matugen for role keyed strings', async () => {
        const colors = Object.fromEntries(Object.keys(appearances.light).map((key) => [
            key, { light: appearances.light[key], dark: appearances.dark[key] }
        ]));
        const themeSink = createFakeThemeSinkPort();
        const execute = createImportThemeUseCase({
            importers: createDefaultImporters(), paletteBank: createFakePaletteBankPort(), themeSink
        }).execute;
        expect((await execute({ rawContent: { colors } })).importerId).toBe('matugen-json');
    });

    it('rejects absent, unknown, duplicate and transparent scheme roles', () => {
        const importer = createGenericJsonImporter();
        const { surfaceContainerHighest, ...incomplete } = appearances.dark;
        expect(() => importer.importTheme({ appearances: { ...appearances, dark: incomplete } })).toThrow(/surfaceContainerHighest/);
        for (const color of [{ surfaceContaner: '#123456' }, { surface_container: '#123456' }, { primary: 'rgba(0, 0, 0, .4)' }]) {
            expect(() => importer.importTheme({
                appearances: { ...appearances, dark: { ...appearances.dark, ...color } }
            })).toThrow(InvalidTokenError);
        }
    });

    it.each([{ comment: 'garbage' }, { typo: '#abcdef' }])('rejects invalid TextMate patches %j', (tokenColors) => {
        expect(() => createGenericJsonImporter().importTheme({
            appearances, tokenPatches: { tokenColors }
        })).toThrow(InvalidTokenError);
    });

    it('rejects missing or nonblack OLED and never persists a partial import', async () => {
        const themeSink = createFakeThemeSinkPort();
        const execute = createImportThemeUseCase({
            importers: createDefaultImporters(), paletteBank: createFakePaletteBankPort(), themeSink
        }).execute;
        const options = { appearances: ['light', 'dark-oled'], allowContrastWarnings: true };
        await expect(execute({ rawContent: { appearances }, options })).rejects.toThrow(/no dark-oled/);
        await expect(execute({
            rawContent: { appearances: { ...appearances, 'dark-oled': appearances.dark } }, options
        })).rejects.toThrow(/pitch-black/);
        await expect(execute({
            rawContent: { appearances: { ...appearances, dark: { ...appearances.dark, onSurface: appearances.dark.surface } } }
        })).rejects.toThrow(/contrast|unreadable/i);
        expect(themeSink.written).toEqual([]);
    });
});
