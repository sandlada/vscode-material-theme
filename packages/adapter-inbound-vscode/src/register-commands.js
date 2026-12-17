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

const APPEARANCES = ['light', 'dark', 'dark-oled'];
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
 * Check if active VSCode color theme kind mismatches the target appearance.
 * @param {any} vscodeApi
 * @param {string} appearance
 * @returns {boolean}
 */
function needsReloadForAppearance(vscodeApi, appearance) {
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
 * Show an information notification, offering a Reload Window button when needed.
 * @param {any} vscodeApi
 * @param {string} message
 * @param {boolean} suggestReload
 */
async function notifyApplied(vscodeApi, message, suggestReload) {
    if (!suggestReload) {
        await vscodeApi.window.showInformationMessage(message);
        return;
    }
    const action = await vscodeApi.window.showInformationMessage(
        `${message} Switch to a matching Light/Dark base theme or reload if colors look off.`,
        'Reload Window'
    );
    if (action === 'Reload Window') {
        await vscodeApi.commands.executeCommand('workbench.action.reloadWindow');
    }
}

/**
 * Register VSCode Command Palette commands for generating, importing, and resetting MD3 themes.
 *
 * @param {{
 *   vscodeApi: any,
 *   useCases: {
 *     generateTheme: { execute: (input: any) => Promise<any> },
 *     importTheme: { execute: (input: any) => Promise<any> },
 *     resetCustomTheme: { execute: (input?: any) => Promise<any> }
 *   }
 * }} deps
 * @returns {any[]}
 */
export function registerVscodeCommands({ vscodeApi, useCases }) {
    if (!vscodeApi || !vscodeApi.commands || !vscodeApi.window || !vscodeApi.workspace) {
        throw new Error('registerVscodeCommands requires a valid vscodeApi');
    }
    if (!useCases || !useCases.generateTheme || !useCases.importTheme || !useCases.resetCustomTheme) {
        throw new Error('registerVscodeCommands requires generateTheme, importTheme, and resetCustomTheme useCases');
    }

    const generateDisposable = vscodeApi.commands.registerCommand('md3Theme.generateTheme', async () => {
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
                    const parsed = Number(value.trim());
                    return Number.isInteger(parsed) && parsed >= 0 && parsed <= 360
                        ? null
                        : 'Enter an integer between 0 and 360';
                }
            });
            if (rawHue === undefined) {
                return undefined;
            }
            sourceInput = { hctHue: Number.parseInt(rawHue.trim(), 10) };
        }

        const variant = pickValue(
            await vscodeApi.window.showQuickPick(VARIANTS, { placeHolder: 'Select Material Design 3 variant' })
        );
        if (!variant) {
            return undefined;
        }

        const appearance = pickValue(
            await vscodeApi.window.showQuickPick(APPEARANCES, { placeHolder: 'Select theme appearance' })
        );
        if (!appearance) {
            return undefined;
        }

        const contrast = pickValue(
            await vscodeApi.window.showQuickPick(CONTRASTS, { placeHolder: 'Select contrast level' })
        );
        if (!contrast) {
            return undefined;
        }

        const result = await useCases.generateTheme.execute({
            variant,
            ...sourceInput,
            appearances: [appearance],
            contrast
        });

        const themeName = result?.themes?.[0]?.themeName ?? `${variant} (${appearance})`;
        const suggestReload = Boolean(result?.suggestReloadOrThemeSwitch) || needsReloadForAppearance(vscodeApi, appearance);
        await notifyApplied(vscodeApi, `Applied MD3 theme: ${themeName}.`, suggestReload);
        return result;
    });

    const importDisposable = vscodeApi.commands.registerCommand('md3Theme.importTheme', async () => {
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

        let result;
        try {
            result = await useCases.importTheme.execute({ rawContent });
        } catch (error) {
            if (error?.name !== 'ContrastViolationError') {
                throw error;
            }
            const choice = await vscodeApi.window.showWarningMessage(
                `Imported theme has contrast warnings: ${error.message}`,
                'Import Anyway',
                'Cancel'
            );
            if (choice !== 'Import Anyway') {
                return undefined;
            }
            result = await useCases.importTheme.execute({
                rawContent,
                options: { allowContrastWarnings: true }
            });
        }

        const themeName = result?.name ?? 'Imported Theme';
        const firstAppearance = result?.themes?.[0]?.appearance;
        const suggestReload = firstAppearance ? needsReloadForAppearance(vscodeApi, firstAppearance) : false;
        await notifyApplied(vscodeApi, `Imported and applied MD3 theme: ${themeName}.`, suggestReload);
        return result;
    });

    const resetDisposable = vscodeApi.commands.registerCommand('md3Theme.resetCustomTheme', async () => {
        const result = await useCases.resetCustomTheme.execute();
        await vscodeApi.window.showInformationMessage('Reset MD3 custom theme customizations.');
        return result;
    });

    return [generateDisposable, importDisposable, resetDisposable];
}
