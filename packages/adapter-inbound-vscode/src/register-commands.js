import { normalizeGeneratedThemeName } from '@md3-theme/application';
import { buildCustomThemeEntry } from './build-custom-theme-entry.js';
import { createSessionController } from './create-session-controller.js';
import { parseBuiltinMd3ThemeName } from './parse-builtin-md3-theme-name.js';
import { readAllowContrastWarnings } from './read-allow-contrast-warnings.js';
import { readRoleOverrides } from './read-role-overrides.js';
import { resolveEntryAppearance } from './resolve-entry-appearance.js';
import { resolveTargetAppearance } from './resolve-target-appearance.js';

/** @typedef {import('@md3-theme/application').ThemeSinkWritePayload} ThemePayload */
/** @typedef {{ themes?: ThemePayload[], warnings?: string[], name?: string, importerId?: string, savedDirectory?: string }} ThemeResult */
/** @typedef {{ variant: string, sourceHex?: string, hctHue?: number, customName?: string, contrast: 'default' | 'high' | 'reduced' }} GenerationParams */
/** @typedef {import('@md3-theme/application').ImportAppearance} ImportAppearance */
/** @typedef {import('@md3-theme/application').CustomThemeEntry} CustomThemeEntry */
/** @typedef {{ appearances: readonly ImportAppearance[], singleAppearance?: ImportAppearance }} CssImport */
/** @typedef {({ kind: 'generated', params: GenerationParams, appearance?: ImportAppearance, darkAppearance?: 'dark' | 'dark-oled' } | { kind: 'imported', rawContent: string, css?: CssImport }) & { lastTheme?: ThemePayload, entryId?: string }} ThemeSession */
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
 *   themeRepository?: import('@md3-theme/application').CustomThemeRepositoryPort,
 *   isSwitchingBaseTheme?: () => boolean,
 *   useCases: {
 *     generateTheme: ReturnType<typeof import('@md3-theme/application').createGenerateThemeUseCase>,
 *     importTheme: ReturnType<typeof import('@md3-theme/application').createImportThemeUseCase>,
 *     exportTheme?: ReturnType<typeof import('@md3-theme/application').createExportThemeUseCase>,
 *     resetCustomTheme: ReturnType<typeof import('@md3-theme/application').createResetCustomThemeUseCase>,
 *     listCustomThemes?: ReturnType<typeof import('@md3-theme/application').createListCustomThemesUseCase>,
 *     applyCustomTheme?: ReturnType<typeof import('@md3-theme/application').createApplyCustomThemeUseCase>,
 *     deleteCustomTheme?: ReturnType<typeof import('@md3-theme/application').createDeleteCustomThemeUseCase>
 *   }
 * }} deps
 * @returns {import('vscode').Disposable[]}
 */
export function registerVscodeCommands({ vscodeApi, context, themeRepository, isSwitchingBaseTheme, useCases }) {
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
            let entryId;
            if (themeRepository && result?.themes?.length) {
                const entry = buildCustomThemeEntry({
                    kind: 'generated',
                    name: customName,
                    variant,
                    contrast,
                    themes: result.themes,
                    lastAppliedAppearance: appearance,
                    darkAppearance: appearance === 'light' ? darkAppearance : appearance,
                    source: { ...sourceInput }
                });
                const savedEntry = await themeRepository.save(entry);
                entryId = savedEntry.id;
            }
            await sessions.saveSession({
                kind: 'generated',
                params,
                appearance,
                darkAppearance: appearance === 'light' ? darkAppearance : appearance,
                ...(entryId ? { entryId } : {}),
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
            const activeAppearance = css ? activeCssAppearance(css) : resolveTargetAppearance(vscodeApi);
            const request = {
                rawContent,
                ...(css ? { importerId: 'css-theme' } : {}),
                options: {
                    ...(css ? { appearances: css.appearances } : {}),
                    ...(activeAppearance ? { activeAppearance } : {}),
                    ...(css?.singleAppearance ? { singleAppearance: css.singleAppearance } : {}),
                    shouldApply: isCurrent,
                    ...(acknowledged || readAllowContrastWarnings(vscodeApi) ? { allowContrastWarnings: true } : {}),
                    ...(roleOverrides ? { roleOverrides } : {})
                }
            };
            const result = activeAppearance
                ? await useCases.importTheme.execute(request)
                : await useCases.importTheme.validate(request);
            if (!isCurrent()) return undefined;
            if (!activeAppearance) await useCases.resetCustomTheme.execute();
            if (!isCurrent()) return undefined;
            const lastTheme = activeAppearance
                ? result?.themes?.find((theme) => theme.appearance === activeAppearance) ?? result?.themes?.[0]
                : undefined;
            const name = result?.name ?? 'Imported Theme';
            let entryId;
            if (themeRepository && result?.themes?.length) {
                const originFileName = selected[0].path?.split(/[\\/]/).pop();
                const entry = buildCustomThemeEntry({
                    kind: 'imported',
                    name,
                    variant: 'TonalSpot',
                    contrast: 'default',
                    themes: result.themes,
                    lastAppliedAppearance: activeAppearance,
                    source: {
                        ...(result.importerId ? { importerId: result.importerId } : {}),
                        ...(originFileName ? { originFileName } : {})
                    },
                    rawContent,
                    ...(css ? { css: { appearances: [...css.appearances], ...(css.singleAppearance ? { singleAppearance: css.singleAppearance } : {}) } } : {})
                });
                const savedEntry = await themeRepository.save(entry);
                entryId = savedEntry.id;
            }
            await sessions.saveSession({
                kind: 'imported',
                rawContent,
                ...(css ? { css } : {}),
                ...(entryId ? { entryId } : {}),
                lastTheme
            });
            reportWarnings(result);
            const available = (css?.appearances ?? result?.themes?.map((theme) => theme.appearance) ?? [])
                .map((mode) => IMPORT_APPEARANCE_LABELS[mode]).join(' / ');
            void vscodeApi.window.showInformationMessage(activeAppearance
                ? `Imported and applied MD3 theme: ${name}${available ? ` (saved: ${available})` : ''}.`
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

    /**
     * Export a specific theme document via save dialog.
     * @param {ThemePayload} theme
     */
    async function promptAndExportTheme(theme) {
        if (!useCases.exportTheme) {
            throw new Error('registerVscodeCommands requires useCases.exportTheme to run md3Theme.exportTheme');
        }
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
    }

    /**
     * Apply a saved CustomThemeEntry appearance immediately and synchronize the active session.
     * @param {CustomThemeEntry} entry
     * @param {'light' | 'dark' | 'dark-oled'} appearance
     */
    async function applySavedEntry(entry, appearance) {
        if (!useCases.applyCustomTheme) {
            throw new Error('registerVscodeCommands requires useCases.applyCustomTheme to switch saved themes');
        }
        const epoch = sessions.bumpEpoch();
        return sessions.enqueue(async (isCurrent) => {
            const applied = await useCases.applyCustomTheme.execute({
                id: entry.id,
                appearance,
                shouldApply: isCurrent
            });
            if (!isCurrent()) return undefined;
            /** @type {ThemeSession} */
            const nextSession = entry.kind === 'generated'
                ? {
                    kind: 'generated',
                    params: {
                        variant: entry.variant,
                        contrast: entry.contrast,
                        customName: entry.name,
                        ...(entry.source?.sourceHex ? { sourceHex: entry.source.sourceHex } : {}),
                        ...(entry.source?.hctHue !== undefined ? { hctHue: entry.source.hctHue } : {})
                    },
                    appearance,
                    darkAppearance: entry.darkAppearance ?? (appearance === 'light' ? 'dark' : appearance),
                    entryId: entry.id,
                    lastTheme: applied.theme
                }
                : {
                    kind: 'imported',
                    rawContent: entry.rawContent ?? '',
                    ...(entry.css ? { css: entry.css } : {}),
                    entryId: entry.id,
                    lastTheme: applied.theme
                };
            await sessions.saveSession(nextSession);
            void vscodeApi.window.showInformationMessage(
                `Switched to MD3 theme: ${entry.name} (${IMPORT_APPEARANCE_LABELS[appearance]}).`
            );
            return applied;
        }, epoch);
    }

    /** @param {CustomThemeEntry} entry */
    async function deleteSavedEntry(entry) {
        if (!useCases.deleteCustomTheme) {
            throw new Error('registerVscodeCommands requires useCases.deleteCustomTheme to delete saved themes');
        }
        const isActive = sessions.session?.entryId === entry.id;
        const epoch = isActive ? sessions.bumpEpoch() : sessions.epoch;
        return sessions.enqueue(async () => {
            const result = await useCases.deleteCustomTheme.execute({
                id: entry.id,
                resetIfActive: isActive
            });
            if (isActive) {
                await sessions.changeSession({ action: 'reset' });
            }
            if (result.removed) {
                void vscodeApi.window.showInformationMessage(`Deleted MD3 custom theme: ${entry.name}.`);
            }
            return result;
        }, epoch, isActive);
    }

    /** @param {CustomThemeEntry} entry */
    async function pickAppearanceForEntry(entry) {
        if (entry.appearances.length <= 1) {
            return entry.appearances[0];
        }
        const picked = await vscodeApi.window.showQuickPick(
            entry.appearances.map((mode) => ({
                label: IMPORT_APPEARANCE_LABELS[mode],
                value: mode,
                description: mode === entry.lastAppliedAppearance ? 'Last used' : undefined
            })),
            { placeHolder: `Select appearance for ${entry.name}` }
        );
        return entry.appearances.find((mode) => mode === pickValue(picked));
    }

    /** @param {CustomThemeEntry} entry */
    async function exportSavedEntry(entry) {
        if (!themeRepository) return undefined;
        const appearance = entry.appearances.length === 1
            ? entry.appearances[0]
            : await pickAppearanceForEntry(entry);
        if (!appearance) return undefined;
        const fileMeta = entry.files?.[appearance];
        if (!fileMeta) return undefined;
        const document = await themeRepository.loadDocument(entry, appearance);
        return promptAndExportTheme({ ...fileMeta, document });
    }

    const exportDisposable = vscodeApi.commands.registerCommand('md3Theme.exportTheme', async () => {
        await sessions.waitForIdle();
        const session = sessions.session;
        if (session?.lastTheme?.document) {
            return promptAndExportTheme(session.lastTheme);
        }
        if (useCases.listCustomThemes && themeRepository) {
            const entries = await useCases.listCustomThemes.execute();
            if (entries.length > 0) {
                const picked = await vscodeApi.window.showQuickPick(
                    entries.map((entry) => ({
                        label: entry.name,
                        description: `${entry.kind === 'generated' ? 'Generated' : 'Imported'} · ${entry.appearances.map((m) => IMPORT_APPEARANCE_LABELS[m]).join(' / ')}`,
                        value: entry.id
                    })),
                    { placeHolder: 'Select a saved custom theme to export' }
                );
                const selectedId = pickValue(picked);
                const entry = entries.find((item) => item.id === selectedId);
                return entry ? exportSavedEntry(entry) : undefined;
            }
        }
        await vscodeApi.window.showInformationMessage(
            'No active MD3 custom theme to export. Generate or import a theme first.'
        );
        return undefined;
    });

    const switchDisposable = vscodeApi.commands.registerCommand('md3Theme.switchTheme', async () => {
        await sessions.waitForIdle();
        if (!useCases.listCustomThemes || !useCases.applyCustomTheme) {
            throw new Error('registerVscodeCommands requires listCustomThemes and applyCustomTheme useCases');
        }
        const entries = await useCases.listCustomThemes.execute();
        const activeId = sessions.session?.entryId;
        const activeAppearance = sessions.session?.lastTheme?.appearance;

        /** @param {CustomThemeEntry} entry */
        const buildItem = (entry) => {
            const isActive = activeId === entry.id;
            const availableLabel = entry.appearances.map((mode) => IMPORT_APPEARANCE_LABELS[mode]).join(' / ');
            const label = isActive ? `$(check) ${entry.name}` : entry.name;
            const description = `${entry.kind === 'generated' ? `Generated · ${entry.variant}` : 'Imported'} · ${availableLabel}`;
            const detail = isActive && activeAppearance
                ? `Active (${IMPORT_APPEARANCE_LABELS[activeAppearance]})`
                : entry.source?.originFileName ?? entry.source?.sourceHex ?? (entry.source?.hctHue !== undefined ? `HCT ${entry.source.hctHue}` : undefined);
            return {
                label,
                description,
                ...(detail ? { detail } : {}),
                value: entry.id,
                entry,
                buttons: [
                    ...(entry.appearances.length > 1 ? [{ iconPath: { id: 'color-mode' }, tooltip: 'Choose appearance' }] : []),
                    { iconPath: { id: 'export' }, tooltip: 'Export theme JSON' },
                    { iconPath: { id: 'trash' }, tooltip: 'Delete theme' }
                ]
            };
        };

        const actionItems = [
            { label: '$(add) Generate Custom Theme...', value: '__generate__' },
            { label: '$(cloud-download) Import External Theme...', value: '__import__' },
            ...(sessions.session ? [{ label: '$(discard) Reset Custom Theme', value: '__reset__' }] : [])
        ];

        const allItems = [...entries.map(buildItem), ...actionItems];
        /** @type {string | undefined} */
        let pickedValue;
        if (typeof vscodeApi.window.createQuickPick === 'function') {
            pickedValue = await new Promise((resolve) => {
                const qp = vscodeApi.window.createQuickPick();
                qp.placeholder = entries.length > 0
                    ? 'Switch saved MD3 custom theme or run an action'
                    : 'No saved custom themes yet — generate or import one';
                qp.items = allItems;
                let settled = false;
                const finish = (value) => {
                    if (settled) return;
                    settled = true;
                    qp.dispose?.();
                    resolve(value);
                };
                qp.onDidTriggerItemButton?.((event) => {
                    const item = /** @type {any} */ (event.item);
                    const entry = item?.entry;
                    if (!entry) return;
                    const tooltip = event.button?.tooltip;
                    finish(undefined);
                    if (tooltip === 'Choose appearance') {
                        void pickAppearanceForEntry(entry).then((mode) => mode ? applySavedEntry(entry, mode) : undefined);
                    } else if (tooltip === 'Export theme JSON') {
                        void exportSavedEntry(entry);
                    } else if (tooltip === 'Delete theme') {
                        void deleteSavedEntry(entry);
                    }
                });
                qp.onDidAccept?.(() => finish(pickValue(qp.selectedItems?.[0])));
                qp.onDidHide?.(() => finish(undefined));
                qp.show?.();
            });
        } else {
            const picked = await vscodeApi.window.showQuickPick(allItems, {
                placeHolder: entries.length > 0
                    ? 'Switch saved MD3 custom theme or run an action'
                    : 'No saved custom themes yet — generate or import one'
            });
            pickedValue = pickValue(picked);
        }

        if (!pickedValue) return undefined;
        if (pickedValue === '__generate__') return vscodeApi.commands.executeCommand('md3Theme.generateTheme');
        if (pickedValue === '__import__') return vscodeApi.commands.executeCommand('md3Theme.importTheme');
        if (pickedValue === '__reset__') return vscodeApi.commands.executeCommand('md3Theme.resetCustomTheme');

        const entry = entries.find((item) => item.id === pickedValue);
        if (!entry) return undefined;
        const appearance = resolveEntryAppearance(vscodeApi, entry);
        return appearance ? applySavedEntry(entry, appearance) : undefined;
    });

    const deleteDisposable = vscodeApi.commands.registerCommand('md3Theme.deleteCustomTheme', async () => {
        await sessions.waitForIdle();
        if (!useCases.listCustomThemes || !useCases.deleteCustomTheme) {
            throw new Error('registerVscodeCommands requires listCustomThemes and deleteCustomTheme useCases');
        }
        const entries = await useCases.listCustomThemes.execute();
        if (entries.length === 0) {
            void vscodeApi.window.showInformationMessage('No saved MD3 custom themes to delete.');
            return undefined;
        }
        const picked = await vscodeApi.window.showQuickPick(
            entries.map((entry) => ({
                label: entry.name,
                description: `${entry.kind === 'generated' ? 'Generated' : 'Imported'} · ${entry.appearances.map((m) => IMPORT_APPEARANCE_LABELS[m]).join(' / ')}`,
                value: entry.id
            })),
            { placeHolder: 'Select a saved custom theme to delete' }
        );
        const selectedId = pickValue(picked);
        const entry = entries.find((item) => item.id === selectedId);
        return entry ? deleteSavedEntry(entry) : undefined;
    });

    const resetDisposable = vscodeApi.commands.registerCommand('md3Theme.resetCustomTheme', () => {
        const epoch = sessions.bumpEpoch();
        return sessions.enqueue(async () => {
            const result = await sessions.changeSession({ action: 'reset' });
            void vscodeApi.window.showInformationMessage('Reset MD3 custom theme customizations.');
            return result;
        }, epoch, true);
    });

    const disposables = [generateDisposable, importDisposable, exportDisposable, switchDisposable, deleteDisposable, resetDisposable];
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
                if (isSwitchingBaseTheme?.()) {
                    return;
                }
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
