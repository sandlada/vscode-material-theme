import { DomainValidationError } from '@md3-theme/domain';
import { assertThemeSinkPort } from '../../ports/outbound/theme-sink-port.js';

/**
 * Create the ResetCustomTheme use case.
 *
 * @param {{
 *   themeSink: import('../../ports/outbound/theme-sink-port.js').ThemeSinkPort
 * }} deps
 */
export function createResetCustomThemeUseCase({ themeSink }) {
    assertThemeSinkPort(themeSink);
    if (typeof themeSink.resetTheme !== 'function') {
        throw new DomainValidationError('ThemeSinkPort.resetTheme must be a function for ResetCustomThemeUseCase');
    }

    /**
     * Reset any previously applied or generated custom theme via the sink port.
     * @param {Record<string, unknown>} [options]
     */
    async function execute(options = {}) {
        const result = await themeSink.resetTheme(options);
        if (result && typeof result === 'object') {
            return { reset: true, ...result };
        }
        return { reset: true };
    }

    return Object.freeze({ execute });
}
