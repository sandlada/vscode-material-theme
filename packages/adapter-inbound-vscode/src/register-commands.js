import { normalizeGeneratedThemeName } from '@md3-theme/application';
import { createSessionController } from './create-session-controller.js';
import { parseBuiltinMd3ThemeName } from './parse-builtin-md3-theme-name.js';
import { readAllowContrastWarnings } from './read-allow-contrast-warnings.js';
import { readRoleOverrides } from './read-role-overrides.js';
import { resolveTargetAppearance } from './resolve-target-appearance.js';

/** @typedef {import('@md3-theme/application').ThemeSinkWritePayload} ThemePayload */
/** @typedef {{ themes?: ThemePayload[], warnings?: string[], name?: string }} ThemeResult */
/** @typedef {{ variant: string, sourceHex?: string, hctHue?: number, customName?: string, contrast: 'default' | 'high' | 'reduced' }} GenerationParams */
/** @typedef {import('@md3-theme/application').ImportAppearance} ImportAppearance */
/** @typedef {{ appearances: readonly ImportAppearance[], singleAppearance?: ImportAppearance }} CssImport */
/** @typedef {({ kind: 'generated', params: GenerationParams, appearance?: ImportAppearance, darkAppearance?: 'dark' | 'dark-oled' } | { kind: 'imported', rawContent: string, css?: CssImport }) & { lastTheme?: ThemePayload }} ThemeSession */
/** @typedef {{ action: 'reset' } | { action: 'save', session: ThemeSession }} PendingSessionChange */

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
const IMPORT_APPEARANCE_LABELS = { light: 'Light', dark: 'Dark', 'dark-oled': 'Dark OLED' };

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
 *     exportTheme?: ReturnType<typeof import('@md3-theme/application').createExportThemeUseCase>,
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

    const sessions = createSessionController({
        state: context?.globalState,
        resetCustomTheme: useCases.resetCustomTheme
    });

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

    /** @param {CssImport} css @returns {ImportAppearance | undefined} */
    function activeCssAppearance(css) {
        const target = resolveTargetAppearance(vscodeApi);
        if (css.appearances.includes(target)) return target;
        if (target === 'dark-oled' && css.appearances.includes('dark')) return 'dark';
        if (target === 'dark' && !css.appearances.includes('dark') && css.appearances.includes('dark-oled')) {
            return 'dark-oled';
        }
        return undefined;
    }

    /**
     * @param {() => boolean} isCurrent
     * @param {'light' | 'dark' | 'dark-oled'} [selectedAppearance]
     */
    async function reapplyActiveSession(isCurrent, selectedAppearance) {
        const session = sessions.session;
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

        if (session.kind === 'imported' && session.css) {
            const css = session.css;
            const appearance = activeCssAppearance(css);
            if (!appearance) {
                if (session.lastTheme && isCurrent()) {
                    await useCases.resetCustomTheme.execute();
                    if (isCurrent()) await sessions.saveSession({ ...session, lastTheme: undefined });
                }
                return;
            }
            const result = await useCases.importTheme.execute({
                rawContent: session.rawContent,
                importerId: 'css-theme',
                options: {
                    ...options,
                    appearances: [appearance],
                    ...(css.singleAppearance ? { singleAppearance: css.singleAppearance } : {})
                }
            });
            if (isCurrent()) {
                await sessions.saveSession({ ...session, lastTheme: result.themes[0] });
                reportWarnings(result);
            }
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
        await sessions.saveSession(session.kind === 'generated' ? { ...session, appearance, lastTheme } : { ...session, lastTheme });
        reportWarnings(result);
    }

    const generateDisposable = vscodeApi.commands.registerCommand('md3Theme.generateTheme', async () => {
        const epoch = sessions.epoch;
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
        return sessions.enqueue(async (isCurrent) => {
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
            await sessions.saveSession({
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
        const epoch = sessions.epoch;
        const selected = await vscodeApi.window.showOpenDialog({
            canSelectMany: false,
            openLabel: 'Import Theme',
            filters: {
                'Theme Files': ['json', 'xml', 'css']
            }
        });
        if (!selected || selected.length === 0) {
            return undefined;
        }

        const rawBytes = await vscodeApi.workspace.fs.readFile(selected[0]);
        const rawContent = new TextDecoder().decode(rawBytes);
        /** @type {CssImport | undefined} */
        let css;
        if (/\.css$/i.test(selected[0].path)) {
            const inspection = await useCases.importTheme.inspect({ rawContent, importerId: 'css-theme' });
            if (inspection.needsAppearance) {
                const picked = await vscodeApi.window.showQuickPick(
                    inspection.appearances.map((mode) => ({ label: IMPORT_APPEARANCE_LABELS[mode], value: mode })),
                    { placeHolder: 'Choose the appearance for this CSS palette' }
                );
                const mode = inspection.appearances.find((item) => item === pickValue(picked));
                if (!mode) return undefined;
                css = { appearances: [mode], singleAppearance: mode };
            } else {
                css = { appearances: inspection.appearances };
            }
        }
        /** @param {boolean} acknowledged */
        const applyImport = (acknowledged) => sessions.enqueue(async (isCurrent) => {
            const roleOverrides = readRoleOverrides(vscodeApi);
            const appearance = css ? activeCssAppearance(css) : resolveTargetAppearance(vscodeApi);
            const request = {
                rawContent,
                ...(css ? { importerId: 'css-theme' } : {}),
                options: {
                    appearances: appearance ? [appearance] : css.appearances,
                    ...(css?.singleAppearance ? { singleAppearance: css.singleAppearance } : {}),
                    shouldApply: isCurrent,
                    ...(acknowledged || readAllowContrastWarnings(vscodeApi) ? { allowContrastWarnings: true } : {}),
                    ...(roleOverrides ? { roleOverrides } : {})
                }
            };
            const result = appearance
                ? await useCases.importTheme.execute(request)
                : await useCases.importTheme.validate(request);
            if (!isCurrent()) return undefined;
            if (!appearance) await useCases.resetCustomTheme.execute();
            if (!isCurrent()) return undefined;
            await sessions.saveSession({
                kind: 'imported',
                rawContent,
                ...(css ? { css } : {}),
                lastTheme: appearance ? result?.themes?.[0] : undefined
            });
            reportWarnings(result);
            const name = result?.name ?? 'Imported Theme';
            const available = css?.appearances.map((mode) => IMPORT_APPEARANCE_LABELS[mode]).join(' / ');
            void vscodeApi.window.showInformationMessage(appearance
                ? `Imported and applied MD3 theme: ${name}.`
                : `Imported ${name}. It will apply when VS Code uses a matching appearance (${available}).`);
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
        await sessions.waitForIdle();
        const session = sessions.session;
        if (!session?.lastTheme?.document) {
            await vscodeApi.window.showInformationMessage(
                'No active MD3 custom theme to export. Generate or import a theme first.'
            );
            return undefined;
        }
        if (!useCases.exportTheme) {
            throw new Error('registerVscodeCommands requires useCases.exportTheme to run md3Theme.exportTheme');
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

        const result = await useCases.exportTheme.execute({
            document: theme.document,
            target: targetUri
        });

        await vscodeApi.window.showInformationMessage(`Exported MD3 theme to ${result.fileUri}.`);
        return result;
    });

    const resetDisposable = vscodeApi.commands.registerCommand('md3Theme.resetCustomTheme', () => {
        const epoch = sessions.bumpEpoch();
        return sessions.enqueue(async () => {
            const result = await sessions.changeSession({ action: 'reset' });
            void vscodeApi.window.showInformationMessage('Reset MD3 custom theme customizations.');
            return result;
        }, epoch, true);
    });

    const disposables = [generateDisposable, importDisposable, exportDisposable, resetDisposable];
    /** @param {boolean} [onlyChangedAppearance] */
    const reapply = (onlyChangedAppearance = false) => void sessions.enqueue(async (isCurrent) => {
        if (onlyChangedAppearance && (sessions.session?.kind !== 'imported' || !sessions.session.css ||
            activeCssAppearance(sessions.session.css) === sessions.session.lastTheme?.appearance)) return;
        try {
            await reapplyActiveSession(isCurrent);
        } catch (error) {
            if (isCurrent() && error?.name === 'ContrastViolationError') {
                await useCases.resetCustomTheme.execute();
                if (sessions.session) await sessions.saveSession({ ...sessions.session, lastTheme: undefined });
            }
            throw error;
        }
    }).catch(handleReapplyError);

    if (typeof vscodeApi.window.onDidChangeActiveColorTheme === 'function') {
        disposables.push(vscodeApi.window.onDidChangeActiveColorTheme(() => {
            if (sessions.session?.kind === 'imported' && sessions.session.css) reapply(true);
        }));
    }

    if (typeof vscodeApi.workspace.onDidChangeConfiguration === 'function') {
        disposables.push(vscodeApi.workspace.onDidChangeConfiguration((event) => {
            // The picker fires active-theme events for previews. Only a saved
            // selection should end a custom session.
            if (['colorTheme', 'preferredLightColorTheme', 'preferredDarkColorTheme',
                'preferredHighContrastColorTheme', 'preferredHighContrastLightColorTheme']
                .some((key) => event.affectsConfiguration('workbench.' + key))) {
                if (sessions.session?.kind === 'imported' && sessions.session.css) {
                    reapply(!event.affectsConfiguration('workbench.colorTheme'));
                    return;
                }
                const epoch = sessions.bumpEpoch();
                void sessions.enqueue(async (isCurrent) => {
                    const session = sessions.session;
                    if (!sessions.pending && session?.kind === 'generated' && session.darkAppearance && event.affectsConfiguration('workbench.colorTheme')) {
                        const workbench = vscodeApi.workspace.getConfiguration('workbench');
                        const selected = workbench.get('colorTheme');
                        const light = workbench.get('preferredLightColorTheme');
                        const dark = workbench.get('preferredDarkColorTheme');
                        if (typeof selected === 'string' && light !== dark && (selected === light || selected === dark)) {
                            await reapplyActiveSession(isCurrent, selected === light ? 'light' : session.darkAppearance);
                            return;
                        }
                    }
                    await sessions.changeSession({ action: 'reset' });
                    if (isCurrent() && currentBuiltin() && readRoleOverrides(vscodeApi)) {
                        await reapplyActiveSession(isCurrent);
                    }
                }, epoch, true).catch(handleReapplyError);
                return;
            }
            if (['roleOverrides', 'preferDarkOled', 'allowContrastWarnings']
                .some((key) => event.affectsConfiguration('md3Theme.' + key))) {
                reapply();
            }
        }));
    }

    const globalColors = vscodeApi.workspace.getConfiguration('workbench').inspect?.('colorCustomizations')?.globalValue;
    if (sessions.pending || sessions.session || currentBuiltin() || globalColors?.['editor.background'] ||
        context?.globalState?.get?.('md3Theme.managedCustomizations')) reapply();
    return disposables;
}
