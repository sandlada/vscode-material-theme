import { DomainValidationError } from '@md3-theme/domain';
import { assertCustomThemeRepositoryPort } from '../../ports/outbound/custom-theme-repository-port.js';
import { assertThemeSinkPort } from '../../ports/outbound/theme-sink-port.js';

/**
 * Create the ApplyCustomTheme use case.
 *
 * @param {{
 *   themeRepository: import('../../ports/outbound/custom-theme-repository-port.js').CustomThemeRepositoryPort,
 *   themeSink: import('../../ports/outbound/theme-sink-port.js').ThemeSinkPort
 * }} deps
 */
export function createApplyCustomThemeUseCase({ themeRepository, themeSink }) {
    assertCustomThemeRepositoryPort(themeRepository);
    assertThemeSinkPort(themeSink);

    /**
     * Load a saved custom theme appearance from the repository and apply it immediately via the sink.
     *
     * @param {{
     *   id: string,
     *   appearance: 'light' | 'dark' | 'dark-oled',
     *   shouldApply?: () => boolean
     * }} input
     */
    async function execute(input) {
        if (!input || typeof input !== 'object') {
            throw new DomainValidationError('applyCustomTheme requires an input object');
        }
        const { id, appearance, shouldApply } = input;
        if (typeof id !== 'string' || !id.trim()) {
            throw new DomainValidationError('applyCustomTheme requires a non-empty theme id');
        }
        if (shouldApply !== undefined && typeof shouldApply !== 'function') {
            throw new DomainValidationError('shouldApply must be a function');
        }
        const entry = await themeRepository.get(id);
        if (!entry) {
            throw new DomainValidationError(`Saved custom theme '${id}' not found`);
        }
        const fileMeta = entry.files?.[appearance];
        if (!fileMeta) {
            throw new DomainValidationError(`Saved custom theme '${entry.name}' has no '${appearance}' appearance`);
        }
        const document = await themeRepository.loadDocument(entry, appearance);
        if (shouldApply && !shouldApply()) {
            throw new DomainValidationError('Theme application was superseded');
        }

        const payload = {
            appearance: fileMeta.appearance,
            stem: fileMeta.stem,
            fileName: fileMeta.fileName,
            uiTheme: fileMeta.uiTheme,
            themeName: fileMeta.themeName,
            document
        };
        const applyResult = await themeSink.writeTheme(payload, shouldApply);
        const updatedEntry = await themeRepository.save({
            ...entry,
            lastAppliedAppearance: appearance,
            ...(appearance === 'dark' || appearance === 'dark-oled' ? { darkAppearance: appearance } : {}),
            updatedAt: new Date().toISOString()
        });

        return {
            entry: updatedEntry,
            theme: payload,
            applyResult
        };
    }

    return Object.freeze({ execute });
}
