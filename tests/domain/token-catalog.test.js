import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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
        assert.equal(VSCODE_COLOR_KEYS.length, 183);
        assert.equal(VSCODE_TOKEN_RULES.length, 26);
        assert.equal(VSCODE_SEMANTIC_KEYS.length, 4);
        assert.equal(DEFAULT_TOKEN_CATALOG.colorKeys.length, 183);
        assert.equal(DEFAULT_TOKEN_CATALOG.tokenRules.length, 26);
        assert.equal(DEFAULT_TOKEN_CATALOG.semanticKeys.length, 4);
        assert.equal(DEFAULT_TOKEN_CATALOG.isColorKey('editor.background'), true);
        assert.equal(DEFAULT_TOKEN_CATALOG.isTokenRule('keywordControl'), true);
        assert.equal(DEFAULT_TOKEN_CATALOG.isSemanticKey('newOperator'), true);
        assert.equal(DEFAULT_TOKEN_CATALOG.isColorKey('nonexistent.key'), false);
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

        assert.equal(patched.colorKeys.length, 183);
        assert.equal(patched.isColorKey('widget.shadow'), false);
        assert.equal(patched.isColorKey('widget.border'), false);
        assert.equal(patched.isColorKey('widget.outline'), true);
        assert.equal(patched.isColorKey('custom.accent'), true);

        const commentRule = patched.tokenRules.find((r) => r.key === 'comment');
        assert.equal(commentRule?.fontStyle, 'italic');
        assert.equal(patched.isTokenRule('invalid'), false);
        assert.equal(patched.isTokenRule('decorator'), true);

        assert.equal(patched.isSemanticKey('numberLiteral'), false);
        assert.equal(patched.isSemanticKey('keywordOperator'), true);
        assert.equal(patched.isSemanticKey('decorator'), true);
    });

    it('fails fast on invalid catalog patches', () => {
        assert.throws(() => createTokenCatalog({ colors: { add: ['editor.background'] } }), InvalidTokenError);
        assert.throws(() => createTokenCatalog({ colors: { remove: ['does.not.exist'] } }), InvalidTokenError);
        assert.throws(() => createTokenCatalog({ tokenRules: { add: [{ key: 'x', fontStyle: '', scopes: [] }] } }), InvalidTokenError);
        assert.throws(() => createTokenCatalog({ semanticKeys: { override: { missing: 'other' } } }), InvalidTokenError);
    });
});
