import { describe, it, expect } from 'vitest';
import {
    createTokenCatalog,
    DEFAULT_TOKEN_CATALOG,
    InvalidTokenError,
    VSCODE_COLOR_KEYS,
    VSCODE_SEMANTIC_KEYS,
    VSCODE_TOKEN_RULES
} from '../../packages/domain/src/index.js';

describe('token-catalog', () => {
    it('exposes the frozen v1 SSOT counts (183 colors, 26 token rules, 4 semantic keys)', () => {
        expect(VSCODE_COLOR_KEYS).toHaveLength(183);
        expect(VSCODE_TOKEN_RULES).toHaveLength(26);
        expect(VSCODE_SEMANTIC_KEYS).toHaveLength(4);
        expect(DEFAULT_TOKEN_CATALOG.colorKeys).toHaveLength(183);
        expect(DEFAULT_TOKEN_CATALOG.tokenRules).toHaveLength(26);
        expect(DEFAULT_TOKEN_CATALOG.semanticKeys).toHaveLength(4);
        expect(DEFAULT_TOKEN_CATALOG.isColorKey('editor.background')).toBe(true);
        expect(DEFAULT_TOKEN_CATALOG.isTokenRule('keywordControl')).toBe(true);
        expect(DEFAULT_TOKEN_CATALOG.isSemanticKey('newOperator')).toBe(true);
        expect(DEFAULT_TOKEN_CATALOG.isColorKey('nonexistent.key')).toBe(false);
    });

    it('supports declarative add, remove, and override patches', () => {
        const patched = createTokenCatalog({
            colors: {
                remove: ['widget.shadow'],
                override: { 'widget.border': 'widget.outline' },
                add: ['custom.accent']
            },
            tokenRules: {
                remove: ['invalid'],
                override: { comment: { fontStyle: 'italic' } },
                add: [{ key: 'decorator', fontStyle: 'bold', scopes: ['meta.decorator'] }]
            },
            semanticKeys: {
                remove: ['numberLiteral'],
                override: { newOperator: 'keywordOperator' },
                add: ['decorator']
            }
        });

        expect(patched.colorKeys).toHaveLength(183);
        expect(patched.isColorKey('widget.shadow')).toBe(false);
        expect(patched.isColorKey('widget.border')).toBe(false);
        expect(patched.isColorKey('widget.outline')).toBe(true);
        expect(patched.isColorKey('custom.accent')).toBe(true);

        const commentRule = patched.tokenRules.find((r) => r.key === 'comment');
        expect(commentRule?.fontStyle).toBe('italic');
        expect(patched.isTokenRule('invalid')).toBe(false);
        expect(patched.isTokenRule('decorator')).toBe(true);

        expect(patched.isSemanticKey('numberLiteral')).toBe(false);
        expect(patched.isSemanticKey('keywordOperator')).toBe(true);
        expect(patched.isSemanticKey('decorator')).toBe(true);
    });

    it('fails fast on invalid catalog patches', () => {
        expect(() => createTokenCatalog({ colors: { add: ['editor.background'] } })).toThrow(InvalidTokenError);
        expect(() => createTokenCatalog({ colors: { remove: ['does.not.exist'] } })).toThrow(InvalidTokenError);
        expect(() => createTokenCatalog({ tokenRules: { add: [{ key: 'x', fontStyle: '', scopes: [] }] } })).toThrow(InvalidTokenError);
        expect(() => createTokenCatalog({ semanticKeys: { override: { missing: 'other' } } })).toThrow(InvalidTokenError);
    });
});
