import { argbFromHex, DEFAULT_TOKEN_CATALOG, DomainValidationError, InvalidTokenError, resolveVscodeMapping, VSCODE_TOKEN_BASE } from '@md3-theme/domain';

const workbenchRoles = new Set(
    ['light', 'dark'].flatMap((appearance) => Object.values(resolveVscodeMapping(appearance, 'default', 'TonalSpot').colors)
        .flatMap((value) => typeof value === 'string' ? [value] : 'role' in value ? [value.role] : []))
);

// Standard Material roles that can also appear in full scheme exports.
const knownRoles = new Set([
    ...workbenchRoles, ...Object.values(VSCODE_TOKEN_BASE),
    'background', 'onBackground', 'shadow', 'scrim', 'surfaceTint', 'surfaceDim', 'surfaceVariant', 'surfaceBright',
    'inverseOnSurface', 'inversePrimary', 'inverseSurface', 'errorContainer', 'onErrorContainer',
    'neutralPaletteKeyColor', 'neutralVariantPaletteKeyColor', 'errorPaletteKeyColor', 'errorDim',
    ...['primary', 'secondary', 'tertiary'].flatMap((role) => {
        const cap = role[0].toUpperCase() + role.slice(1);
        return [role + 'Container', role + 'Dim', role + 'Fixed', role + 'FixedDim', role + 'PaletteKeyColor',
            'on' + cap, 'on' + cap + 'Container', 'on' + cap + 'Fixed', 'on' + cap + 'FixedVariant'];
    })
]);

/** @param {string} role A canonical camelCase MD3 role. @returns {boolean} */
export function isKnownAppearanceRole(role) {
    return knownRoles.has(role);
}

const requiredRoles = new Set([...workbenchRoles].filter((role) => role !== 'surfaceBright'));

/** @param {(role: string) => boolean} hasRole @param {boolean} light @returns {string[]} */
export function missingAppearanceRoles(hasRole, light) {
    const expected = light ? [...requiredRoles, 'surfaceBright'] : [...requiredRoles];
    return expected.filter((role) => !hasRole(role));
}

/**
 * Convert a snake_case or kebab-case role key to camelCase while preserving
 * keys that are already camelCase.
 * @param {string} key
 * @returns {string}
 */
export function toCamelRole(key) {
    if (typeof key !== 'string' || key.length === 0) {
        throw new DomainValidationError('Role key must be a non-empty string');
    }
    return key.replace(/[-_]+([a-zA-Z0-9])/g, (_, ch) => ch.toUpperCase());
}

/**
 * Parse a JSON string or return an already-parsed plain object.
 * Throws DomainValidationError on malformed JSON or non-object values.
 * @param {unknown} rawContent
 * @param {string} importerId
 * @returns {Record<string, unknown>}
 */
export function parseJsonObject(rawContent, importerId) {
    let parsed = rawContent;
    if (typeof rawContent === 'string') {
        try {
            parsed = JSON.parse(rawContent);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            throw new DomainValidationError(`${importerId}: invalid JSON input (${message})`);
        }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new DomainValidationError(`${importerId}: expected a JSON object`);
    }
    return /** @type {Record<string, unknown>} */ (parsed);
}

/**
 * Safely try to parse a JSON string or plain object without throwing.
 * @param {unknown} rawContent
 * @returns {Record<string, unknown> | null}
 */
export function tryParseJsonObject(rawContent) {
    if (typeof rawContent === 'string') {
        const trimmed = rawContent.trim();
        if (!trimmed.startsWith('{')) return null;
        try {
            const parsed = JSON.parse(trimmed);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
            return /** @type {Record<string, unknown>} */ (parsed);
        } catch {
            return null;
        }
    }
    if (!rawContent || typeof rawContent !== 'object' || Array.isArray(rawContent)) {
        return null;
    }
    return /** @type {Record<string, unknown>} */ (rawContent);
}

/**
 * Parse a color string (`#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb(r, g, b)`, or
 * `rgba(r, g, b, a)`) into an unsigned 32-bit ARGB integer.
 * @param {string} rawValue
 * @returns {number}
 */
export function parseColorToArgb(rawValue) {
    const trimmed = rawValue.trim();
    if (trimmed.startsWith('#')) {
        return argbFromHex(trimmed);
    }
    const rgbMatch = /^(rgb|rgba)\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)(?:\s*,\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+)%?))?\s*\)$/i.exec(trimmed);
    if (!rgbMatch) {
        return argbFromHex(trimmed);
    }
    if ((rgbMatch[1].toLowerCase() === 'rgba') !== (rgbMatch[5] !== undefined)) {
        throw new InvalidTokenError('Invalid channel count in ' + rawValue);
    }
    const channels = [Number(rgbMatch[2]), Number(rgbMatch[3]), Number(rgbMatch[4])];
    if (channels.some((c) => !Number.isFinite(c) || c < 0 || c > 255)) {
        throw new DomainValidationError(`Invalid rgb/rgba channel in '${rawValue}' (expected 0-255)`);
    }
    const [r, g, b] = channels.map((c) => Math.round(c));
    let a = 255;
    if (rgbMatch[5] !== undefined) {
        const rawAlpha = rgbMatch[5];
        const parsedAlpha = rawAlpha.endsWith('%')
            ? Number(rawAlpha.slice(0, -1)) / 100
            : Number(rawAlpha);
        if (!Number.isFinite(parsedAlpha) || parsedAlpha < 0 || parsedAlpha > 1) {
            throw new DomainValidationError(`Invalid rgba alpha in '${rawValue}' (expected 0-1)`);
        }
        a = Math.round(parsedAlpha * 255);
    }
    return ((a & 0xff) << 24) | ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff);
}

/**
 * Normalize a raw role->color map into validated ARGB integers, fail-fast on
 * missing or unknown roles. Scheme roles are opaque colors.
 *
 * @param {Record<string, string>} rawRoles
 * @param {string} contextLabel
 * @param {boolean} [light]
 * @returns {Record<string, number>}
 */
export function normalizeAppearanceRoles(rawRoles, contextLabel, light = false) {
    if (!rawRoles || typeof rawRoles !== 'object' || Array.isArray(rawRoles)) {
        throw new DomainValidationError(`${contextLabel}: appearance must be a non-null role map`);
    }

    /** @type {Record<string, number>} */
    const resolved = {};
    for (const [rawKey, rawValue] of Object.entries(rawRoles)) {
        const role = toCamelRole(rawKey);
        if (typeof rawValue !== 'string') {
            throw new DomainValidationError(`${contextLabel}.${role}: expected color string, got ${typeof rawValue}`);
        }
        if (!isKnownAppearanceRole(role)) throw new InvalidTokenError(contextLabel + ': unknown MD3 role ' + role);
        if (Object.hasOwn(resolved, role)) throw new InvalidTokenError(contextLabel + ': duplicate MD3 role ' + role);
        const argb = parseColorToArgb(rawValue);
        if (argb >>> 24 !== 255) throw new InvalidTokenError(contextLabel + '.' + role + ' requires an opaque color');
        resolved[role] = argb;
    }
    const missing = missingAppearanceRoles((role) => Object.hasOwn(resolved, role), light);
    if (missing.length) throw new DomainValidationError(contextLabel + ': missing required core MD3 roles: ' + missing.join(', '));
    return resolved;
}

/**
 * Validate optional tokenPatches shape.
 * @param {unknown} rawPatches
 * @param {string} importerId
 * @returns {import('@md3-theme/application').ThemeTokenPatches | undefined}
 */
export function validateTokenPatches(rawPatches, importerId) {
    if (rawPatches === undefined) return undefined;
    if (!rawPatches || typeof rawPatches !== 'object' || Array.isArray(rawPatches)) {
        throw new DomainValidationError(`${importerId}: tokenPatches must be an object`);
    }
    const patches = /** @type {Record<string, unknown>} */ (rawPatches);
    const validators = {
        colors: DEFAULT_TOKEN_CATALOG.isColorKey,
        tokenColors: DEFAULT_TOKEN_CATALOG.isTokenRule,
        semanticColors: DEFAULT_TOKEN_CATALOG.isSemanticKey
    };
    for (const key of Object.keys(patches)) {
        if (!Object.hasOwn(validators, key)) {
            throw new DomainValidationError(`${importerId}: unknown tokenPatches section '${key}'`);
        }
        const section = patches[key];
        if (!section || typeof section !== 'object' || Array.isArray(section)) {
            throw new DomainValidationError(`${importerId}: tokenPatches.${key} must be an object`);
        }
        for (const [token, value] of Object.entries(section)) {
            if (!validators[key](token)) throw new InvalidTokenError(importerId + ': unknown token ' + token);
            if (key !== 'colors' && (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))) {
                throw new InvalidTokenError(importerId + ': expected opaque #RRGGBB for ' + token);
            }
        }
    }
    return /** @type {import('@md3-theme/application').ThemeTokenPatches} */ (patches);
}

/**
 * Resolve theme name from options or parsed payload.
 * @param {Record<string, unknown> | undefined} options
 * @param {unknown} candidateName
 * @param {string} fallback
 * @param {string} importerId
 * @returns {string}
 */
export function resolveThemeName(options, candidateName, fallback, importerId) {
    const raw = options?.name ?? candidateName ?? fallback;
    if (typeof raw !== 'string' || raw.trim().length === 0) {
        throw new DomainValidationError(`${importerId}: theme name must be a non-empty string`);
    }
    return raw.trim();
}
