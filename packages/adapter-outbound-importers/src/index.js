import { createGenericJsonImporter } from './generic-json-importer.js';
import { createMatugenJsonImporter } from './matugen-json-importer.js';
import { createXmlThemeImporter } from './xml-theme-importer.js';
import { createCssThemeImporter } from './css-theme-importer.js';

export { createGenericJsonImporter } from './generic-json-importer.js';
export { createMatugenJsonImporter } from './matugen-json-importer.js';
export { createXmlThemeImporter } from './xml-theme-importer.js';
export { createCssThemeImporter } from './css-theme-importer.js';

/**
 * Create the default ordered list of ThemeImporterPort adapters.
 * @returns {readonly import('@md3-theme/application').ThemeImporterPort[]}
 */
export function createDefaultImporters() {
    return Object.freeze([
        createMatugenJsonImporter(),
        createGenericJsonImporter(),
        createXmlThemeImporter(),
        createCssThemeImporter()
    ]);
}
