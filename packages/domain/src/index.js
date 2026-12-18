/** @typedef {import('./entities/token-mapping.js').VscodeColorValue} VscodeColorValue */

export {
    ContrastViolationError,
    DomainValidationError,
    InvalidTokenError,
    SchemaDriftError
} from './errors/domain-errors.js';

export {
    argbFromHex,
    blendInt,
    calculateContrastRatio,
    formatHex,
    normalizeHex,
    relativeLuminance,
    rgbDistance
} from './primitives/color-math.js';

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
} from './primitives/syntax-policy.js';

export {
    guardSemanticContrast,
    isSemanticColorValue,
    resolveSemanticColor,
    resolveSemanticColors,
    SEMANTIC_BACKGROUND_IDS,
    SEMANTIC_DIFF_WASH_IDS,
    SEMANTIC_PALETTE_HUES,
    SEMANTIC_TONES
} from './primitives/semantic-policy.js';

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
} from './primitives/theme-guards.js';

export {
    createTokenCatalog,
    DEFAULT_TOKEN_CATALOG,
    isVscodeColorKey,
    isVscodeSemanticToken,
    isVscodeTokenRule,
    VSCODE_ACTIVITY_KEYS,
    VSCODE_BADGE_KEYS,
    VSCODE_BASE_KEYS,
    VSCODE_BUTTON_KEYS,
    VSCODE_COLOR_KEYS,
    VSCODE_DIFF_KEYS,
    VSCODE_EDITOR_KEYS,
    VSCODE_GIT_KEYS,
    VSCODE_INPUT_KEYS,
    VSCODE_LIST_KEYS,
    VSCODE_MENU_KEYS,
    VSCODE_OVERVIEW_RULER_KEYS,
    VSCODE_PANEL_KEYS,
    VSCODE_SEMANTIC_KEYS,
    VSCODE_SIDEBAR_KEYS,
    VSCODE_STATUS_KEYS,
    VSCODE_TABS_KEYS,
    VSCODE_TERMINAL_KEYS,
    VSCODE_TEXT_KEYS,
    VSCODE_TOKEN_RULE_KEYS,
    VSCODE_TOKEN_RULES
} from './entities/token-catalog.js';

export {
    assertMappingMatchesCatalog,
    resolveVscodeMapping,
    VSCODE_COLOR_BASE,
    VSCODE_COLOR_DARK_POPUP,
    VSCODE_COLOR_DARK_STD,
    VSCODE_COLOR_HIGH,
    VSCODE_COLOR_LIGHT_POPUP,
    VSCODE_COLOR_LIGHT_STD,
    VSCODE_COLOR_LINE_NUMBER_BASE,
    VSCODE_COLOR_MONOCHROME,
    VSCODE_COLOR_REDUCED,
    VSCODE_COLOR_WASH,
    VSCODE_TOKEN_BASE,
    VSCODE_TOKEN_HIGH,
    VSCODE_TOKEN_MONOCHROME,
    VSCODE_TOKEN_PROPERTY_TWEAKS,
    VSCODE_TOKEN_REDUCED
} from './entities/token-mapping.js';

export { createColorScheme, validateRoleMap } from './entities/color-scheme.js';

export { buildThemeDocument } from './entities/theme-document.js';
