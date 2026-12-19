import { parseMatrixCliArgs } from './parse-matrix-cli-args.js';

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
