import { isMatrixThemeStem } from '@md3-theme/application';
import { lstat, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { DomainValidationError } from '@md3-theme/domain';

const THEME_SUFFIX = '-color-theme.json';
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
    if (basename(stem) !== stem || stem.includes(':') || stem.includes('..') || stem.includes('/') || stem.includes('\\')) {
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
        if (pkg.contributes === undefined) pkg.contributes = {};
        if (!pkg.contributes || typeof pkg.contributes !== 'object' || Array.isArray(pkg.contributes)) {
            throw new DomainValidationError('Invalid contributes object in manifest');
        }
        pkg.contributes.themes = normalizedEntries;
        await writeFile(manifestPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
        return { path: manifestPath, count: normalizedEntries.length };
    }

    /**
     * Stage the complete matrix and manifest before replacing any existing output.
     * @param {readonly import('@md3-theme/application').ThemeSinkWritePayload[]} themes
     * @returns {Promise<readonly import('@md3-theme/application').ThemeManifestEntry[]>}
     */
    async function writeMatrix(themes) {
        if (!manifestPath) throw new DomainValidationError('writeMatrix requires manifestPath');
        const manifestRoot = dirname(resolve(manifestPath));
        const output = resolve(outDir);
        const relativeOutput = relative(manifestRoot, output);
        if (!relativeOutput || relativeOutput === '..' || relativeOutput.startsWith('..' + sep) || isAbsolute(relativeOutput)) {
            throw new DomainValidationError('Matrix output must be a subdirectory of the manifest directory');
        }
        const entries = themes.map(({ stem, themeName, uiTheme }) => ({
            label: themeName,
            uiTheme,
            path: './' + relativeOutput.split(sep).join('/') + '/' + assertValidStem(stem) + '-color-theme.json'
        }));
        const targetNames = new Set(entries.map(({ path }) => basename(path)));
        if (targetNames.size !== themes.length) {
            throw new DomainValidationError('Duplicate matrix theme file names');
        }

        const stage = await mkdtemp(join(manifestRoot, '.md3-matrix-'));
        const stagedThemes = join(stage, 'themes');
        const stagedManifest = join(stage, 'package.json');
        const backup = join(stage, 'previous');
        const replaced = [];
        const installed = [];
        let preserveBackup = false;
        try {
            const stagedSink = createFsThemeSink({ outDir: stagedThemes, manifestPath: stagedManifest });
            await writeFile(stagedManifest, await readFile(manifestPath));
            for (const theme of themes) await stagedSink.writeTheme(theme);
            await stagedSink.writeManifest(entries);

            await mkdir(output, { recursive: true });
            const actualOutput = relative(await realpath(manifestRoot), await realpath(output));
            if (!actualOutput || actualOutput === '..' || actualOutput.startsWith('..' + sep) || isAbsolute(actualOutput)) {
                throw new DomainValidationError('Matrix output resolves outside the manifest directory');
            }
            await mkdir(backup);
            for (const entry of await readdir(output, { withFileTypes: true })) {
                const matrixFile = entry.name.endsWith(THEME_SUFFIX) &&
                    isMatrixThemeStem(entry.name.slice(0, -THEME_SUFFIX.length));
                if (!matrixFile && !targetNames.has(entry.name)) continue;
                const target = join(output, entry.name);
                if (!(await lstat(target)).isFile()) {
                    throw new DomainValidationError('Matrix output contains a non-file theme entry: ' + entry.name);
                }
                await rename(target, join(backup, entry.name));
                replaced.push(entry.name);
            }
            for (const { stem } of themes) {
                const name = stem + '-color-theme.json';
                await rename(join(stagedThemes, name), join(output, name));
                installed.push(name);
            }
            await rename(stagedManifest, manifestPath);
        } catch (error) {
            try {
                for (const name of installed) await rm(join(output, name));
                for (const name of replaced) await rename(join(backup, name), join(output, name));
            } catch (rollbackError) {
                preserveBackup = true;
                throw new AggregateError([error, rollbackError], 'Matrix recovery files retained at ' + stage);
            }
            throw error;
        } finally {
            if (!preserveBackup) await rm(stage, { recursive: true, force: true });
        }
        return entries;
    }

    return Object.freeze({
        writeTheme,
        writeManifest,
        writeMatrix
    });
}
