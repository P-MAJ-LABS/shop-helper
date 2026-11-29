import { isHexColor } from './storeSchema';

/** The contrast text needs against its background (WCAG AA, normal text). */
export const MIN_TEXT_CONTRAST = 4.5;

export const TEXT_ON_ACCENT_LIGHT = '#FFFFFF';

/**
 * Dark enough that whenever white misses 4.5:1 on a colour, this reaches it.
 * The dashboard's own text colour (#1F2A24) is too light for that: on a
 * mid-tone accent neither it nor white would pass.
 */
export const TEXT_ON_ACCENT_DARK = '#050505';

/** WCAG relative luminance of a `#RRGGBB` colour: 0 (black) to 1 (white). */
function luminance(color: string): number {
  if (!isHexColor(color)) throw new Error(`"${color}" is not a #RRGGBB colour.`);
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG contrast ratio of two `#RRGGBB` colours: 1 (the same) to 21 (black on white). */
export function contrastRatio(first: string, second: string): number {
  const [darker, lighter] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * The text colour to use on a store's accent: white when white reaches 4.5:1
 * on it, otherwise near-black, which then does.
 */
export function textOnAccent(accent: string): string {
  return contrastRatio(TEXT_ON_ACCENT_LIGHT, accent) >= MIN_TEXT_CONTRAST ? TEXT_ON_ACCENT_LIGHT : TEXT_ON_ACCENT_DARK;
}
