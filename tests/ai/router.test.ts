import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LegReply } from '../../src/ai/legs';
import type { DeviceAvailability, AiLegs } from '../../src/ai/legs';
import { AI_FAILED_TEXT, AI_TIMEOUT_MS, createAnswerQuestion, type RouterDeps } from '../../src/ai/router';
import type { Store } from '../../src/data/storeDocument';
import { basicAnswer } from '../../src/shared/faqMatch';
import { demoStoreProfile } from '../../src/shared/fixtures';

const QUESTION = 'Do you offer free shipping?';
const REPLY = JSON.stringify({ answer: 'Free over $50.', topic: 'shipping', products: [], missingProduct: null, answered: true });

function store(budget = 300): Store {
  return { id: 'store-1', ownerUid: 'owner-1', profile: demoStoreProfile(), monthlyCloudBudget: budget };
}

interface Setup {
  availability?: DeviceAvailability | Error;
  device?: LegReply | Error | 'never';
  cloud?: LegReply | Error | 'never';
  fallback?: boolean;
  reserved?: boolean | Error;
}

function answer(value: LegReply | Error | 'never' | undefined): Promise<LegReply> {
  if (value === 'never') return new Promise(() => {});
  if (value instanceof Error) return Promise.reject(value);
  return Promise.resolve(value ?? { text: REPLY, inferenceSource: 'in_cloud' });
}

function setup(options: Setup = {}) {
  const calls: string[] = [];
  const legs: AiLegs = {
    deviceAvailability: vi.fn(async () => {
      calls.push('availability');
      if (options.availability instanceof Error) throw options.availability;
      return options.availability ?? 'available';
    }),
    askDevice: vi.fn(() => {
      calls.push('device');
      return answer(options.device ?? { text: REPLY, inferenceSource: 'on_device' });
    }),
    askCloud: vi.fn(() => {
      calls.push('cloud');
      return answer(options.cloud);
    }),
  };
  const reserveCloudAnswer = vi.fn(async () => {
    calls.push('reserve');
    if (options.reserved instanceof Error) throw options.reserved;
    return options.reserved ?? true;
  });
  const deps: RouterDeps = {
    legs,
    settings: { cloudModel: 'gemini-test', cloudFallbackEnabled: options.fallback ?? true },
    reserveCloudAnswer,
    now: () => new Date('2026-11-15T12:00:00Z'),
  };
  return { calls, legs, reserveCloudAnswer, ask: createAnswerQuestion(deps) };
}

const basicText = basicAnswer(demoStoreProfile(), QUESTION).text;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('answerQuestion: on-device', () => {
  it('answers on the device when availability reads available, without touching the cloud or the budget', async () => {
    const { calls, ask } = setup();
    const result = await ask(store(), [], QUESTION);
    expect(result).toEqual({
      text: 'Free over $50.',
      engine: 'device',
      tags: { topic: 'shipping', products: [], missingProduct: null },
      answered: true,
    });
    expect(calls).toEqual(['availability', 'device']);
  });

  it.each(['downloadable', 'downloading', 'unavailable'] as const)('treats %s as unavailable and never calls the device', async (availability) => {
    const { calls, ask } = setup({ availability });
    const result = await ask(store(), [], QUESTION);
    expect(calls).toEqual(['availability', 'reserve', 'cloud']);
    expect(result.engine).toBe('cloud');
  });

  it('treats a failed availability read as unavailable', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { calls, ask } = setup({ availability: new Error('no LanguageModel') });
    expect((await ask(store(), [], QUESTION)).engine).toBe('cloud');
    expect(calls).not.toContain('device');
  });

  it.each([
    ['in the cloud', 'in_cloud'],
    ['with no source', undefined],
    ['somewhere unknown', 'elsewhere'],
  ])('rejects an on-device result that ran %s, and does not try the cloud', async (_label, inferenceSource) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { calls, ask } = setup({ device: { text: REPLY, inferenceSource } });
    const result = await ask(store(), [], QUESTION);
    expect(result).toEqual(expect.objectContaining({ engine: 'basic', text: `${AI_FAILED_TEXT}\n\n${basicText}` }));
    expect(calls).toEqual(['availability', 'device']);
  });

  it('falls back to basic mode with the failure sentence when the device call throws', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { ask } = setup({ device: new Error('session crashed') });
    const result = await ask(store(), [], QUESTION);
    expect(result.engine).toBe('basic');
    expect(result.text.startsWith(AI_FAILED_TEXT)).toBe(true);
    expect(result.answered).toBe(true);
  });
});

describe('answerQuestion: cloud', () => {
  it('reserves a budget unit before calling the cloud, with the Remote Config model', async () => {
    const { calls, legs, reserveCloudAnswer, ask } = setup({ availability: 'unavailable' });
    const result = await ask(store(), [], QUESTION);
    expect(calls).toEqual(['availability', 'reserve', 'cloud']);
    expect(reserveCloudAnswer).toHaveBeenCalledWith('store-1', new Date('2026-11-15T12:00:00Z'));
    expect(vi.mocked(legs.askCloud).mock.calls[0][1]).toBe('gemini-test');
    expect(result.engine).toBe('cloud');
  });

  it('takes the engine from inferenceSource, not from the leg that was asked', async () => {
    const { ask } = setup({ availability: 'unavailable', cloud: { text: REPLY, inferenceSource: 'on_device' } });
    expect((await ask(store(), [], QUESTION)).engine).toBe('device');
  });

  it('fails to basic when the cloud reply names no known source', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { ask } = setup({ availability: 'unavailable', cloud: { text: REPLY, inferenceSource: undefined } });
    const result = await ask(store(), [], QUESTION);
    expect(result.engine).toBe('basic');
    expect(result.text.startsWith(AI_FAILED_TEXT)).toBe(true);
  });

  it.each([
    ['cloud fallback is off', { fallback: false }, 300],
    ['the budget is 0', {}, 0],
  ])('answers in basic mode with no failure sentence and no reservation when %s', async (_label, options, budget) => {
    const { calls, ask } = setup({ availability: 'unavailable', ...options });
    const result = await ask(store(budget), [], QUESTION);
    expect(calls).toEqual(['availability']);
    expect(result).toEqual(expect.objectContaining({ engine: 'basic', text: basicText, answered: true }));
  });

  it('answers in basic mode without calling the cloud when no budget unit could be reserved', async () => {
    const { calls, ask } = setup({ availability: 'downloadable', reserved: false });
    const result = await ask(store(), [], QUESTION);
    expect(calls).toEqual(['availability', 'reserve']);
    expect(result).toEqual(expect.objectContaining({ engine: 'basic', text: basicText }));
  });

  it('gives the failure sentence when the reservation itself errors, and does not call the cloud', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { calls, ask } = setup({ availability: 'unavailable', reserved: new Error('offline') });
    const result = await ask(store(), [], QUESTION);
    expect(calls).toEqual(['availability', 'reserve']);
    expect(result.text).toBe(`${AI_FAILED_TEXT}\n\n${basicText}`);
  });

  it('falls back to basic with the failure sentence when the cloud throws, and does not reserve again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { reserveCloudAnswer, ask } = setup({ availability: 'unavailable', cloud: new Error('500') });
    const result = await ask(store(), [], QUESTION);
    expect(result).toEqual(expect.objectContaining({ engine: 'basic', text: `${AI_FAILED_TEXT}\n\n${basicText}` }));
    expect(reserveCloudAnswer).toHaveBeenCalledTimes(1);
  });

  it('treats a reply with an empty answer as a failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { ask } = setup({ availability: 'unavailable', cloud: { text: '   ', inferenceSource: 'in_cloud' } });
    expect((await ask(store(), [], QUESTION)).engine).toBe('basic');
  });

  it('shows plain-text replies as they are, with worked-out tags', async () => {
    const { ask } = setup({ availability: 'unavailable', cloud: { text: 'Yes, over $50.', inferenceSource: 'in_cloud' } });
    const result = await ask(store(), [], QUESTION);
    expect(result).toEqual({ text: 'Yes, over $50.', engine: 'cloud', tags: { topic: 'shipping', products: [], missingProduct: null }, answered: true });
  });
});

describe('answerQuestion: the 30 s limit', () => {
  it.each([
    ['the availability read', { availability: 'never' }],
    ['the device call', { device: 'never' }],
    ['the cloud call', { availability: 'unavailable', cloud: 'never' }],
  ] as const)('gives up on %s after 30 s', async (label, options) => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const legsOptions: Setup = label === 'the availability read' ? {} : (options as Setup);
    const { legs, ask } = setup(legsOptions);
    if (label === 'the availability read') vi.mocked(legs.deviceAvailability).mockImplementation(() => new Promise(() => {}));
    let settled: Awaited<ReturnType<typeof ask>> | null = null;
    void ask(store(), [], QUESTION).then((result) => (settled = result));

    await vi.advanceTimersByTimeAsync(AI_TIMEOUT_MS - 1);
    if (label !== 'the availability read') expect(settled).toBeNull();
    await vi.advanceTimersByTimeAsync(AI_TIMEOUT_MS * 2);
    expect(settled).not.toBeNull();
    if (label === 'the availability read') {
      // An availability read that never answers counts as unavailable; the cloud then answers.
      expect(settled!.engine).toBe('cloud');
    } else {
      expect(settled!.engine).toBe('basic');
      expect(settled!.text).toBe(`${AI_FAILED_TEXT}\n\n${basicText}`);
    }
  });
});

describe('answerQuestion: the prompt', () => {
  it('gives the leg the store info, the recent conversation and the question', async () => {
    const { legs, ask } = setup();
    await ask(store(), [{ role: 'visitor', text: 'Hi there' }, { role: 'helper', text: 'Hello!' }], QUESTION);
    const request = vi.mocked(legs.askDevice).mock.calls[0][0];
    expect(request.question).toBe(QUESTION);
    expect(request.profile.name).toBe('Sunrise Nutrition');
    expect(request.prompt.system).toContain('Sunrise Nutrition');
    expect(request.prompt.user).toContain('Visitor: Hi there');
    expect(request.prompt.user).toContain(QUESTION);
  });
});
