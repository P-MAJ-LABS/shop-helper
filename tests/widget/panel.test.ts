// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ENGINE_LABELS } from '../../src/widget/engineLabel';
import { createWidgetPanel, WIDGET_TEXT, type PanelOptions, type PanelReply, type WidgetPanel } from '../../src/widget/panel';

let panels: WidgetPanel[] = [];

afterEach(() => {
  for (const panel of panels) panel.remove();
  panels = [];
  document.head.querySelectorAll('style[data-test]').forEach((style) => style.remove());
});

function mount(changes: Partial<PanelOptions> = {}) {
  const ask = vi.fn(async (): Promise<PanelReply> => ({ text: 'Shipping is free over $50.', engine: 'device' }));
  const panel = createWidgetPanel(document, {
    storeName: 'Sunrise Nutrition',
    greeting: 'Hi! Ask me anything about Sunrise Nutrition.',
    accentColor: '#2E8B57',
    maxChars: 500,
    ask,
    ...changes,
  });
  document.body.append(panel.host);
  panels.push(panel);
  const shadow = panel.host.shadowRoot!;
  const $ = <E extends Element>(selector: string) => shadow.querySelector<E>(selector)!;
  return { panel, ask, shadow, $ };
}

function type(input: HTMLTextAreaElement, text: string) {
  input.value = text;
  input.dispatchEvent(new Event('input'));
}

describe('the chat button and panel', () => {
  it('opens a shadow-root panel with the store name and greeting', () => {
    const { panel, $ } = mount();
    expect(panel.host.textContent).toBe('');
    expect($<HTMLElement>('.panel').hidden).toBe(true);

    $<HTMLButtonElement>('.launcher').click();

    expect($<HTMLElement>('.panel').hidden).toBe(false);
    expect($('.title').textContent).toBe('Sunrise Nutrition');
    expect($('.messages').textContent).toContain('Hi! Ask me anything about Sunrise Nutrition.');
  });

  it('shows "Thinking…", then the answer with its engine pill and explanation', async () => {
    let finish!: (reply: PanelReply) => void;
    const { $, shadow } = mount({ ask: () => new Promise((resolve) => (finish = resolve)) });
    $<HTMLButtonElement>('.launcher').click();
    type($('textarea'), 'Do you offer free shipping?');
    $<HTMLFormElement>('form').requestSubmit();

    expect($('.thinking').textContent).toBe(WIDGET_TEXT.thinking);
    finish({ text: 'Yes, shipping is free on orders over $50.', engine: 'cloud' });
    await vi.waitFor(() => expect(shadow.querySelector('.thinking')).toBeNull());

    expect($('.messages').textContent).toContain('Yes, shipping is free on orders over $50.');
    const pill = $<HTMLButtonElement>('.pill');
    expect(pill.textContent).toBe('Cloud');
    expect(pill.title).toBe(ENGINE_LABELS.cloud.explanation);
    expect($('.pill-note').textContent).toBe("Ran on Google's cloud AI");
    pill.click();
    expect(pill.getAttribute('aria-expanded')).toBe('true');
  });

  it.each([
    ['device', 'On this device', "Ran on your device's built-in AI — free for this shop"],
    ['basic', 'Basic mode', "AI isn't available right now — here are the closest answers from this shop"],
  ] as const)('labels a %s answer "%s"', async (engine, label, explanation) => {
    const { $, shadow } = mount({ ask: async () => ({ text: 'An answer.', engine }) });
    type($('textarea'), 'Hello?');
    $<HTMLFormElement>('form').requestSubmit();
    await vi.waitFor(() => expect(shadow.querySelector('.pill')).not.toBeNull());
    expect($('.pill').textContent).toBe(label);
    expect($('.pill-note').textContent).toBe(explanation);
  });

  it('keeps the conversation through close and reopen, and passes it as history', async () => {
    const { $, ask, shadow } = mount();
    $<HTMLButtonElement>('.launcher').click();
    type($('textarea'), 'First question?');
    $<HTMLFormElement>('form').requestSubmit();
    await vi.waitFor(() => expect(shadow.querySelectorAll('.pill')).toHaveLength(1));

    $<HTMLButtonElement>('.close').click();
    expect($<HTMLElement>('.panel').hidden).toBe(true);
    $<HTMLButtonElement>('.launcher').click();
    expect($('.messages').textContent).toContain('First question?');
    expect($('.messages').textContent).toContain('Shipping is free over $50.');

    type($('textarea'), 'Second?');
    $<HTMLFormElement>('form').requestSubmit();
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(2));
    expect(ask.mock.calls[1]).toEqual([
      'Second?',
      [
        { role: 'visitor', text: 'First question?' },
        { role: 'helper', text: 'Shipping is free over $50.' },
      ],
    ]);
  });

  it('holds the input to 500 characters with a counter', () => {
    const { $, ask } = mount();
    const input = $<HTMLTextAreaElement>('textarea');
    expect(input.maxLength).toBe(500);
    expect($('.counter').textContent).toBe('0/500');

    type(input, 'x'.repeat(500));
    expect($('.counter').textContent).toBe('500/500');
    expect($('.counter').classList.contains('at-limit')).toBe(true);

    input.value = 'x'.repeat(501);
    $<HTMLFormElement>('form').requestSubmit();
    expect(ask).not.toHaveBeenCalled();
  });

  it('cuts a 520-character paste to 500 and never sends more than 500', async () => {
    const ask = vi.fn<PanelOptions['ask']>(async () => ({ text: 'Thanks.', engine: 'device' }));
    const { $ } = mount({ ask });
    const input = $<HTMLTextAreaElement>('textarea');

    type(input, 'y'.repeat(520));

    expect(input.value).toHaveLength(500);
    expect($('.counter').textContent).toBe('500/500');
    $<HTMLFormElement>('form').requestSubmit();
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    expect(ask.mock.calls[0][0]).toHaveLength(500);
  });

  it('skips the greeting bubble when the greeting is blank, and still shows the store name', () => {
    const { $, shadow } = mount({ greeting: '   ' });
    $<HTMLButtonElement>('.launcher').click();
    expect($('.title').textContent).toBe('Sunrise Nutrition');
    expect(shadow.querySelectorAll('.bubble')).toHaveLength(0);
  });

  it.each([
    ['the Send button', (form: HTMLFormElement) => form.requestSubmit()],
    ['Enter', (_form: HTMLFormElement, input: HTMLTextAreaElement) => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }))],
  ] as const)('queues a question sent with %s while an answer is pending and asks it next', async (_how, send) => {
    const finishers: Array<(reply: PanelReply) => void> = [];
    const ask = vi.fn<PanelOptions['ask']>(() => new Promise((resolve) => finishers.push(resolve)));
    const { $, shadow } = mount({ greeting: '', ask });
    const form = $<HTMLFormElement>('form');
    const input = $<HTMLTextAreaElement>('textarea');
    const bubbles = () => Array.from(shadow.querySelectorAll('.bubble'), (bubble) => bubble.textContent);

    type(input, 'Question A?');
    send(form, input);
    type(input, 'Question B?');
    expect($<HTMLButtonElement>('.send').disabled).toBe(false);
    send(form, input);

    expect(input.value).toBe('');
    expect(bubbles()).toEqual(['Question A?', WIDGET_TEXT.thinking, 'Question B?']);
    expect(ask).toHaveBeenCalledTimes(1);

    finishers[0]({ text: 'Answer A.', engine: 'device' });
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(2));
    expect(ask.mock.calls[1]).toEqual([
      'Question B?',
      [
        { role: 'visitor', text: 'Question A?' },
        { role: 'helper', text: 'Answer A.' },
      ],
    ]);
    finishers[1]({ text: 'Answer B.', engine: 'cloud' });
    await vi.waitFor(() => expect(shadow.querySelector('.thinking')).toBeNull());

    expect(bubbles()).toEqual(['Question A?', 'Answer A.', 'Question B?', 'Answer B.']);
    expect(shadow.querySelectorAll('.pill')).toHaveLength(2);
  });

  it('keeps Send disabled for an empty box while an answer is pending', () => {
    const { $ } = mount({ ask: () => new Promise(() => {}) });
    type($('textarea'), 'Hello?');
    $<HTMLFormElement>('form').requestSubmit();
    expect($<HTMLButtonElement>('.send').disabled).toBe(true);
  });

  it('shows text with markup in it as text', async () => {
    const { $, shadow } = mount({ ask: async () => ({ text: '<img src=x onerror=alert(1)>', engine: 'basic' }) });
    type($('textarea'), '<b>hi</b>');
    $<HTMLFormElement>('form').requestSubmit();
    await vi.waitFor(() => expect(shadow.querySelector('.pill')).not.toBeNull());
    expect(shadow.querySelector('img, b')).toBeNull();
    expect($('.messages').textContent).toContain('<img src=x onerror=alert(1)>');
  });
});

describe('style isolation', () => {
  it('adds no style to the page, and resets everything the page could pass down', () => {
    const pageStyle = document.createElement('style');
    pageStyle.dataset.test = '';
    pageStyle.textContent = 'button { background: red; text-transform: uppercase; } div { font-family: Georgia; }';
    document.head.append(pageStyle);
    const before = document.querySelectorAll('style, link[rel="stylesheet"]').length;

    const { shadow } = mount();

    expect(document.querySelectorAll('style, link[rel="stylesheet"]')).toHaveLength(before);
    const css = shadow.querySelector('style')!.textContent ?? '';
    expect(css).toContain(':host { all: initial; }');
    expect(css).toContain('font: 16px/1.5 system-ui');
    expect(css).toContain('text-transform: none');
  });

  it('uses the store accent with readable text on it', () => {
    const css = mount({ accentColor: '#112233' }).shadow.querySelector('style')!.textContent ?? '';
    expect(css).toContain('--accent: #112233');
    expect(css).toContain('--on-accent: #FFFFFF');
  });
});
