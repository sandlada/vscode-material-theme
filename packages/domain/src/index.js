/** @typedef {import('./entities/token-mapping.js').VscodeColorValue} VscodeColorValue */

export {
    ContrastViolationError,
    DomainValidationError,
    InvalidTokenError,
    SchemaDriftError
} from './errors/index.js';

export {
    argbFromHex,
    blendInt,
    calculateContrastRatio,
    formatHex,
    normalizeHex,
    relativeLuminance,
    rgbDistance
} from './primitives/color-math/index.js';

export {
    assertValidPaletteBank,
    PALETTE_CHROMA,
    PALETTE_HUES,
    PALETTE_TONES,
    paletteFloors,
    resolveSyntaxPalettes,
    SYNTAX_CHROMA,
    SYNTAX_HUE_BY_RULE,
    SYNTAX_HUES,
    SYNTAX_SEMANTIC_SOURCE,
    SYNTAX_START_TONE,
    SYNTAX_TIER_BY_RULE,
    SYNTAX_TONES
} from './primitives/syntax-policy/index.js';

export {
    guardSemanticContrast,
    isSemanticColorValue,
    resolveSemanticColor,
    resolveSemanticColors,
    SEMANTIC_BACKGROUND_IDS,
    SEMANTIC_DIFF_WASH_IDS,
    SEMANTIC_PALETTE_HUES,
    SEMANTIC_TONES
} from './primitives/semantic-policy/index.js';

export {
    BLEND_PAIRS,
    guardContrast,
    guardDiffWashContrast,
    guardSliderTranslucency,
    guardSyntaxContrast,
    MUTED_PAIRS,
    SLIDER_KEYS,
    SLIDER_MAX_ALPHA,
    TEXT_PAIRS
} from './primitives/theme-guards/index.js';

import { DEFAULT_TOKEN_CATALOG } from './entities/default-token-catalog.js';

export { createTokenCatalog } from './entities/token-catalog.js';
export { DEFAULT_TOKEN_CATALOG } from './entities/default-token-catalog.js';
export const VSCODE_COLOR_KEYS = DEFAULT_TOKEN_CATALOG.colorKeys;
export const VSCODE_TOKEN_RULES = DEFAULT_TOKEN_CATALOG.tokenRules;
export const VSCODE_TOKEN_RULE_KEYS = DEFAULT_TOKEN_CATALOG.tokenRuleKeys;
export const VSCODE_SEMANTIC_KEYS = DEFAULT_TOKEN_CATALOG.semanticKeys;
export const isVscodeColorKey = DEFAULT_TOKEN_CATALOG.isColorKey;
export const isVscodeTokenRule = DEFAULT_TOKEN_CATALOG.isTokenRule;
export const isVscodeSemanticToken = DEFAULT_TOKEN_CATALOG.isSemanticKey;

export { resolveVscodeMapping } from './entities/token-mapping.js';
export { assertMappingMatchesCatalog } from './entities/assert-mapping-matches-catalog.js';
export { VSCODE_TOKEN_BASE } from './entities/vscode-token-base.js';

export { createColorScheme } from './entities/color-scheme.js';
export { validateRoleMap } from './entities/validate-role-map.js';

export { buildThemeDocument } from './entities/theme-document.js';
