/**
 * Convert a human theme name into a safe lowercase kebab stem.
 * @param {string} name
 * @returns {string}
 */
export function slugifyThemeName(name) {
    const slug = String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return slug.length > 0 ? slug : 'custom-theme';
}
