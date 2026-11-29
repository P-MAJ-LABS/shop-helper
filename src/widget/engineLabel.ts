import type { Engine } from '../shared/types';

/** The words under every answer (design.md "Engine labels"): the same everywhere. */
export const ENGINE_LABELS: Readonly<Record<Engine, { label: string; explanation: string }>> = {
  device: { label: 'On this device', explanation: "Ran on your device's built-in AI — free for this shop" },
  cloud: { label: 'Cloud', explanation: "Ran on Google's cloud AI" },
  basic: {
    label: 'Basic mode',
    explanation: "AI isn't available right now — here are the closest answers from this shop",
  },
};

const SVG_NS = 'http://www.w3.org/2000/svg';

/** A small leaf, for the On this device pill. */
function leafIcon(page: Document): SVGElement {
  const svg = page.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = page.createElementNS(SVG_NS, 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', 'M14 2C7 2 3 5.5 3 10c0 1.2.4 2.3 1 3.1L2.6 14.5l1 1 1.4-1.4c.8.6 1.9.9 3 .9 4.5 0 8-4 6-13zM6 12.5c1-3 3-5 6-6.5-2.5 2-4.2 4-5 6.5z');
  svg.append(path);
  return svg;
}

/**
 * The engine pill and its one-line explanation, shown on hover, on keyboard
 * focus, and on a tap (the pill is a button that toggles it).
 */
export function engineLabel(page: Document, engine: Engine): HTMLElement {
  const { label, explanation } = ENGINE_LABELS[engine];
  const wrapper = page.createElement('div');
  wrapper.className = 'engine';
  wrapper.dataset.engine = engine;

  const pill = page.createElement('button');
  pill.type = 'button';
  pill.className = `pill pill-${engine}`;
  pill.title = explanation;
  pill.setAttribute('aria-expanded', 'false');
  if (engine === 'device') pill.append(leafIcon(page));
  pill.append(page.createTextNode(label));

  const note = page.createElement('span');
  note.className = 'pill-note';
  note.setAttribute('role', 'tooltip');
  note.textContent = explanation;
  note.id = `shop-helper-note-${Math.random().toString(36).slice(2)}`;
  pill.setAttribute('aria-describedby', note.id);

  pill.addEventListener('click', () => {
    pill.setAttribute('aria-expanded', pill.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
  });
  wrapper.append(pill, note);
  return wrapper;
}
