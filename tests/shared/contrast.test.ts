import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  MIN_TEXT_CONTRAST,
  TEXT_ON_ACCENT_DARK,
  TEXT_ON_ACCENT_LIGHT,
  textOnAccent,
} from '../../src/shared/contrast';

const hex = (value: number) => value.toString(16).padStart(2, '0');

describe('contrastRatio', () => {
  it('is 21 for black on white, either way round', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
  });

  it('is 1 for a colour on itself', () => {
    expect(contrastRatio('#2E8B57', '#2e8b57')).toBeCloseTo(1, 5);
  });

  it('matches a known pair: white on #767676 is just over 4.5', () => {
    expect(contrastRatio('#FFFFFF', '#767676')).toBeCloseTo(4.54, 2);
  });

  it('refuses something that is not a #RRGGBB colour', () => {
    expect(() => contrastRatio('#FFF', '#000000')).toThrow(/#RRGGBB/);
  });
});

describe('textOnAccent', () => {
  it('picks white on a dark accent', () => {
    expect(textOnAccent('#1F2A24')).toBe(TEXT_ON_ACCENT_LIGHT);
    expect(textOnAccent('#000000')).toBe(TEXT_ON_ACCENT_LIGHT);
  });

  it('picks near-black on a light accent', () => {
    expect(textOnAccent('#FFD54F')).toBe(TEXT_ON_ACCENT_DARK);
    expect(textOnAccent('#FFFFFF')).toBe(TEXT_ON_ACCENT_DARK);
  });

  it('picks near-black on the default green, where white reaches only about 4.25:1', () => {
    expect(contrastRatio('#FFFFFF', '#2E8B57')).toBeLessThan(MIN_TEXT_CONTRAST);
    expect(textOnAccent('#2E8B57')).toBe(TEXT_ON_ACCENT_DARK);
  });

  it('keeps white whenever white reaches 4.5:1', () => {
    expect(textOnAccent('#767676')).toBe(TEXT_ON_ACCENT_LIGHT);
    expect(textOnAccent('#777777')).toBe(TEXT_ON_ACCENT_DARK);
  });

  it('reaches 4.5:1 on every accent: all greys and a grid across the colour space', () => {
    const accents: string[] = [];
    for (let grey = 0; grey <= 255; grey++) accents.push(`#${hex(grey)}${hex(grey)}${hex(grey)}`);
    for (let red = 0; red <= 255; red += 15) {
      for (let green = 0; green <= 255; green += 15) {
        for (let blue = 0; blue <= 255; blue += 15) accents.push(`#${hex(red)}${hex(green)}${hex(blue)}`);
      }
    }
    const failing = accents.filter((accent) => {
      const text = textOnAccent(accent);
      const known = text === TEXT_ON_ACCENT_LIGHT || text === TEXT_ON_ACCENT_DARK;
      return !known || contrastRatio(text, accent) < MIN_TEXT_CONTRAST;
    });
    expect(failing).toEqual([]);
  });
});
