import { DomainValidationError } from '@md3-theme/domain';
import { assertThemeSinkPort } from '../../ports/outbound/theme-sink-port.js';

/**
 * Create the ExportTheme use case.
 *
 * @param {{
 *   themeSink: import('../../ports/outbound/theme-sink-port.js').ThemeSinkPort
 * }} deps
 */
export function createExportThemeUseCase({ themeSink }) {
    assertThemeSinkPort(themeSink);
    if (typeof themeSink.exportTheme !== 'function') {
        throw new DomainValidationError('ThemeSinkPort.exportTheme must be a function for ExportThemeUseCase');
    }

    /**
     * Export a theme document to a target destination via the sink port.
     * @param {{ document: Record<string, unknown>, target: unknown }} request
     * @returns {Promise<{ exported: true, fileUri: string }>}
     */
    async function execute({ document, target }) {
        if (!document || typeof document !== 'object' || Array.isArray(document)) {
            throw new DomainValidationError('ExportThemeUseCase requires a theme document object');
        }
        if (target === undefined || target === null) {
            throw new DomainValidationError('ExportThemeUseCase requires an export target');
        }
        const result = await themeSink.exportTheme(document, target);
        if (result && typeof result === 'object' && 'fileUri' in result) {
            return { exported: true, fileUri: String(result.fileUri) };
        }
        return { exported: true, fileUri: String(target) };
    }

    return Object.freeze({ execute });
}
