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
