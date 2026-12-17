import { argbFromHex, DomainValidationError } from '@md3-theme/domain';

/**
 * Core MD3 roles required for every imported appearance so downstream
 * VSCode mappings and contrast guards never operate on incomplete schemes.
 */
export const REQUIRED_CORE_ROLES = Object.freeze([
    'primary',
    'onPrimary',
    'primaryContainer',
    'onPrimaryContainer',
    'secondary',
    'secondaryContainer',
    'onSecondaryContainer',
    'tertiary',
    'error',
    'onError',
    'surface',
    'onSurface',
    'onSurfaceVariant',
    'outline',
    'outlineVariant'
]);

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
 * Normalize a raw role->hex map into validated ARGB integers, fail-fast on
 * missing required core roles, and fill optional 2025 surface tokens only when
 * explicitly safe from existing surface roles.
 *
 * @param {Record<string, string>} rawRoles
 * @param {string} contextLabel
 * @returns {Record<string, number>}
 */
export function normalizeAppearanceRoles(rawRoles, contextLabel) {
    if (!rawRoles || typeof rawRoles !== 'object' || Array.isArray(rawRoles)) {
        throw new DomainValidationError(`${contextLabel}: appearance must be a non-null role map`);
    }

    /** @type {Record<string, number>} */
    const resolved = {};
    for (const [rawKey, rawValue] of Object.entries(rawRoles)) {
        const role = toCamelRole(rawKey);
        if (typeof rawValue !== 'string') {
            throw new DomainValidationError(`${contextLabel}.${role}: expected hex color string, got ${typeof rawValue}`);
        }
        resolved[role] = argbFromHex(rawValue);
    }

    const missing = REQUIRED_CORE_ROLES.filter((role) => !(role in resolved));
    if (missing.length > 0) {
        throw new DomainValidationError(
            `${contextLabel}: missing required core MD3 roles: ${missing.join(', ')}`,
            { missing }
        );
    }

    // Explicitly safe fallbacks for optional 2025 surface/utility tokens.
    if (!('background' in resolved)) {
        resolved.background = resolved.surface;
    }
    if (!('shadow' in resolved)) {
        resolved.shadow = argbFromHex('#000000');
    }
    if (!('surfaceBright' in resolved)) {
        resolved.surfaceBright = resolved.surface;
    }
    if (!('surfaceContainerLowest' in resolved)) {
        resolved.surfaceContainerLowest = resolved.surface;
    }
    if (!('surfaceContainerLow' in resolved)) {
        resolved.surfaceContainerLow = resolved.surfaceContainer ?? resolved.surface;
    }
    if (!('surfaceContainer' in resolved)) {
        resolved.surfaceContainer = resolved.surfaceContainerLow ?? resolved.surfaceVariant ?? resolved.surface;
    }
    if (!('surfaceContainerHigh' in resolved)) {
        resolved.surfaceContainerHigh = resolved.surfaceContainer ?? resolved.surfaceVariant ?? resolved.surface;
    }
    if (!('surfaceContainerHighest' in resolved)) {
        resolved.surfaceContainerHighest = resolved.surfaceContainerHigh ?? resolved.surfaceVariant ?? resolved.surface;
    }
    if (!('surfaceVariant' in resolved)) {
        resolved.surfaceVariant = resolved.surfaceContainerHighest;
    }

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
    const allowedKeys = new Set(['colors', 'tokenColors', 'semanticColors']);
    for (const key of Object.keys(patches)) {
        if (!allowedKeys.has(key)) {
            throw new DomainValidationError(`${importerId}: unknown tokenPatches section '${key}'`);
        }
        const section = patches[key];
        if (section !== undefined && (!section || typeof section !== 'object' || Array.isArray(section))) {
            throw new DomainValidationError(`${importerId}: tokenPatches.${key} must be an object`);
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
