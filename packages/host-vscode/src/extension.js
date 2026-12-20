import * as vscode from 'vscode';
import {
    createApplyCustomThemeUseCase,
    createDeleteCustomThemeUseCase,
    createExportThemeUseCase,
    createGenerateThemeUseCase,
    createImportThemeUseCase,
    createListCustomThemesUseCase,
    createResetCustomThemeUseCase
} from '@md3-theme/application';
import {
    createMcuPaletteBank,
    createMcuSchemeGenerator
} from '@md3-theme/adapter-outbound-mcu';
import { createDefaultImporters } from '@md3-theme/adapter-outbound-importers';
import {
    createVscodeThemeRepository,
    createVscodeThemeSink
} from '@md3-theme/adapter-outbound-vscode';
import { registerVscodeCommands } from '@md3-theme/adapter-inbound-vscode';

/**
 * Activate the VSCode extension by wiring adapters, use cases, and commands.
 * @param {import('vscode').ExtensionContext} context
 * @returns {void}
 */
export function activate(context) {
    const schemeGenerator = createMcuSchemeGenerator();
    const paletteBank = createMcuPaletteBank();
    const importers = createDefaultImporters();
    const themeSink = createVscodeThemeSink({ vscodeApi: vscode, context });
    const themeRepository = createVscodeThemeRepository({ vscodeApi: vscode, context });

    const generateTheme = createGenerateThemeUseCase({
        schemeGenerator,
        paletteBank,
        themeSink
    });
    const importTheme = createImportThemeUseCase({
        importers,
        paletteBank,
        themeSink
    });
    const resetCustomTheme = createResetCustomThemeUseCase({
        themeSink
    });
    const exportTheme = createExportThemeUseCase({
        themeSink
    });
    const listCustomThemes = createListCustomThemesUseCase({
        themeRepository
    });
    const applyCustomTheme = createApplyCustomThemeUseCase({
        themeRepository,
        themeSink
    });
    const deleteCustomTheme = createDeleteCustomThemeUseCase({
        themeRepository,
        themeSink
    });

    const disposables = registerVscodeCommands({
        vscodeApi: vscode,
        context,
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

    context.subscriptions.push(...disposables);
}

/**
 * Deactivate the VSCode extension.
 * @returns {void}
 */
export function deactivate() {}
