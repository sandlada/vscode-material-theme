import { DomainValidationError } from '@md3-theme/domain';
import { assertCustomThemeRepositoryPort } from '../../ports/outbound/custom-theme-repository-port.js';
import { assertThemeSinkPort } from '../../ports/outbound/theme-sink-port.js';

/**
 * Create the DeleteCustomTheme use case.
 *
 * @param {{
 *   themeRepository: import('../../ports/outbound/custom-theme-repository-port.js').CustomThemeRepositoryPort,
 *   themeSink: import('../../ports/outbound/theme-sink-port.js').ThemeSinkPort
 * }} deps
 */
export function createDeleteCustomThemeUseCase({ themeRepository, themeSink }) {
    assertCustomThemeRepositoryPort(themeRepository);
    assertThemeSinkPort(themeSink);

    /**
     * Delete a saved custom theme from the repository.
     * If `resetIfActive` is true, resets active theme customizations via the sink.
     *
     * @param {{
     *   id: string,
     *   resetIfActive?: boolean
     * }} input
     */
    async function execute(input) {
        if (!input || typeof input !== 'object') {
            throw new DomainValidationError('deleteCustomTheme requires an input object');
        }
        const { id, resetIfActive = false } = input;
        if (typeof id !== 'string' || !id.trim()) {
            throw new DomainValidationError('deleteCustomTheme requires a non-empty theme id');
        }

        const removed = await themeRepository.remove(id);
        let reset = false;
        if (removed && resetIfActive && typeof themeSink.resetTheme === 'function') {
            await themeSink.resetTheme();
            reset = true;
        }
        return { removed, reset };
    }

    return Object.freeze({ execute });
}
