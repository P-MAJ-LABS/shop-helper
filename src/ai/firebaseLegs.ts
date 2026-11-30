import type { FirebaseApp } from 'firebase/app';
import { getAI, getGenerativeModel, InferenceMode, type AI, type LanguageModelCreateOptions } from 'firebase/ai';
import { REPLY_SCHEMA } from '../shared/prompt';
import type { AiLegs, DeviceAvailability, LegReply, LegRequest } from './legs';

/** English text in, English text out: what the helper asks of Chrome's model, and what its availability is read for. */
const CREATE_OPTIONS: LanguageModelCreateOptions = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

const AVAILABILITIES: readonly DeviceAvailability[] = ['available', 'downloadable', 'downloading', 'unavailable'];

interface ChromeLanguageModel {
  availability(options: LanguageModelCreateOptions): Promise<string>;
}

/**
 * Chrome's own answer, read by this code before the SDK is asked anything:
 * the SDK would start a download for `downloadable`, or call the cloud when
 * `LanguageModel` is absent. A browser without it reports `unavailable`.
 */
async function readAvailability(): Promise<DeviceAvailability> {
  const languageModel = (globalThis as { LanguageModel?: ChromeLanguageModel }).LanguageModel;
  if (languageModel === undefined) return 'unavailable';
  const reported = await languageModel.availability(CREATE_OPTIONS);
  return AVAILABILITIES.find((known) => known === reported) ?? 'unavailable';
}

/** Firebase AI Logic: Chrome's on-device model and cloud Gemini. The only file that imports `firebase/ai`. */
export function createFirebaseLegs(app: FirebaseApp): AiLegs {
  let ai: AI | null = null;
  const service = () => (ai ??= getAI(app));

  return {
    deviceAvailability: readAvailability,

    async askDevice(request: LegRequest): Promise<LegReply> {
      const model = getGenerativeModel(service(), {
        mode: InferenceMode.ONLY_ON_DEVICE,
        // Chrome holds the small on-device model to the reply's JSON shape.
        onDeviceParams: { createOptions: CREATE_OPTIONS, promptOptions: { responseConstraint: REPLY_SCHEMA } },
      });
      // The on-device session drops systemInstruction, so the system text leads the prompt.
      const result = await model.generateContent(`${request.prompt.system}\n\n${request.prompt.user}`);
      return { text: result.response.text(), inferenceSource: result.response.inferenceSource };
    },

    async askCloud(request: LegRequest, modelName: string): Promise<LegReply> {
      const model = getGenerativeModel(service(), {
        mode: InferenceMode.ONLY_IN_CLOUD,
        inCloudParams: { model: modelName, systemInstruction: request.prompt.system },
      });
      const result = await model.generateContent(request.prompt.user);
      return { text: result.response.text(), inferenceSource: result.response.inferenceSource };
    },
  };
}
