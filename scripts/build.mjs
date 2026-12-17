import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(HERE);
const DIST_DIR = join(ROOT, 'dist');

const ESM_BANNER = {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);"
};

function parseTarget(argv) {
    let target = 'all';
    for (const arg of argv) {
        if (arg.startsWith('--target=')) {
            target = arg.slice('--target='.length);
        } else {
            throw new Error(`unknown argument '${arg}' (expected --target=extension|cli|all)`);
        }
    }
    if (target !== 'all' && target !== 'extension' && target !== 'cli') {
        throw new Error(`unknown target '${target}' (expected extension|cli|all)`);
    }
    return target;
}

async function buildExtension() {
    await build({
        entryPoints: [join(ROOT, 'packages/host-vscode/src/extension.js')],
        outfile: join(DIST_DIR, 'extension.cjs'),
        bundle: true,
        platform: 'node',
        format: 'cjs',
        external: ['vscode'],
        sourcemap: false,
        logLevel: 'info'
    });
}

async function buildCli() {
    await Promise.all([
        build({
            entryPoints: [join(ROOT, 'packages/host-cli/src/generate-single.mjs')],
            outfile: join(DIST_DIR, 'cli-single.mjs'),
            bundle: true,
            platform: 'node',
            format: 'esm',
            banner: ESM_BANNER,
            sourcemap: false,
            logLevel: 'info'
        }),
        build({
            entryPoints: [join(ROOT, 'packages/host-cli/src/generate-matrix.mjs')],
            outfile: join(DIST_DIR, 'cli-matrix.mjs'),
            bundle: true,
            platform: 'node',
            format: 'esm',
            banner: ESM_BANNER,
            sourcemap: false,
            logLevel: 'info'
        })
    ]);
}

async function main() {
    const target = parseTarget(process.argv.slice(2));
    await mkdir(DIST_DIR, { recursive: true });

    if (target === 'all' || target === 'extension') {
        await buildExtension();
    }
    if (target === 'all' || target === 'cli') {
        await buildCli();
    }
}

main().catch((error) => {
    console.error(`build failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
});
