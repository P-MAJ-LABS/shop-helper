import { textOnAccent } from '../shared/contrast';
import { DEFAULT_ACCENT_COLOR, isHexColor } from '../shared/storeSchema';
import type { ChatTurn, Engine } from '../shared/types';
import { engineLabel } from './engineLabel';
import { widgetStyles } from './styles';

/** The words the widget shows (design.md "Words"). */
export const WIDGET_TEXT = {
  open: 'Open chat',
  close: 'Close chat',
  placeholder: 'Ask a question…',
  inputLabel: 'Your question',
  send: 'Send',
  thinking: 'Thinking…',
} as const;

/** One reply as the panel shows it. */
export interface PanelReply {
  text: string;
  engine: Engine;
}

export interface PanelOptions {
  storeName: string;
  greeting: string;
  accentColor: string;
  /** Questions longer than this cannot be typed or sent. */
  maxChars: number;
  /** Answers one question; `history` is the conversation before it. Never rejects. */
  ask(question: string, history: readonly ChatTurn[]): Promise<PanelReply>;
}

export interface WidgetPanel {
  /** The element on the shop's page; everything else is in its shadow root. */
  host: HTMLElement;
  open(): void;
  close(): void;
  remove(): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function chatIcon(page: Document): SVGElement {
  const svg = page.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = page.createElementNS(SVG_NS, 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', 'M12 3C6.5 3 2 6.9 2 11.7c0 2.5 1.2 4.7 3.2 6.3L4.5 22l4.3-2.3c1 .3 2.1.4 3.2.4 5.5 0 10-3.9 10-8.7S17.5 3 12 3z');
  svg.append(path);
  return svg;
}

function element<K extends keyof HTMLElementTagNameMap>(page: Document, tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const made = page.createElement(tag);
  made.className = className;
  if (text !== undefined) made.textContent = text;
  return made;
}

interface Parts {
  root: HTMLElement;
  launcher: HTMLButtonElement;
  panel: HTMLElement;
  closeButton: HTMLButtonElement;
  messages: HTMLElement;
  form: HTMLFormElement;
  input: HTMLTextAreaElement;
  counter: HTMLElement;
  send: HTMLButtonElement;
}

/** The button, and the panel (hidden until opened): header, messages, composer. */
function buildParts(page: Document, options: PanelOptions): Parts {
  const root = element(page, 'div', 'root');
  const launcher = element(page, 'button', 'launcher');
  launcher.type = 'button';
  launcher.setAttribute('aria-label', WIDGET_TEXT.open);
  launcher.setAttribute('aria-expanded', 'false');
  launcher.append(chatIcon(page));

  const panel = element(page, 'section', 'panel');
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', options.storeName);
  const header = element(page, 'div', 'header');
  const closeButton = element(page, 'button', 'close', '×');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', WIDGET_TEXT.close);
  header.append(element(page, 'h2', 'title', options.storeName), closeButton);

  const messages = element(page, 'div', 'messages');
  messages.setAttribute('aria-live', 'polite');
  messages.setAttribute('role', 'log');

  const form = element(page, 'form', 'composer');
  const inputId = `shop-helper-input-${Math.random().toString(36).slice(2)}`;
  const label = element(page, 'label', 'visually-hidden', WIDGET_TEXT.inputLabel);
  label.htmlFor = inputId;
  const input = element(page, 'textarea', '');
  input.id = inputId;
  input.rows = 2;
  input.maxLength = options.maxChars;
  input.placeholder = WIDGET_TEXT.placeholder;
  const counter = element(page, 'span', 'counter', `0/${options.maxChars}`);
  counter.setAttribute('aria-live', 'polite');
  const send = element(page, 'button', 'send', WIDGET_TEXT.send);
  send.type = 'submit';
  const row = element(page, 'div', 'composer-row');
  row.append(counter, send);
  form.append(label, input, row);

  panel.append(header, messages, form);
  root.append(launcher, panel);
  return { root, launcher, panel, closeButton, messages, form, input, counter, send };
}

/**
 * Puts the chat button on the page. Everything the widget draws lives in a
 * shadow root, so the page's styles and the widget's styles never meet. The
 * conversation is kept while the panel is closed, for as long as the page is open.
 */
export function createWidgetPanel(page: Document, options: PanelOptions): WidgetPanel {
  const host = page.createElement('div');
  host.setAttribute('data-shop-helper', 'widget');
  const shadow = host.attachShadow({ mode: 'open' });
  const accent = isHexColor(options.accentColor) ? options.accentColor : DEFAULT_ACCENT_COLOR;
  const style = page.createElement('style');
  style.textContent = widgetStyles(accent, textOnAccent(accent));
  const parts = buildParts(page, options);
  shadow.append(style, parts.root);

  const history: ChatTurn[] = [];
  let busy = false;

  const scrollDown = () => {
    parts.messages.scrollTop = parts.messages.scrollHeight;
  };
  const addBubble = (from: ChatTurn['role'], text: string): HTMLElement => {
    const bubble = element(page, 'div', `bubble from-${from}`, text);
    parts.messages.append(bubble);
    scrollDown();
    return bubble;
  };
  const refresh = () => {
    const length = parts.input.value.length;
    parts.counter.textContent = `${length}/${options.maxChars}`;
    parts.counter.classList.toggle('at-limit', length >= options.maxChars);
    parts.send.disabled = parts.input.value.trim() === '' || length > options.maxChars;
  };

  // A question sent while an answer is still coming waits here, its bubble already shown.
  const waiting: string[] = [];
  const answerWaiting = async () => {
    busy = true;
    for (let question = waiting.shift(); question !== undefined; question = waiting.shift()) {
      const before = history.slice();
      history.push({ role: 'visitor', text: question });
      const thinking = addBubble('helper', WIDGET_TEXT.thinking);
      thinking.classList.add('thinking');
      thinking.setAttribute('aria-busy', 'true');
      const reply = await options.ask(question, before);
      // Replaced in place, so each answer sits under its own question even when more were sent meanwhile.
      thinking.replaceWith(element(page, 'div', 'bubble from-helper', reply.text), engineLabel(page, reply.engine));
      scrollDown();
      history.push({ role: 'helper', text: reply.text });
    }
    busy = false;
  };

  const submit = () => {
    const question = parts.input.value.trim();
    if (question === '' || question.length > options.maxChars) return;
    parts.input.value = '';
    refresh();
    addBubble('visitor', question);
    waiting.push(question);
    if (!busy) void answerWaiting();
  };

  const open = () => {
    parts.panel.hidden = false;
    parts.launcher.setAttribute('aria-expanded', 'true');
    scrollDown();
    parts.input.focus();
  };
  const close = () => {
    parts.panel.hidden = true;
    parts.launcher.setAttribute('aria-expanded', 'false');
    parts.launcher.focus();
  };

  if (options.greeting.trim() !== '') addBubble('helper', options.greeting);
  parts.launcher.addEventListener('click', () => (parts.panel.hidden ? open() : close()));
  parts.closeButton.addEventListener('click', close);
  parts.panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  parts.input.addEventListener('input', () => {
    // maxlength stops typing, but a value set by script (autofill, extensions) skips it.
    if (parts.input.value.length > options.maxChars) parts.input.value = parts.input.value.slice(0, options.maxChars);
    refresh();
  });
  parts.input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void submit();
    }
  });
  parts.form.addEventListener('submit', (event) => {
    event.preventDefault();
    void submit();
  });
  refresh();

  return { host, open, close, remove: () => host.remove() };
}
