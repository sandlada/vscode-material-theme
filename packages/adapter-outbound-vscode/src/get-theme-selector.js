import { DomainValidationError } from '@md3-theme/domain';
import { getBaseThemeSettingKey } from './get-base-theme-setting-key.js';

/**
 * VS Code applies this selector only when the matching theme is displayed.
 * @param {typeof import('vscode')} vscodeApi
 * @param {'light' | 'dark' | 'dark-oled'} appearance
 * @param {string} [overrideThemeName]
 * @returns {string}
 */
export function getThemeSelector(vscodeApi, appearance, overrideThemeName) {
    const name = overrideThemeName ?? vscodeApi.workspace.getConfiguration('workbench').get(getBaseThemeSettingKey(vscodeApi, appearance));
    if (typeof name !== 'string' || !name.trim() || /[\[\]*]/.test(name)) {
        throw new DomainValidationError('Cannot scope colors to the configured VS Code theme');
    }
    return `[${name}]`;
}
