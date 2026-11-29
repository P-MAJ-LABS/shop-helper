import { createAdapter } from '../ai/adapter';
import { AI_FAILED_TEXT } from '../ai/router';
import { loadRemoteSettings } from '../config/remoteSettings';
import { addQuestion, loadStore } from '../data/visitor';
import type { RawEnv } from '../firebase/env';
import { startWidgetFirebase, type WidgetFirebase } from '../firebase/widget';
import { createWidgetPanel, type PanelReply, type WidgetPanel } from './panel';
import { showStartupNotice } from './startupNotice';

/** The question log and the input both stop here (done-list 10). */
export const MAX_QUESTION_CHARS = 500;

/**
 * The store a page's snippet names:
 * `<script src="…/widget.js" data-store-id="…" async></script>`. Looked up by
 * attribute, not `document.currentScript`, which an async or module-loaded
 * script does not have.
 */
export function findStoreId(page: Document): string | null {
  const script = page.querySelector<HTMLScriptElement>('script[data-store-id]');
  const id = script?.dataset.storeId?.trim() ?? '';
  return id === '' ? null : id;
}

export interface MountOptions {
  firebase: WidgetFirebase;
  storeId: string;
  page?: Document;
  /** The page's URL query, where the AI twin reads its controls. */
  search?: string;
}

function whenBodyReady(page: Document, then: () => void): void {
  if (page.body) then();
  else page.addEventListener('DOMContentLoaded', then, { once: true });
}

/**
 * Loads the store and puts its chat button on the page. An unknown store ID
 * shows nothing and logs one console warning; so does a store that cannot be
 * read. Every question is logged without making the visitor wait for it.
 */
export async function mountWidget(options: MountOptions): Promise<WidgetPanel | null> {
  const { firebase, storeId } = options;
  const page = options.page ?? document;
  const [store, settings] = await Promise.all([
    loadStore(firebase.db, storeId).catch((error: unknown) => {
      console.warn(`Shop Helper: the store "${storeId}" could not be loaded, so the chat button is not shown.`, error);
      return undefined;
    }),
    loadRemoteSettings(firebase.app, firebase.config),
  ]);
  if (store === undefined) return null;
  if (store === null) {
    console.warn(`Shop Helper: there is no store with the ID "${storeId}", so the chat button is not shown. Check the snippet.`);
    return null;
  }

  const answerQuestion = createAdapter({ ...firebase, settings, search: options.search ?? page.location?.search ?? '' });
  const ask = async (question: string, history: Parameters<typeof answerQuestion>[1]): Promise<PanelReply> => {
    let answer;
    try {
      answer = await answerQuestion(store, history, question);
    } catch (error) {
      console.warn('Shop Helper: the question could not be answered.', error);
      return { text: AI_FAILED_TEXT, engine: 'basic' };
    }
    const record = { question, tags: answer.tags, answered: answer.answered, engine: answer.engine };
    addQuestion(firebase.db, store.id, record, new Date()).catch((error: unknown) => {
      console.warn('Shop Helper: the question could not be logged.', error);
    });
    return { text: answer.text, engine: answer.engine };
  };

  const panel = createWidgetPanel(page, {
    storeName: store.profile.name,
    greeting: store.profile.greeting,
    accentColor: store.profile.accentColor,
    maxChars: Math.min(settings.maxQuestionChars, MAX_QUESTION_CHARS),
    ask,
  });
  whenBodyReady(page, () => page.body.append(panel.host));
  return panel;
}

/**
 * Starts the widget. When start-up throws (a build without its App Check
 * config, say), nothing of the widget runs and the reason is shown on the page
 * in words: never a silent skip, and never an uncaught error in the shop's page.
 */
export function startWidget(rawEnv: RawEnv = import.meta.env, page: Document = document): void {
  let firebase: WidgetFirebase;
  try {
    firebase = startWidgetFirebase(rawEnv);
  } catch (error) {
    showStartupNotice(error instanceof Error ? error.message : String(error));
    return;
  }
  const storeId = findStoreId(page);
  if (storeId === null) {
    console.warn('Shop Helper: the snippet has no data-store-id, so the chat button is not shown. Copy the snippet from the Embed page.');
    return;
  }
  void mountWidget({ firebase, storeId, page }).catch((error: unknown) => {
    console.warn('Shop Helper: the chat button could not be shown.', error);
  });
}
