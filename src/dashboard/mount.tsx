import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { signInWithGoogle, startDashboardFirebase, type DashboardFirebase } from '../firebase/dashboard';
import type { RawEnv } from '../firebase/env';
import { App } from './App';
import { StartupError } from './StartupError';

/**
 * Starts Firebase and shows the dashboard. When start-up throws (a build
 * without its App Check config, say), the dashboard does not run and the
 * reason is shown on the page in words: never a blank page, a silent skip or
 * an error left uncaught for the console alone.
 */
export function mountDashboard(container: HTMLElement, rawEnv: RawEnv = import.meta.env): void {
  const root = createRoot(container);
  let firebase: DashboardFirebase;
  try {
    firebase = startDashboardFirebase(rawEnv);
  } catch (error) {
    root.render(<StartupError message={error instanceof Error ? error.message : String(error)} />);
    return;
  }
  root.render(
    <StrictMode>
      <App emulatorMode={firebase.config.useEmulators} onSignIn={() => signInWithGoogle(firebase)} />
    </StrictMode>,
  );
}
