const STYLES = `
  :host { all: initial; }
  [role='alert'] {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 2147483000;
    box-sizing: border-box;
    max-width: min(320px, calc(100vw - 32px));
    padding: 12px 16px;
    border: 1px solid #e6e3dc;
    border-radius: 12px;
    background: #ffffff;
    box-shadow: 0 8px 24px rgba(31, 42, 36, 0.12);
    color: #a4262c;
    font: 14px/1.5 system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    overflow-wrap: anywhere;
  }
  strong { display: block; }
  p { margin: 4px 0 0; }
`;

/**
 * Says in words, where the chat button would be, that the widget cannot start
 * (a build without its App Check config, say). The widget runs on a shop's own
 * page, so this lives in a shadow root and is never left as an uncaught error
 * in that page.
 */
export function showStartupNotice(message: string): void {
  const host = document.createElement('div');
  host.setAttribute('data-shop-helper', 'startup-error');

  const style = document.createElement('style');
  style.textContent = STYLES;
  const title = document.createElement('strong');
  title.textContent = "Shop Helper can't start";
  const detail = document.createElement('p');
  detail.textContent = message;
  const notice = document.createElement('div');
  notice.setAttribute('role', 'alert');
  notice.append(title, detail);
  host.attachShadow({ mode: 'open' }).append(style, notice);

  // A snippet pasted into <head> runs before the page has a body.
  if (document.body) document.body.append(host);
  else document.addEventListener('DOMContentLoaded', () => document.body.append(host), { once: true });
}
