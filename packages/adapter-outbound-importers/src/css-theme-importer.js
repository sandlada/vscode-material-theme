import { convert, resolve } from '@asamuzakjp/css-color';
import postcss from 'postcss';
import valueParser from 'postcss-value-parser';
import { DomainValidationError, InvalidTokenError } from '@md3-theme/domain';
import { isKnownAppearanceRole, missingAppearanceRoles, normalizeAppearanceRoles, resolveThemeName, toCamelRole } from './normalize/index.js';

const IMPORTER_ID = 'css-theme';
const ROLE_PREFIX = '--md-sys-color-';
const MODE_SELECTOR = /^(?::root)?(?:\.(light|dark|dark-oled|amoled)|\[data-theme\s*=\s*(['"]?)(light|dark|dark-oled|amoled)\2\])$/;
const MODE_QUERY = /^\(\s*prefers-color-scheme\s*:\s*(light|dark)\s*\)$/i;
const APPEARANCES = /** @type {const} */ (['light', 'dark', 'dark-oled']);
const MAX_EXPRESSION_LENGTH = 64 * 1024;
const MAX_TOTAL_EXPANSION = 1024 * 1024;
const MAX_NESTING = 128;

/** @typedef {typeof APPEARANCES[number]} Appearance */
/** @typedef {import('postcss').Declaration} Declaration */
/** @typedef {Map<string, Declaration>} Declarations */
/** @typedef {import('postcss-value-parser').Node} ValueNode */

/** @param {Declaration} declaration @param {string} appearance @param {string} message */
function invalidDeclaration(declaration, appearance, message) {
    const start = declaration.source?.start;
    const location = start ? ` at ${start.line}:${start.column}` : '';
    return new InvalidTokenError(`${IMPORTER_ID}.${appearance} ${declaration.prop}${location}: ${message}`);
}

/** @param {Declaration} declaration @param {string} appearance @returns {string | undefined} */
function roleFor(declaration, appearance) {
    const prop = declaration.prop;
    const prefixed = prop.startsWith(ROLE_PREFIX);
    const key = prop.slice(prefixed ? ROLE_PREFIX.length : 2);
    if (key && isKnownAppearanceRole(toCamelRole(key))) return toCamelRole(key);
    if (prefixed) throw invalidDeclaration(declaration, appearance, 'unknown MD3 role');
    return undefined;
}

/** @param {Declarations} declarations @param {string} appearance @returns {Declarations} */
function collectRoles(declarations, appearance) {
    /** @type {Declarations} */
    const roles = new Map();
    for (const declaration of declarations.values()) {
        const role = roleFor(declaration, appearance);
        if (role === undefined) continue;
        if (roles.has(role)) throw invalidDeclaration(declaration, appearance, `duplicate MD3 role '${role}'`);
        roles.set(role, declaration);
    }
    return roles;
}

/** @param {unknown} input */
function readStylesheet(input) {
    if (typeof input !== 'string') throw new DomainValidationError(`${IMPORTER_ID}: expected CSS text`);
    let stylesheet;
    try {
        stylesheet = postcss.parse(input);
    } catch (error) {
        throw new DomainValidationError(`${IMPORTER_ID}: ${error.message}`);
    }

    /** @type {Record<'base' | Appearance, Declarations>} */
    const scopes = { base: new Map(), light: new Map(), dark: new Map(), 'dark-oled': new Map() };
    stylesheet.walkRules((rule) => {
        const selector = rule.selector.trim();
        const match = MODE_SELECTOR.exec(selector);
        const mode = match?.[1] ?? match?.[3];
        const parent = rule.parent;
        /** @type {'base' | Appearance | undefined} */
        let scope;
        if (parent?.type === 'root') {
            if (selector === ':root') scope = 'base';
            else if (mode) scope = mode === 'amoled' ? 'dark-oled' : /** @type {Appearance} */ (mode);
        } else if (selector === ':root' && parent?.type === 'atrule' &&
            parent.parent?.type === 'root' && parent.name.toLowerCase() === 'media') {
            const matched = MODE_QUERY.exec(parent.params.trim());
            if (matched) scope = matched[1].toLowerCase() === 'light' ? 'light' : 'dark';
        }
        if (!scope) return;
        for (const child of rule.nodes) {
            if (child.type !== 'decl' || !child.prop.startsWith('--')) continue;
            const declarations = scopes[scope];
            if (declarations.has(child.prop)) throw invalidDeclaration(child, scope, 'duplicate custom property');
            declarations.set(child.prop, child);
        }
    });
    const roles = {
        base: collectRoles(scopes.base, 'base'),
        light: collectRoles(scopes.light, 'light'),
        dark: collectRoles(scopes.dark, 'dark'),
        'dark-oled': collectRoles(scopes['dark-oled'], 'dark-oled')
    };
    if (!Object.values(roles).some((group) => group.size)) {
        throw new DomainValidationError(`${IMPORTER_ID}: no MD3 roles found in supported CSS selectors`);
    }
    return { scopes, roles, budget: { remaining: MAX_TOTAL_EXPANSION } };
}

/** @param {ValueNode[]} nodes @returns {ValueNode[][]} */
function splitArguments(nodes) {
    /** @type {ValueNode[][]} */
    const args = [[]];
    for (const node of nodes) {
        if (node.type === 'div' && node.value === ',') args.push([]);
        else args.at(-1).push(node);
    }
    return args;
}

/** @param {ValueNode[]} input @returns {boolean} */
function hasOpaqueAlpha(input) {
    const nodes = input.filter((node) => node.type !== 'space' && node.type !== 'comment');
    if (nodes.length !== 1) return false;
    const [color] = nodes;
    if (color.type === 'word') {
        if (/^#[0-9a-f]{4}$/i.test(color.value)) return color.value.toLowerCase().endsWith('f');
        if (/^#[0-9a-f]{8}$/i.test(color.value)) return color.value.toLowerCase().endsWith('ff');
        return !/^(transparent|currentcolor)$/i.test(color.value);
    }
    if (color.type !== 'function') return false;
    if (color.value === 'color-mix') {
        const [, ...operands] = splitArguments(color.nodes);
        if (operands.length !== 2) return false;
        const stops = operands.map((operand) => {
            const parts = operand.filter((node) => node.type !== 'space' && node.type !== 'comment');
            const weightIndex = parts.findIndex((node) => node.type === 'word' && node.value.endsWith('%'));
            const [weight] = weightIndex === -1 ? [] : parts.splice(weightIndex, 1);
            return { percentage: weight ? parseFloat(weight.value) : undefined, parts };
        });
        const first = stops[0].percentage ?? 100 - (stops[1].percentage ?? 50);
        const second = stops[1].percentage ?? 100 - (stops[0].percentage ?? 50);
        return Number.isFinite(first + second) && first + second >= 100 &&
            (first === 0 || hasOpaqueAlpha(stops[0].parts)) &&
            (second === 0 || hasOpaqueAlpha(stops[1].parts));
    }
    const slash = color.nodes.findIndex((node) => node.type === 'div' && node.value === '/');
    const alpha = slash < 0 ? splitArguments(color.nodes)[3] : color.nodes.slice(slash + 1);
    if (alpha === undefined) return true;
    const value = valueParser.stringify(alpha).trim();
    return /^[-+]?(?:\d*\.\d+|\d+)(?:e[-+]?\d+)?%?$/i.test(value) &&
        parseFloat(value) >= (value.endsWith('%') ? 100 : 1);
}

/** @param {ValueNode[]} nodes @returns {{ name: string, comma: number } | undefined} */
function variableArgument(nodes) {
    const comma = nodes.findIndex((item) => item.type === 'div' && item.value === ',');
    const args = comma < 0 ? nodes : nodes.slice(0, comma);
    const tokens = args.filter((item) => item.type !== 'comment' && item.type !== 'space');
    if (tokens.length !== 1 || tokens[0].type !== 'word' || !/^--[\w-]+$/.test(tokens[0].value)) return;
    return { name: tokens[0].value, comma };
}

/** @typedef {{ value: string, height: number }} ResolvedValue */

/** @param {ReturnType<typeof readStylesheet>} css @param {Appearance} appearance */
function createValueResolver({ scopes, budget }, appearance) {
    let hasLightDark = false;
    let usesModeVariable = false;
    /** @type {InvalidTokenError | undefined} */
    let missingReference;
    /** @type {Map<Declaration, ResolvedValue>} */
    const cache = new Map();
    /** @type {Map<Declaration, ValueNode[]>} */
    const parsed = new Map();

    /**
     * Visit every reachable var() edge, including unused fallbacks, without
     * expanding values or counting those edges as active mode overrides.
     * @param {Declaration} root
     * @returns {void}
     */
    function checkCycles(root) {
        if (parsed.has(root)) return;
        const visiting = new Set();
        const stack = [{ declaration: root, leaving: false }];
        while (stack.length) {
            const { declaration, leaving } = stack.pop();
            if (leaving) {
                visiting.delete(declaration);
                continue;
            }
            if (visiting.has(declaration)) throw invalidDeclaration(declaration, appearance, 'cyclic var() reference');
            if (parsed.has(declaration)) continue;
            visiting.add(declaration);
            stack.push({ declaration, leaving: true });
            const nodes = valueParser(declaration.value).nodes;
            parsed.set(declaration, nodes);
            const pending = [nodes];
            while (pending.length) {
                for (const node of pending.pop()) {
                    if (node.type !== 'function') continue;
                    pending.push(node.nodes);
                    if (node.value.toLowerCase() !== 'var') continue;
                    const argument = variableArgument(node.nodes);
                    if (!argument) continue;
                    const reference = scopes[appearance].get(argument.name) ?? scopes.base.get(argument.name);
                    if (reference) stack.push({ declaration: reference, leaving: false });
                }
            }
        }
    }

    /** @param {Declaration} declaration @param {number} depth @returns {ResolvedValue} */
    function resolveValue(declaration, depth) {
        const cached = cache.get(declaration);
        if (cached) {
            if (depth + cached.height >= MAX_NESTING) {
                throw invalidDeclaration(declaration, appearance, 'CSS value nesting is too deep');
            }
            return cached;
        }
        if (declaration.important) throw invalidDeclaration(declaration, appearance, '!important is unsupported');
        const resolved = resolveNodes(parsed.get(declaration), declaration, depth);
        cache.set(declaration, resolved);
        return resolved;
    }

    /** @param {ValueNode[]} nodes @param {Declaration} owner @param {number} depth @returns {ResolvedValue} */
    function resolveNodes(nodes, owner, depth) {
        if (depth >= MAX_NESTING) throw invalidDeclaration(owner, appearance, 'CSS value nesting is too deep');
        let height = 0;
        /** @param {ResolvedValue} child @returns {string} */
        function include(child) {
            height = Math.max(height, child.height + 1);
            return child.value;
        }
        /** @param {ValueNode[]} children */
        const nested = (children) => include(resolveNodes(children, owner, depth + 1));
        /** @param {ValueNode} node @returns {string} */
        function expand(node) {
            if (node.type === 'comment') return ' ';
            if ('unclosed' in node && node.unclosed) throw invalidDeclaration(owner, appearance, 'unclosed CSS value');
            if (node.type !== 'function') return valueParser.stringify(node);
            const fn = node.value.toLowerCase();
            if (fn === 'var') {
                const argument = variableArgument(node.nodes);
                if (!argument) throw invalidDeclaration(owner, appearance, 'invalid var() name');
                const { name, comma } = argument;
                const scoped = scopes[appearance].get(name);
                if (scoped) usesModeVariable = true;
                const reference = scoped ?? scopes.base.get(name);
                if (reference) return include(resolveValue(reference, depth + 1));
                if (comma >= 0) return nested(node.nodes.slice(comma + 1));
                // A missing helper can rule out an implicit mode. Explicit modes must fail.
                missingReference ??= invalidDeclaration(owner, appearance, `undefined CSS variable '${name}'`);
                return '';
            }
            if (fn === 'light-dark') {
                const branches = splitArguments(node.nodes);
                if (branches.length !== 2 || branches.some((branch) => !branch.some((item) =>
                    item.type !== 'space' && item.type !== 'comment'))) {
                    throw invalidDeclaration(owner, appearance, 'light-dark() requires two colors');
                }
                hasLightDark = true;
                return nested(branches[appearance === 'light' ? 0 : 1]).trim();
            }
            return `${fn}(${nested(node.nodes)})`;
        }
        let result = '';
        for (const node of nodes) {
            const part = expand(node);
            // Charge cached references on every use, before concatenating their contents.
            if (result.length + part.length > MAX_EXPRESSION_LENGTH) {
                throw new DomainValidationError(`${IMPORTER_ID}.${appearance} ${owner.prop}: expression expansion limit exceeded`);
            }
            budget.remaining -= part.length;
            if (budget.remaining < 0) {
                throw new DomainValidationError(`${IMPORTER_ID}.${appearance} ${owner.prop}: total expansion limit exceeded`);
            }
            result += part;
        }
        return { value: result, height };
    }

    return {
        /** @param {Declaration} declaration @returns {string} */
        resolveDeclaration(declaration) {
            checkCycles(declaration);
            return resolveValue(declaration, 0).value;
        },
        get hasLightDark() { return hasLightDark; },
        get usesModeVariable() { return usesModeVariable; },
        get missingReference() { return missingReference; }
    };
}

/** @param {ReturnType<typeof readStylesheet>} css */
function inspectStylesheet(css) {
    const { scopes, roles } = css;
    const candidates = APPEARANCES.map((mode) => {
        const declarations = new Map([...roles.base, ...roles[mode]]);
        const resolver = createValueResolver(css, mode);
        if (mode !== 'dark-oled' || scopes[mode].size) {
            for (const declaration of declarations.values()) resolver.resolveDeclaration(declaration);
        }
        const explicit = roles[mode].size > 0 || resolver.usesModeVariable;
        const complete = !resolver.missingReference &&
            missingAppearanceRoles((role) => declarations.has(role), mode === 'light').length === 0;
        return { mode, declarations, resolver, explicit, complete };
    });
    // A reached light-dark() branch is declared even if its value failed to resolve.
    const standard = candidates.filter(({ mode }) => mode !== 'dark-oled');
    const declared = standard.some(({ explicit, resolver }) => explicit || resolver.hasLightDark);
    const hasOled = candidates.some(({ mode, explicit }) => mode === 'dark-oled' && explicit);
    const unlabelled = !declared && !hasOled;
    const needsAppearance = unlabelled || (!declared && standard.some(({ complete }) => complete));
    // An OLED overlay leaves the base unlabelled. Offer each complete base mode
    // alongside OLED, while a standalone OLED palette needs no prompt.
    const available = unlabelled ? candidates : candidates.filter(({ mode, explicit, complete, resolver }) =>
        explicit || (mode !== 'dark-oled' && (resolver.hasLightDark || complete)));
    for (const { resolver } of available) {
        if (resolver.missingReference) throw resolver.missingReference;
    }
    return { available, needsAppearance };
}

/** @param {ReturnType<typeof inspectStylesheet>['available'][number]} candidate */
function readAppearance({ mode: appearance, declarations, resolver }) {
    /** @type {Record<string, string>} */
    const colors = Object.create(null);
    for (const [role, declaration] of declarations) {
        const value = resolver.resolveDeclaration(declaration).trim();
        if (resolver.missingReference) throw resolver.missingReference;
        let channels;
        try {
            // Resolve mixes before conversion for extension hosts without structuredClone.
            const computed = value.startsWith('color-mix(') ? resolve(value) : value;
            channels = computed ? convert.colorToRgb(computed) : [0, 0, 0, 0];
        } catch (error) {
            throw invalidDeclaration(declaration, appearance, error.message);
        }
        // The converter rounds alpha before serializing it. Check the source precision too.
        const [red, green, blue, alpha] = channels;
        if (alpha !== 1 || ![red, green, blue].every(Number.isFinite) || !hasOpaqueAlpha(valueParser(value).nodes)) {
            throw invalidDeclaration(declaration, appearance, 'expected a valid, opaque CSS color');
        }
        const rgb = [red, green, blue].map((channel) => Math.round(Math.max(0, Math.min(255, channel))));
        colors[role] = '#' + rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('');
    }
    return normalizeAppearanceRoles(colors, `${IMPORTER_ID}.${appearance}`, appearance === 'light');
}

/** @returns {import('@md3-theme/application').ThemeImporterPort} */
export function createCssThemeImporter() {
    return Object.freeze({
        id: IMPORTER_ID,
        supports: (input) => typeof input === 'string' &&
            /(?:^|[;}])\s*(?::root|\.(?:light|dark|dark-oled|amoled)|\[data-theme\b|@media\s*\(\s*prefers-color-scheme\b)/i
                .test(input.replace(/\/\*[\s\S]*?\*\//g, '')),
        inspect(input) {
            const { available, needsAppearance } = inspectStylesheet(readStylesheet(input));
            return { appearances: available.map(({ mode }) => mode), needsAppearance };
        },
        importTheme(input, options) {
            const css = readStylesheet(input);
            const { available, needsAppearance } = inspectStylesheet(css);
            const selected = options?.singleAppearance;
            const modes = needsAppearance ? available.filter(({ mode }) => mode === selected) : available;
            if (!modes.length) {
                throw new DomainValidationError(`${IMPORTER_ID}: choose light, dark, or dark-oled for the single palette`);
            }
            return {
                name: resolveThemeName(options, undefined, 'CSS MD3 Theme', IMPORTER_ID),
                appearances: Object.fromEntries(modes.map((candidate) => [candidate.mode, readAppearance(candidate)])),
                sourceMeta: { format: IMPORTER_ID }
            };
        }
    });
}
