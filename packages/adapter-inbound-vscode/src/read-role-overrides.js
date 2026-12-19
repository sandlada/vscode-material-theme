import { normalizeRoleOverrides } from '@md3-theme/application';

/**
 * Read `md3Theme.roleOverrides` from VSCode configuration if non-empty.
 * @param {typeof import('vscode')} vscodeApi
 * @returns {import('@md3-theme/application').ThemeTokenPatches | undefined}
 */
export function readRoleOverrides(vscodeApi) {
    const config = vscodeApi.workspace.getConfiguration('md3Theme');
    return normalizeRoleOverrides(config.get('roleOverrides'));
}
