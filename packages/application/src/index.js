/** @typedef {import('./ports/outbound/theme-sink-port.js').ThemeSinkPort} ThemeSinkPort */
/** @typedef {import('./ports/outbound/custom-theme-repository-port.js').CustomThemeRepositoryPort} CustomThemeRepositoryPort */
/** @typedef {import('./ports/outbound/custom-theme-repository-port.js').CustomThemeEntry} CustomThemeEntry */
/** @typedef {import('./ports/outbound/custom-theme-repository-port.js').CustomThemeFileMeta} CustomThemeFileMeta */
/** @typedef {import('./ports/outbound/theme-sink-port.js').ThemeSinkWritePayload} ThemeSinkWritePayload */
/** @typedef {import('./ports/outbound/theme-sink-port.js').ThemeManifestEntry} ThemeManifestEntry */
/** @typedef {import('./ports/outbound/color-scheme-generator-port.js').ColorSchemeGeneratorPort} ColorSchemeGeneratorPort */
/** @typedef {import('./ports/outbound/palette-bank-port.js').PaletteBankPort} PaletteBankPort */
/** @typedef {import('./ports/outbound/theme-importer-port.js').ThemeImporterPort} ThemeImporterPort */
/** @typedef {import('./ports/outbound/theme-importer-port.js').ThemeTokenPatches} ThemeTokenPatches */
/** @typedef {import('./ports/outbound/theme-importer-port.js').ImportedThemeData} ImportedThemeData */
/** @typedef {import('./ports/outbound/theme-importer-port.js').ImportAppearance} ImportAppearance */

export {
    assertColorSchemeGeneratorPort
} from './ports/outbound/color-scheme-generator-port.js';

export {
    assertPaletteBankPort
} from './ports/outbound/palette-bank-port.js';

export {
    assertThemeImporterPort
} from './ports/outbound/theme-importer-port.js';

export {
    assertThemeSinkPort
} from './ports/outbound/theme-sink-port.js';

export {
    assertCustomThemeRepositoryPort
} from './ports/outbound/custom-theme-repository-port.js';

export {
    createGenerateThemeUseCase
} from './usecases/generate-theme/generate-theme-usecase.js';

export {
    createImportThemeUseCase
} from './usecases/import-theme/import-theme-usecase.js';

export {
    createGenerateMatrixUseCase
} from './usecases/generate-matrix/generate-matrix-usecase.js';

export {
    createResetCustomThemeUseCase
} from './usecases/reset-custom-theme/reset-custom-theme-usecase.js';

export {
    createExportThemeUseCase
} from './usecases/export-theme/export-theme-usecase.js';

export {
    createListCustomThemesUseCase
} from './usecases/list-custom-themes/list-custom-themes-usecase.js';

export {
    createApplyCustomThemeUseCase
} from './usecases/apply-custom-theme/apply-custom-theme-usecase.js';

export {
    createDeleteCustomThemeUseCase
} from './usecases/delete-custom-theme/delete-custom-theme-usecase.js';

export { isMatrixThemeStem, normalizeGeneratedThemeName, normalizeRoleOverrides } from './usecases/shared/theme-pipeline/index.js';
