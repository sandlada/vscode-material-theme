import { describe, expect, it, vi } from 'vitest';
import {
    assertThemeSinkPort
} from '../../packages/application/src/index.js';
import { ContrastViolationError } from '../../packages/domain/src/index.js';
import {
    createVscodeThemeSink,
    MANAGED_CUSTOMIZATIONS_STATE_KEY
} from '../../packages/adapter-outbound-vscode/src/index.js';
import { registerVscodeCommands } from '../../packages/adapter-inbound-vscode/src/index.js';

function createMockVscodeEnv({
    initialGlobalConfig = {},
    activeThemeKind = 2
} = {}) {
    const fsFiles = new Map();
    const fsDirs = new Set();
    const globalConfig = new Map(Object.entries(initialGlobalConfig));
    const globalStateStore = new Map();
    const commandHandlers = new Map();

    const makeUri = (path) => ({
        path,
        toString: () => `file://${path}`
    });

    const vscodeApi = {
        ConfigurationTarget: { Global: 1, Workspace: 2, WorkspaceFolder: 3 },
        ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3, HighContrastLight: 4 },
        Uri: {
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
                readFile: vi.fn(async (uri) => {
                    const content = fsFiles.get(uri.path);
                    if (content === undefined) {
                        throw new Error(`ENOENT: ${uri.path}`);
                    }
                    return Buffer.from(content, 'utf8');
                })
            },
            getConfiguration: vi.fn(() => ({
                get: (key) => globalConfig.get(key),
                inspect: (key) => ({ globalValue: globalConfig.get(key) }),
                update: vi.fn(async (key, value) => {
                    if (value === undefined) {
                        globalConfig.delete(key);
                    } else {
                        globalConfig.set(key, value);
                    }
                })
            }))
        },
        window: {
            activeColorTheme: { kind: activeThemeKind },
            showQuickPick: vi.fn(),
            showInputBox: vi.fn(),
            showOpenDialog: vi.fn(),
            showInformationMessage: vi.fn(),
            showWarningMessage: vi.fn()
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
        expect(globalConfig.get('workbench.colorCustomizations')).toEqual(document.colors);
        expect(globalConfig.get('editor.tokenColorCustomizations')).toEqual({
            textMateRules: document.tokenColors
        });
        expect(globalConfig.get('editor.semanticTokenColorCustomizations')).toEqual({
            enabled: true,
            rules: document.semanticTokenColors
        });
        expect(globalStateStore.get(MANAGED_CUSTOMIZATIONS_STATE_KEY)).toMatchObject({
            stem: 'md3-expressive-150-dark',
            appearance: 'dark',
            colorKeys: ['editor.background', 'editor.foreground'],
            tokenRuleNames: ['comment'],
            semanticKeys: ['stringLiteral']
        });
    });

    it('flags suggestReloadOrThemeSwitch when activeColorTheme kind mismatches appearance', async () => {
        const { vscodeApi, context } = createMockVscodeEnv({ activeThemeKind: 2 });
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
        expect(result.suggestReloadOrThemeSwitch).toBe(true);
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
            'editor.background': '#101410',
            'editor.foreground': '#e0e4de'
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
            'editor.background': '#000000'
        });
        expect(globalConfig.get('editor.tokenColorCustomizations')).toEqual({
            textMateRules: [{ name: 'keyword', scope: ['keyword'], settings: { foreground: '#aaaaaa' } }]
        });
        expect(globalConfig.get('editor.semanticTokenColorCustomizations')).toEqual({
            enabled: true,
            rules: { numberLiteral: '#bbbbbb' }
        });
    });
});

describe('adapter-inbound-vscode (registerVscodeCommands)', () => {
    it('registers all 3 commands and handles md3Theme.generateTheme (hex + reload)', async () => {
        const { vscodeApi, commandHandlers } = createMockVscodeEnv({ activeThemeKind: 2 });
        const useCases = {
            generateTheme: {
                execute: vi.fn(async () => ({
                    themes: [{ themeName: 'MD3:Expressive #6750a4 Light', appearance: 'light' }]
                }))
            },
            importTheme: { execute: vi.fn() },
            resetCustomTheme: { execute: vi.fn() }
        };

        const disposables = registerVscodeCommands({ vscodeApi, useCases });
        expect(disposables).toHaveLength(3);
        expect([...commandHandlers.keys()]).toEqual([
            'md3Theme.generateTheme',
            'md3Theme.importTheme',
            'md3Theme.resetCustomTheme'
        ]);

        vscodeApi.window.showQuickPick
            .mockResolvedValueOnce({ label: 'Hex Color', value: 'hex' })
            .mockResolvedValueOnce('Expressive')
            .mockResolvedValueOnce('light')
            .mockResolvedValueOnce('high');
        vscodeApi.window.showInputBox.mockResolvedValueOnce('6750A4');
        vscodeApi.window.showInformationMessage.mockResolvedValueOnce('Reload Window');

        await commandHandlers.get('md3Theme.generateTheme')();

        expect(useCases.generateTheme.execute).toHaveBeenCalledWith({
            variant: 'Expressive',
            sourceHex: '#6750A4',
            appearances: ['light'],
            contrast: 'high'
        });
        expect(vscodeApi.commands.executeCommand).toHaveBeenCalledWith('workbench.action.reloadWindow');
    });

    it('handles md3Theme.generateTheme with HCT hue and cancellation', async () => {
        const { vscodeApi, commandHandlers } = createMockVscodeEnv({ activeThemeKind: 2 });
        const useCases = {
            generateTheme: {
                execute: vi.fn(async () => ({
                    themes: [{ themeName: 'MD3:TonalSpot 150 Dark', appearance: 'dark' }]
                }))
            },
            importTheme: { execute: vi.fn() },
            resetCustomTheme: { execute: vi.fn() }
        };

        registerVscodeCommands({ vscodeApi, useCases });

        vscodeApi.window.showQuickPick
            .mockResolvedValueOnce({ label: 'HCT Hue 0-360', value: 'hct' })
            .mockResolvedValueOnce('TonalSpot')
            .mockResolvedValueOnce('dark')
            .mockResolvedValueOnce('default');
        vscodeApi.window.showInputBox.mockResolvedValueOnce('150');

        await commandHandlers.get('md3Theme.generateTheme')();
        expect(useCases.generateTheme.execute).toHaveBeenCalledWith({
            variant: 'TonalSpot',
            hctHue: 150,
            appearances: ['dark'],
            contrast: 'default'
        });
        expect(vscodeApi.window.showInformationMessage).toHaveBeenCalledWith(
            'Applied MD3 theme: MD3:TonalSpot 150 Dark.'
        );

        vscodeApi.window.showQuickPick.mockResolvedValueOnce(undefined);
        await commandHandlers.get('md3Theme.generateTheme')();
        expect(useCases.generateTheme.execute).toHaveBeenCalledTimes(1);
    });

    it('handles md3Theme.importTheme including contrast-warning retry and cancel', async () => {
        const { vscodeApi, commandHandlers, fsFiles, makeUri } = createMockVscodeEnv({ activeThemeKind: 2 });
        const sampleUri = makeUri('/tmp/custom.json');
        fsFiles.set('/tmp/custom.json', '{"name":"Custom"}');

        const useCases = {
            generateTheme: { execute: vi.fn() },
            importTheme: {
                execute: vi.fn(async ({ options }) => {
                    if (!options?.allowContrastWarnings) {
                        throw new ContrastViolationError('contrast below 4.5');
                    }
                    return { name: 'Custom', themes: [{ appearance: 'dark' }] };
                })
            },
            resetCustomTheme: { execute: vi.fn() }
        };

        registerVscodeCommands({ vscodeApi, useCases });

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
            options: { allowContrastWarnings: true }
        });
        expect(vscodeApi.window.showInformationMessage).toHaveBeenCalledWith(
            'Imported and applied MD3 theme: Custom.'
        );
    });

    it('handles md3Theme.resetCustomTheme', async () => {
        const { vscodeApi, commandHandlers } = createMockVscodeEnv();
        const useCases = {
            generateTheme: { execute: vi.fn() },
            importTheme: { execute: vi.fn() },
            resetCustomTheme: { execute: vi.fn(async () => ({ reset: true })) }
        };

        registerVscodeCommands({ vscodeApi, useCases });
        await commandHandlers.get('md3Theme.resetCustomTheme')();

        expect(useCases.resetCustomTheme.execute).toHaveBeenCalledTimes(1);
        expect(vscodeApi.window.showInformationMessage).toHaveBeenCalledWith(
            'Reset MD3 custom theme customizations.'
        );
    });
});
