import { describe, expect, it } from 'vitest';
import { DomainValidationError } from '../../packages/domain/src/index.js';
import {
    assertColorSchemeGeneratorPort,
    assertPaletteBankPort,
    assertThemeImporterPort,
    assertThemeSinkPort
} from '../../packages/application/src/index.js';
import {
    createFakeImporterPort,
    createFakePaletteBankPort,
    createFakeSchemeGeneratorPort,
    createFakeThemeSinkPort
} from './fakes.js';

describe('outbound port contract assertions', () => {
    it('accepts valid port implementations', () => {
        const schemeGen = createFakeSchemeGeneratorPort();
        const paletteBank = createFakePaletteBankPort();
        const importer = createFakeImporterPort();
        const sink = createFakeThemeSinkPort();

        expect(assertColorSchemeGeneratorPort(schemeGen)).toBe(schemeGen);
        expect(assertPaletteBankPort(paletteBank)).toBe(paletteBank);
        expect(assertThemeImporterPort(importer)).toBe(importer);
        expect(assertThemeSinkPort(sink)).toBe(sink);
    });

    it('rejects invalid ColorSchemeGeneratorPort', () => {
        expect(() => assertColorSchemeGeneratorPort(null)).toThrow(DomainValidationError);
        expect(() => assertColorSchemeGeneratorPort({})).toThrow(DomainValidationError);
        expect(() => assertColorSchemeGeneratorPort({ generate: () => ({}), hexFromHct: 'nope' })).toThrow(
            DomainValidationError
        );
    });

    it('rejects invalid PaletteBankPort', () => {
        expect(() => assertPaletteBankPort(undefined)).toThrow(DomainValidationError);
        expect(() => assertPaletteBankPort({})).toThrow(DomainValidationError);
    });

    it('rejects invalid ThemeImporterPort', () => {
        expect(() => assertThemeImporterPort(null)).toThrow(DomainValidationError);
        expect(() => assertThemeImporterPort({ id: '', supports: () => true, importTheme: () => ({}) })).toThrow(
            DomainValidationError
        );
        expect(() => assertThemeImporterPort({ id: 'x', supports: 'nope', importTheme: () => ({}) })).toThrow(
            DomainValidationError
        );
        expect(() => assertThemeImporterPort({ id: 'x', supports: () => true })).toThrow(DomainValidationError);
    });

    it('rejects invalid ThemeSinkPort', () => {
        expect(() => assertThemeSinkPort(null)).toThrow(DomainValidationError);
        expect(() => assertThemeSinkPort({})).toThrow(DomainValidationError);
        expect(() => assertThemeSinkPort({ writeTheme: () => {}, resetTheme: 123 })).toThrow(DomainValidationError);
        expect(() => assertThemeSinkPort({ writeTheme: () => {}, writeManifest: 'bad' })).toThrow(
            DomainValidationError
        );
    });
});
