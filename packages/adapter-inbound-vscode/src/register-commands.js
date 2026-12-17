import { normalizeGeneratedThemeName, normalizeRoleOverrides } from '@md3-theme/application';

/** @typedef {import('@md3-theme/application').ThemeSinkWritePayload} ThemePayload */
/** @typedef {{ themes?: ThemePayload[], warnings?: string[], name?: string }} ThemeResult */
/** @typedef {{ variant: string, sourceHex?: string, hctHue?: number, customName?: string, contrast: 'default' | 'high' | 'reduced' }} GenerationParams */
/** @typedef {({ kind: 'generated', params: GenerationParams, appearance?: 'light' | 'dark' | 'dark-oled', darkAppearance?: 'dark' | 'dark-oled' } | { kind: 'imported', rawContent: string }) & { lastTheme?: ThemePayload }} ThemeSession */

/** @typedef {{ action: 'reset' } | { action: 'save', session: ThemeSession }} PendingSessionChange */
const PENDING_SESSION_KEY = 'md3Theme.pendingSessionChange';
export const ACTIVE_SESSION_STATE_KEY = 'md3Theme.activeSession';

const VARIANTS = [
    'Monochrome',
    'Neutral',
    'TonalSpot',
    'Vibrant',
    'Expressive',
    'Fidelity',
    'Content',
    'Rainbow',
    'FruitSalad'
];

/** @type {readonly ('light' | 'dark' | 'dark-oled')[]} */
const GENERATED_APPEARANCES = Object.freeze(['light', 'dark', 'dark-oled']);

const CONTRASTS = ['default', 'high', 'reduced'];

/**
 * Normalize a QuickPick selection into its string value.
 * @param {string | { label?: string, value?: string } | undefined} picked
 * @returns {string | undefined}
 */
function pickValue(picked) {
    if (!picked) {
        return undefined;
    }
    if (typeof picked === 'string') {
        return picked;
    }
    return picked.value ?? picked.label;
}

/**
 * Determine whether the active VSCode theme kind is light.
 * @param {typeof import('vscode')} vscodeApi
 * @returns {boolean}
 */
function isLightThemeKind(vscodeApi) {
    const kind = vscodeApi?.window?.activeColorTheme?.kind;
    if (typeof kind !== 'number') {
        return false;
    }
    const kindEnum = vscodeApi.ColorThemeKind ?? {};
    return kind === (kindEnum.Light ?? 1) || kind === (kindEnum.HighContrastLight ?? 4);
}

/**
 * Resolve the MD3 appearance, preserving a custom session's light/dark mode during previews.
 * @param {typeof import('vscode')} vscodeApi
 * @param {'light' | 'dark' | 'dark-oled'} [sessionAppearance]
 * @returns {'light' | 'dark' | 'dark-oled'}
 */
export function resolveTargetAppearance(vscodeApi, sessionAppearance) {
    const light = sessionAppearance === undefined ? isLightThemeKind(vscodeApi) : sessionAppearance === 'light';
    if (light) {
        return 'light';
    }
    const config = vscodeApi.workspace.getConfiguration('md3Theme');
    const preferDarkOled = Boolean(config?.get?.('preferDarkOled'));
    return preferDarkOled ? 'dark-oled' : 'dark';
}

/**
 * Read `md3Theme.roleOverrides` from VSCode configuration if non-empty.
 * @param {typeof import('vscode')} vscodeApi
 * @returns {import('@md3-theme/application').ThemeTokenPatches | undefined}
 */
export function readRoleOverrides(vscodeApi) {
    const config = vscodeApi.workspace.getConfiguration('md3Theme');
    return normalizeRoleOverrides(config.get('roleOverrides'));
}

/**
 * Read `md3Theme.allowContrastWarnings` from VSCode configuration.
 * @param {typeof import('vscode')} vscodeApi
 * @returns {boolean}
 */
export function readAllowContrastWarnings(vscodeApi) {
    const config = vscodeApi.workspace.getConfiguration('md3Theme');
    return config?.get?.('allowContrastWarnings') === true;
}

/**
 * Parse a built-in `MD3:<Variant> <hue> <Light|Dark|Dark OLED>[ High| Reduced]` theme label
 * into generation parameters when no explicit custom session is stored.
 * @param {unknown} themeName
 * @returns {{ variant: string, hctHue: number, contrast: 'default' | 'high' | 'reduced', appearance: 'light' | 'dark' | 'dark-oled' } | undefined}
 */
function parseBuiltinMd3ThemeName(themeName) {
    if (typeof themeName !== 'string') {
        return undefined;
    }
    const match = /^MD3:([A-Za-z]+)\s+(\d+)\s+(Light|Dark OLED|Dark)(?:\s+(High|Reduced))?$/.exec(themeName.trim());
    if (!match) {
        return undefined;
    }
    const [, variant, rawHue, rawAppearance, rawContrast] = match;
    if (!VARIANTS.includes(variant)) {
        return undefined;
    }
    const hctHue = Number.parseInt(rawHue, 10);
    if (!Number.isInteger(hctHue) || hctHue < 0 || hctHue > 360) {
        return undefined;
    }
    const contrast = rawContrast === 'High'
        ? 'high'
        : rawContrast === 'Reduced'
            ? 'reduced'
            : 'default';
    const appearance = rawAppearance === 'Light' ? 'light' : rawAppearance === 'Dark OLED' ? 'dark-oled' : 'dark';
    return { variant, hctHue, contrast, appearance };
}

/**
 * Register VSCode Command Palette commands and reactive listeners for MD3 themes.
 *
 * @param {{
 *   vscodeApi: typeof import('vscode'),
 *   context?: {
 *     globalState?: import('vscode').Memento
 *   },
 *   useCases: {
 *     generateTheme: ReturnType<typeof import('@md3-theme/application').createGenerateThemeUseCase>,
 *     importTheme: ReturnType<typeof import('@md3-theme/application').createImportThemeUseCase>,
 *     resetCustomTheme: ReturnType<typeof import('@md3-theme/application').createResetCustomThemeUseCase>
 *   }
 * }} deps
 * @returns {import('vscode').Disposable[]}
 */
export function registerVscodeCommands({ vscodeApi, context, useCases }) {
    if (!vscodeApi || !vscodeApi.commands || !vscodeApi.window || !vscodeApi.workspace) {
        throw new Error('registerVscodeCommands requires a valid vscodeApi');
    }
    if (!useCases || !useCases.generateTheme || !useCases.importTheme || !useCases.resetCustomTheme) {
        throw new Error('registerVscodeCommands requires generateTheme, importTheme, and resetCustomTheme useCases');
    }

    const state = context?.globalState;
    /** @type {PendingSessionChange | undefined} */
    let pending = state?.get(PENDING_SESSION_KEY);
    /** @type {ThemeSession | undefined} */
    let memorySession = pending ? undefined : state?.get(ACTIVE_SESSION_STATE_KEY);
    let sessionEpoch = 0;
    let queue = Promise.resolve();

    /**
     * Replay interrupted resets before reading any old session. The sink may still
     * need its last document to establish ownership of legacy settings.
     * @returns {Promise<Awaited<ReturnType<typeof useCases.resetCustomTheme.execute>> | undefined>}
     */
    async function finishPendingChange() {
        if (!pending) return undefined;
        const target = pending.action === 'save' ? pending.session : undefined;
        const result = pending.action === 'reset' ? await useCases.resetCustomTheme.execute() : undefined;
        await state?.update(ACTIVE_SESSION_STATE_KEY, target);
        await state?.update(PENDING_SESSION_KEY, undefined);
        memorySession = target;
        pending = undefined;
        return result;
    }

    /** @param {PendingSessionChange} change @returns {ReturnType<typeof finishPendingChange>} */
    async function changeSession(change) {
        await state?.update(PENDING_SESSION_KEY, change);
        pending = change;
        memorySession = undefined;
        return finishPendingChange();
    }

    /** @param {ThemeSession} session @returns {Promise<void>} */
    async function saveSession(session) {
        await changeSession({ action: 'save', session });
    }

    /**
     * @template T
     * @param {(isCurrent: () => boolean) => Promise<T>} operation
     * @param {number} [epoch]
     * @param {boolean} [reset] A new reset supersedes a pending session save.
     * @returns {Promise<T | undefined>}
     */
    function enqueue(operation, epoch = sessionEpoch, reset = false) {
        const isCurrent = () => epoch === sessionEpoch;
        const result = queue.then(async () => {
            if (!isCurrent()) return undefined;
            try {
                if (pending && !reset) await finishPendingChange();
                if (isCurrent()) return await operation(isCurrent);
            } catch (error) {
                if (isCurrent() || error instanceof AggregateError) throw error;
                return undefined;
            }
        });
        queue = result.then(() => undefined, () => undefined);
        return result;
    }

    const handleReapplyError = (error) => {
        const message = error instanceof Error ? error.message : String(error);
        void vscodeApi.window.showErrorMessage?.('Failed to update MD3 theme: ' + message);
    };

    /** @param {ThemeResult | undefined} result */
    function reportWarnings(result) {
        if (result?.warnings?.length) void vscodeApi.window.showWarningMessage?.(result.warnings.join('\n'));
    }

    function currentBuiltin() {
        const name = vscodeApi.workspace.getConfiguration('workbench')?.get?.('colorTheme');
        return parseBuiltinMd3ThemeName(name);
    }

    /**
     * @param {() => boolean} isCurrent
     * @param {'light' | 'dark' | 'dark-oled'} [selectedAppearance]
     */
    async function reapplyActiveSession(isCurrent, selectedAppearance) {
        const session = memorySession;
        const roleOverrides = readRoleOverrides(vscodeApi);
        const allowContrastWarnings = readAllowContrastWarnings(vscodeApi);
        const options = {
            shouldApply: isCurrent,
            ...(roleOverrides ? { roleOverrides } : {}),
            ...(allowContrastWarnings ? { allowContrastWarnings: true } : {})
        };
        if (!session) {
            const builtin = currentBuiltin();
            if (!builtin || !roleOverrides) {
                await useCases.resetCustomTheme.execute();
                return;
            }
            const { appearance, ...params } = builtin;
            reportWarnings(await useCases.generateTheme.execute({ ...params, ...options, appearances: [appearance] }));
            return;
        }

        const pinnedAppearance = session.kind === 'generated' ? session.appearance : undefined;
        const appearance = selectedAppearance ?? pinnedAppearance ?? resolveTargetAppearance(vscodeApi, session.lastTheme?.appearance);
        const result = session.kind === 'generated'
            ? await useCases.generateTheme.execute({
                ...session.params, ...options, appearances: GENERATED_APPEARANCES, activeAppearance: appearance
            })
            : await useCases.importTheme.execute({
                rawContent: session.rawContent,
                options: { ...options, appearances: [appearance] }
            });
        if (!isCurrent()) return;
        const lastTheme = result?.themes?.find((theme) => theme.appearance === appearance) ?? session.lastTheme;
        await saveSession(session.kind === 'generated' ? { ...session, appearance, lastTheme } : { ...session, lastTheme });
        reportWarnings(result);
    }

    const generateDisposable = vscodeApi.commands.registerCommand('md3Theme.generateTheme', async () => {
        const epoch = sessionEpoch;
        const modePick = await vscodeApi.window.showQuickPick(
            [
                { label: 'Hex Color', value: 'hex', description: 'Generate from a #RRGGBB hex color' },
                { label: 'HCT Hue 0-360', value: 'hct', description: 'Generate from an HCT hue angle (0-360)' }
            ],
            { placeHolder: 'Select source color mode' }
        );
        const mode = pickValue(modePick);
        if (!mode) {
            return undefined;
        }

        let sourceInput;
        if (mode === 'hex') {
            const rawHex = await vscodeApi.window.showInputBox({
                prompt: 'Enter a #RRGGBB hex color',
                placeHolder: '#6750A4',
                validateInput: (value) => (/^#?[0-9a-fA-F]{6}$/.test(value.trim()) ? null : 'Enter a valid 6-digit hex color')
            });
            if (rawHex === undefined) {
                return undefined;
            }
            const trimmed = rawHex.trim();
            sourceInput = { sourceHex: trimmed.startsWith('#') ? trimmed : `#${trimmed}` };
        } else {
            const rawHue = await vscodeApi.window.showInputBox({
                prompt: 'Enter an HCT hue integer (0-360)',
                placeHolder: '150',
                validateInput: (value) => {
                    const parsed = /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;
                    return Number.isInteger(parsed) && parsed >= 0 && parsed <= 360
                        ? null
                        : 'Enter an integer between 0 and 360';
                }
            });
            if (rawHue === undefined) {
                return undefined;
            }
            sourceInput = { hctHue: Number(rawHue.trim()) };
        }

        const variant = pickValue(
            await vscodeApi.window.showQuickPick(VARIANTS, { placeHolder: 'Select Material Design 3 variant' })
        );
        if (!variant) {
            return undefined;
        }

        const contrast = pickValue(
            await vscodeApi.window.showQuickPick(CONTRASTS, { placeHolder: 'Select contrast level' })
        );
        if (!contrast) {
            return undefined;
        }

        let appearance = resolveTargetAppearance(vscodeApi);
        const prefersOled = vscodeApi.workspace.getConfiguration('md3Theme').get('preferDarkOled') === true;
        const darkAppearance = appearance === 'light' ? (prefersOled ? 'dark-oled' : 'dark') : undefined;
        if (appearance !== 'light') {
            const dark = { label: 'Dark', value: 'dark' };
            const oled = { label: 'Dark OLED', value: 'dark-oled', description: 'Pure black editor background' };
            const choices = appearance === 'dark-oled' ? [oled, dark] : [dark, oled];
            const picked = await vscodeApi.window.showQuickPick(choices, { placeHolder: 'Select dark theme appearance' });
            if (picked?.value !== 'dark' && picked?.value !== 'dark-oled') return undefined;
            appearance = picked.value;
        }

        const rawName = await vscodeApi.window.showInputBox({
            prompt: 'Name the generated theme',
            placeHolder: 'e.g. Twilight Forest',
            validateInput: (value) => {
                try {
                    normalizeGeneratedThemeName(value);
                    return undefined;
                } catch (error) {
                    return error instanceof Error ? error.message : String(error);
                }
            }
        });
        if (rawName === undefined) return undefined;
        const { name: customName } = normalizeGeneratedThemeName(rawName);
        return enqueue(async (isCurrent) => {
            const roleOverrides = readRoleOverrides(vscodeApi);
            const allowContrastWarnings = readAllowContrastWarnings(vscodeApi);
            const params = { variant, ...sourceInput, contrast, customName };

            if (!isCurrent()) return undefined;
            const result = await useCases.generateTheme.execute({
                ...params,
                shouldApply: isCurrent,
                appearances: GENERATED_APPEARANCES,
                activeAppearance: appearance,
                ...(allowContrastWarnings ? { allowContrastWarnings: true } : {}),
                ...(roleOverrides ? { roleOverrides } : {})
            });

            if (!isCurrent()) return undefined;
            const lastTheme = result?.themes?.find((theme) => theme.appearance === appearance);
            await saveSession({
                kind: 'generated',
                params,
                appearance,
                darkAppearance: appearance === 'light' ? darkAppearance : appearance,
                lastTheme
            });

            const themeName = lastTheme?.themeName ?? `${variant} (${appearance})`;
            reportWarnings(result);
            const applied = `Applied MD3 theme: ${themeName}.`;
            const message = result.savedDirectory
                ? `${applied} Saved Light, Dark, and Dark OLED to ${result.savedDirectory}`
                : applied;
            void vscodeApi.window.showInformationMessage(message);
            return result;
        }, epoch);
    });

    const importDisposable = vscodeApi.commands.registerCommand('md3Theme.importTheme', async () => {
        const epoch = sessionEpoch;
        const selected = await vscodeApi.window.showOpenDialog({
            canSelectMany: false,
            openLabel: 'Import Theme',
            filters: {
                'Theme Files': ['json', 'xml']
            }
        });
        if (!selected || selected.length === 0) {
            return undefined;
        }

        const rawBytes = await vscodeApi.workspace.fs.readFile(selected[0]);
        const rawContent = new TextDecoder().decode(rawBytes);
        /** @param {boolean} acknowledged */
        const applyImport = (acknowledged) => enqueue(async (isCurrent) => {
            const roleOverrides = readRoleOverrides(vscodeApi);
            const result = await useCases.importTheme.execute({
                rawContent,
                options: {
                    appearances: [resolveTargetAppearance(vscodeApi)],
                    shouldApply: isCurrent,
                    ...(acknowledged || readAllowContrastWarnings(vscodeApi) ? { allowContrastWarnings: true } : {}),
                    ...(roleOverrides ? { roleOverrides } : {})
                }
            });
            if (!isCurrent()) return undefined;
            await saveSession({ kind: 'imported', rawContent, lastTheme: result?.themes?.[0] });
            reportWarnings(result);
            void vscodeApi.window.showInformationMessage(`Imported and applied MD3 theme: ${result?.name ?? 'Imported Theme'}.`);
            return result;
        }, epoch);

        try {
            return await applyImport(false);
        } catch (error) {
            if (error?.name !== 'ContrastViolationError') throw error;
            const choice = await vscodeApi.window.showWarningMessage(
                `Imported theme has contrast warnings: ${error.message}`, 'Import Anyway', 'Cancel'
            );
            return choice === 'Import Anyway' ? applyImport(true) : undefined;
        }
    });

    const exportDisposable = vscodeApi.commands.registerCommand('md3Theme.exportTheme', async () => {
        await queue;
        const session = memorySession;
        if (!session?.lastTheme?.document) {
            await vscodeApi.window.showInformationMessage(
                'No active MD3 custom theme to export. Generate or import a theme first.'
            );
            return undefined;
        }

        const theme = session.lastTheme;
        const defaultFileName = theme.fileName ?? `${theme.stem ?? 'md3-custom'}-color-theme.json`;
        const defaultUri = typeof vscodeApi.Uri?.file === 'function'
            ? vscodeApi.Uri.file(defaultFileName)
            : undefined;

        const targetUri = await vscodeApi.window.showSaveDialog({
            ...(defaultUri ? { defaultUri } : {}),
            saveLabel: 'Export Theme',
            filters: { 'VSCode Color Theme': ['json'] }
        });
        if (!targetUri) {
            return undefined;
        }

        const encoded = new TextEncoder().encode(`${JSON.stringify(theme.document, null, 2)}\n`);
        await vscodeApi.workspace.fs.writeFile(targetUri, encoded);

        const targetLabel = targetUri.fsPath ?? targetUri.path ?? String(targetUri);
        await vscodeApi.window.showInformationMessage(`Exported MD3 theme to ${targetLabel}.`);
        return { exported: true, fileUri: targetLabel };
    });

    const resetDisposable = vscodeApi.commands.registerCommand('md3Theme.resetCustomTheme', () => {
        sessionEpoch += 1;
        return enqueue(async () => {
            const result = await changeSession({ action: 'reset' });
            void vscodeApi.window.showInformationMessage('Reset MD3 custom theme customizations.');
            return result;
        }, sessionEpoch, true);
    });

    const disposables = [generateDisposable, importDisposable, exportDisposable, resetDisposable];
    const reapply = () => void enqueue(async (isCurrent) => {
        try {
            await reapplyActiveSession(isCurrent);
        } catch (error) {
            if (isCurrent() && error?.name === 'ContrastViolationError') {
                await useCases.resetCustomTheme.execute();
                if (memorySession) await saveSession({ ...memorySession, lastTheme: undefined });
            }
            throw error;
        }
    }).catch(handleReapplyError);

    if (typeof vscodeApi.workspace.onDidChangeConfiguration === 'function') {
        disposables.push(vscodeApi.workspace.onDidChangeConfiguration((event) => {
            // The picker fires active-theme events for previews. Only a saved
            // selection should end a custom session.
            if (['colorTheme', 'preferredLightColorTheme', 'preferredDarkColorTheme',
                'preferredHighContrastColorTheme', 'preferredHighContrastLightColorTheme']
                .some((key) => event.affectsConfiguration('workbench.' + key))) {
                sessionEpoch += 1;
                void enqueue(async (isCurrent) => {
                    const session = memorySession;
                    if (!pending && session?.kind === 'generated' && session.darkAppearance && event.affectsConfiguration('workbench.colorTheme')) {
                        const workbench = vscodeApi.workspace.getConfiguration('workbench');
                        const selected = workbench.get('colorTheme');
                        const light = workbench.get('preferredLightColorTheme');
                        const dark = workbench.get('preferredDarkColorTheme');
                        if (typeof selected === 'string' && light !== dark && (selected === light || selected === dark)) {
                            await reapplyActiveSession(isCurrent, selected === light ? 'light' : session.darkAppearance);
                            return;
                        }
                    }
                    await changeSession({ action: 'reset' });
                    if (isCurrent() && currentBuiltin() && readRoleOverrides(vscodeApi)) {
                        await reapplyActiveSession(isCurrent);
                    }
                }, sessionEpoch, true).catch(handleReapplyError);
                return;
            }
            if (['roleOverrides', 'preferDarkOled', 'allowContrastWarnings']
                .some((key) => event.affectsConfiguration('md3Theme.' + key))) {
                reapply();
            }
        }));
    }

    const globalColors = vscodeApi.workspace.getConfiguration('workbench').inspect?.('colorCustomizations')?.globalValue;
    if (pending || memorySession || currentBuiltin() || globalColors?.['editor.background'] ||
        context?.globalState?.get?.('md3Theme.managedCustomizations')) reapply();
    return disposables;
}
