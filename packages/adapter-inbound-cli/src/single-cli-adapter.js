/**
 * Parse CLI arguments for single-theme generation or external theme import.
 *
 * @param {readonly string[]} argv
 */
export function parseSingleCliArgs(argv) {
    const raw = {
        contrast: 'default',
        specVersion: '2025',
        hctChroma: 75,
        hctTone: 50,
        oled: false,
        allowContrastWarnings: false
    };

    for (let i = 0; i < argv.length; i += 1) {
        const flag = argv[i];
        if (flag === '--oled') {
            raw.oled = true;
            continue;
        }
        if (flag === '--allow-contrast-warnings') {
            raw.allowContrastWarnings = true;
            continue;
        }

        const value = argv[i + 1];
        if (value === undefined || value.startsWith('--')) {
            throw new Error(`missing value for ${flag}`);
        }

        if (flag === '--variant') raw.variant = value;
        else if (flag === '--source') raw.sourceHex = value;
        else if (flag === '--hue') raw.hctHue = Number(value);
        else if (flag === '--chroma') raw.hctChroma = Number(value);
        else if (flag === '--tone') raw.hctTone = Number(value);
        else if (flag === '--out') raw.outDir = value;
        else if (flag === '--contrast') raw.contrast = value;
        else if (flag === '--spec') raw.specVersion = value;
        else if (flag === '--matugen') {
            if (raw.importPath !== undefined) {
                throw new Error('--matugen and --import are mutually exclusive');
            }
            raw.importPath = value;
            raw.importerId = 'matugen-json';
        } else if (flag === '--import') {
            if (raw.importPath !== undefined) {
                throw new Error('--matugen and --import are mutually exclusive');
            }
            raw.importPath = value;
            raw.importerId = undefined;
        } else {
            throw new Error(`unknown flag ${flag}`);
        }

        i += 1;
    }

    if (!raw.outDir) {
        throw new Error('--out is required');
    }

    const appearances = raw.oled ? ['dark-oled'] : ['light', 'dark'];

    if (raw.importPath !== undefined) {
        if (raw.sourceHex !== undefined || raw.hctHue !== undefined) {
            throw new Error('--source/--hue cannot be combined with --matugen or --import');
        }
        return {
            mode: 'import',
            outDir: raw.outDir,
            importPath: raw.importPath,
            importerId: raw.importerId,
            variant: raw.variant,
            contrast: raw.contrast,
            appearances,
            oled: raw.oled,
            allowContrastWarnings: raw.allowContrastWarnings
        };
    }

    if (!raw.variant) {
        throw new Error('--variant is required');
    }

    return {
        mode: 'generate',
        outDir: raw.outDir,
        variant: raw.variant,
        sourceHex: raw.sourceHex,
        hctHue: raw.hctHue,
        hctChroma: raw.hctChroma,
        hctTone: raw.hctTone,
        contrast: raw.contrast,
        specVersion: raw.specVersion,
        appearances,
        oled: raw.oled,
        allowContrastWarnings: raw.allowContrastWarnings
    };
}

/**
 * Create a single-theme CLI adapter that dispatches parsed arguments to
 * `generateTheme` or `importTheme`.
 *
 * @param {{
 *   generateTheme: { execute: (input: any) => Promise<any> },
 *   importTheme: { execute: (input: any) => Promise<any> },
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
            return importTheme.execute({
                rawContent,
                ...(parsed.importerId !== undefined ? { importerId: parsed.importerId } : {}),
                options: {
                    ...(parsed.variant !== undefined ? { variant: parsed.variant } : {}),
                    contrast: parsed.contrast,
                    appearances: parsed.appearances,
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
