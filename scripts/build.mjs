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

const PROBE_ALIAS = {
    '@md3-theme/domain': join(ROOT, 'packages/domain/src/index.js'),
    '@md3-theme/adapter-outbound-mcu': join(ROOT, 'packages/adapter-outbound-mcu/src/index.js')
};

const TARGET_SPECS = {
    extension: [
        {
            entry: 'packages/host-vscode/src/extension.js',
            out: 'extension.cjs',
            format: 'cjs',
            external: ['vscode']
        }
    ],
    cli: [
        { entry: 'packages/host-cli/src/generate-single.mjs', out: 'cli-single.mjs', format: 'esm' },
        { entry: 'packages/host-cli/src/generate-matrix.mjs', out: 'cli-matrix.mjs', format: 'esm' }
    ],
    probe: [
        { entry: 'scripts/probe-semantic-palettes.mjs', out: 'probe-semantic.mjs', format: 'esm', alias: PROBE_ALIAS },
        { entry: 'scripts/probe-syntax-palettes.mjs', out: 'probe-syntax.mjs', format: 'esm', alias: PROBE_ALIAS }
    ]
};

function parseTarget(argv) {
    let target = 'all';
    for (const arg of argv) {
        if (arg.startsWith('--target=')) {
            target = arg.slice('--target='.length);
        } else {
            throw new Error(`unknown argument '${arg}' (expected --target=extension|cli|probe|all)`);
        }
    }
    if (target !== 'all' && !(target in TARGET_SPECS)) {
        throw new Error(`unknown target '${target}' (expected extension|cli|probe|all)`);
    }
    return target;
}

async function bundleSpec(spec) {
    await build({
        entryPoints: [join(ROOT, spec.entry)],
        outfile: join(DIST_DIR, spec.out),
        bundle: true,
        platform: 'node',
        format: spec.format,
        ...(spec.format === 'esm' ? { banner: ESM_BANNER } : {}),
        ...(spec.external ? { external: spec.external } : {}),
        ...(spec.alias ? { alias: spec.alias } : {}),
        sourcemap: false,
        logLevel: 'info'
    });
}

async function main() {
    const target = parseTarget(process.argv.slice(2));
    await mkdir(DIST_DIR, { recursive: true });
    const specs = target === 'all'
        ? Object.values(TARGET_SPECS).flat()
        : TARGET_SPECS[target];
    await Promise.all(specs.map(bundleSpec));
}

main().catch((error) => {
    console.error(`build failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
});
