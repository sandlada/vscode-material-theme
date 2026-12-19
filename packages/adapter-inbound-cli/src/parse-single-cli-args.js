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
        else if (flag === '--appearance') {
            if (raw.appearance !== undefined || !['light', 'dark', 'dark-oled'].includes(value)) {
                throw new Error('--appearance requires one of light, dark, or dark-oled');
            }
            raw.appearance = value;
        }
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
    const cssImport = raw.importerId === undefined && /\.css$/i.test(raw.importPath ?? '');
    if (raw.appearance !== undefined && (!cssImport || raw.oled)) {
        throw new Error('--appearance requires --import with a CSS file and cannot be combined with --oled');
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
            importerId: cssImport ? 'css-theme' : raw.importerId,
            ...(raw.appearance !== undefined ? { appearance: raw.appearance } : {}),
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
