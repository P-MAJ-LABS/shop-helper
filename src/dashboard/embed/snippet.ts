/**
 * Where the snippet loads the widget from: the build's `VITE_WIDGET_ORIGIN`,
 * or, when the build does not set one (local development), the dashboard's
 * own origin, which serves /widget.js too. A trailing slash is dropped.
 */
export function resolveWidgetOrigin(configured: string, dashboardOrigin: string): string {
  const origin = configured.trim() || dashboardOrigin;
  return origin.replace(/\/+$/, '');
}

/** Escapes text for a double-quoted HTML attribute. */
function attribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** The one line a shop pastes into its page (done-list 3). */
export function embedSnippet(widgetOrigin: string, storeId: string): string {
  return `<script src="${attribute(`${widgetOrigin}/widget.js`)}" data-store-id="${attribute(storeId)}" async></script>`;
}
