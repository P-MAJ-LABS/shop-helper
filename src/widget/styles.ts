/**
 * The widget's styles. They live in its shadow root, so they never reach the
 * shop's page, and every property the page could pass down by inheritance is
 * set again here, so the page's styles do not reach the widget either.
 */
export function widgetStyles(accent: string, onAccent: string): string {
  return `
  :host { all: initial; }
  .root {
    --accent: ${accent};
    --on-accent: ${onAccent};
    all: initial;
    display: block;
    font: 16px/1.5 system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    color: #1F2A24;
    text-align: left;
    letter-spacing: normal;
    text-transform: none;
    direction: ltr;
  }
  *, *::before, *::after { box-sizing: border-box; }
  [hidden] { display: none !important; }
  button, textarea { font: inherit; color: inherit; letter-spacing: inherit; text-transform: none; margin: 0; }
  button { cursor: pointer; }
  button:focus-visible, textarea:focus-visible {
    outline: 3px solid #1F2A24;
    outline-offset: 2px;
  }
  .launcher {
    position: fixed; right: 20px; bottom: 20px; z-index: 2147483000;
    width: 56px; height: 56px; padding: 0; border: none; border-radius: 50%;
    display: grid; place-items: center;
    background: var(--accent); color: var(--on-accent);
    box-shadow: 0 6px 20px rgba(31, 42, 36, 0.25);
  }
  .launcher svg { width: 26px; height: 26px; }
  .panel {
    position: fixed; right: 20px; bottom: 88px; z-index: 2147483001;
    width: 380px; height: 560px; max-height: calc(100vh - 108px);
    display: flex; flex-direction: column; overflow: hidden;
    background: #FFFFFF; border: 1px solid #E6E3DC; border-radius: 12px;
    box-shadow: 0 12px 40px rgba(31, 42, 36, 0.18);
  }
  @media (max-width: 479.98px) {
    .panel { inset: 0; width: 100%; height: 100%; max-height: none; border: none; border-radius: 0; }
  }
  .header {
    display: flex; align-items: center; gap: 8px; padding: 12px 8px 12px 16px;
    background: var(--accent); color: var(--on-accent);
  }
  .title { flex: 1; margin: 0; font-size: 16px; font-weight: 600; line-height: 1.4; overflow-wrap: anywhere; }
  .close {
    width: 40px; height: 40px; padding: 0; border: none; border-radius: 50%;
    background: transparent; color: inherit; font-size: 24px; line-height: 1;
  }
  .close:hover { background: rgba(0, 0, 0, 0.08); }
  .close:focus-visible { outline-color: var(--on-accent); outline-offset: -4px; }
  .messages {
    flex: 1; overflow-y: auto; padding: 16px;
    display: flex; flex-direction: column; gap: 8px; background: #FBFAF7;
  }
  .bubble {
    max-width: 85%; padding: 10px 14px; border-radius: 20px;
    white-space: pre-wrap; overflow-wrap: anywhere; font-size: 15px;
  }
  .from-helper { align-self: flex-start; background: #FFFFFF; border: 1px solid #E6E3DC; border-bottom-left-radius: 6px; }
  .from-visitor { align-self: flex-end; background: var(--accent); color: var(--on-accent); border-bottom-right-radius: 6px; }
  .thinking { color: #5B675F; font-style: italic; }
  .engine { align-self: flex-start; display: flex; flex-direction: column; align-items: flex-start; max-width: 85%; margin-top: -2px; }
  .pill {
    display: inline-flex; align-items: center; gap: 4px;
    padding: 2px 10px; border: none; border-radius: 999px;
    font-size: 12px; font-weight: 600; line-height: 1.6;
  }
  .pill-device { background: #E2F3E9; color: #1B5A37; }
  .pill-cloud { background: #E1ECFA; color: #1A4A85; }
  .pill-basic { background: #ECECEA; color: #474C49; }
  .pill-note { display: none; margin-top: 4px; font-size: 13px; color: #5B675F; }
  .pill:hover + .pill-note, .pill:focus-visible + .pill-note, .pill[aria-expanded='true'] + .pill-note { display: block; }
  .composer { padding: 12px; border-top: 1px solid #E6E3DC; background: #FFFFFF; }
  .visually-hidden {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
  }
  .composer textarea {
    display: block; width: 100%; min-height: 48px; max-height: 120px; padding: 10px 12px;
    border: 1px solid #E6E3DC; border-radius: 12px; background: #FFFFFF;
    font-size: 16px; line-height: 1.4; resize: none;
  }
  .composer textarea:focus-visible { outline-color: var(--accent); outline-offset: 0; }
  .composer-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; }
  .counter { font-size: 12px; color: #5B675F; }
  .counter.at-limit { color: #A4262C; font-weight: 600; }
  .send {
    padding: 8px 20px; border: none; border-radius: 999px;
    background: var(--accent); color: var(--on-accent); font-weight: 600; font-size: 15px;
  }
  .send:disabled { opacity: 0.5; cursor: default; }
  `;
}
