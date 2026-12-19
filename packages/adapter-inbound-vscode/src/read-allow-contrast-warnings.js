/**
 * Read `md3Theme.allowContrastWarnings` from VSCode configuration.
 * @param {typeof import('vscode')} vscodeApi
 * @returns {boolean}
 */
export function readAllowContrastWarnings(vscodeApi) {
    const config = vscodeApi.workspace.getConfiguration('md3Theme');
    return config?.get?.('allowContrastWarnings') === true;
}
