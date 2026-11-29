import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { widgetStyles } from '../../../src/widget/styles';

const css = readFileSync(new URL('../../../src/dashboard/styles.css', import.meta.url), 'utf8');

/** The rules inside the dashboard's phone-width media block. */
function phoneBlock(): string {
  const start = css.indexOf('@media (max-width: 640px)');
  expect(start).toBeGreaterThan(-1);
  return css.slice(start);
}

describe('design at phone width (360px)', () => {
  it('turns the dashboard navigation into tabs across the top that share the width', () => {
    const phone = phoneBlock();
    expect(phone).toMatch(/\.nav \{[^}]*flex-direction: row;/);
    expect(phone).toMatch(/\.nav-link \{[^}]*flex: 1 1 0;/);
    // The tabs fit the width; the nav never scrolls sideways.
    expect(phone).not.toMatch(/overflow-x: auto/);
    expect(css).toMatch(/html,\s*body \{\s*overflow-x: hidden;/);
  });

  it('keeps visible focus rings and the design colours on the dashboard', () => {
    expect(css).toMatch(/:focus-visible \{\s*outline: 3px solid/);
    for (const colour of ['#fbfaf7', '#1f2a24', '#5b675f', '#e6e3dc', '#2e8b57']) expect(css.toLowerCase()).toContain(colour);
    expect(css).toContain('--radius-card: 12px');
  });

  it('makes the widget panel a full-screen sheet under 480px, 380×560 above', () => {
    const styles = widgetStyles('#2E8B57', '#FFFFFF');
    expect(styles).toMatch(/width: 380px; height: 560px;/);
    expect(styles).toMatch(/@media \(max-width: 479\.98px\) \{\s*\.panel \{ inset: 0; width: 100%; height: 100%;/);
    expect(styles).toMatch(/width: 56px; height: 56px;/);
    expect(styles).toMatch(/border-radius: 20px/);
  });
});
