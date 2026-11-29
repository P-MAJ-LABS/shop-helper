import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore/lite';
import type { DashboardFirebase } from '../../firebase/dashboard';
import { firestoreEmulatorAddress } from '../../firebase/emulators';
import type { WidgetFirebase } from '../../firebase/widget';
import { mountWidget } from '../../widget/start';

/**
 * Firebase for the Embed page's live preview: the widget's own lite Firestore
 * on the dashboard's app (App Check already started on it), so the preview
 * reads the store the way a shop's page does. Made once, on first use.
 */
function previewFirebase(dashboard: DashboardFirebase): () => WidgetFirebase {
  let made: WidgetFirebase | null = null;
  return () => {
    if (!made) {
      const db = getFirestore(dashboard.app);
      if (dashboard.config.useEmulators) {
        const { host, port } = firestoreEmulatorAddress();
        connectFirestoreEmulator(db, host, port);
      }
      made = { app: dashboard.app, config: dashboard.config, db };
    }
    return made;
  };
}

/** Starts the real widget for `storeId` inside `container`; gives the function that takes it away. */
export type MountPreview = (container: HTMLElement, storeId: string, search: string) => () => void;

/**
 * The live preview on Firebase: the real widget (`mountWidget`), loading the
 * saved store from Firestore, moved from the page's body into the preview frame.
 */
export function firebasePreview(dashboard: DashboardFirebase): MountPreview {
  const firebase = previewFirebase(dashboard);
  return (container, storeId, search) => {
    let removed = false;
    let remove = () => {
      removed = true;
    };
    mountWidget({ firebase: firebase(), storeId, search, page: container.ownerDocument }).then(
      (panel) => {
        if (!panel) return;
        if (removed) {
          panel.remove();
          return;
        }
        container.append(panel.host);
        remove = () => panel.remove();
      },
      (error: unknown) => console.warn('Shop Helper: the preview could not be shown.', error),
    );
    return () => remove();
  };
}
