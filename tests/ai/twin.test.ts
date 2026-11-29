import { afterEach, describe, expect, it, vi } from 'vitest';
import { AI_FAILED_TEXT, createAnswerQuestion } from '../../src/ai/router';
import { createTwinLegs, readTwinControls, TWIN_ANSWER_MS, twinReply, type TwinControls } from '../../src/ai/twin';
import type { Store } from '../../src/data/storeDocument';
import { parseAnswer } from '../../src/shared/parseAnswer';
import { demoStoreProfile } from '../../src/shared/fixtures';

const profile = demoStoreProfile();

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('readTwinControls', () => {
  it('defaults to available, ok and no device failure', () => {
    expect(readTwinControls('')).toEqual({ device: 'available', cloud: 'ok', deviceFails: false });
  });

  it.each(['available', 'downloadable', 'downloading', 'unavailable'] as const)('reads sh_device=%s', (device) => {
    expect(readTwinControls(`?sh_device=${device}`).device).toBe(device);
  });

  it.each(['ok', 'error', 'slow'] as const)('reads sh_cloud=%s', (cloud) => {
    expect(readTwinControls(`?foo=1&sh_cloud=${cloud}`).cloud).toBe(cloud);
  });

  it('reads sh_device_fail=1 only', () => {
    expect(readTwinControls('?sh_device_fail=1').deviceFails).toBe(true);
    expect(readTwinControls('?sh_device_fail=0').deviceFails).toBe(false);
  });

  it('ignores unknown values', () => {
    expect(readTwinControls('?sh_device=maybe&sh_cloud=sometimes')).toEqual({ device: 'available', cloud: 'ok', deviceFails: false });
  });
});

describe('twinReply', () => {
  it('answers from the best FAQ by word overlap', () => {
    expect(twinReply(profile, 'Is there a loyalty program?')).toEqual(
      expect.objectContaining({ answer: 'Yes, you earn 1 point per dollar and get $5 off for every 100 points.', answered: true }),
    );
  });

  it('answers a named catalog product with its price and stock', () => {
    const reply = twinReply(profile, 'How much is the creatine?');
    expect(reply.answer).toContain('$24.99');
    expect(reply.answer).toContain('in stock');
    expect(reply.products).toEqual(['Creatine Monohydrate']);
    expect(reply.answered).toBe(true);
  });

  it('says an out-of-stock product is out of stock', () => {
    expect(twinReply(profile, 'Is Berry Blast Pre-Workout good?').answer).toContain('out of stock');
  });

  it('answers hours from the hours field', () => {
    expect(twinReply(profile, 'When are you open?')).toEqual(expect.objectContaining({ answer: profile.hours, topic: 'hours', answered: true }));
  });

  it.each([
    ['Do you sell ashwagandha?', 'ashwagandha'],
    ['do you have fish oil', 'fish oil'],
    ['Do you carry any collagen powder?!', 'collagen powder'],
  ])('names the missing product in "%s"', (question, missing) => {
    const reply = twinReply(profile, question);
    expect(reply).toEqual(expect.objectContaining({ missingProduct: missing, answered: false, products: [] }));
    expect(reply.answer).toContain("I don't have that in this shop's info — you can reach the shop at");
  });

  it.each([
    ['Do you have a loyalty program?', 'Yes, you earn 1 point per dollar and get $5 off for every 100 points.'],
    ['do you have a LOYALTY program', 'Yes, you earn 1 point per dollar and get $5 off for every 100 points.'],
    ['Do you sell loyalty points?!', 'Yes, you earn 1 point per dollar and get $5 off for every 100 points.'],
    ['Do you have free shipping?', 'Yes, shipping is free on orders over $50.'],
    ['Do you carry free shipping', 'Yes, shipping is free on orders over $50.'],
    ['Do you stock shipping?', 'Yes, shipping is free on orders over $50.'],
    ['Do you carry a return policy?', 'Unopened items can be returned within 30 days for a full refund.'],
    ['Do you have returns?', 'Unopened items can be returned within 30 days for a full refund.'],
    ['Do you sell refunds?', 'Unopened items can be returned within 30 days for a full refund.'],
  ])('answers "%s" from the store info instead of calling it a missing product', (question, answer) => {
    expect(twinReply(profile, question)).toEqual(expect.objectContaining({ answer, answered: true, missingProduct: null }));
  });

  it.each([
    ['Do you have free shipping?', 'shipping', 'Shipping is free on orders over $50.'],
    ['Do you carry a return policy?', 'returns', 'Unopened items can be returned within 30 days for a full refund.'],
    ['Do you have any delivery?', 'shipping', 'Shipping is free on orders over $50.'],
    ['Do you have exchanges?', 'returns', 'Unopened items can be returned within 30 days for a full refund.'],
    ['Do you have weekend hours?', 'hours', 'Mon–Sat 9am–7pm, Sun 11am–5pm'],
  ])('answers "%s" from the %s field when no FAQ covers it', (question, topic, answer) => {
    const noFaqs = { ...demoStoreProfile(), faqs: [] };
    expect(twinReply(noFaqs, question)).toEqual(expect.objectContaining({ answer, topic, answered: true, missingProduct: null }));
  });

  it.each(['Do you sell creatine?', 'Do you have whey protein vanilla', 'Do you carry the Daily Multivitamin?'])(
    'answers "%s" about the catalog product, not as missing',
    (question) => {
      const reply = twinReply(profile, question);
      expect(reply.answered).toBe(true);
      expect(reply.missingProduct).toBeNull();
      expect(reply.products).toHaveLength(1);
    },
  );

  it.each([
    ['Do you have 5-HTP?', '5-HTP'],
    ['Do you sell full spectrum CBD?', 'full spectrum CBD'],
    ['Do you sell items for dogs?', 'items for dogs'],
    ['Do you sell free samples?', 'free samples'],
    ['do you carry 100 percent pure things', '100 percent pure things'],
    ['Do you stock new kinds of kombucha!', 'new kinds of kombucha'],
    ['Do you sell gift cards for every 100 points', 'gift cards for every 100 points'],
    ['Do you have a full refund-free x?', null],
  ])('does not let one generic or answer-only word with an FAQ cover "%s"', (question, missing) => {
    const reply = twinReply(profile, question);
    if (missing === null) {
      // "refund" is a returns keyword, so this one is covered by the returns field.
      expect(reply).toEqual(expect.objectContaining({ answered: true, missingProduct: null, topic: 'returns' }));
      return;
    }
    expect(reply).toEqual(expect.objectContaining({ missingProduct: missing, answered: false, products: [] }));
  });

  it('does not call a catalog product missing', () => {
    expect(twinReply(profile, 'Do you sell whey protein?').missingProduct).toBeNull();
  });

  it('says it does not know otherwise, pointing to the contact details', () => {
    const reply = twinReply(profile, 'Who won the game last night?');
    expect(reply.answered).toBe(false);
    expect(reply.missingProduct).toBeNull();
    expect(reply.answer).toContain(profile.contact.phone);
  });

  it('is deterministic and parses as the JSON the prompt asks for', () => {
    const text = JSON.stringify(twinReply(profile, 'How much is the creatine?'));
    expect(JSON.stringify(twinReply(profile, 'How much is the creatine?'))).toBe(text);
    expect(parseAnswer(text, 'How much is the creatine?', profile.products).tags.products).toEqual(['Creatine Monohydrate']);
  });
});

function ask(controls: Partial<TwinControls>) {
  const store: Store = { id: 's', ownerUid: 'o', profile, monthlyCloudBudget: 10 };
  const answerQuestion = createAnswerQuestion({
    legs: createTwinLegs({ device: 'available', cloud: 'ok', deviceFails: false, ...controls }),
    settings: { cloudModel: 'm', cloudFallbackEnabled: true },
    reserveCloudAnswer: async () => true,
  });
  return answerQuestion(store, [], 'When are you open?');
}

describe('the twin behind the router', () => {
  it('answers on the device by default, after about 400 ms', async () => {
    vi.useFakeTimers();
    let done = false;
    const pending = ask({}).then((result) => ((done = true), result));
    await vi.advanceTimersByTimeAsync(TWIN_ANSWER_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual(expect.objectContaining({ engine: 'device', text: profile.hours }));
  });

  it.each(['downloadable', 'downloading', 'unavailable'] as const)('answers in the cloud when sh_device=%s', async (device) => {
    expect((await ask({ device })).engine).toBe('cloud');
  });

  it('fails to basic when sh_device_fail=1', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const result = await ask({ deviceFails: true });
    expect(result.engine).toBe('basic');
    expect(result.text.startsWith(AI_FAILED_TEXT)).toBe(true);
  });

  it('fails to basic when sh_cloud=error', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const result = await ask({ device: 'unavailable', cloud: 'error' });
    expect(result.engine).toBe('basic');
    expect(result.text.startsWith(AI_FAILED_TEXT)).toBe(true);
  });

  it('times out to basic at 30 s when sh_cloud=slow', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let result: Awaited<ReturnType<typeof ask>> | null = null;
    void ask({ device: 'unavailable', cloud: 'slow' }).then((value) => (result = value));
    await vi.advanceTimersByTimeAsync(29_999);
    expect(result).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(result!.engine).toBe('basic');
    expect(result!.text.startsWith(AI_FAILED_TEXT)).toBe(true);
  });
});
