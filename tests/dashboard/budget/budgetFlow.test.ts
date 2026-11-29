import { randomUUID } from 'node:crypto';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAnswerQuestion } from '../../../src/ai/router';
import { createTwinLegs } from '../../../src/ai/twin';
import { createStore, loadCloudAnswersUsed, saveMonthlyBudget } from '../../../src/data/owner';
import { loadStore, reserveCloudAnswer } from '../../../src/data/visitor';
import { ownerDb, startLiteVisitor, startRulesEnvironment, type LiteVisitor } from '../../emulator';

/**
 * Flow 4 step 1 end to end on the emulator: the budget the owner saves decides
 * what a visitor with no on-device model gets, and the Budget page's count
 * follows each cloud answer.
 */

let env: RulesTestEnvironment;
let visitor: LiteVisitor;

beforeAll(async () => {
  env = await startRulesEnvironment();
  visitor = startLiteVisitor();
});

afterAll(async () => {
  await visitor.close();
  await env.cleanup();
});

const QUESTION = 'Do you offer free shipping?';

/** A visitor's helper with no on-device model, the cloud twin answering. */
const ask = createAnswerQuestion({
  legs: createTwinLegs({ device: 'unavailable', cloud: 'ok', deviceFails: false }),
  settings: { cloudModel: 'gemini-test', cloudFallbackEnabled: true },
  reserveCloudAnswer: (storeId, now) => reserveCloudAnswer(visitor.db, storeId, now),
});

async function ownerWithBudget(budget: number) {
  const uid = `owner-${randomUUID()}`;
  const db = ownerDb(env, uid);
  const { id } = await createStore(db, uid, 300);
  await saveMonthlyBudget(db, id, budget);
  return { db, id };
}

async function askAsVisitor(storeId: string) {
  const store = await loadStore(visitor.db, storeId);
  if (!store) throw new Error('the store did not load');
  return ask(store, [], QUESTION);
}

describe('the budget the owner saves', () => {
  it('at 0 gives a visitor without an on-device model basic mode, and uses nothing', async () => {
    const { db, id } = await ownerWithBudget(0);
    const answer = await askAsVisitor(id);
    expect(answer.engine).toBe('basic');
    expect(await loadCloudAnswersUsed(db, id, new Date())).toBe(0);
  });

  it('above 0 gives a cloud answer that raises the used count by exactly 1', async () => {
    const { db, id } = await ownerWithBudget(5);
    const before = await loadCloudAnswersUsed(db, id, new Date());
    const answer = await askAsVisitor(id);
    expect(answer.engine).toBe('cloud');
    expect(await loadCloudAnswersUsed(db, id, new Date())).toBe(before + 1);
    await askAsVisitor(id);
    expect(await loadCloudAnswersUsed(db, id, new Date())).toBe(before + 2);
  });

  it('at the limit falls back to basic mode without counting more', async () => {
    const { db, id } = await ownerWithBudget(1);
    expect((await askAsVisitor(id)).engine).toBe('cloud');
    expect((await askAsVisitor(id)).engine).toBe('basic');
    expect(await loadCloudAnswersUsed(db, id, new Date())).toBe(1);
  });
});
