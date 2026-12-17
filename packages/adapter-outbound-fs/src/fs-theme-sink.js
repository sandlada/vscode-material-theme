import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { DomainValidationError } from '@md3-theme/domain';

const VALID_UI_THEMES = new Set(['vs', 'vs-dark', 'hc-black', 'hc-light']);

/**
 * Validate a theme stem so it maps cleanly to a single file inside `outDir`.
 * @param {unknown} stem
 * @returns {string}
 */
function assertValidStem(stem) {
    if (typeof stem !== 'string' || stem.trim().length === 0) {
        throw new DomainValidationError('writeTheme requires a non-empty stem');
    }
    if (basename(stem) !== stem || stem.includes('..') || stem.includes('/') || stem.includes('\\')) {
        throw new DomainValidationError(`invalid theme stem '${stem}'`);
    }
    return stem;
}

/**
 * Validate manifest entries for VSCode `contributes.themes`.
 * @param {unknown} entries
 * @returns {Array<{ label: string, uiTheme: 'vs' | 'vs-dark' | 'hc-black' | 'hc-light', path: string }>}
 */
function assertManifestEntries(entries) {
    if (!Array.isArray(entries)) {
        throw new DomainValidationError('writeManifest requires an array of theme entries');
    }
    return entries.map((entry, index) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
            throw new DomainValidationError(`manifest entry[${index}] must be an object`);
        }
        const { label, uiTheme, path } = /** @type {Record<string, unknown>} */ (entry);
        if (typeof label !== 'string' || label.trim().length === 0) {
            throw new DomainValidationError(`manifest entry[${index}].label must be a non-empty string`);
        }
        if (typeof uiTheme !== 'string' || !VALID_UI_THEMES.has(uiTheme)) {
            throw new DomainValidationError(
                `manifest entry[${index}].uiTheme must be one of vs|vs-dark|hc-black|hc-light, got '${uiTheme}'`
            );
        }
        if (typeof path !== 'string' || path.trim().length === 0) {
            throw new DomainValidationError(`manifest entry[${index}].path must be a non-empty string`);
        }
        return {
            label,
            uiTheme: /** @type {'vs' | 'vs-dark' | 'hc-black' | 'hc-light'} */ (uiTheme),
            path
        };
    });
}

/**
 * Create an outbound ThemeSinkPort that persists theme JSON files and updates package.json manifest.
 * @param {{ outDir: string, manifestPath?: string }} options
 * @returns {import('@md3-theme/application').ThemeSinkPort}
 */
export function createFsThemeSink(options) {
    if (!options || typeof options !== 'object') {
        throw new DomainValidationError('createFsThemeSink requires an options object with { outDir }');
    }
    const { outDir, manifestPath } = options;
    if (typeof outDir !== 'string' || outDir.trim().length === 0) {
        throw new DomainValidationError('createFsThemeSink requires a non-empty outDir');
    }
    if (manifestPath !== undefined && (typeof manifestPath !== 'string' || manifestPath.trim().length === 0)) {
        throw new DomainValidationError('createFsThemeSink manifestPath must be a non-empty string when provided');
    }

    /**
     * Persist a single theme document as `${stem}-color-theme.json`.
     * Accepts both `{ stem, themeDocument }` and `ThemeSinkWritePayload` (`{ stem, document }`).
     * @param {{ stem: string, themeDocument?: Record<string, unknown>, document?: Record<string, unknown> }} payload
     */
    async function writeTheme(payload) {
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
            throw new DomainValidationError('writeTheme requires a payload object');
        }
        const stem = assertValidStem(payload.stem);
        const doc = payload.themeDocument ?? payload.document;
        if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
            throw new DomainValidationError('writeTheme requires a themeDocument (or document) object');
        }

        await mkdir(outDir, { recursive: true });
        const fileName = `${stem}-color-theme.json`;
        const filePath = join(outDir, fileName);
        await writeFile(filePath, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
        return { path: filePath, fileName };
    }

    /**
     * Update `contributes.themes` in the configured `package.json` manifest.
     * @param {readonly { label: string, uiTheme: 'vs' | 'vs-dark', path: string }[]} entries
     */
    async function writeManifest(entries) {
        if (!manifestPath) {
            throw new DomainValidationError('manifestPath is required to call writeManifest');
        }
        const normalizedEntries = assertManifestEntries(entries);
        const raw = await readFile(manifestPath, 'utf8');
        const pkg = JSON.parse(raw);
        if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
            throw new DomainValidationError(`manifest at '${manifestPath}' must be a JSON object`);
        }
        pkg.contributes = pkg.contributes && typeof pkg.contributes === 'object' && !Array.isArray(pkg.contributes)
            ? pkg.contributes
            : {};
        pkg.contributes.themes = normalizedEntries;
        await writeFile(manifestPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
        return { path: manifestPath, count: normalizedEntries.length };
    }

    return Object.freeze({
        writeTheme,
        writeManifest
    });
}
