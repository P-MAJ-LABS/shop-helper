import type { FirebaseApp } from 'firebase/app';
import type { Firestore } from 'firebase/firestore/lite';
import type { RemoteSettings } from '../config/remoteSettings';
import { reserveCloudAnswer } from '../data/visitor';
import type { AppConfig } from '../firebase/env';
import { createFirebaseLegs } from './firebaseLegs';
import { createAnswerQuestion, type AnswerQuestion } from './router';
import { createTwinLegs, readTwinControls } from './twin';

export interface AdapterSetup {
  app: FirebaseApp;
  db: Firestore;
  config: AppConfig;
  settings: RemoteSettings;
  /** The host page's URL query, where the twin reads its controls. */
  search: string;
}

/**
 * `answerQuestion(store, history, question)` for the widget: Firebase AI
 * Logic, or the twin when the build says `VITE_AI_TWIN=true` (never a
 * production build; the build check refuses it).
 */
export function createAdapter(setup: AdapterSetup): AnswerQuestion {
  const legs = setup.config.aiTwin ? createTwinLegs(readTwinControls(setup.search)) : createFirebaseLegs(setup.app);
  return createAnswerQuestion({
    legs,
    settings: setup.settings,
    reserveCloudAnswer: (storeId, now) => reserveCloudAnswer(setup.db, storeId, now),
  });
}
