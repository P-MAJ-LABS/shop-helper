// @vitest-environment jsdom
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../src/firebase/env';
import type { WidgetFirebase } from '../../src/firebase/widget';
import { findStoreId, mountWidget } from '../../src/widget/start';
import { DEMO_STORE, PROJECT_ID, toValue } from '../../scripts/seed-demo.mjs';
import { startLiteVisitor, type LiteVisitor } from '../emulator';

// jsdom has no file: URLs, so tests/emulator.ts's rules environment cannot load the
// rules here; stores are written and read back past the rules through the
// emulator's REST API with its admin token instead.
const ADMIN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const storeUrl = (storeId: string) =>
  `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents/stores/${storeId}`;

async function seedStore(ownerUid: string): Promise<string> {
  const storeId = randomUUID();
  const now = new Date();
  const { mapValue } = toValue({ ownerUid, ...DEMO_STORE, createdAt: now, updatedAt: now }) as { mapValue: unknown };
  const response = await fetch(storeUrl(storeId), { method: 'PATCH', headers: ADMIN, body: JSON.stringify(mapValue) });
  expect(response.ok).toBe(true);
  return storeId;
}

async function loggedQuestions(storeId: string): Promise<Record<string, Record<string, unknown>>[]> {
  const listed = await (await fetch(`${storeUrl(storeId)}/questions`, { headers: ADMIN })).json();
  return (listed.documents ?? []).map((entry: { fields: Record<string, Record<string, unknown>> }) => entry.fields);
}

const CONFIG: AppConfig = {
  useEmulators: true,
  aiTwin: true,
  firebase: { projectId: 'demo-shop-helper' },
  appCheck: null,
  widgetOrigin: '',
};

let visitor: LiteVisitor;
let firebase: WidgetFirebase;

beforeAll(() => {
  visitor = startLiteVisitor();
  firebase = { app: visitor.app, db: visitor.db, config: CONFIG };
});

afterAll(async () => {
  await visitor.close();
});

afterEach(() => {
  document.querySelectorAll('[data-shop-helper]').forEach((host) => host.remove());
  vi.restoreAllMocks();
});

async function askAndWait(shadow: ShadowRoot, question: string) {
  const input = shadow.querySelector('textarea')!;
  input.value = question;
  input.dispatchEvent(new Event('input'));
  shadow.querySelector('form')!.requestSubmit();
  expect(shadow.querySelector('.thinking')?.textContent).toBe('Thinking…');
  await vi.waitFor(() => expect(shadow.querySelector('.pill')).not.toBeNull(), { timeout: 5000 });
}

describe('the widget on a page', () => {
  it('finds the store ID in the snippet', () => {
    const script = document.createElement('script');
    script.dataset.storeId = ' abc123 ';
    document.body.append(script);
    expect(findStoreId(document)).toBe('abc123');
    script.remove();
    expect(findStoreId(document)).toBeNull();
  });

  it('shows nothing for an unknown store and logs one console warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const panel = await mountWidget({ firebase, storeId: randomUUID(), search: '' });
    expect(panel).toBeNull();
    expect(document.querySelector('[data-shop-helper]')).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('answers on the device with its label and logs the question with exactly the log fields', async () => {
    const storeId = await seedStore(randomUUID());
    const panel = await mountWidget({ firebase, storeId, search: '' });
    const shadow = panel!.host.shadowRoot!;
    expect(document.body.contains(panel!.host)).toBe(true);
    expect(shadow.querySelector('.title')!.textContent).toBe('Sunrise Nutrition');

    await askAndWait(shadow, 'Do you sell ashwagandha?');
    expect(shadow.querySelector('.pill')!.textContent).toBe('On this device');

    await vi.waitFor(async () => {
      const entries = await loggedQuestions(storeId);
      expect(entries).toHaveLength(1);
      expect(Object.keys(entries[0]).sort()).toEqual(['answered', 'createdAt', 'engine', 'expireAt', 'missingProduct', 'products', 'question', 'topic']);
      expect(entries[0]).toMatchObject({
        question: { stringValue: 'Do you sell ashwagandha?' },
        engine: { stringValue: 'device' },
        missingProduct: { stringValue: 'ashwagandha' },
        answered: { booleanValue: false },
      });
    });
  });

  it('still answers when logging fails, with a console warning only', async () => {
    const storeId = await seedStore(randomUUID());
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const panel = await mountWidget({ firebase, storeId, search: '' });
    const shadow = panel!.host.shadowRoot!;
    // With the store gone the rules refuse the log entry; the visitor still gets the answer.
    await fetch(storeUrl(storeId), { method: 'DELETE', headers: ADMIN });
    await askAndWait(shadow, 'What are your hours?');
    expect(shadow.querySelector('.pill')!.textContent).toBe('On this device');
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith('Shop Helper: the question could not be logged.', expect.anything()));
  });

  it('falls back to basic mode with the failure sentence when the AI fails', async () => {
    const storeId = await seedStore(randomUUID());
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const panel = await mountWidget({ firebase, storeId, search: '?sh_device=available&sh_device_fail=1' });
    const shadow = panel!.host.shadowRoot!;
    await askAndWait(shadow, 'What is your return policy?');
    expect(shadow.querySelector('.pill')!.textContent).toBe('Basic mode');
    expect(shadow.querySelector('.messages')!.textContent).toContain("The AI couldn't answer just now.");
    expect(shadow.querySelector('.messages')!.textContent).toContain('Unopened items can be returned within 30 days');
  });
});
