import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const PACKAGES_DIR = path.join(ROOT_DIR, 'packages');

const DEP_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
const WORKSPACE_PREFIX = '@md3-theme/';

/**
 * List all workspace package directories under `packages/`.
 * @returns {string[]}
 */
function listPackageDirs() {
    if (!fs.existsSync(PACKAGES_DIR)) {
        return [];
    }
    return fs
        .readdirSync(PACKAGES_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();
}

/**
 * Read and parse a package's `package.json`.
 * @param {string} pkgDirName
 * @returns {{ dirName: string, dirPath: string, manifest: Record<string, any> }}
 */
function readPackageManifest(pkgDirName) {
    const dirPath = path.join(PACKAGES_DIR, pkgDirName);
    const pkgJsonPath = path.join(dirPath, 'package.json');
    const raw = fs.readFileSync(pkgJsonPath, 'utf8');
    return {
        dirName: pkgDirName,
        dirPath,
        manifest: JSON.parse(raw),
    };
}

/**
 * Collect all declared dependency names across all dependency fields.
 * @param {Record<string, any>} manifest
 * @returns {string[]}
 */
function collectAllDeps(manifest) {
    const deps = new Set();
    for (const field of DEP_FIELDS) {
        const block = manifest[field];
        if (block && typeof block === 'object') {
            for (const name of Object.keys(block)) {
                deps.add(name);
            }
        }
    }
    return [...deps].sort();
}

/**
 * Recursively list `.js` and `.mjs` files under a directory.
 * @param {string} dirPath
 * @returns {string[]}
 */
function listSourceFiles(dirPath) {
    if (!fs.existsSync(dirPath)) {
        return [];
    }
    const results = [];
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
        const fullPath = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
            results.push(...listSourceFiles(fullPath));
        } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.mjs'))) {
            results.push(fullPath);
        }
    }
    return results.sort();
}

/**
 * Strip single-line and multi-line comments before static specifier/export scanning.
 * @param {string} source
 * @returns {string}
 */
function stripComments(source) {
    return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
}

/**
 * Extract static and dynamic module specifiers from JS source code.
 * @param {string} source
 * @returns {string[]}
 */
function extractModuleSpecifiers(source) {
    const cleaned = stripComments(source);
    const specifiers = new Set();
    const patterns = [
        /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g,
        /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
        /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    ];
    for (const regex of patterns) {
        let match;
        while ((match = regex.exec(cleaned)) !== null) {
            specifiers.add(match[1]);
        }
    }
    return [...specifiers];
}

/**
 * Extract top-level exported symbol names from a JS module.
 * @param {string} source
 * @returns {string[]}
 */
function extractExportedSymbols(source) {
    const cleaned = stripComments(source);
    const exports = new Set();
    for (const match of cleaned.matchAll(/^export\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z0-9_$]+)/gm)) {
        exports.add(match[1]);
    }
    for (const match of cleaned.matchAll(/^export\s*\{([^}]+)\}/gm)) {
        for (const part of match[1].split(',')) {
            const trimmed = part.trim();
            if (!trimmed) continue;
            const name = trimmed.split(/\s+as\s+/i).pop()?.trim();
            if (name) exports.add(name);
        }
    }
    return [...exports];
}

describe('Hexagonal architecture layer boundaries', () => {
    const packageDirs = listPackageDirs();
    const packages = packageDirs.map(readPackageManifest);

    it('discovers workspace packages under packages/', () => {
        expect(packages.length).toBeGreaterThanOrEqual(2);
        expect(packageDirs).toContain('domain');
        expect(packageDirs).toContain('application');
    });

    it('enforces exact allowed workspace and external dependencies in packages/*/package.json', () => {
        const hostPackageNames = new Set(
            packages
                .filter((p) => p.dirName.startsWith('host-'))
                .map((p) => p.manifest.name)
        );

        for (const { dirName, manifest } of packages) {
            const allDeps = collectAllDeps(manifest);
            const workspaceDeps = allDeps.filter((d) => d.startsWith(WORKSPACE_PREFIX));
            const externalDeps = allDeps.filter((d) => !d.startsWith(WORKSPACE_PREFIX));

            for (const dep of workspaceDeps) {
                expect(
                    hostPackageNames.has(dep),
                    `${dirName} must never depend on host package ${dep}`
                ).toBe(false);
            }

            if (dirName === 'domain') {
                expect(workspaceDeps, 'domain must have 0 workspace dependencies').toEqual([]);
                expect(externalDeps, 'domain must have 0 external dependencies').toEqual([]);
            } else if (dirName === 'application') {
                expect(workspaceDeps, 'application may only depend on @md3-theme/domain').toEqual([
                    '@md3-theme/domain',
                ]);
                expect(externalDeps, 'application must have 0 external dependencies').toEqual([]);
            } else if (dirName.startsWith('adapter-inbound-')) {
                expect(
                    workspaceDeps,
                    `${dirName} may only depend on @md3-theme/application`
                ).toEqual(['@md3-theme/application']);
            } else if (dirName.startsWith('adapter-outbound-')) {
                for (const dep of workspaceDeps) {
                    expect(
                        ['@md3-theme/application', '@md3-theme/domain'].includes(dep),
                        `${dirName} has forbidden workspace dependency: ${dep}`
                    ).toBe(true);
                }
            } else if (dirName.startsWith('host-')) {
                // Composition root may wire application and adapters, but never another host.
                for (const dep of workspaceDeps) {
                    expect(hostPackageNames.has(dep)).toBe(false);
                }
            } else {
                throw new Error(`Unclassified package directory: packages/${dirName}`);
            }
        }
    });

    it('validates workspace imports and forbids relative path escapes in packages/*/src/**/*.{js,mjs}', () => {
        for (const { dirName, dirPath, manifest } of packages) {
            const allowed = new Set(collectAllDeps(manifest));
            const srcDir = path.join(dirPath, 'src');
            const files = listSourceFiles(srcDir);
            expect(files.length, `packages/${dirName}/src must contain source files`).toBeGreaterThan(0);

            for (const filePath of files) {
                const content = fs.readFileSync(filePath, 'utf8');
                const specifiers = extractModuleSpecifiers(content);
                for (const spec of specifiers) {
                    if (spec.startsWith(WORKSPACE_PREFIX)) {
                        const packageName = spec.split('/').slice(0, 2).join('/');
                        expect(allowed.has(packageName), `${filePath} imports undeclared package '${spec}'`).toBe(true);
                    } else if (spec.startsWith('.')) {
                        const resolved = path.resolve(path.dirname(filePath), spec);
                        const rel = path.relative(dirPath, resolved);
                        const escapesPackage = rel.startsWith('..') || path.isAbsolute(rel);
                        expect(
                            escapesPackage,
                            `${path.relative(ROOT_DIR, filePath)} escapes package via '${spec}'`
                        ).toBe(false);
                    }
                }
            }
        }
    });

    it('forbids node:fs, process.env, vscode, and mcu in domain and application', () => {
        const corePackages = packages.filter(
            (p) => p.dirName === 'domain' || p.dirName === 'application'
        );

        for (const { dirName, dirPath, manifest } of corePackages) {
            const allowedWorkspaceDeps = new Set(
                collectAllDeps(manifest).filter((d) => d.startsWith(WORKSPACE_PREFIX))
            );
            const files = listSourceFiles(path.join(dirPath, 'src'));

            for (const filePath of files) {
                const relFile = path.relative(ROOT_DIR, filePath);
                const content = fs.readFileSync(filePath, 'utf8');

                expect(
                    /\bprocess\.env\b/.test(content),
                    `${relFile} must not reference process.env`
                ).toBe(false);

                const specifiers = extractModuleSpecifiers(content);
                for (const spec of specifiers) {
                    if (spec.startsWith('.')) {
                        continue;
                    }
                    if (spec.startsWith(WORKSPACE_PREFIX)) {
                        expect(
                            allowedWorkspaceDeps.has(spec),
                            `${relFile} imports undeclared workspace package '${spec}'`
                        ).toBe(true);
                        continue;
                    }
                    // Forbid node:fs, vscode, mcu, or any non-allowed external import in core layers.
                    expect(
                        spec === 'node:fs' ||
                            spec === 'fs' ||
                            spec === 'vscode' ||
                            spec.includes('mcu') ||
                            spec.includes('material-color-utilities'),
                        `${relFile} in ${dirName} has forbidden import '${spec}'`
                    ).toBe(false);
                    throw new Error(
                        `${relFile} in ${dirName} has unexpected external/node import '${spec}'`
                    );
                }
            }
        }
    });

    it('forbids direct file writes in inbound adapters', () => {
        const inboundPackages = packages.filter((p) => p.dirName.startsWith('adapter-inbound-'));
        for (const { dirPath } of inboundPackages) {
            for (const filePath of listSourceFiles(path.join(dirPath, 'src'))) {
                const relFile = path.relative(ROOT_DIR, filePath);
                const content = stripComments(fs.readFileSync(filePath, 'utf8'));
                expect(
                    /\bworkspace\.fs\.writeFile\b/.test(content),
                    `${relFile} must delegate file writes to an application use case and outbound port`
                ).toBe(false);
            }
        }
    });

    it('enforces one public export per non-barrel source file', () => {
        for (const { dirPath } of packages) {
            for (const filePath of listSourceFiles(path.join(dirPath, 'src'))) {
                const baseName = path.basename(filePath);
                if (baseName === 'index.js' || baseName === 'extension.js') {
                    continue;
                }
                const relFile = path.relative(ROOT_DIR, filePath);
                const symbols = extractExportedSymbols(fs.readFileSync(filePath, 'utf8'));
                expect(
                    symbols.length,
                    `${relFile} must export at most 1 public object/function, got (${symbols.join(', ')})`
                ).toBeLessThanOrEqual(1);
            }
        }
    });

    it('keeps themes/ directory strictly in sync with package.json contributes.themes', () => {
        const themesDir = path.join(ROOT_DIR, 'themes');
        const manifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
        const diskFiles = fs
            .readdirSync(themesDir)
            .filter((name) => name.endsWith('-color-theme.json'))
            .sort();
        const manifestFiles = manifest.contributes.themes
            .map((entry) => entry.path.replace(/^\.\/themes\//, ''))
            .sort();
        expect(manifestFiles).toEqual(diskFiles);
    });
});
