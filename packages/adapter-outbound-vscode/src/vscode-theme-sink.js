import { DomainValidationError } from '@md3-theme/domain';
import { baseThemeForAppearance } from './base-theme-for-appearance.js';
import { deepEqual } from './deep-equal.js';
import { getBaseThemeSettingKey } from './get-base-theme-setting-key.js';
import { getThemeSelector } from './get-theme-selector.js';
import { isPlainObject } from './is-plain-object.js';
import { MANAGED_CUSTOMIZATIONS_STATE_KEY } from './managed-customizations-key.js';
import { migrateOwnership } from './migrate-ownership.js';
import { restoreSettings } from './restore-settings.js';
import { revertChanges } from './revert-changes.js';
import { SAFE_THEME_STEM } from './safe-theme-stem.js';
import { trackValues } from './track-values.js';

const WORKBENCH_COLORS_KEY = 'workbench.colorCustomizations';
const TOKEN_COLORS_KEY = 'editor.tokenColorCustomizations';
const SEMANTIC_COLORS_KEY = 'editor.semanticTokenColorCustomizations';

/**
 * @typedef {Record<string, unknown>} SettingsSection
 * @typedef {{ before?: unknown, applied: unknown }} ManagedValue
 * @typedef {Record<string, ManagedValue>} ManagedValues
 * @typedef {{
 *   stem?: string, appearance?: string, fileUri?: string,
 *   colorKeys?: string[], tokenRuleNames?: string[], semanticKeys?: string[],
 *   managedSemanticEnabled?: boolean
 * }} LegacyManagedCustomizations
 * @typedef {LegacyManagedCustomizations & {
 *   themeSelector?: string,
 *   baseThemeBefore?: { key: string, value: unknown },
 *   owned: {
 *     colors: ManagedValues, rules: unknown[], semantic: ManagedValues, flags: ManagedValues,
 *     hadRuleArray: boolean, hadSemanticRules: boolean
 *   }
 * }} ManagedCustomizations
 * @typedef {{
 *   pending: true, before: SettingsSection[], next: (SettingsSection | undefined | null)[],
 *   previous?: LegacyManagedCustomizations | ManagedCustomizations
 * }} PendingSettingsWrite
 * @typedef {LegacyManagedCustomizations | ManagedCustomizations | PendingSettingsWrite} StoredSettings
 */

/**
 * Read the global-scoped configuration object for a key without pulling in workspace overrides.
 * @param {import('vscode').WorkspaceConfiguration} config
 * @param {string} key
 * @returns {SettingsSection}
 */
function readGlobalObject(config, key) {
    const inspected = typeof config.inspect === 'function' ? config.inspect(key) : undefined;
    const raw = inspected && 'globalValue' in inspected ? inspected.globalValue : config.get(key);
    return isPlainObject(raw) ? { ...raw } : {};
}

/** @param {SettingsSection} section @param {string} selector @returns {SettingsSection} */
function readScoped(section, selector) {
    const block = section[selector];
    return isPlainObject(block) ? block : {};
}

/**
 * @param {SettingsSection} section
 * @param {string} selector
 * @param {SettingsSection} block
 * @returns {SettingsSection}
 */
function replaceScoped(section, selector, block) {
    const result = { ...section };
    if (Object.keys(block).length) result[selector] = block;
    else delete result[selector];
    return result;
}

/**
 * Determine whether the active VSCode color theme kind mismatches the generated appearance.
 * @param {typeof import('vscode')} vscodeApi
 * @param {'light' | 'dark' | 'dark-oled'} appearance
 * @returns {boolean}
 */
function isThemeKindMismatch(vscodeApi, appearance) {
    const kind = vscodeApi?.window?.activeColorTheme?.kind;
    if (typeof kind !== 'number') {
        return false;
    }
    const kindEnum = vscodeApi.ColorThemeKind ?? {};
    const lightKinds = new Set([kindEnum.Light ?? 1, kindEnum.HighContrastLight ?? 4]);
    const darkKinds = new Set([kindEnum.Dark ?? 2, kindEnum.HighContrast ?? 3]);

    if (appearance === 'light') {
        return !lightKinds.has(kind);
    }
    return !darkKinds.has(kind);
}

/**
 * Create a VSCode ThemeSinkPort that persists themes to globalStorageUri and applies
 * immediate global customizations while tracking managed keys in globalState.
 *
 * @param {{
 *   vscodeApi: typeof import('vscode'),
 *   context: {
 *     globalStorageUri: import('vscode').Uri,
 *     globalState: import('vscode').Memento
 *   }
 * }} deps
 * @returns {import('@md3-theme/application').ThemeSinkPort & {
 *   writeTheme: (payload: import('@md3-theme/application').ThemeSinkWritePayload, shouldApply?: () => boolean) => Promise<{
 *     applied: true,
 *     fileUri: string,
 *     suggestReloadOrThemeSwitch: boolean,
 *     switchedBaseTheme: boolean
 *   }>,
 *   exportTheme: (document: Record<string, unknown>, targetUri: import('vscode').Uri) => Promise<{
 *     exported: true,
 *     fileUri: string
 *   }>,
 *   resetTheme: () => Promise<{ reset: true, clearedKeysCount: number }>,
 *   isSwitchingBaseTheme: () => boolean
 * }}
 */
export function createVscodeThemeSink({ vscodeApi, context }) {
    if (!vscodeApi || typeof vscodeApi !== 'object') {
        throw new DomainValidationError('createVscodeThemeSink requires vscodeApi');
    }
    if (!context || !context.globalStorageUri || !context.globalState) {
        throw new DomainValidationError('createVscodeThemeSink requires context with globalStorageUri and globalState');
    }

    const globalTarget = vscodeApi.ConfigurationTarget?.Global ?? 1;
    const customThemesDir = vscodeApi.Uri.joinPath(context.globalStorageUri, 'custom-themes');

    const keys = [WORKBENCH_COLORS_KEY, TOKEN_COLORS_KEY, SEMANTIC_COLORS_KEY];
    let queue = Promise.resolve();
    let switchingBaseTheme = false;

    /** @template T @param {() => Promise<T>} operation @returns {Promise<T>} */
    function enqueue(operation) {
        const result = queue.then(operation);
        queue = result.then(() => undefined, () => undefined);
        return result;
    }

    /** @returns {SettingsSection[]} */
    function currentSettings() {
        const config = vscodeApi.workspace.getConfiguration();
        return keys.map((key) => readGlobalObject(config, key));
    }

    /**
     * Consult the previous document before a same-stem write can replace it.
     * @param {LegacyManagedCustomizations | ManagedCustomizations | undefined} previous
     * @returns {Promise<ManagedCustomizations | undefined>}
     */
    async function resolveOwnership(previous) {
        if (!previous) return undefined;
        if ('owned' in previous) return previous;
        /** @type {{ lastTheme?: { stem?: string, document?: SettingsSection } } | undefined} */
        const session = context.globalState.get('md3Theme.activeSession');
        const saved = session?.lastTheme;
        if (saved?.document && (!previous.stem || saved.stem === previous.stem)) {
            return migrateOwnership(previous, saved.document);
        }
        if (!previous.stem || !SAFE_THEME_STEM.test(previous.stem)) return undefined;
        const uri = vscodeApi.Uri.joinPath(context.globalStorageUri, 'custom-themes', previous.stem + '-color-theme.json');
        try {
            const bytes = await vscodeApi.workspace.fs.readFile(uri);
            const document = JSON.parse(new TextDecoder().decode(bytes));
            if (!isPlainObject(document)) throw new DomainValidationError('Invalid saved theme document');
            return migrateOwnership(previous, document);
        } catch (error) {
            if (error instanceof Error && 'code' in error && (error.code === 'FileNotFound' || error.code === 'ENOENT')) {
                return undefined;
            }
            throw error;
        }
    }

    /**
     * Restore an interrupted settings write without discarding later edits.
     * @returns {Promise<ManagedCustomizations | undefined>}
     */
    async function recoverPendingWrite() {
        /** @type {StoredSettings | undefined} */
        const journal = context.globalState.get(MANAGED_CUSTOMIZATIONS_STATE_KEY);
        if (!journal || !('pending' in journal)) return resolveOwnership(journal);
        const { before, next } = journal;
        const config = vscodeApi.workspace.getConfiguration();
        for (const [index, key] of keys.entries()) {
            const current = readGlobalObject(vscodeApi.workspace.getConfiguration(), key);
            const restored = revertChanges(current, before[index], next[index] ?? {});
            if (deepEqual(current, restored)) continue;
            await config.update(key, Object.keys(restored).length ? restored : undefined, globalTarget);
        }
        await context.globalState.update(MANAGED_CUSTOMIZATIONS_STATE_KEY, journal.previous);
        return resolveOwnership(journal.previous);
    }

    /**
     * @param {SettingsSection[]} before
     * @param {(SettingsSection | undefined)[]} next
     * @param {ManagedCustomizations | undefined} previous
     * @param {ManagedCustomizations | undefined} state
     * @param {() => boolean} [shouldApply]
     * @returns {Promise<void>}
     */
    async function commitSettings(before, next, previous, state, shouldApply = () => true) {
        if (!shouldApply()) throw new DomainValidationError('Theme application was superseded');
        await context.globalState.update(MANAGED_CUSTOMIZATIONS_STATE_KEY, { pending: true, before, next, previous });
        try {
            const config = vscodeApi.workspace.getConfiguration();
            for (const [index, key] of keys.entries()) {
                if (!shouldApply()) throw new DomainValidationError('Theme application was superseded');
                if (deepEqual(before[index], next[index] ?? {})) continue;
                const current = readGlobalObject(vscodeApi.workspace.getConfiguration(), key);
                if (!deepEqual(current, before[index])) throw new DomainValidationError('Settings changed while applying the theme: ' + key);
                await config.update(key, next[index], globalTarget);
            }
            if (!shouldApply()) throw new DomainValidationError('Theme application was superseded');
            await context.globalState.update(MANAGED_CUSTOMIZATIONS_STATE_KEY, state);
        } catch (error) {
            try {
                await recoverPendingWrite();
            } catch (recoveryError) {
                throw new AggregateError([error, recoveryError], 'Could not restore VS Code settings after a failed write');
            }
            throw error;
        }
    }

    /**
     * Older releases could lose ownership metadata after writing global overrides.
     * Only clear an orphan when all three global sections match a saved document.
     * @param {SettingsSection[]} current
     * @returns {Promise<SettingsSection[]>}
     */
    async function restoreOrphanedOverrides([colors, tokens, semantic]) {
        const workbenchKeys = Object.keys(colors).filter((key) => !key.startsWith('['));
        // Require the complete Workbench palette from the older 183-color catalog or newer.
        if (workbenchKeys.length < 183 || !Array.isArray(tokens.textMateRules) || !isPlainObject(semantic.rules)) {
            return [colors, tokens, semantic];
        }
        /** @type {[string, import('vscode').FileType][]} */
        let entries;
        try {
            entries = await vscodeApi.workspace.fs.readDirectory(customThemesDir);
        } catch (error) {
            if (error instanceof Error && 'code' in error && error.code === 'FileNotFound') return [colors, tokens, semantic];
            throw error;
        }

        const liveColors = Object.fromEntries(workbenchKeys.map((key) => [key, colors[key]]));
        for (const [filename, type] of entries) {
            if (type !== vscodeApi.FileType.File || !filename.endsWith('-color-theme.json')) continue;
            const uri = vscodeApi.Uri.joinPath(customThemesDir, filename);
            let document;
            try {
                document = JSON.parse(new TextDecoder().decode(await vscodeApi.workspace.fs.readFile(uri)));
            } catch (error) {
                if (error instanceof SyntaxError || (error instanceof Error && 'code' in error && error.code === 'FileNotFound')) continue;
                throw error;
            }
            if (document?.$schema !== 'vscode://schemas/color-theme' || document.semanticHighlighting !== true ||
                !deepEqual(liveColors, document.colors) || !deepEqual(tokens.textMateRules, document.tokenColors) ||
                !deepEqual(semantic.rules, document.semanticTokenColors) || semantic.enabled !== true) continue;

            const scopedColors = Object.fromEntries(Object.entries(colors).filter(([key]) => key.startsWith('[')));
            const { textMateRules, ...remainingTokens } = tokens;
            // A legacy write could have forced enabled=true. Its prior value is unavailable.
            const { rules, ...remainingSemantic } = semantic;
            return [scopedColors, remainingTokens, remainingSemantic];
        }
        return [colors, tokens, semantic];
    }

    /**
     * @param {string} stem
     * @param {SettingsSection} doc
     * @param {() => boolean} shouldApply
     * @returns {Promise<import('vscode').Uri>}
     */
    async function persistDocument(stem, doc, shouldApply) {
        if (!SAFE_THEME_STEM.test(stem) || !isPlainObject(doc)) {
            throw new DomainValidationError('Invalid VS Code theme file name or document');
        }
        if (typeof vscodeApi.workspace.fs.createDirectory === 'function') {
            await vscodeApi.workspace.fs.createDirectory(customThemesDir);
        }
        if (!shouldApply()) throw new DomainValidationError('Theme application was superseded');
        const fileUri = vscodeApi.Uri.joinPath(customThemesDir, `${stem}-color-theme.json`);
        const encoded = new TextEncoder().encode(`${JSON.stringify(doc, null, 2)}\n`);
        await vscodeApi.workspace.fs.writeFile(fileUri, encoded);
        return fileUri;
    }

    /**
     * Switch the matching `workbench.*` base theme key without Reload Window so VS Code's
     * activeColorTheme.kind matches the target appearance.
     * @param {string} key
     * @param {unknown} value
     */
    async function updateBaseTheme(key, value) {
        const workbench = vscodeApi.workspace.getConfiguration('workbench');
        if (typeof workbench?.update !== 'function') {
            return;
        }
        switchingBaseTheme = true;
        try {
            await workbench.update(key, value, globalTarget);
        } finally {
            switchingBaseTheme = false;
        }
    }

    /**
     * Persist theme JSON to globalStorageUri and apply workbench/token/semantic customizations immediately.
     * @param {{
     *   stem: string,
     *   appearance: 'light' | 'dark' | 'dark-oled',
     *   document?: SettingsSection,
     *   themeDocument?: SettingsSection
     * }} payload
     * @param {() => boolean} [shouldApply]
     * @param {readonly import('@md3-theme/application').ThemeSinkWritePayload[]} [inactiveThemes]
     * @returns {Promise<{ applied: true, fileUri: string, suggestReloadOrThemeSwitch: boolean, switchedBaseTheme: boolean }>}
     */
    async function applyTheme(payload, shouldApply = () => true, inactiveThemes = []) {
        if (!shouldApply()) throw new DomainValidationError('Theme application was superseded');
        if (!payload || typeof payload !== 'object') {
            throw new DomainValidationError('writeTheme requires a payload object');
        }
        const doc = payload.document ?? payload.themeDocument;
        const { stem, appearance } = payload;
        if (typeof stem !== 'string' || !SAFE_THEME_STEM.test(stem)) {
            throw new DomainValidationError('writeTheme requires a non-empty stem');
        }
        if (!isPlainObject(doc)) {
            throw new DomainValidationError('writeTheme requires a theme document object');
        }

        const previous = await recoverPendingWrite();
        const { colors = {}, tokenColors: rules = [], semanticTokenColors: semantic = {}, semanticHighlighting = true } = doc;
        if (!isPlainObject(colors) || !Array.isArray(rules) || !isPlainObject(semantic) || typeof semanticHighlighting !== 'boolean') {
            throw new DomainValidationError('Invalid VSCode theme customizations');
        }
        let baseThemeBefore = previous?.baseThemeBefore;
        let switchedBaseTheme = false;
        let targetBaseThemeName;
        if (isThemeKindMismatch(vscodeApi, appearance)) {
            const settingKey = getBaseThemeSettingKey(vscodeApi, appearance);
            const workbench = vscodeApi.workspace.getConfiguration('workbench');
            if (!baseThemeBefore || baseThemeBefore.key !== settingKey) {
                const inspected = typeof workbench.inspect === 'function' ? workbench.inspect(settingKey) : undefined;
                const priorValue = inspected && 'globalValue' in inspected ? inspected.globalValue : workbench.get(settingKey);
                baseThemeBefore = { key: settingKey, value: priorValue };
            }
            targetBaseThemeName = baseThemeForAppearance(appearance);
            await updateBaseTheme(settingKey, targetBaseThemeName);
            switchedBaseTheme = true;
        }
        const themeSelector = getThemeSelector(vscodeApi, appearance, targetBaseThemeName);
        const before = currentSettings();
        const restored = await restoreOrphanedOverrides(restoreSettings(before, previous));
        for (const theme of inactiveThemes) await persistDocument(theme.stem, theme.document, shouldApply);
        const fileUri = await persistDocument(stem, doc, shouldApply);
        const [baseColors, baseTokens, baseSemantic] = restored.map((section) => readScoped(section, themeSelector));
        const flags = { enabled: semanticHighlighting };
        const userRules = Array.isArray(baseTokens.textMateRules) ? baseTokens.textMateRules : [];
        const userSemantic = isPlainObject(baseSemantic.rules) ? baseSemantic.rules : {};
        /** @type {ManagedCustomizations} */
        const managedState = {
            stem, appearance, themeSelector, fileUri: fileUri.toString(),
            ...(baseThemeBefore ? { baseThemeBefore } : {}),
            colorKeys: Object.keys(colors),
            tokenRuleNames: rules.map((rule) => rule.name).filter(Boolean),
            semanticKeys: Object.keys(semantic),
            owned: {
                colors: trackValues(baseColors, colors),
                rules,
                semantic: trackValues(userSemantic, semantic),
                flags: trackValues(baseSemantic, flags),
                hadRuleArray: Array.isArray(baseTokens.textMateRules),
                hadSemanticRules: isPlainObject(baseSemantic.rules)
            }
        };
        const blocks = [
            { ...baseColors, ...colors },
            { ...baseTokens, textMateRules: [...userRules, ...rules] },
            { ...baseSemantic, ...flags, rules: { ...userSemantic, ...semantic } }
        ];
        const next = restored.map((section, index) => replaceScoped(section, themeSelector, blocks[index]));
        await commitSettings(before, next, previous, managedState, shouldApply);

        return {
            applied: true,
            fileUri: managedState.fileUri,
            suggestReloadOrThemeSwitch: false,
            switchedBaseTheme
        };
    }

    /** @returns {Promise<{ reset: true, clearedKeysCount: number }>} */
    async function clearTheme() {
        const managed = await recoverPendingWrite();
        const before = currentSettings();
        const restored = await restoreOrphanedOverrides(restoreSettings(before, managed));
        if (!managed && deepEqual(before, restored)) {
            if (context.globalState.get(MANAGED_CUSTOMIZATIONS_STATE_KEY)) {
                await context.globalState.update(MANAGED_CUSTOMIZATIONS_STATE_KEY, undefined);
            }
            return { reset: true, clearedKeysCount: 0 };
        }
        const next = restored.map((section) => Object.keys(section).length ? section : undefined);
        await commitSettings(before, next, managed, undefined);
        if (managed?.baseThemeBefore?.key) {
            await updateBaseTheme(managed.baseThemeBefore.key, managed.baseThemeBefore.value);
        }
        return {
            reset: true,
            clearedKeysCount: [managed?.colorKeys, managed?.tokenRuleNames, managed?.semanticKeys]
                .reduce((sum, items) => sum + (items?.length ?? 0), 0)
        };
    }

    /**
     * Save inactive documents first so an inactive write failure leaves the active settings intact.
     * @param {readonly import('@md3-theme/application').ThemeSinkWritePayload[]} themes
     * @param {import('@md3-theme/application').ThemeSinkWritePayload['appearance']} appearance
     * @param {() => boolean} [shouldApply]
     * @returns {Promise<{ directory: string }>}
     */
    async function applyThemeSet(themes, appearance, shouldApply = () => true) {
        const active = themes.find((theme) => theme.appearance === appearance);
        if (!active) throw new DomainValidationError('Theme set is missing its active appearance');
        await applyTheme(active, shouldApply, themes.filter((theme) => theme !== active));
        return {
            directory: customThemesDir.scheme === 'file' ? customThemesDir.fsPath : customThemesDir.toString(true)
        };
    }

    /**
     * Write a serialized theme document to a user-selected target URI.
     * @param {Record<string, unknown>} document
     * @param {import('vscode').Uri} targetUri
     * @returns {Promise<{ exported: true, fileUri: string }>}
     */
    async function exportTheme(document, targetUri) {
        if (!isPlainObject(document)) {
            throw new DomainValidationError('exportTheme requires a theme document object');
        }
        const encoded = new TextEncoder().encode(`${JSON.stringify(document, null, 2)}\n`);
        await vscodeApi.workspace.fs.writeFile(targetUri, encoded);
        const targetLabel = targetUri.fsPath ?? targetUri.path ?? String(targetUri);
        return { exported: true, fileUri: targetLabel };
    }

    return Object.freeze({
        writeTheme: (payload, shouldApply) => enqueue(() => applyTheme(payload, shouldApply)),
        writeThemeSet: (themes, appearance, shouldApply) => enqueue(() => applyThemeSet(themes, appearance, shouldApply)),
        exportTheme: (document, targetUri) => exportTheme(document, targetUri),
        resetTheme: () => enqueue(clearTheme),
        isSwitchingBaseTheme: () => switchingBaseTheme
    });
}
