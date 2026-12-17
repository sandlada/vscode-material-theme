import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
    createGenerateThemeUseCase,
    createImportThemeUseCase
} from '@md3-theme/application';
import {
    createMcuPaletteBank,
    createMcuSchemeGenerator
} from '@md3-theme/adapter-outbound-mcu';
import { createDefaultImporters } from '@md3-theme/adapter-outbound-importers';
import { createFsThemeSink } from '@md3-theme/adapter-outbound-fs';
import {
    createSingleCliAdapter,
    parseSingleCliArgs
} from '@md3-theme/adapter-inbound-cli';

async function main(argv) {
    const parsed = parseSingleCliArgs(argv);
    const outDir = resolve(process.cwd(), parsed.outDir);

    const schemeGenerator = createMcuSchemeGenerator();
    const paletteBank = createMcuPaletteBank();
    const importers = createDefaultImporters();
    const themeSink = createFsThemeSink({ outDir });

    const generateTheme = createGenerateThemeUseCase({
        schemeGenerator,
        paletteBank,
        themeSink
    });
    const importTheme = createImportThemeUseCase({
        importers,
        paletteBank,
        themeSink
    });

    const cli = createSingleCliAdapter({
        generateTheme,
        importTheme,
        readTextFile: (filePath) => readFile(resolve(process.cwd(), filePath), 'utf8')
    });

    const result = await cli.run(parsed);
    for (const theme of result.themes) {
        console.log(`wrote ${join(outDir, theme.fileName)} (${theme.themeName})`);
    }
    if (result.warnings && result.warnings.length > 0) {
        for (const warning of result.warnings) {
            console.warn(`warning: ${warning}`);
        }
    }
}

main(process.argv.slice(2)).catch((error) => {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
});
