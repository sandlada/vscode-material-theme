import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    argbFromHex,
    blendInt,
    calculateContrastRatio,
    formatHex,
    InvalidTokenError,
    normalizeHex,
    rgbDistance
} from '../../packages/domain/src/index.js';

describe('color-math', () => {
    it('normalizes #rgb, #rrggbb, and #rrggbbaa hex strings', () => {
        assert.equal(normalizeHex('#AbC'), '#aabbcc');
        assert.equal(normalizeHex('  #1234EF  '), '#1234ef');
        assert.equal(normalizeHex('#1234EF80'), '#1234ef80');
        assert.throws(() => normalizeHex('123456'), InvalidTokenError);
        assert.throws(() => normalizeHex('#12345'), InvalidTokenError);
    });

    it('converts between hex and ARGB integers', () => {
        const black = argbFromHex('#000000');
        const white = argbFromHex('#ffffff');
        assert.equal(formatHex(black), '#000000');
        assert.equal(formatHex(white), '#ffffff');
        assert.equal(formatHex(argbFromHex('#0f8')), '#00ff88');
        assert.throws(() => formatHex(12.5), InvalidTokenError);
    });

    it('calculates WCAG 2.1 contrast ratios accurately', () => {
        const black = argbFromHex('#000000');
        const white = argbFromHex('#ffffff');
        assert.equal(calculateContrastRatio(white, black), 21);
        assert.equal(calculateContrastRatio(black, black), 1);
        const midGray = argbFromHex('#767676');
        assert.ok(calculateContrastRatio(midGray, white) >= 4.5);
    });

    it('alpha-blends foreground over background and measures RGB distance', () => {
        const white = argbFromHex('#ffffff');
        const black = argbFromHex('#000000');
        assert.equal(formatHex(blendInt(white, black, 'ff')), '#ffffff');
        assert.equal(formatHex(blendInt(white, black, '00')), '#000000');
        const mid = blendInt(white, black, '80');
        assert.equal(formatHex(mid), '#808080');
        assert.throws(() => blendInt(white, black, 'zz'), InvalidTokenError);

        assert.equal(rgbDistance(black, black), 0);
        assert.ok(Math.abs(rgbDistance(white, black) - Math.sqrt(3 * 255 * 255)) < 1e-9);
    });
});
