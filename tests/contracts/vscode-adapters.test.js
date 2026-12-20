import { describe, expect, it, vi } from 'vitest';
import {
    assertThemeSinkPort,
    createApplyCustomThemeUseCase,
    createDeleteCustomThemeUseCase,
    createGenerateThemeUseCase,
    createImportThemeUseCase,
    createListCustomThemesUseCase,
    createResetCustomThemeUseCase
} from '../../packages/application/src/index.js';
import { ContrastViolationError, formatHex } from '../../packages/domain/src/index.js';
import { createDefaultImporters } from '../../packages/adapter-outbound-importers/src/index.js';
import {
    createVscodeThemeRepository,
    createVscodeThemeSink,
    MANAGED_CUSTOMIZATIONS_STATE_KEY
} from '../../packages/adapter-outbound-vscode/src/index.js';
import { createMcuPaletteBank, createMcuSchemeGenerator } from '../../packages/adapter-outbound-mcu/src/index.js';
import { readRoleOverrides, registerVscodeCommands } from '../../packages/adapter-inbound-vscode/src/index.js';

const DEFAULT_THEME = 'Default Dark Modern';
const DEFAULT_SELECTOR = `[${DEFAULT_THEME}]`;

function createMockVscodeEnv({
    initialGlobalConfig = {},
    activeThemeKind = 2
} = {}) {
    const fsFiles = new Map();
    const fsDirs = new Set();
    const globalConfig = new Map(Object.entries(initialGlobalConfig));
    const globalStateStore = new Map();
    const commandHandlers = new Map();
    const themeChangeListeners = [];
    const configChangeListeners = [];

    const makeUri = (path) => ({
        scheme: 'file',
        path,
        fsPath: path,
        toString: () => `file://${path}`
    });

    const vscodeApi = {
        ConfigurationTarget: { Global: 1, Workspace: 2, WorkspaceFolder: 3 },
        FileType: { File: 1 },
        ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3, HighContrastLight: 4 },
        Uri: {
            file: (path) => makeUri(path),
            joinPath: (base, ...segments) => makeUri([base.path, ...segments].join('/').replace(/\/+/g, '/'))
        },
        workspace: {
            fs: {
                createDirectory: vi.fn(async (uri) => {
                    fsDirs.add(uri.path);
                }),
                writeFile: vi.fn(async (uri, bytes) => {
                    fsFiles.set(uri.path, Buffer.from(bytes).toString('utf8'));
                }),
                readDirectory: vi.fn(async (uri) => {
                    const prefix = uri.path + '/';
                    const entries = [...fsFiles.keys()].filter((path) => path.startsWith(prefix));
                    if (!entries.length && !fsDirs.has(uri.path)) {
                        throw Object.assign(new Error(`ENOENT: ${uri.path}`), { code: 'FileNotFound' });
                    }
                    return entries.map((path) => [path.slice(prefix.length), 1]);
                }),
                readFile: vi.fn(async (uri) => {
                    const content = fsFiles.get(uri.path);
                    if (content === undefined) {
                        throw Object.assign(new Error(`ENOENT: ${uri.path}`), { code: 'FileNotFound' });
                    }
                    return Buffer.from(content, 'utf8');
                }),
                delete: vi.fn(async (uri) => {
                    if (!fsFiles.delete(uri.path)) {
                        throw Object.assign(new Error(`ENOENT: ${uri.path}`), { code: 'FileNotFound' });
                    }
                })
            },
            getConfiguration: vi.fn((section) => ({
                get: (key) => {
                    const fullKey = section ? `${section}.${key}` : key;
                    return globalConfig.get(fullKey) ?? (fullKey === 'workbench.colorTheme' ? DEFAULT_THEME : undefined);
                },
                inspect: (key) => ({ globalValue: globalConfig.get(section ? `${section}.${key}` : key) }),
                update: vi.fn(async (key, value) => {
                    const fullKey = section ? `${section}.${key}` : key;
                    if (value === undefined) {
                        globalConfig.delete(fullKey);
                    } else {
                        globalConfig.set(fullKey, value);
                    }
                })
            })),
            onDidChangeConfiguration: vi.fn((listener) => {
                configChangeListeners.push(listener);
                return { dispose: vi.fn() };
            })
        },
        window: {
            activeColorTheme: { kind: activeThemeKind },
            showQuickPick: vi.fn(),
            showInputBox: vi.fn(),
            showOpenDialog: vi.fn(),
            showSaveDialog: vi.fn(),
            showInformationMessage: vi.fn(),
            showWarningMessage: vi.fn(),
            showErrorMessage: vi.fn(),
            onDidChangeActiveColorTheme: vi.fn((listener) => {
                themeChangeListeners.push(listener);
                return { dispose: vi.fn() };
            })
        },
        commands: {
            registerCommand: vi.fn((id, handler) => {
                commandHandlers.set(id, handler);
                return { dispose: vi.fn() };
            }),
            executeCommand: vi.fn(async () => undefined)
        }
    };

    const context = {
        globalStorageUri: makeUri('/ext-storage'),
        globalState: {
            get: (key) => globalStateStore.get(key),
            update: vi.fn(async (key, value) => {
                if (value === undefined) {
                    globalStateStore.delete(key);
                } else {
                    globalStateStore.set(key, value);
                }
            })
        },
        subscriptions: []
    };

    return {
        vscodeApi,
        context,
        fsFiles,
        fsDirs,
        globalConfig,
        globalStateStore,
        commandHandlers,
        themeChangeListeners,
        configChangeListeners,
        makeUri
    };
}

describe('adapter-outbound-vscode (createVscodeThemeSink)', () => {
    it('satisfies ThemeSinkPort contract', () => {
        const { vscodeApi, context } = createMockVscodeEnv();
        const sink = createVscodeThemeSink({ vscodeApi, context });
        expect(assertThemeSinkPort(sink)).toBe(sink);
    });

    it('writes theme JSON to globalStorageUri and applies global customizations immediately', async () => {
        const { vscodeApi, context, fsFiles, globalConfig, globalStateStore } = createMockVscodeEnv({
            activeThemeKind: 2
        });
        const sink = createVscodeThemeSink({ vscodeApi, context });

        const document = {
            $schema: 'vscode://schemas/color-theme',
            name: 'MD3:Expressive 150 Dark',
            colors: {
                'editor.background': '#111412',
                'editor.foreground': '#e1e3df'
            },
            tokenColors: [
                { name: 'comment', scope: ['comment'], settings: { foreground: '#8c928d', fontStyle: 'italic' } }
            ],
            semanticHighlighting: true,
            semanticTokenColors: {
                stringLiteral: '#a8d39a'
            }
        };

        const result = await sink.writeTheme({
            stem: 'md3-expressive-150-dark',
            appearance: 'dark',
            document
        });

        expect(result.applied).toBe(true);
        expect(result.suggestReloadOrThemeSwitch).toBe(false);
        expect(fsFiles.get('/ext-storage/custom-themes/md3-expressive-150-dark-color-theme.json')).toBe(
            `${JSON.stringify(document, null, 2)}\n`
        );
        expect(globalConfig.get('workbench.colorCustomizations')).toEqual({ [DEFAULT_SELECTOR]: document.colors });
        expect(globalConfig.get('editor.tokenColorCustomizations')).toEqual({
            [DEFAULT_SELECTOR]: { textMateRules: document.tokenColors }
        });
        expect(globalConfig.get('editor.semanticTokenColorCustomizations')).toEqual({
            [DEFAULT_SELECTOR]: { enabled: true, rules: document.semanticTokenColors }
        });
        expect(globalStateStore.get(MANAGED_CUSTOMIZATIONS_STATE_KEY)).toMatchObject({
            stem: 'md3-expressive-150-dark',
            appearance: 'dark',
            colorKeys: ['editor.background', 'editor.foreground'],
            tokenRuleNames: ['comment'],
            semanticKeys: ['stringLiteral']
        });
    });

    it('automatically aligns base theme without reload when activeColorTheme kind mismatches appearance', async () => {
        const { vscodeApi, context, globalConfig } = createMockVscodeEnv({ activeThemeKind: 2 });
        const sink = createVscodeThemeSink({ vscodeApi, context });

        const result = await sink.writeTheme({
            stem: 'md3-tonal-spot-0-light',
            appearance: 'light',
            themeDocument: {
                colors: { 'editor.background': '#fcfdf7' },
                tokenColors: [],
                semanticTokenColors: {}
            }
        });

        expect(result.applied).toBe(true);
        expect(result.suggestReloadOrThemeSwitch).toBe(false);
        expect(result.switchedBaseTheme).toBe(true);
        expect(globalConfig.get('workbench.colorTheme')).toBe('MD3:Neutral 0 Light');
        expect(globalConfig.get('workbench.colorCustomizations')['[MD3:Neutral 0 Light]']).toEqual({
            'editor.background': '#fcfdf7'
        });

        await sink.resetTheme();
        expect(globalConfig.get('workbench.colorTheme')).toBeUndefined();
    });

    it('preserves user customizations on writeTheme and removes only managed keys on resetTheme', async () => {
        const { vscodeApi, context, globalConfig, globalStateStore } = createMockVscodeEnv({
            initialGlobalConfig: {
                'workbench.colorCustomizations': {
                    'statusBar.debuggingBackground': '#ff00ff'
                },
                'editor.tokenColorCustomizations': {
                    comments: '#123456',
                    textMateRules: [
                        { name: 'user-custom-rule', scope: ['meta.user'], settings: { foreground: '#abcdef' } }
                    ]
                },
                'editor.semanticTokenColorCustomizations': {
                    enabled: true,
                    rules: {
                        '*.deprecated': '#999999'
                    }
                }
            }
        });

        const sink = createVscodeThemeSink({ vscodeApi, context });

        await sink.writeTheme({
            stem: 'md3-vibrant-90-dark',
            appearance: 'dark',
            document: {
                colors: {
                    'editor.background': '#101410',
                    'editor.foreground': '#e0e4de'
                },
                tokenColors: [
                    { name: 'string', scope: ['string'], settings: { foreground: '#99d3a1' } }
                ],
                semanticHighlighting: true,
                semanticTokenColors: {
                    numberLiteral: '#f2b8b5'
                }
            }
        });

        expect(globalConfig.get('workbench.colorCustomizations')).toEqual({
            'statusBar.debuggingBackground': '#ff00ff',
            [DEFAULT_SELECTOR]: { 'editor.background': '#101410', 'editor.foreground': '#e0e4de' }
        });

        const resetResult = await sink.resetTheme();
        expect(resetResult).toEqual({ reset: true, clearedKeysCount: 4 });
        expect(globalStateStore.has(MANAGED_CUSTOMIZATIONS_STATE_KEY)).toBe(false);
        expect(globalConfig.get('workbench.colorCustomizations')).toEqual({
            'statusBar.debuggingBackground': '#ff00ff'
        });
        expect(globalConfig.get('editor.tokenColorCustomizations')).toEqual({
            comments: '#123456',
            textMateRules: [
                { name: 'user-custom-rule', scope: ['meta.user'], settings: { foreground: '#abcdef' } }
            ]
        });
        expect(globalConfig.get('editor.semanticTokenColorCustomizations')).toEqual({
            enabled: true,
            rules: {
                '*.deprecated': '#999999'
            }
        });
    });

    it('replaces previously managed keys cleanly when applying a second theme', async () => {
        const { vscodeApi, context, globalConfig } = createMockVscodeEnv();
        const sink = createVscodeThemeSink({ vscodeApi, context });

        await sink.writeTheme({
            stem: 'first-theme',
            appearance: 'dark',
            document: {
                colors: { 'editor.background': '#111111', 'activityBar.background': '#222222' },
                tokenColors: [{ name: 'comment', scope: ['comment'], settings: { foreground: '#777777' } }],
                semanticTokenColors: { stringLiteral: '#888888' }
            }
        });

        await sink.writeTheme({
            stem: 'second-theme',
            appearance: 'dark',
            document: {
                colors: { 'editor.background': '#000000' },
                tokenColors: [{ name: 'keyword', scope: ['keyword'], settings: { foreground: '#aaaaaa' } }],
                semanticTokenColors: { numberLiteral: '#bbbbbb' }
            }
        });

        expect(globalConfig.get('workbench.colorCustomizations')).toEqual({
            [DEFAULT_SELECTOR]: { 'editor.background': '#000000' }
        });
        expect(globalConfig.get('editor.tokenColorCustomizations')?.[DEFAULT_SELECTOR]).toEqual({
            textMateRules: [{ name: 'keyword', scope: ['keyword'], settings: { foreground: '#aaaaaa' } }]
        });
        expect(globalConfig.get('editor.semanticTokenColorCustomizations')?.[DEFAULT_SELECTOR]).toEqual({
            enabled: true,
            rules: { numberLiteral: '#bbbbbb' }
        });
    });
});

describe('adapter-inbound-vscode (registerVscodeCommands)', () => {
    it('registers 4 commands and a configuration listener and handles md3Theme.generateTheme (hex, auto-appearance)', async () => {
        const { vscodeApi, context, commandHandlers } = createMockVscodeEnv({ activeThemeKind: 1 });
        const useCases = {
            generateTheme: {
                execute: vi.fn(async () => ({
                    themes: [{ themeName: 'MD3:Expressive #6750a4 Light', appearance: 'light', document: { colors: {} } }]
                }))
            },
            importTheme: { execute: vi.fn() },
            resetCustomTheme: { execute: vi.fn() }
        };

        const disposables = registerVscodeCommands({ vscodeApi, context, useCases });
        expect(disposables).toHaveLength(8);
        expect([...commandHandlers.keys()]).toEqual([
            'md3Theme.generateTheme',
            'md3Theme.importTheme',
            'md3Theme.exportTheme',
            'md3Theme.switchTheme',
            'md3Theme.deleteCustomTheme',
            'md3Theme.resetCustomTheme'
        ]);

        vscodeApi.window.showQuickPick
            .mockResolvedValueOnce({ label: 'Hex Color', value: 'hex' })
            .mockResolvedValueOnce('Expressive')
            .mockResolvedValueOnce('high');
        vscodeApi.window.showInputBox.mockResolvedValueOnce('6750A4').mockResolvedValueOnce('Twilight Forest');

        await commandHandlers.get('md3Theme.generateTheme')();

        expect(useCases.generateTheme.execute).toHaveBeenCalledWith({
            shouldApply: expect.any(Function),
            variant: 'Expressive',
            sourceHex: '#6750A4',
            customName: 'Twilight Forest',
            appearances: ['light', 'dark', 'dark-oled'],
            activeAppearance: 'light',
            contrast: 'high'
        });
        expect(vscodeApi.window.showInformationMessage).toHaveBeenCalledWith(
            'Applied MD3 theme: MD3:Expressive #6750a4 Light.'
        );
    });

    it('handles md3Theme.generateTheme with an explicit Dark OLED choice and cancellation', async () => {
        const { vscodeApi, context, commandHandlers, globalConfig, configChangeListeners } = createMockVscodeEnv({
            activeThemeKind: 2,
            initialGlobalConfig: { 'md3Theme.preferDarkOled': true }
        });
        const useCases = {
            generateTheme: {
                execute: vi.fn(async () => ({
                    themes: [{ themeName: 'MD3:TonalSpot 150 Dark OLED', appearance: 'dark-oled' }]
                }))
            },
            importTheme: { execute: vi.fn() },
            resetCustomTheme: { execute: vi.fn() }
        };

        registerVscodeCommands({ vscodeApi, context, useCases });

        vscodeApi.window.showQuickPick
            .mockResolvedValueOnce({ label: 'HCT Hue 0-360', value: 'hct' })
            .mockResolvedValueOnce('TonalSpot')
            .mockResolvedValueOnce('default')
            .mockResolvedValueOnce({ label: 'Dark OLED', value: 'dark-oled' });
        vscodeApi.window.showInputBox.mockResolvedValueOnce('150').mockResolvedValueOnce('Twilight Forest');

        await commandHandlers.get('md3Theme.generateTheme')();
        expect(useCases.generateTheme.execute).toHaveBeenCalledWith({
            shouldApply: expect.any(Function),
            variant: 'TonalSpot',
            hctHue: 150,
            customName: 'Twilight Forest',
            appearances: ['light', 'dark', 'dark-oled'],
            activeAppearance: 'dark-oled',
            contrast: 'default'
        });
        expect(vscodeApi.window.showInformationMessage).toHaveBeenCalledWith(
            'Applied MD3 theme: MD3:TonalSpot 150 Dark OLED.'
        );

        expect(vscodeApi.window.showQuickPick.mock.calls[3][0].map(({ value }) => value)).toEqual(['dark-oled', 'dark']);
        globalConfig.set('md3Theme.preferDarkOled', false);
        configChangeListeners[0]({ affectsConfiguration: (key) => key === 'md3Theme.preferDarkOled' });
        await vi.waitFor(() => expect(useCases.generateTheme.execute).toHaveBeenCalledTimes(2));
        expect(useCases.generateTheme.execute).toHaveBeenLastCalledWith(expect.objectContaining({ activeAppearance: 'dark-oled' }));

        vscodeApi.window.showQuickPick.mockResolvedValueOnce({ value: 'hct' })
            .mockResolvedValueOnce('TonalSpot').mockResolvedValueOnce('default').mockResolvedValueOnce(undefined);
        vscodeApi.window.showInputBox.mockResolvedValueOnce('150').mockResolvedValueOnce('Twilight Forest');
        await commandHandlers.get('md3Theme.generateTheme')();
        expect(useCases.generateTheme.execute).toHaveBeenCalledTimes(2);
    });

    it('handles md3Theme.importTheme including contrast-warning retry and cancel', async () => {
        const { vscodeApi, context, commandHandlers, fsFiles, makeUri } = createMockVscodeEnv({ activeThemeKind: 2 });
        const sampleUri = makeUri('/tmp/custom.json');
        fsFiles.set('/tmp/custom.json', '{"name":"Custom"}');

        const useCases = {
            generateTheme: { execute: vi.fn() },
            importTheme: {
                execute: vi.fn(async ({ options }) => {
                    if (!options?.allowContrastWarnings) {
                        throw new ContrastViolationError('contrast below 4.5');
                    }
                    return { name: 'Custom', themes: [{ appearance: 'dark', document: { colors: {} } }] };
                })
            },
            resetCustomTheme: { execute: vi.fn() }
        };

        registerVscodeCommands({ vscodeApi, context, useCases });

        vscodeApi.window.showOpenDialog.mockResolvedValueOnce([sampleUri]);
        vscodeApi.window.showWarningMessage.mockResolvedValueOnce('Cancel');
        await commandHandlers.get('md3Theme.importTheme')();
        expect(useCases.importTheme.execute).toHaveBeenCalledTimes(1);
        expect(vscodeApi.window.showInformationMessage).not.toHaveBeenCalled();

        vscodeApi.window.showOpenDialog.mockResolvedValueOnce([sampleUri]);
        vscodeApi.window.showWarningMessage.mockResolvedValueOnce('Import Anyway');
        await commandHandlers.get('md3Theme.importTheme')();
        expect(useCases.importTheme.execute).toHaveBeenCalledTimes(3);
        expect(useCases.importTheme.execute).toHaveBeenLastCalledWith({
            rawContent: '{"name":"Custom"}',
            options: { activeAppearance: 'dark', allowContrastWarnings: true, shouldApply: expect.any(Function) }
        });
        expect(vscodeApi.window.showInformationMessage).toHaveBeenCalledWith(
            'Imported and applied MD3 theme: Custom (saved: Dark).'
        );
    });

    it('keeps the committed appearance during previews, reapplies overrides, and exports the theme', async () => {
        const {
            vscodeApi,
            context,
            globalConfig,
            fsFiles,
            commandHandlers,
            themeChangeListeners,
            configChangeListeners,
            makeUri
        } = createMockVscodeEnv({ activeThemeKind: 2 });

        const useCases = {
            generateTheme: {
                execute: vi.fn(async ({ activeAppearance, roleOverrides }) => ({
                    themes: [{
                        appearance: activeAppearance,
                        stem: `md3-expressive-150-${activeAppearance}`,
                        fileName: `md3-expressive-150-${activeAppearance}-color-theme.json`,
                        themeName: `MD3:Expressive 150 ${activeAppearance}`,
                        document: {
                            name: `MD3:Expressive 150 ${activeAppearance}`,
                            colors: { 'editorGroupHeader.tabsBackground': roleOverrides?.colors?.['editorGroupHeader.tabsBackground'] ?? 'default' }
                        }
                    }]
                }))
            },
            importTheme: { execute: vi.fn() },
            exportTheme: {
                execute: vi.fn(async ({ document, target }) => createVscodeThemeSink({ vscodeApi, context }).exportTheme(document, target))
            },
            resetCustomTheme: { execute: vi.fn(async () => ({ reset: true })) }
        };

        registerVscodeCommands({ vscodeApi, context, useCases });

        vscodeApi.window.showQuickPick
            .mockResolvedValueOnce({ label: 'HCT Hue 0-360', value: 'hct' })
            .mockResolvedValueOnce('Expressive')
            .mockResolvedValueOnce('default')
            .mockResolvedValueOnce({ label: 'Dark', value: 'dark' });
        vscodeApi.window.showInputBox.mockResolvedValueOnce('150').mockResolvedValueOnce('Twilight Forest');
        await commandHandlers.get('md3Theme.generateTheme')();

        vscodeApi.window.activeColorTheme.kind = 1;
        for (const listener of themeChangeListeners) listener({ kind: 1 });
        await new Promise((resolve) => setImmediate(resolve));
        expect(useCases.generateTheme.execute).toHaveBeenCalledOnce();

        // Simulate user updating md3Theme.roleOverrides
        globalConfig.set('md3Theme.roleOverrides', {
            colors: { 'editorGroupHeader.tabsBackground': 'surface' }
        });
        configChangeListeners[0]({
            affectsConfiguration: (key) => key === 'md3Theme.roleOverrides'
        });
        await new Promise((r) => setTimeout(r, 0));

        expect(useCases.generateTheme.execute).toHaveBeenLastCalledWith({
            shouldApply: expect.any(Function),
            variant: 'Expressive',
            hctHue: 150,
            customName: 'Twilight Forest',
            contrast: 'default',
            appearances: ['light', 'dark', 'dark-oled'],
            activeAppearance: 'dark',
            roleOverrides: { colors: { 'editorGroupHeader.tabsBackground': 'surface' } }
        });

        // Export current theme
        const exportUri = makeUri('/tmp/exported-theme.json');
        vscodeApi.window.showSaveDialog.mockResolvedValueOnce(exportUri);
        const exportResult = await commandHandlers.get('md3Theme.exportTheme')();
        expect(exportResult).toEqual({ exported: true, fileUri: '/tmp/exported-theme.json' });
        expect(JSON.parse(fsFiles.get('/tmp/exported-theme.json'))).toEqual({
            name: 'MD3:Expressive 150 dark',
            colors: { 'editorGroupHeader.tabsBackground': 'surface' }
        });
    });

    it('handles md3Theme.resetCustomTheme and clears active session', async () => {
        const { vscodeApi, context, commandHandlers } = createMockVscodeEnv();
        const useCases = {
            generateTheme: { execute: vi.fn() },
            importTheme: { execute: vi.fn() },
            exportTheme: {
                execute: vi.fn(async ({ document, target }) => createVscodeThemeSink({ vscodeApi, context }).exportTheme(document, target))
            },
            resetCustomTheme: { execute: vi.fn(async () => ({ reset: true })) }
        };

        registerVscodeCommands({ vscodeApi, context, useCases });
        await commandHandlers.get('md3Theme.resetCustomTheme')();

        expect(useCases.resetCustomTheme.execute).toHaveBeenCalledTimes(1);
        expect(vscodeApi.window.showInformationMessage).toHaveBeenCalledWith(
            'Reset MD3 custom theme customizations.'
        );
    });

    it('falls back to parsing active built-in MD3 theme when roleOverrides changes without an explicit session', async () => {
        const {
            vscodeApi,
            context,
            globalConfig,
            configChangeListeners
        } = createMockVscodeEnv({
            activeThemeKind: 2,
            initialGlobalConfig: {
                'workbench.colorTheme': 'MD3:Expressive 150 Dark',
                'md3Theme.roleOverrides': {
                    colors: { 'editorGroupHeader.tabsBackground': 'surface' }
                }
            }
        });

        const useCases = {
            generateTheme: {
                execute: vi.fn(async () => ({
                    themes: [{ appearance: 'dark', document: { colors: {} } }]
                }))
            },
            importTheme: { execute: vi.fn() },
            resetCustomTheme: { execute: vi.fn() }
        };

        registerVscodeCommands({ vscodeApi, context, useCases });
        configChangeListeners[0]({
            affectsConfiguration: (key) => key === 'md3Theme.roleOverrides'
        });
        await new Promise((r) => setTimeout(r, 0));

        expect(useCases.generateTheme.execute).toHaveBeenCalledWith({
            shouldApply: expect.any(Function),
            variant: 'Expressive',
            hctHue: 150,
            contrast: 'default',
            appearances: ['dark'],
            roleOverrides: { colors: { 'editorGroupHeader.tabsBackground': 'surface' } }
        });

        globalConfig.set('md3Theme.allowContrastWarnings', true);
        configChangeListeners[0]({
            affectsConfiguration: (key) => key === 'md3Theme.allowContrastWarnings'
        });
        await new Promise((r) => setTimeout(r, 0));

        expect(useCases.generateTheme.execute).toHaveBeenLastCalledWith({
            shouldApply: expect.any(Function),
            variant: 'Expressive',
            hctHue: 150,
            contrast: 'default',
            appearances: ['dark'],
            allowContrastWarnings: true,
            roleOverrides: { colors: { 'editorGroupHeader.tabsBackground': 'surface' } }
        });
    });

    it('clears active session and resets custom overrides when switching to a non-MD3 VSCode theme', async () => {
        const {
            vscodeApi,
            context,
            globalConfig,
            configChangeListeners,
            globalStateStore
        } = createMockVscodeEnv({
            activeThemeKind: 2,
            initialGlobalConfig: {
                'workbench.colorTheme': 'Default Dark Modern'
            }
        });

        const useCases = {
            generateTheme: {
                execute: vi.fn(async () => ({
                    themes: [{ appearance: 'dark', document: { colors: {} } }]
                }))
            },
            importTheme: { execute: vi.fn() },
            exportTheme: {
                execute: vi.fn(async ({ document, target }) => createVscodeThemeSink({ vscodeApi, context }).exportTheme(document, target))
            },
            resetCustomTheme: { execute: vi.fn(async () => ({ reset: true })) }
        };

        await context.globalState.update('md3Theme.activeSession', {
            kind: 'generated',
            params: { variant: 'Expressive', hctHue: 150, contrast: 'default' }
        });

        registerVscodeCommands({ vscodeApi, context, useCases });
        await vi.waitFor(() => expect(useCases.generateTheme.execute).toHaveBeenCalledTimes(1));

        globalConfig.set('workbench.colorTheme', 'Default Light Modern');
        configChangeListeners[0]({
            affectsConfiguration: (key) => key === 'workbench.colorTheme'
        });
        await new Promise((r) => setTimeout(r, 0));

        expect(globalStateStore.get('md3Theme.activeSession')).toBeUndefined();
        expect(useCases.resetCustomTheme.execute).toHaveBeenCalledTimes(1);
    });
});

const SETTINGS_KEYS = ['workbench.colorCustomizations', 'editor.tokenColorCustomizations', 'editor.semanticTokenColorCustomizations'];
const SAMPLE_THEME = {
    stem: 'md3-test-dark',
    appearance: 'dark',
    document: {
        colors: { 'editor.background': '#111111' },
        tokenColors: [{ name: 'comment', scope: ['comment'], settings: { foreground: '#dddddd' } }],
        semanticTokenColors: { stringLiteral: '#ffffff' },
        semanticHighlighting: true
    }
};

describe('VSCode settings recovery', () => {
    it('restores overlapping values, preserves same-name rules and respects a later user edit', async () => {
        const original = {
            [SETTINGS_KEYS[0]]: { [DEFAULT_SELECTOR]: { 'editor.background': '#222222' } },
            [SETTINGS_KEYS[1]]: { [DEFAULT_SELECTOR]: { textMateRules: [{ name: 'comment', scope: ['comment.line'], settings: { foreground: '#888888' } }] } },
            [SETTINGS_KEYS[2]]: { [DEFAULT_SELECTOR]: { enabled: false, rules: { stringLiteral: '#999999' } } }
        };
        const { vscodeApi, context, globalConfig } = createMockVscodeEnv({ initialGlobalConfig: original });
        const sink = createVscodeThemeSink({ vscodeApi, context });
        await sink.writeTheme(SAMPLE_THEME);
        await sink.writeTheme(SAMPLE_THEME);
        await sink.resetTheme();
        expect(Object.fromEntries(globalConfig)).toEqual(original);
        await sink.writeTheme(SAMPLE_THEME);
        globalConfig.set(SETTINGS_KEYS[0], { [DEFAULT_SELECTOR]: { 'editor.background': '#333333' } });
        await sink.resetTheme();
        expect(globalConfig.get(SETTINGS_KEYS[0])).toEqual({ [DEFAULT_SELECTOR]: { 'editor.background': '#333333' } });
    });

    it.each([...SETTINGS_KEYS, 'final state'])('rolls back a failed application at %s', async (failedKey) => {
        const { vscodeApi, context, globalConfig, globalStateStore } = createMockVscodeEnv();
        const getConfiguration = vscodeApi.workspace.getConfiguration.getMockImplementation();
        const updateState = context.globalState.update.getMockImplementation();
        let failed = false;
        vscodeApi.workspace.getConfiguration.mockImplementation((section) => {
            const config = getConfiguration(section);
            return { ...config, update: async (key, value, target) => {
                if (!failed && failedKey === key) {
                    failed = true;
                    throw new Error('write rejected');
                }
                return config.update(key, value, target);
            } };
        });
        context.globalState.update.mockImplementation((key, value) => {
            if (!failed && failedKey === 'final state' && value?.owned) {
                failed = true;
                throw new Error('write rejected');
            }
            return updateState(key, value);
        });
        const sink = createVscodeThemeSink({ vscodeApi, context });
        await expect(sink.writeTheme(SAMPLE_THEME)).rejects.toThrow('write rejected');
        expect(globalStateStore.has(MANAGED_CUSTOMIZATIONS_STATE_KEY)).toBe(false);
        expect(globalConfig.size).toBe(0);
    });

    it('recovers an interrupted write on the next reset', async () => {
        const env = createMockVscodeEnv({ initialGlobalConfig: {
            [SETTINGS_KEYS[0]]: SAMPLE_THEME.document.colors
        } });
        env.globalStateStore.set(MANAGED_CUSTOMIZATIONS_STATE_KEY, {
            pending: true, before: [{ 'editor.background': '#212121' }, {}, {}],
            next: [SAMPLE_THEME.document.colors, undefined, undefined]
        });
        await createVscodeThemeSink(env).resetTheme();
        expect(env.globalConfig.get(SETTINGS_KEYS[0])).toEqual({ 'editor.background': '#212121' });
        expect(env.globalStateStore.has(MANAGED_CUSTOMIZATIONS_STATE_KEY)).toBe(false);
    });
});

describe('VSCode session lifecycle', () => {
    it('invalidates a delayed startup reapply on theme switch', async () => {
        const env = createMockVscodeEnv();
        const sink = createVscodeThemeSink(env);
        env.globalStateStore.set('md3Theme.activeSession', { kind: 'generated', params: { variant: 'Expressive', hctHue: 150 } });
        let resume;
        const gate = new Promise((resolve) => { resume = resolve; });
        const execute = vi.fn(async ({ shouldApply }) => {
            await gate;
            await sink.writeTheme(SAMPLE_THEME, shouldApply);
            return { themes: [SAMPLE_THEME] };
        });
        const reset = vi.fn(() => sink.resetTheme());
        registerVscodeCommands({ ...env, useCases: {
            generateTheme: { execute }, importTheme: { execute: vi.fn() }, resetCustomTheme: { execute: reset }
        } });
        await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
        env.globalConfig.set('workbench.colorTheme', 'Default Light Modern');
        env.configChangeListeners[0]({ affectsConfiguration: (key) => key === 'workbench.colorTheme' });
        resume();
        await vi.waitFor(() => expect(env.globalStateStore.has('md3Theme.activeSession')).toBe(false));
        expect(reset).toHaveBeenCalledOnce();
        expect(env.globalConfig.has(SETTINGS_KEYS[0])).toBe(false);
        expect(env.fsFiles.size).toBe(0);
    });

    it('applies startup overrides to the selected OLED theme and clears them without storing a session', async () => {
        const env = createMockVscodeEnv({ initialGlobalConfig: {
            'workbench.colorTheme': 'MD3:Expressive 150 Dark OLED',
            'md3Theme.roleOverrides': { colors: { focusBorder: 'primary' } }
        } });
        const sink = createVscodeThemeSink(env);
        const execute = vi.fn(async () => ({ themes: [SAMPLE_THEME] }));
        const reset = vi.fn(() => sink.resetTheme());
        registerVscodeCommands({ ...env, useCases: {
            generateTheme: { execute }, importTheme: { execute: vi.fn() }, resetCustomTheme: { execute: reset }
        } });
        await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
        expect(execute.mock.calls[0][0].appearances).toEqual(['dark-oled']);
        expect(env.globalStateStore.has('md3Theme.activeSession')).toBe(false);
        env.globalConfig.set('md3Theme.roleOverrides', {});
        env.configChangeListeners[0]({ affectsConfiguration: (key) => key === 'md3Theme.roleOverrides' });
        await vi.waitFor(() => expect(reset).toHaveBeenCalledOnce());
        expect(execute).toHaveBeenCalledOnce();
    });

    it('uses the current boolean contrast preference when reapplying an import', async () => {
        const env = createMockVscodeEnv({ initialGlobalConfig: { 'md3Theme.allowContrastWarnings': true } });
        const file = env.makeUri('/import.json');
        env.fsFiles.set(file.path, '{}');
        env.vscodeApi.window.showOpenDialog.mockResolvedValue([file]);
        const execute = vi.fn(async () => ({ themes: [SAMPLE_THEME] }));
        registerVscodeCommands({ ...env, useCases: {
            generateTheme: { execute: vi.fn() }, importTheme: { execute }, resetCustomTheme: { execute: vi.fn() }
        } });
        await env.commandHandlers.get('md3Theme.importTheme')();
        expect(execute.mock.calls[0][0].options.allowContrastWarnings).toBe(true);
        for (const [index, preference] of [false, 'false'].entries()) {
            env.globalConfig.set('md3Theme.allowContrastWarnings', preference);
            env.configChangeListeners[0]({ affectsConfiguration: (key) => key === 'md3Theme.allowContrastWarnings' });
            await vi.waitFor(() => expect(execute).toHaveBeenCalledTimes(index + 2));
            expect(execute.mock.calls[index + 1][0].options.allowContrastWarnings).toBeUndefined();
        }
    });
});

describe('VS Code CSS import sessions', () => {
    const cssSource = ':root { --primary: #abc; }';
    const sessionKey = 'md3Theme.activeSession';

    it('lets the picker apply either the original dark surface or the OLED overlay', async () => {
        const env = createMockVscodeEnv();
        const { dark } = await createMcuSchemeGenerator().generate({
            sourceHex: '#6750a4', variant: 'TonalSpot', contrastLevel: 0, specVersion: '2025', oled: false
        });
        const declarations = Object.entries(dark).map(([role, color]) => `--${role}: ${formatHex(color)};`).join(' ');
        const file = env.makeUri('/overlay.css');
        env.fsFiles.set(file.path, `:root { ${declarations} } .dark-oled { --surface: #000; --background: #000 }`);
        env.vscodeApi.window.showOpenDialog.mockResolvedValue([file]);
        const themeSink = createVscodeThemeSink(env);
        registerVscodeCommands({ ...env, useCases: {
            generateTheme: { execute: vi.fn() },
            importTheme: createImportThemeUseCase({
                importers: createDefaultImporters(), paletteBank: createMcuPaletteBank(), themeSink
            }),
            resetCustomTheme: createResetCustomThemeUseCase({ themeSink })
        } });
        for (const [mode, expected] of [['dark', formatHex(dark.surface)], ['dark-oled', '#000000']]) {
            env.vscodeApi.window.showQuickPick.mockImplementationOnce(async (items) => items.find((item) => item.value === mode));
            await env.commandHandlers.get('md3Theme.importTheme')();
            expect(env.globalStateStore.get(sessionKey).css.singleAppearance).toBe(mode);
            expect(env.globalConfig.get('workbench.colorCustomizations')[DEFAULT_SELECTOR]['editor.background']).toBe(expected);
        }
    });

    function setup(activeThemeKind = 2) {
        const env = createMockVscodeEnv({ activeThemeKind });
        const file = env.makeUri('/palette.CSS');
        env.fsFiles.set(file.path, cssSource);
        env.vscodeApi.window.showOpenDialog.mockResolvedValue([file]);
        const inspect = vi.fn(async () => ({ needsAppearance: true, appearances: ['light', 'dark', 'dark-oled'] }));
        const build = async ({ options }) => ({ name: 'CSS MD3 Theme', themes: [{ ...SAMPLE_THEME, appearance: options.activeAppearance ?? options.appearances[0] }] });
        const execute = vi.fn(build);
        const validate = vi.fn(build);
        const reset = vi.fn(async () => ({ reset: true }));
        const useCases = {
            generateTheme: { execute: vi.fn() },
            importTheme: { inspect, execute, validate },
            resetCustomTheme: { execute: reset }
        };
        const start = () => registerVscodeCommands({ ...env, useCases });
        const changeMode = (kind) => {
            env.vscodeApi.window.activeColorTheme.kind = kind;
            for (const listener of env.themeChangeListeners) listener({ kind });
        };
        return { ...env, start, changeMode, inspect, execute, validate, reset };
    }

    it('limits Import Anyway to the retry and rechecks contrast on appearance changes', async () => {
        const env = setup();
        env.inspect.mockResolvedValue({ needsAppearance: false, appearances: ['light', 'dark'] });
        env.execute.mockRejectedValueOnce(new ContrastViolationError('contrast below 4.5'));
        env.vscodeApi.window.showWarningMessage.mockResolvedValue('Import Anyway');
        env.start();
        await env.commandHandlers.get('md3Theme.importTheme')();
        expect(env.execute.mock.calls[1][0].options.allowContrastWarnings).toBe(true);
        expect(env.globalStateStore.get(sessionKey).css).not.toHaveProperty('acknowledged');
        env.execute.mockRejectedValueOnce(new ContrastViolationError('light contrast below 4.5'));
        env.changeMode(1);
        await vi.waitFor(() => expect(env.reset).toHaveBeenCalledOnce());
        expect(env.execute.mock.calls[2][0].options.allowContrastWarnings).toBeUndefined();
        expect(env.globalStateStore.get(sessionKey).lastTheme).toBeUndefined();
    });

    it('ignores legacy CSS acknowledgements and follows the current contrast setting', async () => {
        const env = setup();
        env.globalStateStore.set(sessionKey, {
            kind: 'imported', rawContent: cssSource, css: { appearances: ['dark'], acknowledged: true }
        });
        env.start();
        await vi.waitFor(() => expect(env.execute).toHaveBeenCalledOnce());
        expect(env.execute.mock.calls[0][0].options.allowContrastWarnings).toBeUndefined();
        expect(env.globalStateStore.get(sessionKey).css).not.toHaveProperty('acknowledged');
        env.globalConfig.set('md3Theme.allowContrastWarnings', true);
        env.configChangeListeners[0]({ affectsConfiguration: (key) => key === 'md3Theme.allowContrastWarnings' });
        await vi.waitFor(() => expect(env.execute).toHaveBeenCalledTimes(2));
        expect(env.execute.mock.calls[1][0].options.allowContrastWarnings).toBe(true);
    });

    it('saves a checked CSS palette while inactive, applies it on match, and suspends on mode change', async () => {
        const env = setup();
        env.start();
        env.vscodeApi.window.showQuickPick.mockResolvedValue({ value: 'light' });
        await env.commandHandlers.get('md3Theme.importTheme')();
        expect(env.vscodeApi.window.showOpenDialog.mock.calls[0][0].filters['Theme Files']).toContain('css');
        expect(env.inspect).toHaveBeenCalledWith({ rawContent: cssSource, importerId: 'css-theme' });
        expect(env.validate).toHaveBeenCalledOnce();
        expect(env.execute).not.toHaveBeenCalled();
        expect(env.globalStateStore.get(sessionKey)).toMatchObject({ css: { singleAppearance: 'light' }, rawContent: cssSource });
        env.changeMode(1);
        await vi.waitFor(() => expect(env.globalStateStore.get(sessionKey)?.lastTheme?.appearance).toBe('light'));
        expect(env.execute.mock.calls[0][0].options.singleAppearance).toBe('light');
        env.changeMode(2);
        await vi.waitFor(() => expect(env.globalStateStore.get(sessionKey)?.lastTheme).toBeUndefined());
        expect(env.reset).toHaveBeenCalledTimes(2);
        expect(env.globalStateStore.has(sessionKey)).toBe(true);
        await env.commandHandlers.get('md3Theme.resetCustomTheme')();
        expect(env.globalStateStore.has(sessionKey)).toBe(false);
    });

    it('restores the selected mode and retains the import when the picker is cancelled', async () => {
        const env = setup(1);
        env.globalStateStore.set(sessionKey, {
            kind: 'imported', rawContent: cssSource, css: { appearances: ['light'], singleAppearance: 'light' }
        });
        env.start();
        await vi.waitFor(() => expect(env.globalStateStore.get(sessionKey)?.lastTheme?.appearance).toBe('light'));
        await env.commandHandlers.get('md3Theme.importTheme')();
        expect(env.execute).toHaveBeenCalledOnce();
        expect(env.validate).not.toHaveBeenCalled();
        expect(env.reset).not.toHaveBeenCalled();
        expect(env.globalStateStore.get(sessionKey).lastTheme.appearance).toBe('light');
    });

    it('reapplies a multi-mode CSS import in the current appearance without a preference prompt', async () => {
        const env = setup();
        env.inspect.mockResolvedValue({ needsAppearance: false, appearances: ['light', 'dark', 'dark-oled'] });
        env.globalConfig.set('md3Theme.preferDarkOled', true);
        env.start();
        await env.commandHandlers.get('md3Theme.importTheme')();
        expect(env.vscodeApi.window.showQuickPick).not.toHaveBeenCalled();
        expect(env.execute.mock.calls[0][0].options.appearances).toEqual(['light', 'dark', 'dark-oled']);
        expect(env.execute.mock.calls[0][0].options.activeAppearance).toEqual('dark-oled');
        env.changeMode(1);
        await vi.waitFor(() => expect(env.globalStateStore.get(sessionKey)?.lastTheme?.appearance).toBe('light'));
        env.globalConfig.set('workbench.colorTheme', 'Another Light Theme');
        env.configChangeListeners[0]({ affectsConfiguration: (key) => key === 'workbench.colorTheme' });
        await vi.waitFor(() => expect(env.execute).toHaveBeenCalledTimes(3));
        expect(env.execute.mock.calls[2][0].options.appearances).toEqual(['light']);
    });
});

describe('legacy ownership and session recovery', () => {
    const sessionKey = 'md3Theme.activeSession';
    const session = { kind: 'generated', params: { variant: 'Expressive', hctHue: 150 }, lastTheme: SAMPLE_THEME };
    const legacy = {
        stem: SAMPLE_THEME.stem, colorKeys: ['editor.background'], tokenRuleNames: ['comment'],
        semanticKeys: ['stringLiteral'], managedSemanticEnabled: true
    };

    it.each(['session', 'file', 'unknown'])('preserves user edits during legacy migration using %s evidence', async (source) => {
        const userRule = { name: 'comment', scope: ['comment.line'], settings: { foreground: '#abcdef' } };
        const env = createMockVscodeEnv({ initialGlobalConfig: {
            [SETTINGS_KEYS[0]]: { 'editor.background': '#999999' },
            [SETTINGS_KEYS[1]]: { textMateRules: [userRule, ...SAMPLE_THEME.document.tokenColors] },
            [SETTINGS_KEYS[2]]: { enabled: false, rules: { stringLiteral: '#888888' } }
        } });
        env.globalStateStore.set(MANAGED_CUSTOMIZATIONS_STATE_KEY, legacy);
        if (source === 'session') env.globalStateStore.set(sessionKey, session);
        if (source === 'file') env.fsFiles.set('/ext-storage/custom-themes/md3-test-dark-color-theme.json', JSON.stringify(SAMPLE_THEME.document));
        await createVscodeThemeSink(env).resetTheme();
        expect(env.globalConfig.get(SETTINGS_KEYS[0])).toEqual({ 'editor.background': '#999999' });
        expect(env.globalConfig.get(SETTINGS_KEYS[1]).textMateRules).toEqual(
            source === 'unknown' ? [userRule, ...SAMPLE_THEME.document.tokenColors] : [userRule]
        );
        expect(env.globalConfig.get(SETTINGS_KEYS[2])).toEqual({ enabled: false, rules: { stringLiteral: '#888888' } });
    });

    it.each(['reset', 'switch'])('cannot resurrect a session after failed %s persistence, including restart', async (action) => {
        const env = createMockVscodeEnv();
        env.globalStateStore.set(sessionKey, session);
        const sink = createVscodeThemeSink(env);
        const execute = vi.fn(async () => {
            await sink.writeTheme(SAMPLE_THEME);
            return { themes: [SAMPLE_THEME] };
        });
        const useCases = { generateTheme: { execute }, importTheme: { execute: vi.fn() }, resetCustomTheme: { execute: sink.resetTheme } };
        registerVscodeCommands({ ...env, useCases });
        await vi.waitFor(() => expect(env.globalStateStore.get(MANAGED_CUSTOMIZATIONS_STATE_KEY)?.owned).toBeDefined());
        const update = env.context.globalState.update.getMockImplementation();
        env.context.globalState.update.mockImplementation(async (key, value) => {
            if (key === sessionKey && value === undefined) throw new Error('session unavailable');
            return update(key, value);
        });
        if (action === 'reset') {
            await expect(env.commandHandlers.get('md3Theme.resetCustomTheme')()).rejects.toThrow(/session unavailable/);
        } else {
            env.globalConfig.set('workbench.colorTheme', 'Default Dark Modern');
            env.configChangeListeners[0]({ affectsConfiguration: (key) => key === 'workbench.colorTheme' });
            await vi.waitFor(() => expect(env.vscodeApi.window.showErrorMessage).toHaveBeenCalled());
        }
        for (const listener of env.themeChangeListeners) listener();
        await new Promise((resolve) => setImmediate(resolve));
        expect(execute).toHaveBeenCalledOnce();
        expect(env.globalConfig.has(SETTINGS_KEYS[0])).toBe(false);
        env.context.globalState.update.mockImplementation(update);
        registerVscodeCommands({ ...env, useCases });
        await vi.waitFor(() => expect(env.globalStateStore.has(sessionKey)).toBe(false));
        expect(execute).toHaveBeenCalledOnce();
        expect(env.globalConfig.has(SETTINGS_KEYS[0])).toBe(false);
    });

    it('recovers a failed session save on restart without using the previous session', async () => {
        const env = createMockVscodeEnv();
        const update = env.context.globalState.update.getMockImplementation();
        const execute = vi.fn(async () => ({ themes: [SAMPLE_THEME] }));
        const useCases = {
            generateTheme: { execute }, importTheme: { execute: vi.fn() }, resetCustomTheme: { execute: vi.fn() }
        };
        registerVscodeCommands({ ...env, useCases });
        env.vscodeApi.window.showQuickPick.mockResolvedValueOnce('hct').mockResolvedValueOnce('Expressive').mockResolvedValueOnce('default')
            .mockResolvedValueOnce({ label: 'Dark', value: 'dark' });
        env.vscodeApi.window.showInputBox.mockResolvedValueOnce('17').mockResolvedValueOnce('Twilight Forest');
        env.context.globalState.update.mockImplementation(async (key, value) => {
            if (key === sessionKey) throw new Error('session unavailable');
            return update(key, value);
        });
        await expect(env.commandHandlers.get('md3Theme.generateTheme')()).rejects.toThrow('session unavailable');
        env.context.globalState.update.mockImplementation(update);
        registerVscodeCommands({ ...env, useCases });
        await vi.waitFor(() => expect(execute).toHaveBeenCalledTimes(2));
        expect(env.globalStateStore.get(sessionKey).params.hctHue).toBe(17);
        expect(env.globalStateStore.has('md3Theme.pendingSessionChange')).toBe(false);
    });

    it.each([{ colors: {} }, { tokenColors: {} }, { semanticColors: {} }, { colors: {}, tokenColors: {}, semanticColors: {} }])(
        'skips built-in regeneration for %j', async (overrides) => {
            const env = createMockVscodeEnv({ initialGlobalConfig: {
                'workbench.colorTheme': 'MD3:Expressive 150 Dark', 'md3Theme.roleOverrides': overrides
            } });
            const execute = vi.fn();
            registerVscodeCommands({ ...env, useCases: {
                generateTheme: { execute }, importTheme: { execute: vi.fn() }, resetCustomTheme: { execute: vi.fn() }
            } });
            await new Promise((resolve) => setImmediate(resolve));
            expect(execute).not.toHaveBeenCalled();
        }
    );

    it.each([{ colors: [] }, { invalid: {} }, { semanticColors: null }, { tokenColors: 'bad' }])(
        'rejects malformed override groups %j', (overrides) => {
            const env = createMockVscodeEnv({ initialGlobalConfig: { 'md3Theme.roleOverrides': overrides } });
            expect(() => readRoleOverrides(env.vscodeApi)).toThrow(/roleOverrides/);
        }
    );
});

describe('native theme picker previews', () => {
    it.each(['generateTheme', 'importTheme'])('preserves candidate colors and restores the custom appearance on Escape after %s', async (command) => {
        const otherSelector = '[Another Dark Theme]';
        const env = createMockVscodeEnv({ initialGlobalConfig: {
            [SETTINGS_KEYS[0]]: { [otherSelector]: { 'editor.background': '#abcdef' } }
        } });
        const sink = createVscodeThemeSink(env);
        const apply = vi.fn(async () => {
            await sink.writeTheme(SAMPLE_THEME);
            return { themes: [SAMPLE_THEME] };
        });
        const reset = vi.fn(sink.resetTheme);
        registerVscodeCommands({ ...env, useCases: {
            generateTheme: { execute: apply }, importTheme: { execute: apply }, resetCustomTheme: { execute: reset }
        } });
        if (command === 'generateTheme') {
            env.vscodeApi.window.showQuickPick.mockResolvedValueOnce('hct').mockResolvedValueOnce('Expressive').mockResolvedValueOnce('default')
            .mockResolvedValueOnce({ label: 'Dark', value: 'dark' });
            env.vscodeApi.window.showInputBox.mockResolvedValueOnce('150').mockResolvedValueOnce('Twilight Forest');
        } else {
            env.vscodeApi.window.showOpenDialog.mockResolvedValueOnce([env.makeUri('/theme.json')]);
            env.fsFiles.set('/theme.json', '{}');
        }
        await env.commandHandlers.get('md3Theme.' + command)();

        for (const kind of [2, 1, 2]) {
            env.vscodeApi.window.activeColorTheme.kind = kind;
            for (const listener of env.themeChangeListeners) listener({ kind });
        }
        await new Promise((resolve) => setImmediate(resolve));
        expect(apply).toHaveBeenCalledOnce();
        expect(reset).not.toHaveBeenCalled();
        expect(env.globalConfig.get(SETTINGS_KEYS[0])).toEqual({
            [otherSelector]: { 'editor.background': '#abcdef' },
            [DEFAULT_SELECTOR]: SAMPLE_THEME.document.colors
        });
        expect(env.globalConfig.get(SETTINGS_KEYS[1])).toEqual({
            [DEFAULT_SELECTOR]: { textMateRules: SAMPLE_THEME.document.tokenColors }
        });
        expect(env.globalConfig.get(SETTINGS_KEYS[2])).toEqual({
            [DEFAULT_SELECTOR]: { enabled: true, rules: SAMPLE_THEME.document.semanticTokenColors }
        });

        env.globalConfig.set('workbench.colorTheme', 'Another Dark Theme');
        env.configChangeListeners[0]({ affectsConfiguration: (key) => key === 'workbench.colorTheme' });
        await vi.waitFor(() => expect(env.globalStateStore.has('md3Theme.activeSession')).toBe(false));
        expect(reset).toHaveBeenCalledOnce();
        expect(env.globalConfig.get(SETTINGS_KEYS[0])).toEqual({ [otherSelector]: { 'editor.background': '#abcdef' } });
        expect(env.globalConfig.has(SETTINGS_KEYS[1])).toBe(false);
        expect(env.globalConfig.has(SETTINGS_KEYS[2])).toBe(false);
    });

    it('migrates previously applied unscoped colors without changing user edits', async () => {
        const env = createMockVscodeEnv({ initialGlobalConfig: {
            [SETTINGS_KEYS[0]]: { 'editor.background': '#111111', 'statusBar.background': '#abcdef' }
        } });
        env.globalStateStore.set(MANAGED_CUSTOMIZATIONS_STATE_KEY, {
            stem: SAMPLE_THEME.stem, colorKeys: ['editor.background']
        });
        env.fsFiles.set('/ext-storage/custom-themes/md3-test-dark-color-theme.json', JSON.stringify(SAMPLE_THEME.document));
        await createVscodeThemeSink(env).writeTheme(SAMPLE_THEME);
        expect(env.globalConfig.get(SETTINGS_KEYS[0])).toEqual({
            'statusBar.background': '#abcdef', [DEFAULT_SELECTOR]: SAMPLE_THEME.document.colors
        });
    });
});

it('scopes a custom theme to the preferred dark base under automatic color scheme detection', async () => {
    const env = createMockVscodeEnv({ initialGlobalConfig: {
        'window.autoDetectColorScheme': true,
        'workbench.preferredDarkColorTheme': 'Preferred Dark',
        'workbench.preferredLightColorTheme': 'Preferred Light'
    } });
    await createVscodeThemeSink(env).writeTheme(SAMPLE_THEME);
    expect(env.globalConfig.get(SETTINGS_KEYS[0])).toEqual({ '[Preferred Dark]': SAMPLE_THEME.document.colors });
});

it('persists all three real theme files and keeps the custom session across the preferred theme pair', async () => {
    const env = createMockVscodeEnv({ initialGlobalConfig: {
        'workbench.colorTheme': 'Preferred Dark',
        'workbench.preferredDarkColorTheme': 'Preferred Dark',
        'workbench.preferredLightColorTheme': 'Preferred Light'
    } });
    const themeSink = createVscodeThemeSink(env);
    registerVscodeCommands({ ...env, useCases: {
        generateTheme: createGenerateThemeUseCase({
            themeSink, schemeGenerator: createMcuSchemeGenerator(), paletteBank: createMcuPaletteBank()
        }),
        importTheme: { execute: vi.fn() },
        resetCustomTheme: createResetCustomThemeUseCase({ themeSink })
    } });
    env.vscodeApi.window.showQuickPick.mockResolvedValueOnce('hct')
        .mockResolvedValueOnce('TonalSpot').mockResolvedValueOnce('default').mockResolvedValueOnce({ value: 'dark-oled' });
    env.vscodeApi.window.showInputBox.mockResolvedValueOnce('150').mockResolvedValueOnce('暮色森林');
    const result = await env.commandHandlers.get('md3Theme.generateTheme')();
    expect(result.themes.map((theme) => theme.appearance)).toEqual(['light', 'dark', 'dark-oled']);
    expect(result.savedDirectory).toBe('/ext-storage/custom-themes');
    expect(env.vscodeApi.window.showInformationMessage).toHaveBeenCalledWith(
        expect.stringContaining('Saved Light, Dark, and Dark OLED to /ext-storage/custom-themes')
    );
    expect(result.themes.map(({ themeName }) => themeName)).toEqual(['暮色森林 Light', '暮色森林 Dark', '暮色森林 Dark OLED']);
    for (const { fileName, document } of result.themes) {
        expect(fileName).toMatch(/^md3-custom-暮色森林-tonal-spot-150-/);
        expect(JSON.parse(env.fsFiles.get('/ext-storage/custom-themes/' + fileName))).toEqual(document);
    }
    const workbench = SETTINGS_KEYS[0];
    expect(env.globalConfig.get(workbench)).toEqual({ '[Preferred Dark]': result.themes[2].document.colors });
    for (const [name, kind, index] of [['Preferred Light', 1, 0], ['Preferred Dark', 2, 2]]) {
        env.vscodeApi.window.activeColorTheme.kind = kind;
        env.globalConfig.set('workbench.colorTheme', name);
        env.configChangeListeners[0]({ affectsConfiguration: (key) => key === 'workbench.colorTheme' });
        await vi.waitFor(() => expect(env.globalStateStore.get('md3Theme.activeSession')?.lastTheme.appearance)
            .toBe(result.themes[index].appearance));
        expect(env.globalConfig.get(workbench)).toEqual({ [`[${name}]`]: result.themes[index].document.colors });
    }
    expect(env.fsFiles.size).toBe(3);
});

it('prompts for the name last and leaves the active theme untouched on cancellation', async () => {
    const env = createMockVscodeEnv({ activeThemeKind: 2 });
    const execute = vi.fn();
    registerVscodeCommands({ ...env, useCases: {
        generateTheme: { execute }, importTheme: { execute: vi.fn() }, resetCustomTheme: { execute: vi.fn() }
    } });
    env.vscodeApi.window.showQuickPick.mockResolvedValueOnce('hct')
        .mockResolvedValueOnce('TonalSpot').mockResolvedValueOnce('default').mockResolvedValueOnce({ value: 'dark-oled' });
    env.vscodeApi.window.showInputBox.mockResolvedValueOnce('150').mockResolvedValueOnce(undefined);
    await env.commandHandlers.get('md3Theme.generateTheme')();
    const nameBox = env.vscodeApi.window.showInputBox;
    expect(nameBox.mock.lastCall[0].prompt).toBe('Name the generated theme');
    expect(nameBox.mock.invocationCallOrder.at(-1)).toBeGreaterThan(env.vscodeApi.window.showQuickPick.mock.invocationCallOrder.at(-1));
    expect(nameBox.mock.lastCall[0].validateInput('   ')).toMatch(/name/);
    expect(nameBox.mock.lastCall[0].validateInput('暮色森林')).toBeUndefined();
    expect(execute).not.toHaveBeenCalled();
});

describe('orphaned global theme overrides', () => {
    it.each([true, false])('removes only a complete saved-theme match (%s)', async (matches) => {
        const themeSink = { writeTheme: vi.fn() };
        const generator = createGenerateThemeUseCase({
            themeSink, schemeGenerator: createMcuSchemeGenerator(), paletteBank: createMcuPaletteBank()
        });
        const { themes: [light] } = await generator.execute({ variant: 'Content', hctHue: 150, appearances: ['light'] });
        const { colors, tokenColors, semanticTokenColors } = light.document;
        const scoped = { '[User Theme]': { 'editor.background': '#abcdef' } };
        const root = { ...colors, ...scoped };
        if (!matches) root['editor.background'] = '#123456';

        const env = createMockVscodeEnv({ initialGlobalConfig: {
            [SETTINGS_KEYS[0]]: root,
            [SETTINGS_KEYS[1]]: { textMateRules: tokenColors, comments: '#123456' },
            [SETTINGS_KEYS[2]]: { enabled: true, rules: semanticTokenColors }
        } });
        env.fsFiles.set('/ext-storage/custom-themes/' + light.fileName, JSON.stringify(light.document));
        const sink = createVscodeThemeSink(env);
        await sink.resetTheme();
        expect(env.globalConfig.get(SETTINGS_KEYS[0])).toEqual(matches ? scoped : root);
        expect(env.globalConfig.get(SETTINGS_KEYS[1])).toEqual(
            matches ? { comments: '#123456' } : { textMateRules: tokenColors, comments: '#123456' }
        );
        expect(env.globalConfig.get(SETTINGS_KEYS[2])).toEqual(matches ? { enabled: true } : { enabled: true, rules: semanticTokenColors });
    });
});

describe('custom theme repository and switch/delete commands', () => {
    it('persists, lists, switches, exports, and deletes saved custom themes without reload', async () => {
        const env = createMockVscodeEnv({ activeThemeKind: 2 });
        const themeSink = createVscodeThemeSink(env);
        const themeRepository = createVscodeThemeRepository(env);
        const schemeGenerator = createMcuSchemeGenerator();
        const paletteBank = createMcuPaletteBank();
        const importers = createDefaultImporters();

        const generateTheme = createGenerateThemeUseCase({ schemeGenerator, paletteBank, themeSink });
        const importTheme = createImportThemeUseCase({ importers, paletteBank, themeSink });
        const resetCustomTheme = createResetCustomThemeUseCase({ themeSink });
        const listCustomThemes = createListCustomThemesUseCase({ themeRepository });
        const applyCustomTheme = createApplyCustomThemeUseCase({ themeRepository, themeSink });
        const deleteCustomTheme = createDeleteCustomThemeUseCase({ themeRepository, themeSink });
        const exportTheme = {
            execute: async ({ document, target }) => {
                const res = await themeSink.exportTheme(document, target);
                return res;
            }
        };

        registerVscodeCommands({
            vscodeApi: env.vscodeApi,
            context: env.context,
            themeRepository,
            isSwitchingBaseTheme: () => themeSink.isSwitchingBaseTheme(),
            useCases: {
                generateTheme,
                importTheme,
                exportTheme,
                resetCustomTheme,
                listCustomThemes,
                applyCustomTheme,
                deleteCustomTheme
            }
        });

        // Generate a theme -> automatically registered with all 3 appearances
        env.vscodeApi.window.showQuickPick
            .mockResolvedValueOnce({ label: 'HCT Hue 0-360', value: 'hct' })
            .mockResolvedValueOnce('Expressive')
            .mockResolvedValueOnce('default')
            .mockResolvedValueOnce({ label: 'Dark', value: 'dark' });
        env.vscodeApi.window.showInputBox
            .mockResolvedValueOnce('150')
            .mockResolvedValueOnce('Forest');

        await env.commandHandlers.get('md3Theme.generateTheme')();

        const saved = await listCustomThemes.execute();
        expect(saved).toHaveLength(1);
        expect(saved[0].name).toBe('Forest');
        expect(saved[0].appearances).toEqual(['light', 'dark', 'dark-oled']);

        // Switch via md3Theme.switchTheme (fallback showQuickPick path)
        env.vscodeApi.window.showQuickPick.mockResolvedValueOnce({ value: saved[0].id });
        const switched = await env.commandHandlers.get('md3Theme.switchTheme')();
        expect(switched.applyResult.applied).toBe(true);
        expect(switched.applyResult.suggestReloadOrThemeSwitch).toBe(false);

        // Reset session, then export from library fallback
        await env.commandHandlers.get('md3Theme.resetCustomTheme')();
        const exportTarget = env.vscodeApi.Uri.file('/tmp/forest-export.json');
        env.vscodeApi.window.showQuickPick
            .mockResolvedValueOnce({ value: saved[0].id })
            .mockResolvedValueOnce({ value: 'light' });
        env.vscodeApi.window.showSaveDialog.mockResolvedValueOnce(exportTarget);
        const exported = await env.commandHandlers.get('md3Theme.exportTheme')();
        expect(exported.exported).toBe(true);
        expect(env.fsFiles.has('/tmp/forest-export.json')).toBe(true);

        // Delete saved theme via md3Theme.deleteCustomTheme
        env.vscodeApi.window.showQuickPick.mockResolvedValueOnce({ value: saved[0].id });
        const deleted = await env.commandHandlers.get('md3Theme.deleteCustomTheme')();
        expect(deleted.removed).toBe(true);
        expect(await listCustomThemes.execute()).toEqual([]);
    });
});
