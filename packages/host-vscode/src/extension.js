import * as vscode from 'vscode';
import {
    createExportThemeUseCase,
    createGenerateThemeUseCase,
    createImportThemeUseCase,
    createResetCustomThemeUseCase
} from '@md3-theme/application';
import {
    createMcuPaletteBank,
    createMcuSchemeGenerator
} from '@md3-theme/adapter-outbound-mcu';
import { createDefaultImporters } from '@md3-theme/adapter-outbound-importers';
import { createVscodeThemeSink } from '@md3-theme/adapter-outbound-vscode';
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

    const disposables = registerVscodeCommands({
        vscodeApi: vscode,
        context,
        useCases: {
            generateTheme,
            importTheme,
            exportTheme,
            resetCustomTheme
        }
    });

    context.subscriptions.push(...disposables);
}

/**
 * Deactivate the VSCode extension.
 * @returns {void}
 */
export function deactivate() {}
