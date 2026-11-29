import type { HelperPrompt } from '../shared/prompt';
import type { StoreProfile } from '../shared/types';

/** What `LanguageModel.availability` reports. Only `available` means the model can run without a download. */
export type DeviceAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable';

/** The SDK's `InferenceSource` values: where an answer actually ran. */
export const INFERENCE_SOURCE = { onDevice: 'on_device', inCloud: 'in_cloud' } as const;

/** One question as a leg is given it: the prompt for a real model, the store info and question for the twin. */
export interface LegRequest {
  prompt: HelperPrompt;
  profile: StoreProfile;
  question: string;
}

/** A model's raw reply and where the SDK says it ran. */
export interface LegReply {
  text: string;
  inferenceSource: string | undefined;
}

/**
 * The two ways to reach a model, behind one shape so the router runs the same
 * against Firebase AI Logic (`firebaseLegs.ts`) and the twin (`twin.ts`).
 */
export interface AiLegs {
  deviceAvailability(): Promise<DeviceAvailability>;
  askDevice(request: LegRequest): Promise<LegReply>;
  askCloud(request: LegRequest, model: string): Promise<LegReply>;
}
