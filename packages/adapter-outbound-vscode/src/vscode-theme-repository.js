import { DomainValidationError } from '@md3-theme/domain';
import { isPlainObject } from './is-plain-object.js';
import { SAFE_THEME_STEM } from './safe-theme-stem.js';

const REGISTRY_FILE_NAME = 'registry.json';
const REGISTRY_VERSION = 1;

/**
 * Create a VSCode CustomThemeRepositoryPort backed by `globalStorageUri/custom-themes/registry.json`.
 *
 * @param {{
 *   vscodeApi: typeof import('vscode'),
 *   context: {
 *     globalStorageUri: import('vscode').Uri
 *   }
 * }} deps
 * @returns {import('@md3-theme/application').CustomThemeRepositoryPort}
 */
export function createVscodeThemeRepository({ vscodeApi, context }) {
    if (!vscodeApi || typeof vscodeApi !== 'object') {
        throw new DomainValidationError('createVscodeThemeRepository requires vscodeApi');
    }
    if (!context || !context.globalStorageUri) {
        throw new DomainValidationError('createVscodeThemeRepository requires context with globalStorageUri');
    }

    const customThemesDir = vscodeApi.Uri.joinPath(context.globalStorageUri, 'custom-themes');
    const registryUri = vscodeApi.Uri.joinPath(customThemesDir, REGISTRY_FILE_NAME);
    let queue = Promise.resolve();

    /** @template T @param {() => Promise<T>} operation @returns {Promise<T>} */
    function enqueue(operation) {
        const result = queue.then(operation);
        queue = result.then(() => undefined, () => undefined);
        return result;
    }

    /** @param {unknown} error */
    function isNotFoundError(error) {
        return error instanceof Error && 'code' in error && (error.code === 'FileNotFound' || error.code === 'ENOENT');
    }

    /** @returns {Promise<import('@md3-theme/application').CustomThemeEntry[]>} */
    async function readRegistry() {
        try {
            const bytes = await vscodeApi.workspace.fs.readFile(registryUri);
            const parsed = JSON.parse(new TextDecoder().decode(bytes));
            if (isPlainObject(parsed) && Array.isArray(parsed.themes)) {
                return /** @type {import('@md3-theme/application').CustomThemeEntry[]} */ (parsed.themes);
            }
            return [];
        } catch (error) {
            if (isNotFoundError(error) || error instanceof SyntaxError) {
                return [];
            }
            throw error;
        }
    }

    /** @param {import('@md3-theme/application').CustomThemeEntry[]} themes */
    async function writeRegistry(themes) {
        if (typeof vscodeApi.workspace.fs.createDirectory === 'function') {
            await vscodeApi.workspace.fs.createDirectory(customThemesDir);
        }
        const payload = { version: REGISTRY_VERSION, themes };
        const encoded = new TextEncoder().encode(`${JSON.stringify(payload, null, 2)}\n`);
        await vscodeApi.workspace.fs.writeFile(registryUri, encoded);
    }

    /** @param {string} stem */
    function fileUriForStem(stem) {
        if (typeof stem !== 'string' || !SAFE_THEME_STEM.test(stem)) {
            throw new DomainValidationError(`Invalid custom theme stem '${stem}'`);
        }
        return vscodeApi.Uri.joinPath(customThemesDir, `${stem}-color-theme.json`);
    }

    return Object.freeze({
        list: () => enqueue(() => readRegistry()),

        get: (id) => enqueue(async () => {
            const themes = await readRegistry();
            return themes.find((entry) => entry.id === id);
        }),

        save: (entry) => enqueue(async () => {
            if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || !entry.id.trim()) {
                throw new DomainValidationError('CustomThemeRepository.save requires an entry with a non-empty id');
            }
            const themes = await readRegistry();
            const index = themes.findIndex((item) => item.id === entry.id);
            const now = new Date().toISOString();
            const existing = index >= 0 ? themes[index] : undefined;
            const saved = {
                ...entry,
                createdAt: existing?.createdAt ?? entry.createdAt ?? now,
                updatedAt: entry.updatedAt ?? now
            };
            if (index >= 0) {
                themes[index] = saved;
            } else {
                themes.push(saved);
            }
            await writeRegistry(themes);
            return saved;
        }),

        loadDocument: (entry, appearance) => enqueue(async () => {
            const fileMeta = entry?.files?.[appearance];
            if (!fileMeta) {
                throw new DomainValidationError(`Theme '${entry?.name ?? entry?.id}' has no '${appearance}' file metadata`);
            }
            const uri = fileUriForStem(fileMeta.stem);
            const bytes = await vscodeApi.workspace.fs.readFile(uri);
            const document = JSON.parse(new TextDecoder().decode(bytes));
            if (!isPlainObject(document)) {
                throw new DomainValidationError(`Invalid saved theme document for '${fileMeta.stem}'`);
            }
            return document;
        }),

        remove: (id) => enqueue(async () => {
            const themes = await readRegistry();
            const index = themes.findIndex((item) => item.id === id);
            if (index < 0) {
                return false;
            }
            const [removed] = themes.splice(index, 1);
            await writeRegistry(themes);

            if (typeof vscodeApi.workspace.fs.delete === 'function' && removed?.files) {
                const stems = new Set(Object.values(removed.files).map((file) => file?.stem).filter(Boolean));
                for (const stem of stems) {
                    try {
                        await vscodeApi.workspace.fs.delete(fileUriForStem(stem));
                    } catch (error) {
                        if (!isNotFoundError(error)) {
                            throw error;
                        }
                    }
                }
            }
            return true;
        })
    });
}
