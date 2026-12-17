/**
 * Parse CLI arguments for matrix theme generation.
 *
 * @param {readonly string[]} argv
 */
export function parseMatrixCliArgs(argv) {
    const raw = {
        contrast: 'default',
        specVersion: '2025',
        allowContrastWarnings: false
    };

    for (let i = 0; i < argv.length; i += 1) {
        const flag = argv[i];
        if (flag === '--allow-contrast-warnings') {
            raw.allowContrastWarnings = true;
            continue;
        }

        const value = argv[i + 1];
        if (value === undefined || value.startsWith('--')) {
            throw new Error(`missing value for ${flag}`);
        }

        if (flag === '--out') raw.outDir = value;
        else if (flag === '--contrast') raw.contrast = value;
        else if (flag === '--spec') raw.specVersion = value;
        else throw new Error(`unknown flag ${flag}`);

        i += 1;
    }

    if (!raw.outDir) {
        throw new Error('--out is required');
    }

    return raw;
}

/**
 * Create a matrix CLI adapter that dispatches parsed arguments to `generateMatrix`.
 *
 * @param {{
 *   generateMatrix: { execute: (input: any) => Promise<any> }
 * }} deps
 */
export function createMatrixCliAdapter({ generateMatrix }) {
    if (!generateMatrix || typeof generateMatrix.execute !== 'function') {
        throw new Error('createMatrixCliAdapter requires generateMatrix.execute');
    }

    /**
     * Execute matrix CLI flow from already-parsed args or raw argv.
     * @param {ReturnType<typeof parseMatrixCliArgs> | readonly string[]} argsOrArgv
     */
    async function run(argsOrArgv) {
        const parsed = Array.isArray(argsOrArgv) ? parseMatrixCliArgs(argsOrArgv) : argsOrArgv;
        return generateMatrix.execute({
            contrast: parsed.contrast,
            specVersion: parsed.specVersion,
            allowContrastWarnings: parsed.allowContrastWarnings
        });
    }

    return Object.freeze({ run });
}
