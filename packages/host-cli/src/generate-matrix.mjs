import { mkdir, readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createGenerateMatrixUseCase } from '@md3-theme/application';
import {
    createMcuPaletteBank,
    createMcuSchemeGenerator
} from '@md3-theme/adapter-outbound-mcu';
import { createFsThemeSink } from '@md3-theme/adapter-outbound-fs';
import {
    createMatrixCliAdapter,
    parseMatrixCliArgs
} from '@md3-theme/adapter-inbound-cli';

async function main(argv) {
    const parsed = parseMatrixCliArgs(argv);
    const outDir = resolve(process.cwd(), parsed.outDir);
    const manifestPath = resolve(process.cwd(), 'package.json');

    await mkdir(outDir, { recursive: true });
    for (const entry of await readdir(outDir)) {
        if (entry.startsWith('md3-') && entry.endsWith('-color-theme.json')) {
            await rm(join(outDir, entry));
        }
    }

    const schemeGenerator = createMcuSchemeGenerator();
    const paletteBank = createMcuPaletteBank();
    const themeSink = createFsThemeSink({ outDir, manifestPath });

    const generateMatrix = createGenerateMatrixUseCase({
        schemeGenerator,
        paletteBank,
        themeSink
    });

    const cli = createMatrixCliAdapter({ generateMatrix });
    const result = await cli.run(parsed);

    console.log(
        `wrote ${result.totalThemes} themes (${result.totalCombos} combos) to ${outDir} and updated ${manifestPath}`
    );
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
