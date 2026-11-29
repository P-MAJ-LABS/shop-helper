import { describe, expect, it } from 'vitest';
import { fromStoredStore, type StoredStore } from '../../src/data/storeDocument';
import { demoStoreProfile } from '../../src/shared/fixtures';
import { validateStoreProfile } from '../../src/shared/storeSchema';
import { DEMO_OWNER, DEMO_QUESTIONS, DEMO_STORE, DEMO_STORE_ID, PROJECT_ID, seedDemo } from '../../scripts/seed-demo.mjs';

const ADMIN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const storeUrl = () =>
  `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents/stores/${DEMO_STORE_ID}`;

async function list(path: string): Promise<{ fields: Record<string, { stringValue?: string }> }[]> {
  const listed = await (await fetch(`${storeUrl()}/${path}?pageSize=1000`, { headers: ADMIN })).json();
  return listed.documents ?? [];
}

describe('the demo seed', () => {
  it('holds exactly the done-list 14 store', () => {
    const store = fromStoredStore(DEMO_STORE_ID, { ...DEMO_STORE, ownerUid: 'x' } as StoredStore);
    expect(store.profile).toEqual(demoStoreProfile());
    expect(store.monthlyCloudBudget).toBe(300);
    expect(validateStoreProfile(store.profile)).toEqual([]);
    expect(DEMO_OWNER).toMatchObject({ email: 'owner@sunrise.test', displayName: 'Sunrise Owner' });
  });

  it('holds the 12 sample questions', () => {
    expect(DEMO_QUESTIONS).toHaveLength(12);
    const count = (test: (entry: (typeof DEMO_QUESTIONS)[number]) => boolean) => DEMO_QUESTIONS.filter(test).length;
    expect(count((entry) => entry.missingProduct === 'ashwagandha')).toBe(3);
    expect(count((entry) => entry.engine === 'device')).toBe(8);
    expect(count((entry) => entry.engine === 'cloud')).toBe(3);
    expect(count((entry) => entry.engine === 'basic')).toBe(1);
    expect(count((entry) => !entry.answered)).toBe(5);
  });

  it('restores exactly that state when run again', async () => {
    const first = await seedDemo();
    await fetch(`${storeUrl()}/questions`, {
      method: 'POST',
      headers: ADMIN,
      body: JSON.stringify({ fields: { question: { stringValue: 'extra' } } }),
    });
    await fetch(`${storeUrl()}/usage/2026-11`, {
      method: 'PATCH',
      headers: ADMIN,
      body: JSON.stringify({ fields: { cloudAnswers: { integerValue: '7' } } }),
    });
    await fetch(storeUrl(), { method: 'PATCH', headers: ADMIN, body: JSON.stringify({ fields: { name: { stringValue: 'Changed' } } }) });

    const second = await seedDemo();

    expect(second.ownerUid).toBe(first.ownerUid);
    const questions = await list('questions');
    expect(questions.map((entry) => entry.fields.question.stringValue).sort()).toEqual(DEMO_QUESTIONS.map((entry) => entry.question).sort());
    expect(await list('usage')).toEqual([]);
    const store = await (await fetch(storeUrl(), { headers: ADMIN })).json();
    expect(store.fields.name.stringValue).toBe('Sunrise Nutrition');
    expect(store.fields.ownerUid.stringValue).toBe(first.ownerUid);
  });

  it('restores the 12 questions over a large leftover log', async () => {
    await seedDemo();
    for (let index = 0; index < 350; index += 1) {
      await fetch(`${storeUrl()}/questions`, {
        method: 'POST',
        headers: ADMIN,
        body: JSON.stringify({ fields: { question: { stringValue: `extra ${index}` } } }),
      });
    }
    await seedDemo();
    expect(await list('questions')).toHaveLength(DEMO_QUESTIONS.length);
  }, 60_000);
});
