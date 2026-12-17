import { DomainValidationError } from '@md3-theme/domain';

export const MANAGED_CUSTOMIZATIONS_STATE_KEY = 'md3Theme.managedCustomizations';

const WORKBENCH_COLORS_KEY = 'workbench.colorCustomizations';
const TOKEN_COLORS_KEY = 'editor.tokenColorCustomizations';
const SEMANTIC_COLORS_KEY = 'editor.semanticTokenColorCustomizations';

/**
 * Check whether a value is a plain non-array object.
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Read the global-scoped configuration object for a key without pulling in workspace overrides.
 * @param {any} config
 * @param {string} key
 * @returns {Record<string, unknown>}
 */
function readGlobalObject(config, key) {
    const inspected = typeof config.inspect === 'function' ? config.inspect(key) : undefined;
    const raw = inspected && 'globalValue' in inspected ? inspected.globalValue : config.get(key);
    return isPlainObject(raw) ? { ...raw } : {};
}

/**
 * Determine whether the active VSCode color theme kind mismatches the generated appearance.
 * @param {any} vscodeApi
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
 * Strip previously managed keys from workbench.colorCustomizations.
 * @param {Record<string, unknown>} current
 * @param {readonly string[]} managedKeys
 * @returns {Record<string, unknown> | undefined}
 */
function removeManagedWorkbenchColors(current, managedKeys) {
    const next = { ...current };
    for (const key of managedKeys) {
        delete next[key];
    }
    return Object.keys(next).length > 0 ? next : undefined;
}

/**
 * Strip previously managed TextMate rules from editor.tokenColorCustomizations.
 * @param {Record<string, unknown>} current
 * @param {readonly string[]} managedRuleNames
 * @returns {Record<string, unknown> | undefined}
 */
function removeManagedTokenColors(current, managedRuleNames) {
    const next = { ...current };
    if (Array.isArray(next.textMateRules) && managedRuleNames.length > 0) {
        const managedSet = new Set(managedRuleNames);
        const remaining = next.textMateRules.filter(
            (rule) => !isPlainObject(rule) || typeof rule.name !== 'string' || !managedSet.has(rule.name)
        );
        if (remaining.length > 0) {
            next.textMateRules = remaining;
        } else {
            delete next.textMateRules;
        }
    }
    return Object.keys(next).length > 0 ? next : undefined;
}

/**
 * Strip previously managed semantic token rules from editor.semanticTokenColorCustomizations.
 * @param {Record<string, unknown>} current
 * @param {readonly string[]} managedSemanticKeys
 * @param {boolean} managedSemanticEnabled
 * @returns {Record<string, unknown> | undefined}
 */
function removeManagedSemanticColors(current, managedSemanticKeys, managedSemanticEnabled) {
    const next = { ...current };
    if (isPlainObject(next.rules) && managedSemanticKeys.length > 0) {
        const nextRules = { ...next.rules };
        for (const key of managedSemanticKeys) {
            delete nextRules[key];
        }
        if (Object.keys(nextRules).length > 0) {
            next.rules = nextRules;
        } else {
            delete next.rules;
        }
    }
    if (managedSemanticEnabled && !next.rules) {
        delete next.enabled;
    }
    return Object.keys(next).length > 0 ? next : undefined;
}

/**
 * Create a VSCode ThemeSinkPort that persists themes to globalStorageUri and applies
 * immediate global customizations while tracking managed keys in globalState.
 *
 * @param {{
 *   vscodeApi: any,
 *   context: {
 *     globalStorageUri: any,
 *     globalState: { get: (key: string) => any, update: (key: string, value: any) => Promise<void> | void }
 *   }
 * }} deps
 * @returns {import('@md3-theme/application').ThemeSinkPort & {
 *   writeTheme: (payload: any) => Promise<{
 *     applied: true,
 *     fileUri: string,
 *     suggestReloadOrThemeSwitch: boolean
 *   }>,
 *   resetTheme: () => Promise<{ reset: true, clearedKeysCount: number }>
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

    /**
     * Persist theme JSON to globalStorageUri and apply workbench/token/semantic customizations immediately.
     * @param {{
     *   stem: string,
     *   appearance: 'light' | 'dark' | 'dark-oled',
     *   document?: Record<string, any>,
     *   themeDocument?: Record<string, any>
     * }} payload
     */
    async function writeTheme(payload) {
        if (!payload || typeof payload !== 'object') {
            throw new DomainValidationError('writeTheme requires a payload object');
        }
        const doc = payload.document ?? payload.themeDocument;
        const { stem, appearance } = payload;
        if (typeof stem !== 'string' || stem.length === 0) {
            throw new DomainValidationError('writeTheme requires a non-empty stem');
        }
        if (!isPlainObject(doc)) {
            throw new DomainValidationError('writeTheme requires a theme document object');
        }

        const customThemesDir = vscodeApi.Uri.joinPath(context.globalStorageUri, 'custom-themes');
        if (typeof vscodeApi.workspace.fs.createDirectory === 'function') {
            await vscodeApi.workspace.fs.createDirectory(customThemesDir);
        }
        const fileUri = vscodeApi.Uri.joinPath(customThemesDir, `${stem}-color-theme.json`);
        const encoded = new TextEncoder().encode(`${JSON.stringify(doc, null, 2)}\n`);
        await vscodeApi.workspace.fs.writeFile(fileUri, encoded);

        const config = vscodeApi.workspace.getConfiguration();
        const previous = context.globalState.get(MANAGED_CUSTOMIZATIONS_STATE_KEY) ?? {};
        const prevColorKeys = Array.isArray(previous.colorKeys) ? previous.colorKeys : [];
        const prevTokenRuleNames = Array.isArray(previous.tokenRuleNames) ? previous.tokenRuleNames : [];
        const prevSemanticKeys = Array.isArray(previous.semanticKeys) ? previous.semanticKeys : [];
        const prevManagedEnabled = Boolean(previous.managedSemanticEnabled);

        const baseColors = removeManagedWorkbenchColors(readGlobalObject(config, WORKBENCH_COLORS_KEY), prevColorKeys) ?? {};
        const nextColorEntries = isPlainObject(doc.colors) ? doc.colors : {};
        const nextColors = { ...baseColors, ...nextColorEntries };
        await config.update(WORKBENCH_COLORS_KEY, nextColors, globalTarget);

        const baseTokens = removeManagedTokenColors(readGlobalObject(config, TOKEN_COLORS_KEY), prevTokenRuleNames) ?? {};
        const existingRules = Array.isArray(baseTokens.textMateRules) ? baseTokens.textMateRules : [];
        const incomingRules = Array.isArray(doc.tokenColors) ? doc.tokenColors : [];
        const nextTokens = {
            ...baseTokens,
            textMateRules: [...existingRules, ...incomingRules]
        };
        await config.update(TOKEN_COLORS_KEY, nextTokens, globalTarget);

        const baseSemantic = removeManagedSemanticColors(
            readGlobalObject(config, SEMANTIC_COLORS_KEY),
            prevSemanticKeys,
            prevManagedEnabled
        ) ?? {};
        const existingSemanticRules = isPlainObject(baseSemantic.rules) ? baseSemantic.rules : {};
        const incomingSemantic = isPlainObject(doc.semanticTokenColors) ? doc.semanticTokenColors : {};
        const hadEnabled = 'enabled' in baseSemantic;
        const nextSemantic = {
            ...baseSemantic,
            enabled: doc.semanticHighlighting ?? true,
            rules: { ...existingSemanticRules, ...incomingSemantic }
        };
        await config.update(SEMANTIC_COLORS_KEY, nextSemantic, globalTarget);

        const managedState = {
            stem,
            appearance,
            fileUri: typeof fileUri.toString === 'function' ? fileUri.toString() : String(fileUri),
            colorKeys: Object.keys(nextColorEntries),
            tokenRuleNames: incomingRules
                .map((rule) => (isPlainObject(rule) ? rule.name : undefined))
                .filter((name) => typeof name === 'string' && name.length > 0),
            semanticKeys: Object.keys(incomingSemantic),
            managedSemanticEnabled: !hadEnabled
        };
        await context.globalState.update(MANAGED_CUSTOMIZATIONS_STATE_KEY, managedState);

        return {
            applied: true,
            fileUri: managedState.fileUri,
            suggestReloadOrThemeSwitch: isThemeKindMismatch(vscodeApi, appearance)
        };
    }

    /**
     * Remove only the customizations managed by this extension and clear globalState.
     */
    async function resetTheme() {
        const managed = context.globalState.get(MANAGED_CUSTOMIZATIONS_STATE_KEY);
        if (!isPlainObject(managed)) {
            return { reset: true, clearedKeysCount: 0 };
        }

        const config = vscodeApi.workspace.getConfiguration();
        const colorKeys = Array.isArray(managed.colorKeys) ? managed.colorKeys : [];
        const tokenRuleNames = Array.isArray(managed.tokenRuleNames) ? managed.tokenRuleNames : [];
        const semanticKeys = Array.isArray(managed.semanticKeys) ? managed.semanticKeys : [];
        const managedSemanticEnabled = Boolean(managed.managedSemanticEnabled);

        const nextColors = removeManagedWorkbenchColors(readGlobalObject(config, WORKBENCH_COLORS_KEY), colorKeys);
        await config.update(WORKBENCH_COLORS_KEY, nextColors, globalTarget);

        const nextTokens = removeManagedTokenColors(readGlobalObject(config, TOKEN_COLORS_KEY), tokenRuleNames);
        await config.update(TOKEN_COLORS_KEY, nextTokens, globalTarget);

        const nextSemantic = removeManagedSemanticColors(
            readGlobalObject(config, SEMANTIC_COLORS_KEY),
            semanticKeys,
            managedSemanticEnabled
        );
        await config.update(SEMANTIC_COLORS_KEY, nextSemantic, globalTarget);

        await context.globalState.update(MANAGED_CUSTOMIZATIONS_STATE_KEY, undefined);

        return {
            reset: true,
            clearedKeysCount: colorKeys.length + tokenRuleNames.length + semanticKeys.length
        };
    }

    return Object.freeze({
        writeTheme,
        resetTheme
    });
}
