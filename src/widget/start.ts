import type { RawEnv } from '../firebase/env';
import { startWidgetFirebase } from '../firebase/widget';
import { showStartupNotice } from './startupNotice';

/**
 * Starts the widget. When start-up throws (a build without its App Check
 * config, say), nothing of the widget runs and the reason is shown on the page
 * in words: never a silent skip, and never an uncaught error in the shop's page.
 */
export function startWidget(rawEnv: RawEnv = import.meta.env): void {
  try {
    startWidgetFirebase(rawEnv);
  } catch (error) {
    showStartupNotice(error instanceof Error ? error.message : String(error));
  }
}
