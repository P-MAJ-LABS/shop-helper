// @vitest-environment jsdom
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { DashboardFirebase } from '../../../src/firebase/dashboard';
import { firebasePreview } from '../../../src/dashboard/embed/previewFirebase';
import { DEMO_STORE, PROJECT_ID, toValue } from '../../../scripts/seed-demo.mjs';
import { startLiteVisitor, type LiteVisitor } from '../../emulator';

// Stores are written past the rules through the emulator's REST API, as in tests/widget/mount.test.ts.
const ADMIN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

async function seedStore(name: string): Promise<string> {
  const storeId = randomUUID();
  const now = new Date();
  const { mapValue } = toValue({ ownerUid: randomUUID(), ...DEMO_STORE, name, createdAt: now, updatedAt: now }) as { mapValue: unknown };
  const url = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents/stores/${storeId}`;
  const response = await fetch(url, { method: 'PATCH', headers: ADMIN, body: JSON.stringify(mapValue) });
  expect(response.ok).toBe(true);
  return storeId;
}

let visitor: LiteVisitor;
let mountPreview: ReturnType<typeof firebasePreview>;

beforeAll(() => {
  // The visitor app is already connected to the emulator, so the preview is told it is not in emulator mode and only reuses it.
  visitor = startLiteVisitor();
  const dashboard = {
    app: visitor.app,
    config: { useEmulators: false, aiTwin: true, firebase: { projectId: PROJECT_ID }, appCheck: null, widgetOrigin: '' },
  } as unknown as DashboardFirebase;
  mountPreview = firebasePreview(dashboard);
});

afterAll(async () => {
  await visitor.close();
});

describe('the Embed live preview', () => {
  it('runs the real widget on the saved store inside the frame, and takes it away', async () => {
    const storeId = await seedStore('Preview Corner Shop');
    const frame = document.createElement('div');
    document.body.append(frame);

    const remove = mountPreview(frame, storeId, '');
    await vi.waitFor(() => expect(frame.querySelector('[data-shop-helper]')).not.toBeNull(), { timeout: 5000 });
    const shadow = frame.querySelector('[data-shop-helper]')!.shadowRoot!;
    expect(shadow.querySelector('.title')!.textContent).toBe('Preview Corner Shop');
    expect(document.body.querySelectorAll('[data-shop-helper]')).toHaveLength(1);

    remove();
    expect(frame.querySelector('[data-shop-helper]')).toBeNull();
    frame.remove();
  });

  it('never shows a widget that was taken away before the store loaded', async () => {
    const storeId = await seedStore('Gone Before Loaded');
    const frame = document.createElement('div');
    document.body.append(frame);
    const remove = mountPreview(frame, storeId, '');
    remove();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(document.querySelector('[data-shop-helper]')).toBeNull();
    frame.remove();
  });
});
