import { parseSingleCliArgs } from './parse-single-cli-args.js';

/**
 * Create a single-theme CLI adapter that dispatches parsed arguments to
 * `generateTheme` or `importTheme`.
 *
 * @param {{
 *   generateTheme: { execute: (input: any) => Promise<any> },
 *   importTheme: Pick<ReturnType<typeof import('@md3-theme/application').createImportThemeUseCase>, 'inspect' | 'execute'>,
 *   readTextFile: (filePath: string) => Promise<string>
 * }} deps
 */
export function createSingleCliAdapter({ generateTheme, importTheme, readTextFile }) {
    if (!generateTheme || typeof generateTheme.execute !== 'function') {
        throw new Error('createSingleCliAdapter requires generateTheme.execute');
    }
    if (!importTheme || typeof importTheme.execute !== 'function') {
        throw new Error('createSingleCliAdapter requires importTheme.execute');
    }
    if (typeof readTextFile !== 'function') {
        throw new Error('createSingleCliAdapter requires readTextFile');
    }

    /**
     * Execute single-theme CLI flow from already-parsed args or raw argv.
     * @param {ReturnType<typeof parseSingleCliArgs> | readonly string[]} argsOrArgv
     */
    async function run(argsOrArgv) {
        const parsed = Array.isArray(argsOrArgv) ? parseSingleCliArgs(argsOrArgv) : argsOrArgv;

        if (parsed.mode === 'import') {
            const rawContent = await readTextFile(parsed.importPath);
            const source = {
                rawContent,
                ...(parsed.importerId !== undefined ? { importerId: parsed.importerId } : {})
            };
            let appearances = parsed.appearances;
            let singleAppearance;
            if (parsed.importerId === 'css-theme') {
                const css = await importTheme.inspect(source);
                const selected = parsed.oled ? 'dark-oled' : parsed.appearance;
                if (css.needsAppearance) {
                    if (!selected) throw new Error('Single-palette CSS requires --appearance light, dark, or dark-oled');
                    singleAppearance = selected;
                }
                const standard = css.appearances.filter((mode) => mode !== 'dark-oled');
                appearances = selected ? [selected] : (standard.length ? standard : css.appearances);
            }
            return importTheme.execute({
                ...source,
                options: {
                    ...(parsed.variant !== undefined ? { variant: parsed.variant } : {}),
                    contrast: parsed.contrast,
                    appearances,
                    ...(singleAppearance ? { singleAppearance } : {}),
                    allowContrastWarnings: parsed.allowContrastWarnings
                }
            });
        }

        return generateTheme.execute({
            variant: parsed.variant,
            ...(parsed.sourceHex !== undefined ? { sourceHex: parsed.sourceHex } : {}),
            ...(parsed.hctHue !== undefined
                ? {
                    hctHue: parsed.hctHue,
                    hctChroma: parsed.hctChroma,
                    hctTone: parsed.hctTone
                }
                : {}),
            appearances: parsed.appearances,
            contrast: parsed.contrast,
            specVersion: parsed.specVersion,
            allowContrastWarnings: parsed.allowContrastWarnings
        });
    }

    return Object.freeze({ run });
}
