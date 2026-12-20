import { assertCustomThemeRepositoryPort } from '../../ports/outbound/custom-theme-repository-port.js';

/**
 * Create the ListCustomThemes use case.
 *
 * @param {{
 *   themeRepository: import('../../ports/outbound/custom-theme-repository-port.js').CustomThemeRepositoryPort
 * }} deps
 */
export function createListCustomThemesUseCase({ themeRepository }) {
    assertCustomThemeRepositoryPort(themeRepository);

    /**
     * List all saved custom themes ordered by most recently updated first.
     * @returns {Promise<import('../../ports/outbound/custom-theme-repository-port.js').CustomThemeEntry[]>}
     */
    async function execute() {
        const entries = await themeRepository.list();
        return [...entries].sort((a, b) => {
            const timeA = Date.parse(a.updatedAt ?? '') || 0;
            const timeB = Date.parse(b.updatedAt ?? '') || 0;
            if (timeB !== timeA) {
                return timeB - timeA;
            }
            return a.name.localeCompare(b.name);
        });
    }

    return Object.freeze({ execute });
}
