import { describe, it, expect } from 'vitest';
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
        expect(normalizeHex('#AbC')).toBe('#aabbcc');
        expect(normalizeHex('  #1234EF  ')).toBe('#1234ef');
        expect(normalizeHex('#1234EF80')).toBe('#1234ef80');
        expect(() => normalizeHex('123456')).toThrow(InvalidTokenError);
        expect(() => normalizeHex('#12345')).toThrow(InvalidTokenError);
    });

    it('converts between hex and ARGB integers', () => {
        const black = argbFromHex('#000000');
        const white = argbFromHex('#ffffff');
        expect(formatHex(black)).toBe('#000000');
        expect(formatHex(white)).toBe('#ffffff');
        expect(formatHex(argbFromHex('#0f8'))).toBe('#00ff88');
        expect(() => formatHex(12.5)).toThrow(InvalidTokenError);
    });

    it('calculates WCAG 2.1 contrast ratios accurately', () => {
        const black = argbFromHex('#000000');
        const white = argbFromHex('#ffffff');
        expect(calculateContrastRatio(white, black)).toBe(21);
        expect(calculateContrastRatio(black, black)).toBe(1);
        const midGray = argbFromHex('#767676');
        expect(calculateContrastRatio(midGray, white)).toBeGreaterThanOrEqual(4.5);
    });

    it('alpha-blends foreground over background and measures RGB distance', () => {
        const white = argbFromHex('#ffffff');
        const black = argbFromHex('#000000');
        expect(formatHex(blendInt(white, black, 'ff'))).toBe('#ffffff');
        expect(formatHex(blendInt(white, black, '00'))).toBe('#000000');
        const mid = blendInt(white, black, '80');
        expect(formatHex(mid)).toBe('#808080');
        expect(() => blendInt(white, black, 'zz')).toThrow(InvalidTokenError);

        expect(rgbDistance(black, black)).toBe(0);
        expect(Math.abs(rgbDistance(white, black) - Math.sqrt(3 * 255 * 255))).toBeLessThan(1e-9);
    });
});
